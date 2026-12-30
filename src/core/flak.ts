/**
 * Flak der Kriegsschiffe. Reine Rechnung, ohne three.
 * Die Geschütze zielen dorthin, wo die Rakete bei gleichem Kurs wäre: Wer geradeaus fliegt, wird getroffen, wer kurvt, kaum.
 */
import type { Vec3 } from './flight.ts';
import type { TargetId, ShipPose } from './ships.ts';

export type GunKind = 'main' | 'point';
export interface GunDef {
  kind: GunKind;
  /** Drehpunkt im Schiffsraum, y = Höhe des Rohrs; barrel = Abstand bis zur Mündung */
  x: number; y: number; z: number;
  barrel: number;
  /** Ruhelage: Drehung um y, 0 = Rohr zum Bug */
  rest: number;
}
interface GunType {
  /** Geschossgeschwindigkeit m/s, grösste Schussweite m */
  speed: number; reach: number;
  /** Schüsse pro Salve, Abstand der Schüsse und Pause danach in s */
  salvo: number; every: number; pause: number;
  /** jeder wievielte Schuss gezielt ist; die anderen platzen als Sperrfeuer vor der Rakete */
  aimed: number;
  /** Streuung in m pro m Entfernung */
  spread: number;
  /** Wirkradius in m und Schaden im Zentrum (die Rakete hat 100) */
  radius: number; damage: number;
  /** Drehgeschwindigkeit rad/s */
  turn: number;
}
export const GUN_TYPES: Record<GunKind, GunType> = {
  main: { speed: 620, reach: 1900, salvo: 3, every: 0.4, pause: 0.9, aimed: 3, spread: 0.006, radius: 15, damage: 36, turn: 1.3 },
  point: { speed: 720, reach: 1200, salvo: 8, every: 0.1, pause: 1.6, aimed: 2, spread: 0.009, radius: 6, damage: 13, turn: 2.4 }
};
/** Die letzten Sekunden (mindestens so viele Meter) schiessen sie nicht mehr: Zum Ausweichen bliebe keine Zeit, der Rest gehört dem Zielen. */
export const FLAK_STOP = { time: 2.9, gap: 460 };
/** Bei speed (m/s) gilt der Schaden aus der Tabelle, darüber und darunter mehr oder weniger, in Grenzen */
export const FORCE = { speed: 150, power: 3, least: 0.72, most: 2.4 };
export const HULL = 100;
/** So weit drehen die Türme aus der Ruhelage, in rad */
const ARC = 2.4;

export const GUNS: Partial<Record<TargetId, readonly GunDef[]>> = {
  patrol: [{ kind: 'main', x: 15, y: 4.65, z: 0, barrel: 5.17, rest: 0 }],
  corvette: [
    { kind: 'main', x: 30.4, y: 7.82, z: 0, barrel: 6.99, rest: 0 },
    { kind: 'point', x: -17.6, y: 10.3, z: 0, barrel: 2.3, rest: Math.PI }
  ],
  frigate: [
    { kind: 'main', x: 52.2, y: 10.19, z: 0, barrel: 8.32, rest: 0 },
    { kind: 'point', x: 29.4, y: 16.61, z: 0, barrel: 2.15, rest: 0 },
    { kind: 'point', x: -28.8, y: 12.87, z: 0, barrel: 2.36, rest: Math.PI }
  ],
  cruiser: [
    { kind: 'main', x: 70.4, y: 12.38, z: 0, barrel: 13.65, rest: 0 },
    { kind: 'point', x: 48.8, y: 14.04, z: 3.1, barrel: 2.5, rest: 0 },
    { kind: 'point', x: 48.8, y: 14.04, z: -3.1, barrel: 2.5, rest: 0 },
    { kind: 'point', x: -58, y: 12.35, z: 3.6, barrel: 2.7, rest: Math.PI },
    { kind: 'point', x: -58, y: 12.35, z: -3.6, barrel: 2.7, rest: Math.PI }
  ],
  carrier: [
    { kind: 'point', x: 104, y: 15.45, z: 19.4, barrel: 3.1, rest: 0 },
    { kind: 'point', x: 104, y: 15.45, z: -19.4, barrel: 3.1, rest: 0 },
    { kind: 'point', x: -126, y: 15.45, z: 22.8, barrel: 3.1, rest: Math.PI },
    { kind: 'point', x: -126, y: 15.45, z: -26.8, barrel: 3.1, rest: Math.PI }
  ],
  battleship: [
    { kind: 'main', x: 30, y: 13.4, z: 10, barrel: 7.5, rest: -0.6 },
    { kind: 'main', x: 30, y: 13.4, z: -10, barrel: 7.5, rest: 0.6 },
    { kind: 'point', x: 6, y: 15.03, z: 9.4, barrel: 2.7, rest: -0.4 },
    { kind: 'point', x: 6, y: 15.03, z: -9.4, barrel: 2.7, rest: 0.4 },
    { kind: 'point', x: -48, y: 13.08, z: 6.6, barrel: 2.7, rest: 0.5 - Math.PI },
    { kind: 'point', x: -48, y: 13.08, z: -6.6, barrel: 2.7, rest: Math.PI - 0.5 }
  ],
  // in Stellungen aus Sandsäcken vor den Gebäuden, Rohr zum Meer
  station: [
    { kind: 'point', x: -22, y: 16.16, z: 16, barrel: 3.28, rest: -Math.PI / 2 },
    { kind: 'point', x: 24, y: 16.16, z: 17, barrel: 3.28, rest: -Math.PI / 2 }
  ],
  bunker: [
    { kind: 'main', x: 20, y: 22.1, z: 17, barrel: 8.1, rest: -Math.PI / 2 },
    { kind: 'point', x: -21, y: 22.16, z: 17, barrel: 3.28, rest: -Math.PI / 2 },
    { kind: 'point', x: -2, y: 22.16, z: 21, barrel: 3.28, rest: -Math.PI / 2 }
  ],
  base: [
    { kind: 'main', x: 104, y: 5.5, z: 40, barrel: 8.1, rest: -Math.PI / 2 },
    { kind: 'main', x: -108, y: 5.5, z: 40, barrel: 8.1, rest: -Math.PI / 2 },
    { kind: 'point', x: 32, y: 5.56, z: 42, barrel: 3.28, rest: -Math.PI / 2 },
    { kind: 'point', x: -36, y: 5.56, z: 42, barrel: 3.28, rest: -Math.PI / 2 }
  ]
};

