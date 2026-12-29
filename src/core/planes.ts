/** Flugzeuge auf dem Radar. Alles erfundene Spielwerte. */
import { PROXIMITY, type Stats } from './parts.ts';

export type PlaneId = 'attack' | 'bomber' | 'fighter' | 'airliner' | 'prop';
export interface PlaneDef {
  id: PlaneId;
  name: string;
  /** Tempo auf dem Plot, in der gleichen Einheit wie Schiffe; angezeigt werden kts */
  speed: number;
  kts: number;
  /** Flughöhe in Fuss */
  alt: readonly [number, number];
  hp: number;
  reward: number;
  length: number;
  echo: 'small' | 'medium' | 'large';
  /** so viel leichter oder schwerer trifft man es */
  size: number;
  /** ab hier wirft es Bomben, 0 = nie */
  at: number;
}
export const PLANES: Record<PlaneId, PlaneDef> = {
  attack: { id: 'attack', name: 'Attack Jet', speed: 25, kts: 480, alt: [5000, 9000], hp: 40, reward: 280, length: 13, echo: 'small', size: 0, at: 480 },
  bomber: { id: 'bomber', name: 'Bomber', speed: 15, kts: 330, alt: [17000, 23000], hp: 60, reward: 650, length: 36, echo: 'large', size: 0.1, at: 0 },
  fighter: { id: 'fighter', name: 'Fighter', speed: 25, kts: 460, alt: [10000, 16000], hp: 40, reward: 0, length: 17, echo: 'small', size: 0, at: 0 },
  airliner: { id: 'airliner', name: 'Airliner', speed: 18, kts: 450, alt: [29000, 35000], hp: 60, reward: 0, length: 46, echo: 'large', size: 0.15, at: 0 },
  prop: { id: 'prop', name: 'Light Plane', speed: 9, kts: 110, alt: [1500, 3500], hp: 20, reward: 0, length: 8, echo: 'small', size: -0.05, at: 0 }
};
export const isPlane = (id: string): id is PlaneId => id in PLANES;
/** Tiefflug: So tief sieht das Radar erst spät */
export const DECK = 500;
/** Höhe, wie man sie ansagt: Tausender heissen Angels */
export const angels = (alt: number): string => (alt < 1000 ? `${Math.round(alt / 50) * 50} FT` : `ANGELS ${Math.round(alt / 1000)}`);

/** Abwehrrakete: eine eigene aus der Mappe oder die der Navy */
export interface Interceptor { name: string; stats: Pick<Stats, 'speed' | 'agility' | 'wobble'> & { seek?: number; fuze?: number }; /** m */ reach: number }
export const NAVY_ISSUE: Interceptor = { name: 'Navy issue', stats: { speed: 190, agility: 32, wobble: 0 }, reach: 3000 };
/** Gegen Flugzeuge zählt Wendigkeit, dann Tempo; Sprengstoff ist egal */
export const airChance = (x: Interceptor['stats'], plane: PlaneId, aim = 0): number =>
  Math.min(0.95, Math.max(0.1, 0.06 + (x.fuze === PROXIMITY ? 0.08 : 0) + x.agility / 95 + x.speed / 900 - x.wobble * 0.3 + (x.seek ?? 0) * 0.12 + PLANES[plane].size + aim));
