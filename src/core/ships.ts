/** Die Ziele, vom kleinsten zum grössten. */
export type ShipId = 'dinghy' | 'speedboat' | 'trawler' | 'patrol' | 'corvette' | 'frigate';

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
  { id: 'dinghy', name: 'Schlauchboot', length: 7, beam: 2.8, hp: 40, distance: 1000, speed: 5, weave: 0.25, reward: 80, missiles: 3 },
  { id: 'speedboat', name: 'Schnellboot', length: 15, beam: 4.2, hp: 100, distance: 1300, speed: 13, weave: 0.35, reward: 170, missiles: 3 },
  { id: 'trawler', name: 'Fischkutter', length: 26, beam: 7.5, hp: 170, distance: 1450, speed: 5, weave: 0.08, reward: 300, missiles: 3 },
  { id: 'patrol', name: 'Patrouillenboot', length: 48, beam: 8.5, hp: 320, distance: 2000, speed: 11, weave: 0.15, reward: 600, missiles: 4 },
  { id: 'corvette', name: 'Korvette', length: 92, beam: 12.5, hp: 700, distance: 2600, speed: 11, weave: 0.08, reward: 1200, missiles: 4 },
  { id: 'frigate', name: 'Fregatte', length: 142, beam: 17, hp: 1200, distance: 3100, speed: 10, weave: 0.05, reward: 2400, missiles: 4 }
];

export const shipById = (id: string): ShipDef | undefined => SHIPS.find((s) => s.id === id);

export interface ShipPose {
  x: number;
  z: number;
  /** rotation.y; der Bug (lokal +X) zeigt nach (cos h, 0, -sin h) */
  heading: number;
}
