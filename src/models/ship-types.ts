import type { Hull } from './ship-hull.ts';
import type { Builder } from './ship-build.ts';
import type { Lamp, ShipLook } from './ship-material.ts';

/** Drehbares Geschütz; Turm und Rohr sind in Ruhelage im Schiffsraum gebaut. */
export interface Turret {
  mount: Builder;
  tube: Builder;
  /** Drehpunkt des Turms auf Höhe der Rohrachse */
  x: number; y: number; z: number;
  rest: number;
  /** Rohr: Erhöhung im Modell, Abstand der Kippachse vom Drehpunkt, Länge ab dort */
  tilt: number; lead: number; length: number;
}

/** Was ein Schiffsentwurf liefert */
export interface ShipModel {
  build: Builder;
  hull: Hull;
  look: ShipLook;
  lamps: Lamp[];
  /** drehendes Radar: eigener Baukasten und Ort */
  spin?: { build: Builder; x: number; y: number; z: number; speed: number };
  /** Geschütze, gleiche Reihenfolge wie GUNS in core/flak.ts */
  guns?: Turret[];
  /** Decksabstand im Innern an der Bruchstelle */
  floor: number;
  /** Farbe der abgerissenen Bleche */
  skin: number;
  /** Trimm bei Fahrt (rad), Drehpunkt x, Auftrieb beim Gleiten (m) */
  trim?: { angle: number; pivot: number; lift: number };
  /** Massstab der weichen Schatten */
  shade: number;
}

/** Lichterfarben: Backbord, Steuerbord, weiss, Deck */
export const RED = 0xff2414;
export const GREEN = 0x18ff6a;
export const WHITE = 0xfff0d2;
export const WARM = 0xffb468;
