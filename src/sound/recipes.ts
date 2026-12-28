/** Alle Klänge des Spiels. Jeder Eintrag rechnet eine Zahlenreihe; nichts wird geladen. */
import { Track, glide, hit, type Samples } from './dsp.ts';

export interface Clip { rate: number; data: Samples; loop: boolean }
const RATE = 32000;
const once = (t: Track, peak?: number, fade?: number): Clip => ({ rate: t.rate, data: t.finish(peak, fade), loop: false });
const endless = (t: Track, fade: number, peak?: number): Clip => ({ rate: t.rate, data: t.loop(fade, peak), loop: true });

/** Prasseln: viele kleine Knackser, die mit der Zeit seltener werden */
function crackle(t: Track, perSecond: (time: number) => number, tone: number, level: number): void {
  const clicks = new Float32Array(t.data.length);
  for (let i = 0; i < clicks.length; i++) if (t.rnd() < perSecond(i / t.rate) / t.rate) clicks[i] = (t.rnd() * 2 - 1) * (0.3 + t.rnd());
  t.add(t.filter(clicks, 'band', tone, 1.6), level);
}

function blast(seconds: number, deep: number, seed: number): Clip {
  const t = new Track(RATE, seconds, seed);
  const n = t.noise();
  // Knall, Druckwelle, Grollen
  t.add(t.filter(n, 'high', 1400), (x) => 0.5 * hit(0.018, 0.0006)(x));
  t.add(t.filter(n, 'low', glide(3200, 130, 0.22 * deep), 0.8), (x) => 1.7 * hit(0.32 * deep, 0.003)(x));
  t.add(t.tone(glide(96, 27, 0.17 * deep)), (x) => 1.25 * hit(0.42 * deep, 0.004)(x));
  const roll = t.filter(t.noise(), 'low', 9, 0.7);
  const low = t.filter(n, 'low', 170, 0.9);
  t.add(low.map((v, i) => v * (0.7 + 9 * Math.abs(roll[i]!))), (x) => 3.2 * hit(0.95 * deep, 0.09)(x));
  crackle(t, (x) => 95 * Math.exp(-x / (0.6 * deep)), 2300, 1.5);
  return once(t.drive(1.7), 0.95, 0.4);
}

/** Tiefe Glocke oder Metall: unharmonische Teiltöne */
const METAL = [[1, 1, 1], [1.59, 0.62, 0.8], [2.44, 0.5, 0.62], [3.71, 0.36, 0.45], [5.13, 0.24, 0.32]] as const;
const metal = (f: number, decay: number) => METAL.map(([k, a, d]) => [f * k, a, decay * d] as const);

