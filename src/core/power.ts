/**
 * Schalttafel im CIC: Nach einem Treffer fallen Sicherungen, ohne sie steht das Radar.
 * Wer wieder einlegt, was bernstein leuchtet, hat es nach ein paar Sekunden zurück. Rot heisst Kurzschluss: Finger weg, sonst fällt alles wieder.
 * Reine Rechnung ohne Zufall; alles erfunden.
 */
export const CIRCUITS = ['RADAR', 'LIGHTS', 'HEATERS', 'LAUNDRY', 'CRANE', 'GYRO', 'PUMPS', 'FANS', 'WINCH', 'HOIST', 'GALLEY', 'SPARE'] as const;
export type Circuit = (typeof CIRCUITS)[number];
export const RADAR = 0;
export const LIGHTS = 1;
/** so lange heizt die Röhre des Radars auf, in s */
export const WARM = 5;
/** nach so vielen Sekunden hat der Elektriker es auch ohne Hilfe geschafft */
export const CREW = 45;

export interface Power {
  /** gefallene Sicherungen */
  open: boolean[];
  /** Stromkreis mit Kurzschluss */
  short: number;
  /** Zeitpunkt, ab dem das Radar wieder läuft; 0 = noch kein Strom */
  warm: number;
  since: number;
}
/** n = wievielter Treffer. Radar fällt immer, dazu drei weitere, einer davon ist kaputt */
export function trip(n: number, time: number): Power {
  const open = CIRCUITS.map(() => false);
  open[RADAR] = true;
  // 1, 5, 9 … und 3, 10, 6 …: jeder Treffer trifft andere Kreise, das Licht jedes zweite Mal
  const pick = [n % 2 ? LIGHTS : 2 + (n % 5), 7 + ((n * 2) % 5), 2 + ((n * 3 + 1) % 5)];
  for (const i of pick) open[i] = true;
  const short = 7 + ((n * 2) % 5);
  return { open, short, warm: 0, since: time };
}
/** Sicherung einlegen: 'set' = hält, 'trip' = Kurzschluss, alles wieder draussen, null = war schon drin */
export function press(p: Power, i: number, time: number): 'set' | 'trip' | null {
  if (!p.open[i]) return null;
  if (i === p.short) {
    const again = trip(0, time);
    p.open.forEach((_, k) => (p.open[k] ||= k === RADAR || k === LIGHTS || !!again.open[k] && k !== p.short));
    p.warm = 0;
    return 'trip';
  }
  p.open[i] = false;
  if (i === RADAR) p.warm = time + WARM;
  return 'set';
}
export const hasRadar = (p: Power | null, time: number): boolean => !p || (!p.open[RADAR] && time >= p.warm);
export const hasLights = (p: Power | null): boolean => !p?.open[LIGHTS];
/** alles wieder da: vom Spieler (bis auf den Kurzschluss) oder nach einer Weile vom Elektriker */
export const mended = (p: Power, time: number): boolean => time - p.since >= CREW || (hasRadar(p, time) && p.open.every((o, i) => !o || i === p.short));
