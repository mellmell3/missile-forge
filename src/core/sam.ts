/**
 * Abfangraketen der grössten Schiffe. Reine Rechnung, ohne three.
 * Sie sehen die Rakete etwas verspätet: Wer im letzten Moment hart wegdreht oder knapp über die Wellen taucht, wird sie los.
 */
import type { Vec3 } from './flight.ts';
import type { TargetId, ShipPose } from './ships.ts';

/** Startplätze im Schiffsraum: x, y, z; so viele Abfangraketen je anfliegender Rakete */
export const RACKS: Partial<Record<TargetId, { rounds: number; from: readonly (readonly [number, number, number])[] }>> = {
  cruiser: { rounds: 2, from: [[-41.9, 9.4, 3], [-37.7, 9.4, -3], [-33.5, 9.4, 3], [-29.3, 9.4, -3]] },
  carrier: { rounds: 2, from: [[-131.8, 14.6, 23.4], [98.2, 14.6, -20], [98.2, 14.6, 20]] },
  battleship: { rounds: 3, from: [[-18.4, 18, 1.5], [-14, 18, -1.5], [-22.4, 18, 0]] },
  station: { rounds: 1, from: [[0, 17.5, -19]] },
  base: { rounds: 2, from: [[14, 7, -26], [20, 7, -26]] }
};
export const SAM = {
  /** zwischen diesen Abständen wird gestartet, in m */
  far: 2500, near: 950,
  /** Pause bis zum nächsten Start in s; danach dauert es im Mittel noch react Sekunden */
  wait: 3.4, react: 0.9,
  speed: 330, boost: 0.9, turn: 0.22, lag: 0.6,
  /** zündet in dieser Nähe; Schaden aus nächster Nähe (die Rakete hat 100), am Rand noch ein Drittel; so ungenau zielt sie in m; höchstens so lange in der Luft */
  fuse: 11, damage: 66, blur: 7, life: 9,
  /** darunter verliert sie die Rakete */
  blind: 0.62
};
export interface Sam {
  pos: Vec3; vel: Vec3;
  age: number;
  /** wo sie die Rakete vermutet, wie schnell sie fliegt */
  at: Vec3; pace: Vec3;
  /** hat die Rakete verloren und fliegt geradeaus weiter */
  lost: boolean;
  /** kleinster Abstand bisher */
  near: number;
  /** Zielfehler */
  off: Vec3;
}
export interface Battery { rounds: number; wait: number; from: readonly (readonly [number, number, number])[]; out: Sam[] }
export interface SamEvents { launch(sam: Sam): void; /** damage 0 = daneben */ end(sam: Sam, damage: number): void }

export const defended = (id: TargetId): boolean => !!RACKS[id];
/** Abfangraketen an Bord */
export const racked = (id: TargetId): number => RACKS[id]?.rounds ?? 0;
export const newBattery = (id: TargetId | null): Battery => {
  const { rounds = 0, from = [] } = (id && RACKS[id]) || {};
  return { rounds, from, wait: 1.2, out: [] };
};
export const refill = (b: Battery, id: TargetId): void => {
  b.rounds = RACKS[id]?.rounds ?? 0;
  b.wait = 1.2;
};
const size = (v: Vec3): number => Math.hypot(v.x, v.y, v.z);