export const RECIPES = {
  /** Einschlag auf dem Schiff oder im Wasser */
  blast: () => blast(3.6, 1, 11),
  /** Rakete oder Flak zerplatzt nahe */
  burst: () => {
    const t = new Track(RATE, 1.1, 23);
    const n = t.noise();
    t.add(t.filter(n, 'high', 1800), (x) => 0.45 * hit(0.012, 0.0005)(x));
    t.add(t.filter(n, 'low', glide(2600, 210, 0.08), 0.9), (x) => 1.6 * hit(0.12, 0.0015)(x));
    t.add(t.tone(glide(130, 46, 0.06)), (x) => 1.1 * hit(0.16, 0.002)(x));
    t.add(t.filter(n, 'low', 240), (x) => 2 * hit(0.3, 0.03)(x));
    return once(t.drive(1.5), 0.92, 0.2);
  },
  pointBurst: () => {
    const t = new Track(RATE, 0.32, 29);
    const n = t.noise();
    t.add(t.filter(n, 'band', glide(3400, 900, 0.03), 0.8), hit(0.032, 0.0006));
    t.add(t.tone(glide(260, 95, 0.025)), (x) => 0.7 * hit(0.045, 0.001)(x));
    return once(t.drive(1.3), 0.85, 0.05);
  },
  /** grosses Geschütz, von weitem: dumpfer Schlag mit Nachhall über dem Wasser */
  gun: () => {
    const t = new Track(RATE, 1.5, 31);
    const n = t.noise();
    t.add(t.tone(glide(118, 41, 0.07)), (x) => 1.3 * hit(0.17, 0.004)(x));
    t.add(t.filter(n, 'low', glide(1500, 260, 0.05), 0.8), (x) => 1.9 * hit(0.11, 0.002)(x));
    t.add(t.filter(n, 'band', 560, 0.7), (x) => 1.2 * hit(0.2, 0.01)(x));
    t.add(t.filter(n, 'low', 310), (x) => 0.9 * hit(0.42, 0.12)(x) + 0.55 * hit(0.3, 0.05, 0.42)(x));
    return once(t.drive(1.4), 0.9, 0.3);
  },
  pointGun: () => {
    const t = new Track(RATE, 0.2, 37);
    const n = t.noise();
    t.add(t.filter(n, 'low', glide(2300, 500, 0.02), 1), (x) => 1.2 * hit(0.026, 0.001)(x));
    t.add(t.tone(glide(190, 82, 0.02)), (x) => 0.9 * hit(0.04, 0.001)(x));
    return once(t.drive(1.4), 0.85, 0.04);
  },
  /** Splitter schlagen in die eigene Rakete */
  hurt: () => {
    const t = new Track(RATE, 0.9, 41);
    t.add(t.filter(t.noise(), 'band', 2100, 0.7), (x) => 1.1 * hit(0.02, 0.0005)(x) + 0.5 * hit(0.03, 0.001, 0.055)(x));
    t.ring(0, metal(410, 0.16), 0.55).ring(0.052, metal(655, 0.1), 0.35);
    return once(t.drive(1.2), 0.88, 0.1);
  },
  /** Haken auf, Rakete fällt */
  release: () => {
    const t = new Track(RATE, 1.1, 43);
    const n = t.noise();
    t.ring(0, metal(172, 0.075), 0.7).ring(0.075, metal(118, 0.11), 0.9);
    t.add(t.filter(n, 'low', 900), (x) => 0.9 * hit(0.02, 0.001)(x) + 1.1 * hit(0.03, 0.001, 0.075)(x));
    t.add(t.filter(n, 'band', glide(2600, 700, 0.3), 0.6), (x) => 0.34 * hit(0.26, 0.05, 0.09)(x));
    return once(t.drive(1.2), 0.85, 0.2);
  },
  ignite: () => {
    const t = new Track(RATE, 1.7, 47);
    const n = t.noise();
    t.add(t.filter(n, 'low', (x) => 260 + 4600 * Math.min(1, x / 0.32) ** 2 * Math.exp(-Math.max(0, x - 0.32) / 0.5), 0.8), (x) => 1.2 * hit(0.55, 0.26)(x));
    t.add(t.tone(glide(74, 38, 0.3)), (x) => 1.1 * hit(0.35, 0.05, 0.1)(x));
    crackle(t, (x) => (x > 0.15 ? 70 * Math.exp(-x / 0.8) : 0), 1700, 1.2);
    return once(t.drive(1.5), 0.9, 0.5);
  },
  splash: () => {
    const t = new Track(RATE, 3.2, 53);
    const n = t.noise();
    t.add(t.tone(glide(82, 34, 0.12)), (x) => 1.1 * hit(0.22, 0.004)(x));
    t.add(t.filter(n, 'low', glide(900, 240, 0.2)), (x) => 1.5 * hit(0.3, 0.01)(x));
    // Säule steigt, dann regnet es herunter
    t.add(t.filter(n, 'band', (x) => 700 + 1500 * Math.min(1, x / 0.5), 0.5), (x) => 0.75 * hit(0.5, 0.22)(x));
    t.add(t.filter(n, 'high', 2600), (x) => 0.2 * hit(0.7, 0.5, 0.35)(x));
    crackle(t, (x) => (x > 0.5 ? 260 * Math.exp(-(x - 0.5) / 0.7) : 0), 3000, 0.6);
    return once(t.drive(1.1), 0.9, 0.5);
  },
  /** Rumpf bricht: Stahl ächzt, Luft blubbert */
  sink: () => {
    const t = new Track(RATE, 7.5, 59);
    const reed = (p: number) => Math.tanh(2.6 * Math.sin(p)) + 0.35 * Math.sin(p * 2 + 0.7);
    for (const [at, f, len] of [[0.5, 92, 1.1], [1.9, 71, 1.4], [3.7, 104, 0.9], [4.9, 63, 1.5]] as const) {
      const wob = t.filter(t.noise(), 'low', 7);
      const groan = t.tone((x) => f * (1 - 0.22 * Math.min(1, Math.max(0, x - at) / len)) * (1 + 1.1 * wob[Math.min(wob.length - 1, Math.floor(x * t.rate))]!), reed);
      const env = (x: number) => (x < at || x > at + len ? 0 : Math.sin((Math.PI * (x - at)) / len) ** 1.4);
      t.add(t.filter(groan, 'band', f * 5.2, 1.6), (x) => 0.75 * env(x));
      t.add(t.filter(groan, 'band', f * 11, 3), (x) => 0.5 * env(x));
    }
    const n = t.noise();
    t.add(t.filter(n, 'low', 130), (x) => 1.7 * Math.min(1, x / 0.6) * Math.exp(-x / 3.2));
    for (let i = 0; i < 46; i++) {
      const at = 1.2 + 5.6 * t.rnd();
      const f = 170 + 420 * t.rnd();
      const from = Math.round(at * t.rate);
      const size = Math.round((0.03 + 0.05 * t.rnd()) * t.rate);
      let phase = 0;
      for (let k = 0; k < size && from + k < t.data.length; k++) {
        phase += (6.2832 * f * (1 + (0.9 * k) / size)) / t.rate;
        t.data[from + k] = t.data[from + k]! + Math.sin(phase) * 0.16 * Math.sin((Math.PI * k) / size);
      }
    }
    return once(t, 0.85, 1.2);
  },
  click: () => {
    const t = new Track(RATE, 0.09, 61);
    t.ring(0, [[1450, 0.7, 0.009], [2700, 0.35, 0.005]], 1);
    t.add(t.filter(t.noise(), 'band', 3200, 1), (x) => 0.4 * hit(0.003, 0.0003)(x));
    return once(t, 0.8, 0.02);
  },
  /** Teil rastet ein */
  mount: () => {
    const t = new Track(RATE, 0.55, 67);
    const n = t.noise();
    for (const at of [0, 0.045, 0.09]) t.ring(at, [[1900, 0.4, 0.008], [3100, 0.25, 0.005]], 0.55);
    t.ring(0.15, metal(228, 0.05), 0.8);
    t.add(t.filter(n, 'low', 1400), (x) => 0.9 * hit(0.014, 0.0008, 0.15)(x));
    return once(t.drive(1.1), 0.85, 0.08);
  },
  coins: () => {
    const t = new Track(RATE, 0.9, 71);
    for (const [at, f, a] of [[0, 1568, 0.7], [0.075, 2093, 0.9], [0.16, 2637, 0.6]] as const) t.ring(at, [[f, 1, 0.14], [f * 1.503, 0.4, 0.09], [f * 2.76, 0.28, 0.05]], a);
    return once(t, 0.7, 0.2);
  },
  /** Radar: ein reiner Ton, der im Raum verklingt */
  ping: () => {
    const t = new Track(RATE, 1.3, 79);
    t.ring(0, [[1175, 0.8, 0.16], [2350, 0.12, 0.07]], 0.9);
    t.ring(0.24, [[1175, 0.8, 0.13]], 0.22);
    t.ring(0.48, [[1175, 0.8, 0.12]], 0.09);
    return once(t, 0.6, 0.3);
  },
  /** Funk: kurzes Rauschen beim Drücken und Loslassen der Taste */
  radio: () => {
    const t = new Track(RATE, 0.42, 83);
    const n = t.filter(t.noise(), 'band', 1900, 1.2);
    t.add(n, (x) => 0.7 * hit(0.03, 0.002)(x) + (x > 0.04 && x < 0.24 ? 0.24 : 0) + 0.8 * hit(0.035, 0.002, 0.25)(x));
    t.ring(0, [[1450, 0.5, 0.01]], 0.4);
    return once(t.drive(1.3), 0.6, 0.08);
  },
  /** Basis getroffen: zwei tiefe Hornstösse */
  alarm: () => {
    const t = new Track(RATE, 1.5, 89);
    const horn = (p: number) => Math.tanh(1.8 * Math.sin(p) + 0.5 * Math.sin(2 * p));
    for (const at of [0, 0.55]) for (const f of [311, 392]) t.add(t.tone(() => f, horn), (x) => (x < at || x > at + 0.42 ? 0 : 0.34 * Math.min(1, (x - at) / 0.03) * Math.min(1, (at + 0.42 - x) / 0.06)));
    return once(t, 0.75, 0.2);
  },
  /** Schreibmaschine: eine Zeile Anschläge, ungleich wie von Hand */
  type: () => {
    const t = new Track(RATE, 0.62, 97);
    const body = t.filter(t.noise(), 'band', 2300, 0.9);
    const thud = t.filter(t.noise(), 'low', 420, 0.8);
    for (let at = 0.01, i = 0; at < 0.46; at += 0.034 + 0.026 * t.rnd(), i++) {
      const a = 0.55 + 0.45 * t.rnd();
      t.add(body, (x) => a * hit(0.006, 0.0006, at)(x)).add(thud, (x) => 0.9 * a * hit(0.012, 0.001, at)(x));
      t.ring(at, [[1750 + 500 * t.rnd(), 0.22, 0.008], [3900, 0.1, 0.004]], a);
    }
    return once(t, 0.7, 0.05);
  },
  /** Zeilenende: kleine Glocke, der Wagen fährt zurück */
  bell: () => {
    const t = new Track(RATE, 0.9, 101);
    t.ring(0, [[2637, 0.6, 0.2], [5290, 0.2, 0.08], [7900, 0.08, 0.04]], 0.6);
    t.add(t.filter(t.noise(), 'band', 1300, 1.6), (x) => (x < 0.12 || x > 0.36 ? 0 : 0.5 * Math.sin(((x - 0.12) / 0.24) * Math.PI) * (0.6 + 0.4 * Math.sin(x * 420))));
    t.ring(0.36, [[640, 0.5, 0.02], [1480, 0.3, 0.012]], 0.7);
    return once(t, 0.6, 0.2);
  },
  /** Fettstift auf Kunststoff: zwei, drei kurze Striche */
  pencil: () => {
    const t = new Track(RATE, 0.42, 103);
    const n = t.filter(t.noise(), 'band', 3100, 1.8);
    for (const [at, len] of [[0.01, 0.09], [0.14, 0.07], [0.25, 0.12]] as const) t.add(n, (x) => (x < at || x > at + len ? 0 : 0.6 * Math.sin(((x - at) / len) * Math.PI)));
    return once(t, 0.5, 0.05);
  },
  /** Schiff versenkt: tiefer, warmer Akkord */
  win: () => {
    const t = new Track(RATE, 3.4, 73);
    const brass = (p: number) => Math.sin(p) + 0.5 * Math.sin(2 * p) + 0.34 * Math.sin(3 * p) + 0.22 * Math.sin(4 * p) + 0.14 * Math.sin(5 * p);
    const note = (f: number, at: number, len: number, a: number) => {
      for (const off of [0.9975, 1.0025]) t.add(t.tone(() => f * off, brass), (x) => (x < at ? 0 : a * Math.min(1, (x - at) / 0.05) * Math.exp(-Math.max(0, x - at - 0.1) / len)));
    };
    note(73.42, 0, 0.16, 0.5); note(110, 0, 0.16, 0.4);
    note(73.42, 0.24, 0.9, 0.55); note(110, 0.24, 0.9, 0.4); note(146.83, 0.24, 0.9, 0.42); note(185, 0.24, 0.85, 0.3); note(220, 0.24, 0.8, 0.24);
    const soft = t.filter(t.data, 'low', (x) => 500 + 1900 * hit(0.5, 0.05, 0.24)(x) + 900 * hit(0.1, 0.02)(x), 0.7);
    t.data.set(soft);
    return once(t.drive(0.8), 0.8, 0.8);
  },

  // --- Schleifen
  jet: () => {
    const t = new Track(RATE, 4.6, 83);
    const n = t.noise();
    t.add(t.filter(n, 'low', 620, 0.6), 1.5).add(t.filter(n, 'band', 260, 1.4), 1.1).add(t.filter(n, 'band', 2700, 0.6), 0.16);
    // Turbine: leise, leicht schwebend
    for (const [f, a] of [[1684, 0.035], [1691, 0.03], [2526, 0.018], [3371, 0.012]] as const) t.add(t.tone(() => f), a);
    return endless(t, 0.6, 0.9);
  },
  engine: () => {
    const t = new Track(RATE, 3.9, 89);
    const n = t.noise();
    const flutter = t.filter(t.noise(), 'low', 34, 0.8);
    const body = t.filter(n, 'low', 1300, 0.7);
    const boom = t.filter(n, 'band', 84, 1.8);
    t.add(body.map((v, i) => v * (1 + 2.6 * flutter[i]!)), 1).add(boom, 2.6).add(t.filter(n, 'band', 3600, 0.6), 0.12);
    crackle(t, () => 42, 1500, 1.4);
    return endless(t.drive(1.2), 0.5, 0.9);
  },
  wind: () => {
    const t = new Track(RATE, 6.6, 97);
    const n = t.noise();
    const sway = (a: number, b: number) => (x: number) => a + b * Math.sin((6.2832 * x) / 3) + b * 0.6 * Math.sin((6.2832 * x) / 2 + 1);
    t.add(t.filter(n, 'band', sway(720, 170), 1.1), 1).add(t.filter(n, 'band', sway(1650, 260), 2.2), 0.36).add(t.filter(n, 'low', 240), 0.6);
    return endless(t, 0.6, 0.9);
  },
  sea: () => {
    const t = new Track(RATE, 10.8, 101);
    const n = t.noise();
    const swell = (x: number) => 0.55 + 0.3 * Math.sin((6.2832 * x) / 5) + 0.15 * Math.sin((6.2832 * x) / 2.5 + 2);
    t.add(t.filter(n, 'low', 480), (x) => 1.1 * swell(x)).add(t.filter(n, 'band', 1500, 0.5), (x) => 0.3 * swell(x + 0.7) ** 2).add(t.filter(n, 'low', 95), 0.9);
    return endless(t, 0.8, 0.9);
  },
  music: () => ({ rate: MUSIC_RATE, data: score('calm'), loop: true }),
  tension: () => ({ rate: MUSIC_RATE, data: score('tense'), loop: true })
} satisfies Record<string, () => Clip>;
export type ClipName = keyof typeof RECIPES;

