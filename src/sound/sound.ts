/**
 * Mischpult: spielt die berechneten Klänge ab. Browser lassen Ton erst nach dem ersten Tippen zu,
 * darum entsteht alles erst dann; vorher und bei «aus» kostet es nichts.
 */
import type { Noise } from '../game/battle.ts';
import type { Creak, Cue } from '../core/aboard.ts';
import { LOOPS, distant, levels, type LoopName, type Scene, type Voice } from './mix.ts';
import type { ClipName } from './recipes.ts';

export type Tap = 'click' | 'mount' | 'coins' | 'win' | 'ping' | 'radio' | 'alarm' | 'type' | 'bell' | 'pencil' | 'stamp' | 'quarters' | 'hatch' | 'sonar' | 'gun' | 'breaker' | 'beeps';
export interface Sound {
  /** ein oder aus */
  on: boolean;
  /** Lautstärke 0…1 */
  volume: number;
  /** Spiel angehalten: alles still, geht danach an der gleichen Stelle weiter */
  held: boolean;
  /** jeden Frame */
  update(scene: Scene): void;
  /** pan -1 links … 1 rechts, distance in m, power = Grösse oder Schaden */
  noise(kind: Noise, distance: number, pan: number, power: number): void;
  tap(kind: Tap): void;
  /** Geräusch an Bord: Sitz, Rumpf, Schritte */
  aboard(cue: Cue): void;
  /** Einsatz vorbei: noch laufende Gefechtsklänge schnell ausblenden */
  hush(): void;
  /** für Prüfungen */
  state(): { context: AudioContextState | 'none'; ready: number; voices: number; peak: number; loops: Partial<Record<LoopName, number>> };
}

const VOICES: Record<Noise, (power: number) => Voice> = {
  release: () => ({ clip: 'release', gain: 0.55, pitch: 1, near: 30, gap: 0.2 }),
  ignite: () => ({ clip: 'ignite', gain: 0.6, pitch: 1, near: 30, gap: 0.2 }),
  // grosse Sprengköpfe klingen tiefer
  blast: (p) => ({ clip: 'blast', gain: Math.min(1.15, 0.8 + p / 40), pitch: Math.max(0.72, 1.18 - p / 38), near: 120, gap: 0.09 }),
  splash: (p) => ({ clip: 'splash', gain: 0.75, pitch: Math.max(0.8, 1.15 - p / 50), near: 90, gap: 0.1 }),
  sink: (p) => ({ clip: 'sink', gain: 0.62, pitch: Math.max(0.75, 1.3 - p / 260), near: 160, gap: 1 }),
  gun: () => ({ clip: 'gun', gain: 0.9, pitch: 1, near: 220, gap: 0.12 }),
  pointGun: () => ({ clip: 'pointGun', gain: 0.4, pitch: 1, near: 220, gap: 0.07 }),
  burst: () => ({ clip: 'burst', gain: 0.95, pitch: 1, near: 38, gap: 0.09 }),
  pointBurst: () => ({ clip: 'pointBurst', gain: 0.4, pitch: 1, near: 30, gap: 0.06 }),
  hurt: (p) => ({ clip: 'hurt', gain: Math.min(0.9, 0.5 + p / 60), pitch: 1, near: 1e4, gap: 0.08 }),
  lure: () => ({ clip: 'pointGun', gain: 0.5, pitch: 0.62, near: 60, gap: 0.05 }),
  // Warnhupe am Startgerät
  horn: () => ({ clip: 'alarm', gain: 0.34, pitch: 0.7, near: 60, gap: 0.5 }),
  // Abfangrakete unterwegs: Warnton im Kopfhörer
  inbound: () => ({ clip: 'alarm', gain: 0.2, pitch: 1.35, near: 1e4, gap: 0.8 }),
  // Bremsklappen fahren aus
  flaps: () => ({ clip: 'release', gain: 0.42, pitch: 1.5, near: 40, gap: 0.15 }),
  // Suchkopf hat das Ziel: hoher Ton im Kopfhörer
  lock: () => ({ clip: 'ping', gain: 0.14, pitch: 1.7, near: 1e4, gap: 0.6 })
};
const TAPS: Record<Tap, { gain: number; pitch: number }> = {
  click: { gain: 0.16, pitch: 1 }, mount: { gain: 0.4, pitch: 1 }, coins: { gain: 0.3, pitch: 1 }, win: { gain: 0.42, pitch: 1 },
  ping: { gain: 0.2, pitch: 1 }, radio: { gain: 0.2, pitch: 1 }, alarm: { gain: 0.34, pitch: 1 },
  type: { gain: 0.13, pitch: 1 }, bell: { gain: 0.07, pitch: 1 }, pencil: { gain: 0.035, pitch: 1 }, stamp: { gain: 0.5, pitch: 1 },
  quarters: { gain: 0.3, pitch: 1 }, hatch: { gain: 0.42, pitch: 1 }, sonar: { gain: 0.3, pitch: 1 }, gun: { gain: 0.32, pitch: 0.5 },
  breaker: { gain: 0.36, pitch: 1 }, beeps: { gain: 0.15, pitch: 1 }
};
/** deutlich über dem Raumton, aber leiser als der Funk */
const ABOARD: Record<Creak, number> = { seat: 0.2, swivel: 0.12, hull: 0.2, steps: 0.2, rattle: 0.09, voices: 0.08, strike: 0.07 };
const MAX_VOICES = 20;

