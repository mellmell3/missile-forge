/**
 * Angriffsplan: wie das Flugzeug anfliegt und wie viele Raketen es auf einmal abwirft. Reine Rechnung.
 * Tief: dicht heran und unter Feuer, wer gerade fliegt, wird getroffen; je näher der Abwurf, desto mehr zahlt es. Weit: hoch und ausser Reichweite, braucht dafür Reichweite.
 */
import { GUNS } from './flak.ts';
import { LAUNCH_ALTITUDE } from './flight.ts';
import type { JetDef } from './jets.ts';
import type { ShipDef, TargetId } from './ships.ts';

export type RunId = 'low' | 'level' | 'far';
export const RUN_IDS: readonly RunId[] = ['low', 'level', 'far'];
/** brief = steht auf dem Knopf, level = Höhe auf dem kleinen Bild, 0…1 */
export const RUNS: Record<RunId, { name: string; note: string; brief: string; level: number }> = {
  low: { name: 'Low', note: 'Fly in under fire and drop close. The closer, the better it pays', brief: 'Under fire, pays more', level: 0.12 },
  level: { name: 'Normal', note: 'Drop at medium height and range', brief: 'Medium height', level: 0.5 },
  far: { name: 'Far', note: 'High and out of reach. Needs range, pays a long shot bonus', brief: 'High, needs range', level: 0.92 }
};
export const LOW = {
  /** Flughöhe über dem Ziel, spätester Abwurf in m, Sekunden im Anflug */
  height: 60, near: 470, time: 9.5,
  /** ab hier zählt es als nah */
  from: 1400,
  /** Drehgeschwindigkeit in rad/s und grösste Abweichung vom Kurs auf das Ziel in rad */
  turn: 0.75, aside: 0.5
};
export const FAR = { stretch: 1.35, height: 480 };
/** Zulage je Treffer, Anteil an der Belohnung, für höchstens so viele Treffer; Verlust des Flugzeugs */
export const PAY = { close: 0.1, far: 0.05, most: 3, lost: 0.1 };

/** Tief lohnt sich nur, wo jemand schiesst */
export const runsFor = (id: TargetId): RunId[] => RUN_IDS.filter((r) => r !== 'low' || !!GUNS[id]);
export const runFor = (id: TargetId, wanted: RunId): RunId => (runsFor(id).includes(wanted) ? wanted : 'level');

/** Ort des Abwurfs: Abstand zum Ziel, Höhe über dem Wasser; ground = Höhe des Ziels */
export function dropOf(run: RunId, ship: Pick<ShipDef, 'distance'>, ground = 0): { distance: number; altitude: number } {
  if (run === 'low') return { distance: LOW.near, altitude: ground + LOW.height };
  if (run === 'far') return { distance: Math.round((ship.distance * FAR.stretch) / 50) * 50, altitude: FAR.height };
  return { distance: ship.distance, altitude: LAUNCH_ALTITUDE };
}
/** Hier beginnt der tiefe Anflug */
export const runIn = (speed: number): number => LOW.near + LOW.time * speed;
/** Wie nah der Abwurf war, 0…1 */
export const closeness = (gap: number): number => Math.min(1, Math.max(0, (LOW.from - gap) / (LOW.from - LOW.near)));

/** Seitlicher Schlenker im Anflug: neuer Winkel neben dem Kurs auf das Ziel; steer -1…1 (rechts positiv), ohne Lenken geht es zurück */
export function weave(off: number, steer: number, dt: number): number {
  const next = steer ? off - steer * LOW.turn * dt : off - Math.sign(off) * Math.min(Math.abs(off), LOW.turn * 0.55 * dt);
  return Math.min(LOW.aside, Math.max(-LOW.aside, next));
}

// ───────────── Salve ─────────────
export type Salvo = 1 | 2 | 4;
export const SALVOS: readonly Salvo[] = [1, 2, 4];
/** So viele Sekunden fliegt jede Rakete hinter der vorigen */
export const TRAIL = 1.6;
/** Raketen, die mit einem Knopfdruck fallen: Aufhängungen des Flugzeugs und was noch da ist */
export const salvoFor = (wanted: number, jet: Pick<JetDef, 'rails'>, left: number): number => Math.max(1, Math.min(wanted, jet.rails, left));
