/** Torpedo aus der Raketenspitze: Fällt sie vor dem Schiff ins Wasser, läuft er allein weiter. Alles erfundene Spielwerte. */
export const SWIM = {
  /** m/s im Wasser, Laufweite in m, Drehung in rad/s, Blickfeld des Horchkopfs in rad */
  speed: 46, reach: 320, turn: 0.5, cone: 1.1,
  /** Tiefe des Treffers: unter dem Gürtel, noch auf Höhe der Maschine */
  depth: -0.8,
  /** ein Volltreffer aus der Luft zündet kaum */
  dry: 0.4,
  /** Anteil des Schadens, der als Wassereinbruch dazukommt, höchstens so viel vom ganzen Schiff */
  flood: 0.8, most: 0.3
} as const;
/** yaw wie im Flug: 0 = nach -z, positiv nach links */
export interface Swim { x: number; z: number; yaw: number; left: number }
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** steer = Handsteuerung quer -1…1 (rechts positiv); sie schlägt den Horchkopf */
export function stepSwim(w: Swim, ship: { x: number; z: number; vx: number; vz: number }, steer: number, dt: number): void {
  const t = Math.hypot(ship.x - w.x, ship.z - w.z) / SWIM.speed;
  const off = wrap(Math.atan2(-(ship.x + ship.vx * t - w.x), -(ship.z + ship.vz * t - w.z)) - w.yaw);
  const homing = Math.abs(off) < SWIM.cone ? Math.max(-1, Math.min(1, off * 5)) : 0;
  const hand = Math.max(-1, Math.min(1, steer));
  w.yaw += (Math.abs(hand) > 0.25 ? -hand : homing) * SWIM.turn * dt;
  const way = Math.min(w.left, SWIM.speed * dt);
  w.x -= Math.sin(w.yaw) * way;
  w.z -= Math.cos(w.yaw) * way;
  w.left -= way;
}
