/** Startplätze: Ort, Startrichtung und was der Turm trägt. Erfundene Anlagen, echte Erdkugel. */
import { SPIN } from './ascent.ts';

export type SiteId = 'cape' | 'west' | 'sea';
/** heading = Startrichtung in rad ab Norden über Osten */
export interface Course { heading: number }
export interface Site extends Course {
  id: SiteId;
  name: string;
  note: string;
  lat: number;
  lon: number;
  price: number;
  /** schwerere Raketen trägt der Startplatz nicht, in kg */
  most: number;
  /** Testflug: Richtung und Flugweite als Winkel, dazu der Name des Zielgebiets im Meer */
  test: Course & { range: number; name: string };
  /** Hier wartet das Bergungsschiff: Winkel im Raum ab dem Startplatz, und wie das Meer dort heisst */
  home: number;
  waters: string;
}
const D = Math.PI / 180;
export const SITES: readonly Site[] = [
  { id: 'cape', name: 'Cape Marlin', note: 'East over the ocean', lat: 28.5 * D, lon: -80.5 * D, heading: 90 * D, price: 0, most: 700_000, test: { heading: 112 * D, range: 58 * D, name: 'Area Kilo' }, home: 188 * D, waters: 'Indian Ocean' },
  { id: 'west', name: 'Point Ardent', note: 'South over the pole', lat: 34.6 * D, lon: -120.6 * D, heading: 180 * D, price: 3000, most: 500_000, test: { heading: 262 * D, range: 66 * D, name: 'Area Tango' }, home: 162 * D, waters: 'Southern Ocean' },
  { id: 'sea', name: 'Equator Platform', note: 'Heavy rockets, high orbits', lat: 0, lon: -154 * D, heading: 90 * D, price: 7000, most: 3_000_000, test: { heading: 108 * D, range: 56 * D, name: 'Area Sierra' }, home: 12 * D, waters: 'Mid-Pacific' }
];
export const siteById = (id: SiteId): Site => SITES.find((s) => s.id === id)!;
export const isSite = (id: unknown): id is SiteId => SITES.some((s) => s.id === id);

/** Drehtempo der Erde in Flugrichtung, m/s am Boden; nach Westen negativ */
export const spinOf = (s: Site, c: Course = s): number => SPIN * Math.cos(s.lat) * Math.sin(c.heading);

type V3 = readonly [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Umdrehung der Erde in rad/s */
export const EARTH_TURN = 7.2921e-5;
/** Örtliche Richtungen nach dem Bahnwinkel along (im Raum gemessen) und t Sekunden, erdfest: oben, voraus, rechts vom Kurs */
export function frameOf(s: Site, c: Course, along: number, t: number): { up: V3; ahead: V3; right: V3 } {
  const lon = s.lon - EARTH_TURN * t;
  const [cl, sl, cb, sb] = [Math.cos(lon), Math.sin(lon), Math.cos(s.lat), Math.sin(s.lat)];
  const [e, n] = [Math.sin(c.heading), Math.cos(c.heading)];
  const [ca, sa] = [Math.cos(along), Math.sin(along)];
  const u: V3 = [cb * cl, cb * sl, sb];
  const f: V3 = [-sl * e - sb * cl * n, cl * e - sb * sl * n, cb * n];
  const up = u.map((v, i) => v * ca + f[i]! * sa) as unknown as V3;
  const ahead = f.map((v, i) => v * ca - u[i]! * sa) as unknown as V3;
  return { up, ahead, right: cross(ahead, up) };
}
/** Länge und Breite in Grad unter der Rakete */
export function groundOf(s: Site, c: Course, along: number, t: number): [number, number] {
  const { up } = frameOf(s, c, along, t);
  return [Math.atan2(up[1], up[0]) / D, Math.asin(Math.max(-1, Math.min(1, up[2]))) / D];
}
