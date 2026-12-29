/**
 * An Bord: Das Schiff rollt langsam, und ab und zu hört man den Raum.
 * Reine Rechnung; Bild und Ton holen sich hier, was gerade los ist.
 */
export type Creak = 'seat' | 'swivel' | 'hull' | 'steps' | 'rattle' | 'voices' | 'strike';
export interface Cue { clip: Creak; gain: number; pitch: number; pan: number }
export interface Aboard {
  /** Krängung in Grad, positiv = nach Steuerbord */
  readonly roll: number;
  /** höchstens ein Geräusch je Schritt */
  step(dt: number): Cue | null;
  /** jemand setzt sich hin: Der Sitz knarrt gleich */
  sit(): void;
  /** Funk oder Alarm: so lange schweigt der Raum */
  hush(seconds: number): void;
  /** Seegang: 1 = Dünung, 2.4 = Sturm; das Schiff rollt so viel mehr und knarrt öfter */
  sea: number;
}

/** kürzeste und längste Pause in s; der Sitz kommt am häufigsten */
const PAUSE: Record<'seat' | 'hull' | 'steps' | 'rattle' | 'voices', readonly [number, number]> = {
  seat: [13, 30], hull: [22, 46], voices: [26, 60], rattle: [30, 64], steps: [36, 80]
};
type Kind = keyof typeof PAUSE;
/** Sitz, Rumpf und lose Sachen melden sich, wenn das Schiff am weitesten liegt */
const LEANS: ReadonlySet<Kind> = new Set(['seat', 'hull', 'rattle']);
/** Abstand zweier Geräusche in s */
const GAP = 2.2;

export function createAboard(random: () => number = Math.random): Aboard {
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * random();
  const kinds = Object.keys(PAUSE) as Kind[];
  // am Anfang nicht alles auf einmal, aber auch nicht lange still
  const due = Object.fromEntries(kinds.map((k) => [k, 4 + between(PAUSE[k]) * 0.6])) as Record<Kind, number>;
  const start = random() * 60;
  let time = 0;
  let sea = 1;
  let heave = 1;
  let quiet = 0;
  let sat = false;
  const at = (t: number) => {
    const x = t + start;
    // Dünung mit etwa neun Sekunden, mal stärker, mal schwächer
    return (3.4 + 1.5 * Math.sin(x * 0.11)) * Math.sin(x * 0.68) + 0.9 * Math.sin(x * 1.07 + 1);
  };
  let roll = at(0);
  let speed = 0;

  return {
    get roll() { return roll; },
    get sea() { return sea; },
    set sea(value) {
      sea = value;
      // nicht erst nach einer Minute merken, dass es stürmt
      if (value > 1.2) for (const k of kinds) due[k] = Math.min(due[k], time + between(PAUSE[k]) / value);
    },
    step(dt) {
      time += dt;
      heave += (sea - heave) * Math.min(1, dt * 0.8);
      const before = speed;
      const next = at(time) * heave;
      speed = next - roll;
      roll = next;
      const leaning = before * speed <= 0 && Math.abs(roll) > 1.4;
      if (time < quiet) return null;
      let kind: Kind | undefined;
      if (sat) kind = 'seat';
      else kind = kinds.filter((k) => time >= due[k] && (leaning || !LEANS.has(k))).sort((a, b) => due[a] - due[b])[0];
      if (!kind) return null;
      quiet = time + GAP;
      due[kind] = time + between(PAUSE[kind]) / (kind === 'steps' || kind === 'voices' ? 1 : sea);
      const side = Math.sign(roll) || 1;
      const lean = Math.min(1, Math.abs(roll) / 5);
      if (kind === 'seat') {
        // mal das Leder, mal das Drehgelenk; der eigene Sitz ist in der Mitte
        const turn = !sat && random() < 0.35;
        sat = false;
        return { clip: turn ? 'swivel' : 'seat', gain: 0.75 + 0.35 * lean, pitch: 0.86 + 0.26 * random(), pan: side * 0.12 };
      }
      if (kind === 'hull') return { clip: 'hull', gain: 0.7 + 0.45 * lean, pitch: 0.8 + 0.36 * random(), pan: -side * 0.6 };
      return { clip: kind, gain: 0.75 + 0.35 * random(), pitch: 0.92 + 0.16 * random(), pan: (random() < 0.5 ? -1 : 1) * (0.45 + 0.4 * random()) };
    },
    sit() { sat = true; quiet = time + 0.45; },
    hush(seconds) { quiet = Math.max(quiet, time + seconds); }
  };
}
