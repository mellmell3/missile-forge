/** Die sechs Ziele von Stand 1.1, vom kleinsten zum grössten. */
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
}

export const SHIPS: readonly ShipDef[] = [
  { id: 'dinghy', name: 'Schlauchboot', length: 7, beam: 2.8, hp: 40, distance: 1000, speed: 5, weave: 0.25, reward: 80 },
  { id: 'speedboat', name: 'Schnellboot', length: 15, beam: 4.2, hp: 100, distance: 1300, speed: 13, weave: 0.35, reward: 170 },
  { id: 'trawler', name: 'Fischkutter', length: 26, beam: 7.5, hp: 170, distance: 1450, speed: 5, weave: 0.08, reward: 300 },
  { id: 'patrol', name: 'Patrouillenboot', length: 48, beam: 8.5, hp: 320, distance: 2000, speed: 11, weave: 0.15, reward: 600 },
  { id: 'corvette', name: 'Korvette', length: 92, beam: 12.5, hp: 700, distance: 2600, speed: 11, weave: 0.08, reward: 1200 },
  { id: 'frigate', name: 'Fregatte', length: 142, beam: 17, hp: 1200, distance: 3100, speed: 10, weave: 0.05, reward: 2400 }
];

export const shipById = (id: string): ShipDef | undefined => SHIPS.find((s) => s.id === id);

export interface ShipPose {
  x: number;
  z: number;
  /** rotation.y; der Bug (lokal +X) zeigt nach (cos h, 0, -sin h) */
  heading: number;
}

/** Weg des Schiffs: fährt quer zum Schützen, mit leichten Schlenkern. side = 1 oder -1. */
export function shipPose(def: ShipDef, t: number, side: number, base: number): ShipPose {
  const w = 0.35;
  const course = side > 0 ? base : Math.PI - base;
  const heading = course + def.weave * Math.sin(w * t);
  // Weg = Summe kleiner Schritte, damit Ort und Richtung zusammenpassen
  const steps = Math.max(1, Math.ceil(t * 4));
  const dt = t / steps;
  let x = 0;
  let z = 0;
  for (let i = 0; i < steps; i++) {
    const h = course + def.weave * Math.sin(w * (i + 0.5) * dt);
    x += Math.cos(h) * def.speed * dt;
    z -= Math.sin(h) * def.speed * dt;
  }
  return { x, z, heading };
}