const MUSIC_RATE = 24000;
/** Acht Takte zu vier Schlägen; beide Fassungen sind gleich lang und lassen sich überblenden. */
const BEAT = 60 / 66;
const LENGTH = Math.round(MUSIC_RATE * BEAT * 32);

/** Leise, dunkle Musik in d-Moll. Alles läuft im Kreis: Was hinten übersteht, klingt vorne weiter, darum ohne Naht. */
function score(mood: 'calm' | 'tense'): Samples {
  const out = new Float32Array(LENGTH);
  const rnd = new Track(MUSIC_RATE, 0.01, 5).rnd;
  const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
  const put = (at: number, seconds: number, wave: (t: number, i: number) => number) => {
    const from = Math.round(at * BEAT * MUSIC_RATE);
    const n = Math.round(seconds * MUSIC_RATE);
    for (let i = 0; i < n; i++) {
      const k = (from + i) % LENGTH;
      out[k] = out[k]! + wave(i / MUSIC_RATE, i);
    }
  };
  const pad = (at: number, beats: number, note: number, level: number) => {
    const f = hz(note);
    const len = beats * BEAT;
    const tail = 2.4;
    for (const [off, turn] of [[0.9982, 0.3], [1.0019, 2.1]] as const) {
      const w = 6.283185 * f * off;
      put(at, len + tail, (t) => {
        const env = Math.min(1, t / 1.9) * (t > len ? Math.max(0, 1 - (t - len) / tail) ** 1.5 : 1);
        // Obertöne öffnen und schliessen sich langsam
        const open = 0.5 + 0.5 * Math.sin((t / len) * Math.PI);
        const p = w * t + turn;
        return level * env * (Math.sin(p) + 0.42 * Math.sin(2 * p) * open + 0.24 * Math.sin(3 * p) * open * open + 0.1 * Math.sin(5 * p) * open ** 3);
      });
    }
  };
  // d-Moll, B-Dur, g-Moll, A mit Vorhalt
  const chords = [[38, 50, 57, 62, 65], [34, 50, 58, 62, 65], [31, 50, 55, 58, 62], [33, 52, 57, 62, 64]] as const;
  chords.forEach((c, i) => c.forEach((note, k) => pad(i * 8, 8, note, k === 0 ? 0.1 : mood === 'calm' ? 0.07 : 0.045)));
  if (mood === 'calm') {
    // vereinzelte, weiche Töne wie auf Metall
    const bell = (at: number, note: number, level: number) => [0, 1.5, 3].forEach((echo, n) => {
      const f = hz(note);
      put(at + echo, 3.4, (t) => level * 0.42 ** n * Math.min(1, t / 0.006) * (Math.sin(6.283185 * f * t) * Math.exp(-t / 0.85) + 0.3 * Math.sin(6.283185 * f * 2.756 * t) * Math.exp(-t / 0.25)));
    });
    for (const [at, note] of [[1, 74], [3.5, 69], [6, 77], [10, 74], [13.5, 70], [17, 67], [19.5, 74], [22, 70], [25, 76], [27.5, 69], [30, 73]] as const) bell(at, note, 0.075);
  } else {
    chords.forEach((c, i) => {
      for (let b = 0; b < 16; b++) {
        // pochender Bass in Achteln
        const f = hz(c[0]);
        const on = b % 8 === 0 ? 1 : b % 2 === 0 ? 0.72 : 0.42;
        put(i * 8 + b / 2, 0.42, (t) => 0.2 * on * Math.min(1, t / 0.008) * Math.exp(-t / 0.13) * (Math.sin(6.283185 * f * t) + 0.55 * Math.sin(12.56637 * f * t) + 0.3 * Math.sin(18.84956 * f * t) * Math.exp(-t / 0.05)));
      }
      for (const [b, a] of [[0, 1], [3, 0.55], [4, 0.85], [7.5, 0.5]] as const) {
        // tiefe Trommel
        put(i * 8 + b, 1.1, (t) => 0.34 * a * Math.min(1, t / 0.004) * Math.exp(-t / 0.24) * Math.sin(6.283185 * (46 * t + 1.9 * (1 - Math.exp(-t / 0.045)))));
        let low = 0;
        put(i * 8 + b, 0.3, (t) => { low += 0.16 * (rnd() * 2 - 1 - low); return 0.2 * a * low * Math.exp(-t / 0.05); });
      }
    });
  }
  // sanfter Hall: zwei Kreisläufe mit Rückkopplung, zwei Runden, damit auch er ohne Naht läuft
  const wet = new Float32Array(LENGTH);
  for (const [delay, back] of [[0.193, 0.52], [0.287, 0.46]] as const) {
    const d = Math.round(delay * MUSIC_RATE);
    const line = new Float32Array(LENGTH);
    let soft = 0;
    for (let i = 0; i < LENGTH * 2; i++) {
      const k = i % LENGTH;
      const past = line[(k - d + LENGTH) % LENGTH]!;
      soft += 0.35 * (past - soft);
      line[k] = out[k]! + soft * back;
    }
    for (let k = 0; k < LENGTH; k++) wet[k] = wet[k]! + (line[k]! - out[k]!) * 0.5;
  }
  let top = 1e-9;
  for (let k = 0; k < LENGTH; k++) {
    out[k] = Math.tanh((out[k]! + wet[k]! * 0.8) * 1.1);
    top = Math.max(top, Math.abs(out[k]!));
  }
  return out.map((v) => (v * 0.85) / top);
}
