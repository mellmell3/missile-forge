/** Die Ziele, vom kleinsten zum grössten; dazu Schiffe, die nur auf dem Radar vorkommen. */
export type ShipId = 'dinghy' | 'speedboat' | 'trawler' | 'patrol' | 'corvette' | 'frigate' | 'cruiser' | 'carrier' | 'battleship' | 'freighter' | 'raft';

export interface ShipDef {
  id: ShipId;
  name: string;
  /** Länge und Breite in Metern */
  length: number;
  beam: number;
  hp: number;
  /** Abstand beim Abschuss in Metern */
  distance: number;
  /** Fahrt in m/s, Schlenker in rad (klein = stur geradeaus) */
  speed: number;
  weave: number;
  reward: number;
  /** Raketen pro Einsatz; bewaffnete Schiffe schiessen manche ab */
  missiles: number;
}

export const SHIPS: readonly ShipDef[] = [
  { id: 'dinghy', name: 'Skiff', length: 7, beam: 2.8, hp: 40, distance: 1000, speed: 5, weave: 0.25, reward: 80, missiles: 3 },
  { id: 'speedboat', name: 'Torpedo Boat', length: 15, beam: 4.2, hp: 100, distance: 1300, speed: 13, weave: 0.35, reward: 170, missiles: 3 },
  { id: 'trawler', name: 'Trawler', length: 26, beam: 7.5, hp: 170, distance: 1450, speed: 5, weave: 0.08, reward: 300, missiles: 3 },
  { id: 'patrol', name: 'Patrol Boat', length: 48, beam: 8.5, hp: 320, distance: 2000, speed: 11, weave: 0.15, reward: 600, missiles: 4 },
  { id: 'corvette', name: 'Corvette', length: 92, beam: 12.5, hp: 700, distance: 2600, speed: 11, weave: 0.08, reward: 1200, missiles: 4 },
  { id: 'frigate', name: 'Frigate', length: 142, beam: 17, hp: 1200, distance: 3100, speed: 10, weave: 0.05, reward: 2400, missiles: 4 },
  { id: 'cruiser', name: 'Cruiser', length: 186, beam: 20.8, hp: 1700, distance: 3200, speed: 10, weave: 0.04, reward: 4200, missiles: 6 },
  { id: 'carrier', name: 'Carrier', length: 302, beam: 68, hp: 2500, distance: 3500, speed: 9, weave: 0.02, reward: 8000, missiles: 8 },
  { id: 'battleship', name: 'Battleship', length: 264, beam: 33, hp: 3200, distance: 3600, speed: 9, weave: 0.03, reward: 14000, missiles: 9 }
];

/** Handelsschiffe: kein Ziel in der Werkstatt, aber auf der Fahrstrasse und im Konvoi */
export const TRAFFIC: readonly ShipDef[] = [
  { id: 'freighter', name: 'Freighter', length: 124, beam: 17, hp: 600, distance: 2600, speed: 6, weave: 0.03, reward: 0, missiles: 3 },
  { id: 'raft', name: 'Decoy Raft', length: 7, beam: 3.2, hp: 40, distance: 1200, speed: 1, weave: 0, reward: 0, missiles: 3 }
];

const BY_ID = new Map<string, ShipDef>([...SHIPS, ...TRAFFIC].map((s) => [s.id, s]));
export const shipById = (id: ShipId): ShipDef => BY_ID.get(id)!;
/** für Text von aussen */
export const findShip = (id: string): ShipDef | undefined => SHIPS.find((s) => s.id === id);

export interface ShipPose {
  x: number;
  z: number;
  /** rotation.y; der Bug (lokal +X) zeigt nach (cos h, 0, -sin h) */
  heading: number;
}

/** Abstand zur Bordwand und zum Deck, grob als Kasten; 0 = berührt */
export function gapTo(at: ShipPose, ship: Pick<ShipDef, 'length' | 'beam'>, p: { x: number; y: number; z: number }): number {
  const dx = p.x - at.x;
  const dz = p.z - at.z;
  const c = Math.cos(at.heading);
  const s = Math.sin(at.heading);
  const along = Math.abs(dx * c - dz * s) - ship.length / 2;
  const across = Math.abs(dx * s + dz * c) - ship.beam / 2;
  return Math.hypot(Math.max(0, along), Math.max(0, across), Math.max(0, p.y - ship.length * 0.08 - 1));
}