/** das Ohr hört im Quadrat: so ist die Mitte des Reglers auch etwa halb so laut */
const loudness = (volume: number) => 0.9 * volume * volume;

export function createSound(on: boolean, volume = 1): Sound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let meter: AnalyserNode | null = null;
  /** Spur der Gefechtsklänge; wird beim Ausblenden durch eine neue ersetzt */
  let field: GainNode | null = null;
  let playing: AudioBufferSourceNode[] = [];
  const clips = new Map<ClipName, AudioBuffer>();
  const loops = new Map<LoopName, { source: AudioBufferSourceNode; gain: GainNode }>();
  const last = new Map<ClipName, number>();
  let voices = 0;
  let held = false;
  let active = on;

  const build = () => {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    // iPhone: neben Musik anderer Apps laufen und den Stumm-Schalter achten
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = loudness(volume);
    const limit = ctx.createDynamicsCompressor();
    Object.assign(limit.threshold, { value: -7 });
    Object.assign(limit.knee, { value: 6 });
    Object.assign(limit.ratio, { value: 12 });
    Object.assign(limit.attack, { value: 0.004 });
    Object.assign(limit.release, { value: 0.22 });
    meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    master.connect(limit).connect(meter).connect(ctx.destination);
    field = ctx.createGain();
    field.connect(master);
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ name: ClipName; rate: number; data: Float32Array<ArrayBuffer>; loop: boolean }>) => {
      const { name, rate, data, loop } = e.data;
      const buffer = ctx!.createBuffer(1, data.length, rate);
      buffer.copyToChannel(data, 0);
      clips.set(name, buffer);
      if (loop) startLoop(name as LoopName, buffer);
      if (name === 'tension') worker.terminate();
    };
    ctx.onstatechange = wake;
  };
  const startLoop = (name: LoopName, buffer: AudioBuffer) => {
    const source = ctx!.createBufferSource();
    const gain = ctx!.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(master!);
    // beide Musikfassungen laufen im gleichen Takt
    source.start(0, name === 'music' || name === 'tension' ? ctx!.currentTime % buffer.duration : 0);
    loops.set(name, { source, gain });
  };

  const audible = () => active && !held && !document.hidden;
  /** Zustand angleichen; nach einem Anruf steht iOS auf «interrupted», dann hilft das nächste Tippen */
  const wake = () => {
    if (!ctx) return;
    if (audible()) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    } else if (ctx.state === 'running') void ctx.suspend().catch(() => {});
  };
  // Nur echte Gesten zählen; pointerdown gilt auf iOS nicht
  const gesture = () => {
    if (!active) return;
    if (!ctx) build();
    wake();
  };
  for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(type, gesture, true);
  document.addEventListener('visibilitychange', wake);

  const play = (to: AudioNode | null, clip: ClipName, level: number, pitch: number, pan = 0, cut = 0): AudioBufferSourceNode | undefined => {
    const buffer = clips.get(clip);
    if (!ctx || !to || !buffer || ctx.state !== 'running' || voices >= MAX_VOICES || level < 0.004) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    const gain = ctx.createGain();
    gain.gain.value = level;
    const parts: AudioNode[] = [source, gain];
    let node: AudioNode = source.connect(gain);
    if (cut && cut < 14000) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cut;
      node = node.connect(filter);
      parts.push(filter);
    }
    if (pan && ctx.createStereoPanner) {
      const side = ctx.createStereoPanner();
      side.pan.value = Math.max(-1, Math.min(1, pan));
      node = node.connect(side);
      parts.push(side);
    }
    node.connect(to);
    voices++;
    source.onended = () => {
      voices--;
      playing = playing.filter((s) => s !== source);
      for (const part of parts) part.disconnect();
    };
    source.start();
    return source;
  };

  const sound: Sound = {
    get on() { return active; },
    set on(value) {
      active = value;
      gesture();
      wake();
    },
    get volume() { return volume; },
    set volume(value) {
      volume = value;
      if (ctx) master?.gain.setTargetAtTime(loudness(value), ctx.currentTime, 0.02);
    },
    get held() { return held; },
    set held(value) {
      held = value;
      wake();
    },
    update(scene) {
      if (!ctx || ctx.state !== 'running') return;
      const want = levels(scene);
      for (const name of LOOPS) {
        const loop = loops.get(name);
        if (!loop) continue;
        const slow = name === 'music' || name === 'tension' ? 0.7 : name === 'sea' || name === 'room' ? 0.5 : name === 'hum' || name === 'screw' || name === 'diesel' || name === 'whale' ? 0.25 : 0.09;
        loop.gain.gain.setTargetAtTime(want[name].gain, ctx.currentTime, slow);
        loop.source.playbackRate.setTargetAtTime(want[name].pitch, ctx.currentTime, 0.15);
      }
    },
    noise(kind, distance, pan, power) {
      if (!ctx) return;
      const voice = VOICES[kind](power);
      const now = ctx.currentTime;
      if (now - (last.get(voice.clip) ?? -9) < voice.gap) return;
      last.set(voice.clip, now);
      const { gain, cut } = distant(voice.near, distance);
      // kein Knall gleich dem anderen
      const source = play(field, voice.clip, voice.gain * gain * (0.88 + 0.24 * Math.random()), voice.pitch * (0.94 + 0.12 * Math.random()), pan * 0.7, cut);
      if (source) playing.push(source);
    },
    tap(kind) {
      play(master, kind, TAPS[kind].gain, TAPS[kind].pitch);
    },
    aboard({ clip, gain, pitch, pan }) {
      const source = play(field, clip, ABOARD[clip] * gain, pitch, pan);
      if (source) playing.push(source);
    },
    hush() {
      if (!ctx || !master || !field || !playing.length) return;
      const old = field;
      const now = ctx.currentTime;
      old.gain.setTargetAtTime(0, now, 0.07);
      for (const source of playing) source.stop(now + 0.4);
      playing.at(-1)!.addEventListener('ended', () => old.disconnect());
      playing = [];
      field = ctx.createGain();
      field.connect(master);
    },
    state() {
      let peak = 0;
      if (meter) {
        const wave = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(wave);
        for (const v of wave) peak = Math.max(peak, Math.abs(v));
      }
      return {
        context: ctx?.state ?? 'none', ready: clips.size, voices, peak,
        loops: Object.fromEntries([...loops].map(([name, l]) => [name, Number(l.gain.gain.value.toFixed(3))]))
      };
    }
  };
  return sound;
}
