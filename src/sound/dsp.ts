/** Bausteine zur Klangerzeugung. Reine Rechnung auf Zahlenreihen, ohne WebAudio. */
export type Samples = Float32Array;
export const TAU = Math.PI * 2;

/** wiederholbarer Zufall 0…1 */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Track {
  readonly rate: number;
  readonly data: Samples;
  readonly rnd: () => number;
  constructor(rate: number, seconds: number, seed = 1) {
    this.rate = rate;
    this.data = new Float32Array(Math.round(rate * seconds));
    this.rnd = seeded(seed);
  }
  get seconds(): number { return this.data.length / this.rate; }

  noise(): Samples {
    const out = new Float32Array(this.data.length);
    for (let i = 0; i < out.length; i++) out[i] = this.rnd() * 2 - 1;
    return out;
  }
  /** Schwingung mit gleitender Tonhöhe; freq in Hz als Funktion der Zeit */
  tone(freq: (t: number) => number, shape: (phase: number) => number = Math.sin): Samples {
    const out = new Float32Array(this.data.length);
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      out[i] = shape(phase);
      phase += (TAU * freq(i / this.rate)) / this.rate;
      if (phase > TAU) phase -= TAU;
    }
    return out;
  }
  /** Filter mit beweglicher Eckfrequenz (Zustandsfilter, bleibt auch beim Gleiten stabil) */
  filter(x: Samples, kind: 'low' | 'band' | 'high', cut: number | ((t: number) => number), q = 0.7): Samples {
    const out = new Float32Array(x.length);
    const moving = typeof cut === 'function';
    const k = 1 / q;
    let g = 0, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0;
    const set = (f: number) => {
      g = Math.tan((Math.PI * Math.min(f, this.rate * 0.45)) / this.rate);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    };
    if (!moving) set(cut);
    for (let i = 0; i < x.length; i++) {
      if (moving && i % 32 === 0) set(cut(i / this.rate));
      const v3 = x[i]! - s2;
      const v1 = a1 * s1 + a2 * v3;
      const v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      out[i] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : x[i]! - k * v1 - v2;
    }
    return out;
  }
  /** x mit Hüllkurve dazumischen */
  add(x: Samples, level: number | ((t: number) => number)): this {
    const d = this.data;
    if (typeof level === 'number') for (let i = 0; i < d.length; i++) d[i] = d[i]! + x[i]! * level;
    else for (let i = 0; i < d.length; i++) d[i] = d[i]! + x[i]! * level(i / this.rate);
    return this;
  }
  /** ausklingende Metallstäbe: [Frequenz, Lautstärke, Ausklang in s] */
  ring(at: number, partials: readonly (readonly [number, number, number])[], level: number): this {
    const from = Math.max(0, Math.round(at * this.rate));
    for (const [f, amp, decay] of partials) {
      const w = (TAU * f) / this.rate;
      const n = Math.min(this.data.length - from, Math.round(decay * 7 * this.rate));
      const shift = this.rnd() * 0.6;
      for (let i = 0; i < n; i++) {
        const t = i / this.rate;
        this.data[from + i] = this.data[from + i]! + Math.sin(w * i + shift) * amp * level * Math.exp(-t / decay) * Math.min(1, t / 0.0012);
      }
    }
    return this;
  }
  /** Übersteuern: macht dicht und laut, ohne zu knacken */
  drive(amount: number): this {
    const d = this.data;
    for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i]! * amount);
    return this;
  }
  /** ohne Gleichanteil, Spitze auf peak, Ende sanft auf null */
  finish(peak = 0.9, fade = 0.03): Samples {
    let d = this.filter(this.data, 'high', 18);
    const n = Math.min(d.length, Math.round(fade * this.rate));
    for (let i = 0; i < n; i++) d[d.length - 1 - i] = d[d.length - 1 - i]! * (i / n);
    const start = Math.min(d.length, 24);
    for (let i = 0; i < start; i++) d[i] = d[i]! * (i / start);
    let top = 1e-9;
    for (const v of d) top = Math.max(top, Math.abs(v));
    d = d.map((v) => (v * peak) / top);
    return d;
  }
  /** Als Endlosschleife: das Ende überblendet in den Anfang. Kürzt um fade Sekunden. */
  loop(fade: number, peak = 0.9): Samples {
    const d = this.filter(this.data, 'high', 18);
    const n = Math.round(fade * this.rate);
    const size = d.length - n;
    const out = d.slice(0, size);
    for (let i = 0; i < n; i++) {
      const k = (i / n) * (Math.PI / 2);
      out[i] = d[i]! * Math.sin(k) + d[size + i]! * Math.cos(k);
    }
    let top = 1e-9;
    for (const v of out) top = Math.max(top, Math.abs(v));
    return out.map((v) => (v * peak) / top);
  }
}

/** schneller Anstieg, dann ausklingen */
export const hit = (decay: number, attack = 0.002, at = 0) => (t: number): number =>
  t < at ? 0 : Math.min(1, (t - at) / attack) * Math.exp(-Math.max(0, t - at - attack) / decay);
/** Gleiten von a nach b mit Zeitkonstante s */
export const glide = (a: number, b: number, s: number) => (t: number): number => b + (a - b) * Math.exp(-t / s);