/** target = null: nichts zu beschiessen; hidden = wie gut sie sich zwischen den Wellen versteckt, jam = Störsender */
export function stepBattery(b: Battery, ship: ShipPose, target: { pos: Vec3; vel: Vec3; hidden: number; jam?: number; sneak?: number; soft?: number } | null, dt: number, rnd: () => number, on: SamEvents): void {
  b.wait -= dt;
  if (target && b.rounds > 0 && b.wait <= 0 && target.hidden < SAM.blind && rnd() < dt / SAM.react) {
    const gap = Math.hypot(target.pos.x - ship.x, target.pos.z - ship.z);
    if (gap < SAM.far * (1 - 0.35 * (target.sneak ?? 0)) && gap > SAM.near) {
      const [x, y, z] = b.from[b.rounds % b.from.length]!;
      const [c, s] = [Math.cos(ship.heading), Math.sin(ship.heading)];
      b.rounds--;
      b.wait = SAM.wait;
      const pos = { x: ship.x + c * x + s * z, y, z: ship.z - s * x + c * z };
      // steil hinaus, dann legt sie sich auf den Kurs
      const [dx, dz] = [(target.pos.x - pos.x) / gap, (target.pos.z - pos.z) / gap];
      const sam: Sam = { pos, vel: { x: dx * 40, y: 62, z: dz * 40 }, age: 0, at: { ...target.pos }, pace: { ...target.vel }, lost: false, near: Infinity, off: { x: (rnd() - 0.5) * 2 * SAM.blur, y: (rnd() - 0.5) * SAM.blur, z: (rnd() - 0.5) * 2 * SAM.blur } };
      b.out.push(sam);
      on.launch(sam);
    }
  }
  for (let i = b.out.length - 1; i >= 0; i--) {
    const m = b.out[i]!;
    m.age += dt;
    const speed = Math.min(SAM.speed, size(m.vel) + (SAM.speed / SAM.boost) * dt);
    const gap = target ? Math.hypot(target.pos.x - m.pos.x, target.pos.y - m.pos.y, target.pos.z - m.pos.z) : Infinity;
    // die Suche hinkt nach; ein Störsender lässt sie weiter nachhinken
    if (target && !m.lost) {
      const k = 1 - Math.exp(-dt / (SAM.lag * (1 + 1.6 * (target.jam ?? 0))));
      for (const a of ['x', 'y', 'z'] as const) {
        m.at[a] += m.pace[a] * dt + (target.pos[a] - m.at[a]) * k;
        m.pace[a] += (target.vel[a] - m.pace[a]) * k;
      }
      if (target.hidden >= SAM.blind && gap > 60) m.lost = true;
    } else if (!target) m.lost = true;
    if (!m.lost && m.age > 0.35) {
      const time = size({ x: m.at.x - m.pos.x, y: m.at.y - m.pos.y, z: m.at.z - m.pos.z }) / (speed + 60);
      const want = { x: m.at.x + m.off.x + m.pace.x * time - m.pos.x, y: m.at.y + m.off.y + m.pace.y * time - m.pos.y, z: m.at.z + m.off.z + m.pace.z * time - m.pos.z };
      const far = size(want) || 1;
      const now = size(m.vel) || 1;
      const dot = Math.min(1, Math.max(-1, (want.x * m.vel.x + want.y * m.vel.y + want.z * m.vel.z) / far / now));
      const off = Math.acos(dot);
      // am Anfang, langsam, dreht sie enger
      const step = Math.min(1, (SAM.turn * (m.age < 1.4 ? 3.2 : 1) * dt) / Math.max(1e-4, off));
      const d = { x: (m.vel.x / now) * (1 - step) + (want.x / far) * step, y: (m.vel.y / now) * (1 - step) + (want.y / far) * step, z: (m.vel.z / now) * (1 - step) + (want.z / far) * step };
      const l = size(d) || 1;
      Object.assign(m.vel, { x: (d.x / l) * speed, y: (d.y / l) * speed, z: (d.z / l) * speed });
    } else {
      const now = size(m.vel) || 1;
      for (const a of ['x', 'y', 'z'] as const) m.vel[a] *= speed / now;
      if (m.lost) m.vel.y -= 22 * dt;
    }
    // dichteste Annäherung in diesem Schritt
    let pass = Infinity;
    if (target) {
      const r = { x: m.pos.x - target.pos.x, y: m.pos.y - target.pos.y, z: m.pos.z - target.pos.z };
      const w = { x: m.vel.x - target.vel.x, y: m.vel.y - target.vel.y, z: m.vel.z - target.vel.z };
      const t = Math.max(0, -(r.x * w.x + r.y * w.y + r.z * w.z) / (size(w) ** 2 || 1));
      if (t <= dt) pass = size({ x: r.x + w.x * t, y: r.y + w.y * t, z: r.z + w.z * t });
    }
    m.pos.x += m.vel.x * dt;
    m.pos.y += m.vel.y * dt;
    m.pos.z += m.vel.z * dt;
    m.near = Math.min(m.near, gap);
    const hit = pass < SAM.fuse;
    // vorbei, zu alt oder im Wasser
    if (!hit && m.age < SAM.life && m.pos.y > 1 && !(m.near < 90 && gap > m.near + 40)) continue;
    b.out.splice(i, 1);
    on.end(m, hit ? SAM.damage * (target?.soft ?? 1) * (1 - 0.67 * (pass / SAM.fuse)) : 0);
  }
}