export interface GunState {
  def: GunDef;
  /** jetzige Drehung des Turms und Erhöhung des Rohrs */
  aim: number;
  lift: number;
  wait: number;
  shots: number;
  /** ausgefallen */
  dead?: boolean;
}
export interface Shell { pos: Vec3; vel: Vec3; kind: GunKind; age: number; fuse: number }
export interface Flak {
  guns: GunState[];
  shells: Shell[];
  /** Zustand der fliegenden Rakete, 0 = abgeschossen; body = derselbe, zum Teilen */
  hull: number;
  readonly body: Body;
  /** Kurs, wie ihn die Feuerleitung sieht (etwas verspätet) */
  seen: Vec3 | null;
}
export interface FlakEvents {
  shot(gun: GunState, shell: Shell): void;
  /** Granate geht hoch; damage 0 = daneben */
  burst(shell: Shell, damage: number): void;
}

/** Zustand der Rakete; schiessen mehrere Schiffe auf sie, teilen sie sich ihn */
export interface Body { hull: number }
export const newFlak = (id: TargetId, body: Body = { hull: HULL }): Flak => ({
  guns: (GUNS[id] ?? []).map((def, i) => ({ def, aim: def.rest, lift: 0, wait: 0.3 + i * 0.7, shots: 0 })), shells: [], seen: null, body,
  get hull() { return body.hull; },
  set hull(left) { body.hull = left; }
});
/** Unter so vielen Metern verliert das Radar die Rakete zwischen den Wellen, über HIGH sieht es sie voll */
export const DECK = { low: 14, high: 40 };
export const hiddenAt = (y: number): number => Math.min(1, Math.max(0, (DECK.high - y) / (DECK.high - DECK.low)));
/** neue Rakete: heil, und die Feuerleitung muss sie erst wieder finden */
export function resetFlak(f: Flak): void {
  f.hull = HULL;
  f.seen = null;
  f.shells.length = 0;
  f.guns.forEach((g, i) => {
    g.wait = 0.3 + i * 0.7;
    g.shots = 0;
  });
}

