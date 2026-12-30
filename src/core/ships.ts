/** Die Ziele, vom kleinsten zum grössten; dazu Ziele an Land und Schiffe, die nur auf dem Radar vorkommen. */
export type ShipId = 'dinghy' | 'speedboat' | 'trawler' | 'patrol' | 'corvette' | 'frigate' | 'cruiser' | 'carrier' | 'battleship' | 'freighter' | 'raft';

import type { Guard } from './escort.ts';
import type { RegionId } from './regions.ts';

/** Ziele an Land: stehen still, sinken nicht */
export type LandId = 'station' | 'bunker' | 'base';
export type TargetId = ShipId | LandId;

export interface ShipDef {
  id: TargetId;
  name: string;
  /** echtes Vorbild des Modells, steht im Erkennungsbuch */
  type?: string;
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
  /** Ziel an Land: dieses Schiff muss vorher versenkt sein */
  opens?: ShipId;
  /** Flaggschiff dieses Seegebiets, mit eigenen Begleitern statt der üblichen */
  flag?: RegionId;
  guards?: readonly Guard[];
}

export interface HullDef extends ShipDef { id: ShipId }
export interface LandDef extends ShipDef { id: LandId; opens: ShipId }

export const SHIPS: readonly HullDef[] = [
  { id: 'dinghy', name: 'Skiff', length: 7, beam: 2.8, hp: 40, distance: 1000, speed: 5, weave: 0.25, reward: 80, missiles: 3 },
  { id: 'speedboat', name: 'Torpedo Boat', length: 15, beam: 4.2, hp: 100, distance: 1300, speed: 13, weave: 0.35, reward: 170, missiles: 3 },
  { id: 'trawler', name: 'Trawler', length: 26, beam: 7.5, hp: 170, distance: 1450, speed: 5, weave: 0.08, reward: 300, missiles: 3 },
  { id: 'patrol', name: 'Patrol Boat', type: 'Kronshtadt', length: 48, beam: 8.5, hp: 320, distance: 2000, speed: 11, weave: 0.15, reward: 600, missiles: 4 },
  { id: 'corvette', name: 'Corvette', type: 'Riga', length: 92, beam: 12.5, hp: 700, distance: 2600, speed: 11, weave: 0.08, reward: 1200, missiles: 4 },
  { id: 'frigate', name: 'Frigate', type: 'Kashin', length: 142, beam: 17, hp: 1200, distance: 3100, speed: 10, weave: 0.05, reward: 2400, missiles: 4 },
  { id: 'cruiser', name: 'Cruiser', type: 'Slava', length: 186, beam: 20.8, hp: 1700, distance: 3200, speed: 10, weave: 0.04, reward: 4200, missiles: 6 },
  { id: 'carrier', name: 'Carrier', type: 'Kuznetsov', length: 302, beam: 68, hp: 2500, distance: 3500, speed: 9, weave: 0.02, reward: 8000, missiles: 8 },
  { id: 'battleship', name: 'Battleship', type: 'Iowa', length: 264, beam: 33, hp: 3200, distance: 3600, speed: 9, weave: 0.03, reward: 14000, missiles: 9 }
];

/** Ziele an der Küste, mit eigener Reihe: Schiffsränge und Reihenfolge der Schiffe bleiben davon unberührt */
export const LAND: readonly LandDef[] = [
  { id: 'station', name: 'Radar Site', length: 62, beam: 44, hp: 620, distance: 2700, speed: 0, weave: 0, reward: 1100, missiles: 4, opens: 'patrol' },
  { id: 'bunker', name: 'Command Bunker', length: 46, beam: 34, hp: 1500, distance: 3000, speed: 0, weave: 0, reward: 3000, missiles: 5, opens: 'frigate' },
  { id: 'base', name: 'Naval Base', length: 250, beam: 70, hp: 2600, distance: 3400, speed: 0, weave: 0, reward: 7000, missiles: 8, opens: 'cruiser' }
];
/** alles, was man aus der Werkstatt anfliegen kann */
export const TARGETS: readonly ShipDef[] = [...SHIPS, ...LAND];
export const isLand = (id: string): id is LandId => id === 'station' || id === 'bunker' || id === 'base';

/** Handelsschiffe: kein Ziel in der Werkstatt, aber auf der Fahrstrasse und im Konvoi */
export const TRAFFIC: readonly HullDef[] = [
  { id: 'freighter', name: 'Freighter', length: 124, beam: 17, hp: 600, distance: 2600, speed: 6, weave: 0.03, reward: 0, missiles: 3 },
  { id: 'raft', name: 'Decoy Raft', length: 7, beam: 3.2, hp: 40, distance: 1200, speed: 1, weave: 0, reward: 0, missiles: 3 }
];

const BY_ID = new Map<string, ShipDef>([...SHIPS, ...LAND, ...TRAFFIC].map((s) => [s.id, s]));
export function shipById(id: ShipId): HullDef;
export function shipById(id: LandId): LandDef;
export function shipById(id: TargetId): ShipDef;
export function shipById(id: TargetId): ShipDef {
  return BY_ID.get(id)!;
}
/** für Text von aussen */
export const findShip = (id: string): ShipDef | undefined => TARGETS.find((s) => s.id === id);

export interface ShipPose {
  x: number;
  z: number;
  /** rotation.y; der Bug (lokal +X) zeigt nach (cos h, 0, -sin h) */
  heading: number;
}

/** Abstand zur Bordwand und zum Deck, grob als Kasten; 0 = berührt */
/** base = Höhe des Bodens, auf dem es steht */
export function gapTo(at: ShipPose, ship: Pick<ShipDef, 'length' | 'beam'>, p: { x: number; y: number; z: number }, base = 0): number {
  const dx = p.x - at.x;
  const dz = p.z - at.z;
  const c = Math.cos(at.heading);
  const s = Math.sin(at.heading);
  const along = Math.abs(dx * c - dz * s) - ship.length / 2;
  const across = Math.abs(dx * s + dz * c) - ship.beam / 2;
  return Math.hypot(Math.max(0, along), Math.max(0, across), Math.max(0, p.y - base - ship.length * 0.08 - 1));
}