const turnTo = (from: number, to: number, step: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
};
const off = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** target = null: nichts zu beschiessen (kein Antrieb, sinkendes Schiff …); Granaten in der Luft fliegen weiter. */
export function stepFlak(f: Flak, ship: ShipPose, target: { pos: Vec3; vel: Vec3; /** Material: Schaden mal so viel */ soft?: number; /** Störsender: mehr Streuung */ jam?: number; /** Tarnhaut: wird später gesehen */ sneak?: number; /** knapp über dem Wasser, 0…1: später gesehen und schlechter getroffen */ low?: number } | null, dt: number, rnd: () => number, on: FlakEvents): void {
  if (target) {
    const k = f.seen ? 1 - Math.exp(-dt / 0.3) : 1;
    f.seen ??= { ...target.vel };
    f.seen.x += (target.vel.x - f.seen.x) * k;
    f.seen.y += (target.vel.y - f.seen.y) * k;
    f.seen.z += (target.vel.z - f.seen.z) * k;
  } else f.seen = null;
  const c = Math.cos(ship.heading);
  const s = Math.sin(ship.heading);
  const quiet = target ? Math.max(FLAK_STOP.gap, FLAK_STOP.time * Math.hypot(target.vel.x, target.vel.y, target.vel.z)) : 0;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

  for (const g of f.guns) {
    if (g.dead) continue;
    const type = GUN_TYPES[g.def.kind];
    g.wait -= dt;
    const from = { x: ship.x + c * g.def.x + s * g.def.z, y: g.def.y, z: ship.z - s * g.def.x + c * g.def.z };
    const reach = type.reach * (1 - 0.35 * (target?.sneak ?? 0)) * (1 - 0.3 * (target?.low ?? 0));
    const gap = target ? Math.hypot(target.pos.x - from.x, target.pos.y - from.y, target.pos.z - from.z) : Infinity;
    if (!target || !f.seen || gap > reach * 1.25) {
      if (!target && f.shells.length === 0) {
        g.aim = turnTo(g.aim, g.def.rest, type.turn * 0.4 * dt);
        g.lift = turnTo(g.lift, 0, type.turn * 0.2 * dt);
      }
      continue;
    }
    // Vorhalt: Flugzeit und Treffpunkt nacheinander annähern
    let time = gap / type.speed;
    const at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 3; i++) {
      at.x = target.pos.x + f.seen.x * time - from.x;
      at.y = target.pos.y + f.seen.y * time - from.y;
      at.z = target.pos.z + f.seen.z * time - from.z;
      time = Math.hypot(at.x, at.y, at.z) / type.speed;
    }
    const want = Math.atan2(-at.z, at.x) - ship.heading;
    // nicht durch die eigenen Aufbauten
    if (off(want, g.def.rest) > ARC) continue;
    g.aim = turnTo(g.aim, want, type.turn * dt);
    g.lift = turnTo(g.lift, Math.max(0, Math.atan2(at.y, Math.hypot(at.x, at.z))), type.turn * dt);
    if (g.wait > 0 || gap > reach || gap < quiet || off(g.aim, want) > 0.05) continue;
    const barrage = g.shots % type.aimed !== 0;
    const wide = type.spread * gap * (barrage ? 3 : 1) * (1 + 2.4 * (target.jam ?? 0)) * (1 + 0.6 * (target.low ?? 0));
    at.x += gauss() * wide;
    at.y += gauss() * wide;
    at.z += gauss() * wide;
    const far = Math.hypot(at.x, at.y, at.z);
    const vel = { x: (at.x / far) * type.speed, y: (at.y / far) * type.speed, z: (at.z / far) * type.speed };
    const shell: Shell = { pos: { ...from }, vel, kind: g.def.kind, age: 0, fuse: (far / type.speed) * (barrage ? 0.96 - 0.16 * rnd() : 1) };
    f.shells.push(shell);
    g.shots++;
    if (g.shots >= type.salvo) {
      g.shots = 0;
      g.wait = type.pause * (0.85 + 0.3 * rnd());
    } else g.wait = type.every;
    on.shot(g, shell);
  }

  for (let i = f.shells.length - 1; i >= 0; i--) {
    const shell = f.shells[i]!;
    const type = GUN_TYPES[shell.kind];
    const step = Math.min(dt, shell.fuse - shell.age);
    shell.pos.x += shell.vel.x * step;
    shell.pos.y += shell.vel.y * step;
    shell.pos.z += shell.vel.z * step;
    shell.age += dt;
    if (shell.age < shell.fuse) continue;
    f.shells.splice(i, 1);
    const d = target ? Math.hypot(target.pos.x - shell.pos.x, target.pos.y - shell.pos.y, target.pos.z - shell.pos.z) : Infinity;
    // innen voll, aussen auslaufend
    // schnelle Raketen sind kürzer im Feuer, prallen aber härter in die Splitter
    const pace = target ? Math.hypot(target.vel.x, target.vel.y, target.vel.z) / FORCE.speed : 0;
    const force = Math.min(FORCE.most, Math.max(FORCE.least, pace ** FORCE.power));
    const damage = d < type.radius ? type.damage * force * (target?.soft ?? 1) * Math.min(1, 1.5 * (1 - d / type.radius)) : 0;
    f.hull = Math.max(0, f.hull - damage);
    on.burst(shell, damage);
  }
}
