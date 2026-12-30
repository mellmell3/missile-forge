/** Ausrüstung der Schiffe aus dem Kalten Krieg: Geschütze mit Schild, Torpedorohre, Wasserbomben, Startarme, Leitstände, Netzantennen, Schornsteine. */
import { Builder, mix, type P2, type Place, type V3 } from './ship-build.ts';
import { onSide, STEEL, type HouseSpec } from './ship-kit.ts';
import type { Turret } from './ship-types.ts';

const DARK = 0x1a1d1f;
const BARREL = { rough: 0.45, metal: 0.55, wear: 0.5 } as const;

/** Drehkörper um eine senkrechte Achse; profile = [Radius, Höhe], von unten nach oben aussen */
export function lathe(b: Builder, x: number, z: number, profile: readonly P2[], seg = 24, sx = 1, sz = 1): void {
  b.surface(profile.map(([r, y]) => Array.from({ length: seg + 1 }, (_, i): V3 => {
    const t = -(i / seg) * Math.PI * 2;
    return [x + Math.cos(t) * r * sx, y, z + Math.sin(t) * r * sz];
  })), { closed: true });
}
/** rundes Schanzkleid um einen Geschützstand */
export function tub(b: Builder, x: number, y: number, z: number, r: number, h: number, color: number): void {
  b.paint(color, { rough: 0.55, wear: 0.8, rust: 0.2 });
  lathe(b, x, z, [[r * 0.94, y - 0.12], [r, y], [r, y + h]], 28);
  lathe(b, x, z, [[r, y + h], [r - 0.06, y + h]], 28);
  lathe(b, x, z, [[r - 0.06, y + h], [r - 0.06, y + 0.02]], 28);
  b.paint(0x4a3a34, { rough: 0.9, wear: 0.9 });
  lathe(b, x, z, [[r - 0.06, y + 0.02], [0.01, y + 0.02]], 28);
  b.addShade([x - r, y, z - r], [x + r, y + h * 0.6, z + r]);
}
/** eckiges Schanzkleid einer offenen Brücke aus einem Grundriss */
export function parapet(b: Builder, foot: readonly P2[], y0: number, y1: number, paint: () => void): void {
  const [cx, cz] = [foot.reduce((n, p) => n + p[0], 0) / foot.length, foot.reduce((n, p) => n + p[1], 0) / foot.length];
  const inner = foot.map((p): P2 => { const l = Math.hypot(p[0] - cx, p[1] - cz); const k = 1 - 0.08 / l; return [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]; });
  paint();
  b.prism(foot, y0, y1, { cap: false });
  b.prism([...inner].reverse(), y0, y1, { cap: false });
  foot.forEach((p, i) => {
    const k = (i + 1) % foot.length;
    b.quad([p[0], y1, p[1]], [foot[k]![0], y1, foot[k]![1]], [inner[k]![0], y1, inner[k]![1]], [inner[i]![0], y1, inner[i]![1]]);
  });
}

/** Geschütz in einem hinten offenen Schild, wie im Zweiten Weltkrieg. Ursprung auf Deck. */
export function shieldGun(b: Builder, p: Place & { x: number; y: number }, color: number, barrel = 5.6, twin = 0, lift = 0.07): Turret {
  const skin = { rough: 0.5, wear: 0.8, panel: 0.35, rust: 0.18 } as const;
  const [mount, tube] = [new Builder(3), new Builder(4)];
  const w = 1.25 + twin * 0.7;
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.34, 0], 1.3, 1.24, 28);
    mount.cyl([0, 0.34, 0], [0, 0.9, 0], 0.62, 0.5, 20);
    // Schild: schräge Front, Backen, Dach
    const foot: P2[] = [[-1.25, w], [0.55, w], [1.3, w * 0.62], [1.3, -w * 0.62], [0.55, -w], [-1.25, -w]];
    const top: P2[] = [[-1.05, w * 0.86], [0.05, w * 0.86], [0.42, w * 0.6], [0.42, -w * 0.6], [0.05, -w * 0.86], [-1.05, -w * 0.86]];
    mount.paint(color, skin).prism(foot, 0.36, 1.35, { cap: false, bottom: true });
    mount.prism(foot, 1.35, 2.35, { top });
    // hinten offen: dunkle Höhle mit Verschluss, Sitzen und Kurbeln
    mount.paint(DARK, { rough: 0.95 }).box(-1.235, 0.55, 0, 0.06, 1.55, w * 1.55, { bottom: true });
    mount.paint(0x4a5155, STEEL).both(() => {
      mount.cyl([-0.9, 0.5, w * 0.62], [-1.75, 0.95, w * 0.62], 0.06, 0.06, 8);
      mount.soft(-1.75, 0.95, w * 0.62, 0.34, 0.08, 0.36, 0.03, 1);
      mount.cyl([-1.3, 1.25, w * 0.8], [-1.42, 1.25, w * 0.8], 0.2, 0.2, 14);
    });
    mount.paint(0x5d676c, STEEL).soft(0.86, 1.72, w * 0.52, 0.2, 0.2, 0.3, 0.03, 1);
    // Nieten- und Steifenleiste
    mount.paint(color, skin).both(() => mount.cyl([-1.25, 1.35, w + 0.01], [0.55, 1.35, w + 0.01], 0.03, 0.03, 6));
  }), p.x);
  tube.whole(() => tube.at(p, () => tube.at({ x: 0.55, y: 1.42, z: 0, rz: lift }, () => {
    for (const z of twin ? [-twin / 2, twin / 2] : [0]) {
      tube.paint(0x2f3437, BARREL).soft(-1.5, -0.24, z, 1.4, 0.5, 0.46, 0.1, 2);
      tube.paint(color, skin).cyl([0.2, 0, z], [barrel * 0.42, 0, z], 0.2, 0.17, 16);
      tube.cyl([0.2, 0.26, z], [barrel * 0.3, 0.24, z], 0.09, 0.09, 10);
      tube.paint(0x3b4144, BARREL).cyl([barrel * 0.4, 0, z], [barrel, 0, z], 0.12, 0.085, 14);
      tube.cyl([barrel * 0.92, 0, z], [barrel * 1.01, 0, z], 0.13, 0.14, 14);
      tube.paint(0x050606, { rough: 1 }).cyl([barrel * 1.005, 0, z], [barrel * 1.016, 0, z], 0.075, 0.075, 12);
    }
  })), p.x);
  const s = p.s ?? 1;
  const z = p.z ?? 0;
  b.addShade([p.x - 1.4 * s, p.y, z - w * s], [p.x + 1.3 * s, p.y + 2.2 * s, z + w * s]);
  return { mount, tube, x: p.x, y: p.y + 1.42 * s, z, rest: p.ry ?? 0, tilt: lift, lead: 0.55 * s, length: barrel * s };
}

/** Geschlossener Zwillingsturm der Sechziger: flach und rund, zwei Rohre */
export function twinTurret(b: Builder, p: Place & { x: number; y: number }, color: number, barrel = 5, lift = 0.07): Turret {
  const skin = { rough: 0.48, wear: 0.7, panel: 0.3, rust: 0.14 } as const;
  const [mount, tube] = [new Builder(3), new Builder(4)];
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.4, 0], 1.85, 1.8, 32);
    mount.paint(color, skin).soft(-0.15, 0.4, 0, 3.9, 1.75, 3.5, 0.62, 4, (q) => {
      const k = Math.max(0, (q[1] - 0.4) / 1.75);
      return [q[0] * (1 - 0.24 * k * k) - 0.18 * k, q[1], q[2] * (1 - 0.3 * k * k)];
    });
    mount.paint(0x596164, STEEL).soft(-0.7, 2.08, 0.55, 0.6, 0.16, 0.55, 0.05, 1);
    mount.cyl([0.35, 1.9, -0.75], [0.35, 2.28, -0.75], 0.2, 0.18, 14);
    mount.paint(DARK, { rough: 0.9 }).both(() => mount.soft(1.42, 0.85, 0.5, 0.5, 0.95, 0.46, 0.06, 1));
    mount.paint(color, skin).both(() => mount.soft(-1.9, 0.7, 0.75, 0.3, 0.9, 0.7, 0.06, 1));
  }), p.x);
  tube.whole(() => tube.at(p, () => tube.at({ x: 1.2, y: 1.32, z: 0, rz: lift }, () => {
    for (const z of [-0.5, 0.5]) {
      tube.paint(color, skin).cyl([0.1, 0, z], [barrel * 0.34, 0, z], 0.19, 0.16, 16);
      tube.paint(0x3b4144, BARREL).cyl([barrel * 0.32, 0, z], [barrel, 0, z], 0.1, 0.075, 14);
      tube.cyl([barrel * 0.9, 0, z], [barrel * 1.01, 0, z], 0.12, 0.13, 14);
      tube.paint(0x050606, { rough: 1 }).cyl([barrel * 1.005, 0, z], [barrel * 1.016, 0, z], 0.065, 0.065, 12);
    }
  })), p.x);
  const s = p.s ?? 1;
  const z = p.z ?? 0;
  b.addShade([p.x - 2 * s, p.y, z - 1.6 * s], [p.x + 1.8 * s, p.y + 2 * s, z + 1.6 * s]);
  return { mount, tube, x: p.x, y: p.y + 1.32 * s, z, rest: p.ry ?? 0, tilt: lift, lead: 1.2 * s, length: barrel * s };
}
/** steht ein Turm fest, kommt er samt Rohren ins Schiffsnetz */
export function fixedGun(b: Builder, make: (into: Builder) => Turret): void {
  // gleiche Zeichnung, aber beide Teile in denselben Baukasten
  const t = make(b);
  b.merge(t.mount);
  b.merge(t.tube);
}

/** Zwillings-Flak auf Sockel mit kleinem Schild */
export function aaTwin(p: Place & { x: number; y: number }, color: number): Turret {
  const [mount, tube] = [new Builder(3), new Builder(4)];
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.55, 0], 0.62, 0.42, 20);
    mount.soft(-0.1, 0.5, 0, 1.3, 0.28, 1.5, 0.06, 1);
    mount.paint(color, { rough: 0.5, wear: 0.8, rust: 0.2 });
    mount.both(() => {
      mount.at({ x: 0.55, y: 0.62, z: 0.62, ry: -0.35, rz: 0.2 }, () => mount.soft(0, 0, 0, 0.05, 1.05, 0.85, 0.02, 1));
      mount.paint(0x4a5155, STEEL).cyl([-0.5, 0.7, 0.62], [-0.95, 0.8, 0.62], 0.05, 0.05, 6);
      mount.soft(-0.95, 0.8, 0.62, 0.3, 0.07, 0.34, 0.03, 1);
      mount.soft(-0.95, 0.86, 0.78, 0.06, 0.4, 0.34, 0.02, 1);
      mount.paint(color, { rough: 0.5, wear: 0.8, rust: 0.2 });
    });
  }), p.x);
  tube.whole(() => tube.at(p, () => {
    for (const z of [-0.2, 0.2]) {
      tube.paint(0x2f3437, BARREL).soft(-0.2, 0.96, z, 1.1, 0.3, 0.24, 0.05, 2);
      tube.cyl([0.3, 1.1, z], [2.0, 1.21, z], 0.055, 0.04, 10);
      tube.cyl([0.3, 1.1, z], [0.95, 1.142, z], 0.085, 0.085, 10);
      tube.cyl([1.86, 1.2, z], [2.06, 1.214, z], 0.075, 0.09, 10);
    }
  }), p.x);
  const s = p.s ?? 1;
  return { mount, tube, x: p.x, y: p.y + 1.1 * s, z: p.z ?? 0, rest: p.ry ?? 0, tilt: 0.064, lead: 0.3 * s, length: 1.75 * s };
}
/** Kleiner eiförmiger Turm mit zwei kurzen Rohren (Sechziger) */
export function eggGun(p: Place & { x: number; y: number }, color: number): Turret {
  const [mount, tube] = [new Builder(3), new Builder(4)];
  mount.whole(() => mount.at(p, () => {
    mount.paint(0x474e52, STEEL).cyl([0, 0, 0], [0, 0.42, 0], 0.98, 0.92, 24);
    mount.paint(color, { rough: 0.42, wear: 0.6, rust: 0.12 }).ball([0, 0.62, 0], 1.02, 1.12, 0.95, 26, 12, 72, 180);
    mount.cyl([0, 0.4, 0], [0, 0.66, 0], 0.99, 1.0, 26, 0);
    mount.paint(DARK, { rough: 0.9 }).soft(0.72, 0.85, 0, 0.5, 0.5, 0.62, 0.08, 2);
  }), p.x);
  tube.whole(() => tube.at(p, () => {
    tube.paint(0x33393c, BARREL);
    for (const z of [-0.16, 0.16]) {
      tube.cyl([0.4, 1.1, z], [2.0, 1.2, z], 0.075, 0.05, 10);
      tube.cyl([1.7, 1.18, z], [2.03, 1.2, z], 0.085, 0.085, 10);
    }
  }), p.x);
  const s = p.s ?? 1;
  return { mount, tube, x: p.x, y: p.y + 1.1 * s, z: p.z ?? 0, rest: p.ry ?? 0, tilt: 0.06, lead: 0.4 * s, length: 1.65 * s };
}

/** Drehbarer Satz Torpedorohre; ry = 0 zeigt zum Bug */
export function torpedoTubes(b: Builder, x: number, y: number, z: number, ry: number, count: number, color: number, s = 1): void {
  b.whole(() => b.at({ x, y, z, ry, s }, () => {
    b.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.34, 0], 1.35, 1.3, 28);
    b.soft(0, 0.34, 0, 2.6, 0.22, count * 0.78, 0.06, 1);
    for (let i = 0; i < count; i++) {
      const k = (i - (count - 1) / 2) * 0.76;
      b.paint(color, { rough: 0.5, wear: 0.8, panel: 0.2, rust: 0.2 }).cyl([-3.5, 0.95, k], [3.1, 0.95, k], 0.33, 0.33, 16);
      // Löffel vorn, Deckel hinten, Spannringe
      b.surface([-0.9, -0.3, 0.3, 0.9].map((t): V3[] => [[3.1, 0.95 + Math.cos(t) * 0.33, k - Math.sin(t) * 0.33], [4.3, 0.95 + Math.cos(t) * 0.33, k - Math.sin(t) * 0.33]]));
      b.paint(0x3a4144, STEEL);
      for (const q of [-3.4, -1.9, -0.4, 1.1, 2.9]) b.cyl([q - 0.05, 0.95, k], [q + 0.05, 0.95, k], 0.375, 0.375, 12);
      b.cyl([-3.72, 0.95, k], [-3.5, 0.95, k], 0.2, 0.34, 16);
      b.paint(DARK, { rough: 1 }).cyl([3.09, 0.95, k], [3.115, 0.95, k], 0.29, 0.29, 18);
    }
    b.paint(color, { rough: 0.5, wear: 0.8, rust: 0.2 }).soft(-0.4, 1.3, 0, 1.2, 0.75, 1.0, 0.12, 2);
  }));
  b.addShade([x - 3 * s, y, z - count * 0.38 * s], [x + 3 * s, y + 1.2 * s, z + count * 0.38 * s]);
}

/** Ablaufbühne mit Wasserbomben, rollt nach achtern über Bord */
export function depthRack(b: Builder, x: number, y: number, z: number, length: number): void {
  b.whole(() => {
    b.paint(0x5b6467, STEEL);
    for (const k of [-0.42, 0.42]) {
      b.cyl([x - length / 2, y + 0.34, z + k], [x + length / 2, y + 0.62, z + k], 0.045, 0.045, 6);
      b.cyl([x - length / 2, y + 0.92, z + k], [x + length / 2, y + 1.2, z + k], 0.035, 0.035, 6);
      for (let i = 0; i <= 3; i++) { const t = i / 3; b.cyl([x - length / 2 + t * length, y, z + k], [x - length / 2 + t * length, y + 0.92 + 0.28 * t, z + k], 0.04, 0.04, 6); }
    }
    b.paint(0x4c5a48, { rough: 0.55, wear: 0.9, rust: 0.35 });
    const n = Math.floor(length / 0.5);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      b.cyl([x - length / 2 + t * length, y + 0.62 + 0.28 * t, z - 0.36], [x - length / 2 + t * length, y + 0.62 + 0.28 * t, z + 0.36], 0.23, 0.23, 14);
    }
  });
}

/** Startarm mit zwei Flugabwehrraketen (Sechziger); ry = 0 zeigt zum Bug */
export function launcherArm(b: Builder, x: number, y: number, z: number, ry: number, color: number, s = 1): void {
  b.whole(() => b.at({ x, y, z, ry, s }, () => {
    b.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.3, 0], 1.5, 1.45, 30);
    b.paint(color, { rough: 0.5, wear: 0.7, rust: 0.15 }).cyl([0, 0.3, 0], [0, 1.9, 0], 0.72, 0.6, 22);
    b.soft(0, 1.45, 0, 1.1, 0.85, 1.9, 0.16, 2);
    b.both(() => b.at({ y: 1.95, z: 1.15, rz: 0.2 }, () => {
      b.paint(color, { rough: 0.5, wear: 0.7, rust: 0.15 }).soft(0.1, 0, 0, 4.6, 0.3, 0.26, 0.06, 1);
      b.paint(0xc9cbc6, { rough: 0.4, wear: 0.4 });
      b.cyl([-2.5, -0.36, 0], [-0.7, -0.36, 0], 0.27, 0.27, 18);
      b.cyl([-0.7, -0.36, 0], [-0.45, -0.36, 0], 0.27, 0.19, 18);
      b.cyl([-0.45, -0.36, 0], [2.0, -0.36, 0], 0.19, 0.19, 18);
      b.cyl([2.0, -0.36, 0], [2.9, -0.36, 0], 0.19, 0.03, 18);
      b.paint(0x8d3a2c, { rough: 0.5 }).cyl([1.7, -0.36, 0], [1.82, -0.36, 0], 0.196, 0.196, 18);
      b.paint(0xb4b7b2, { rough: 0.45, wear: 0.4 });
      for (let i = 0; i < 4; i++) b.at({ x: -2.1, y: -0.36, rx: Math.PI / 4 + (i * Math.PI) / 2 }, () => b.box(0, 0.2, 0, 0.75, 0.5, 0.03, { bottom: true }));
      for (let i = 0; i < 4; i++) b.at({ x: 0.2, y: -0.36, rx: Math.PI / 4 + (i * Math.PI) / 2 }, () => b.box(0, 0.15, 0, 0.6, 0.34, 0.025, { bottom: true }));
    }));
  }));
  b.addShade([x - 1.4 * s, y, z - 1.3 * s], [x + 1.4 * s, y + 2 * s, z + 1.3 * s]);
}

/** gewölbte Schüssel, Front +X des eigenen Raums; w quer, h hoch */
export function dish(b: Builder, w: number, h: number, deep: number, color: number): void {
  const rows = (d: number): V3[][] => Array.from({ length: 5 }, (_, j) => Array.from({ length: 25 }, (_, i): V3 => {
    const [k, a] = [j / 4, (i / 24) * Math.PI * 2];
    return [deep * k * k + d, (Math.sin(a) * h * k) / 2, (Math.cos(a) * w * k) / 2];
  }));
  b.paint(color, { rough: 0.45, wear: 0.4 });
  b.surface(rows(0), { closed: true });
  b.surface(rows(-0.05).map((r) => [...r].reverse()), { closed: true });
  b.paint(0x4b5255, STEEL).cyl([0, 0, 0], [deep + h * 0.22, 0, 0], 0.035, 0.05, 8);
}
/** Feuerleitradar für Flugabwehrraketen: Sockel mit zwei grossen und zwei kleinen Schüsseln */
export function peelGroup(b: Builder, x: number, y: number, z: number, ry: number, color: number, s = 1): void {
  b.whole(() => b.at({ x, y, z, ry, s }, () => {
    b.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.9, 0], 0.95, 0.8, 24);
    b.paint(color, { rough: 0.5, wear: 0.7, rust: 0.12 }).soft(-0.3, 0.9, 0, 1.7, 1.7, 2.1, 0.18, 2);
    b.at({ x: 0.65, y: 1.7, z: -1.15 }, () => dish(b, 1.5, 3.1, 0.5, 0xb9bcb8));
    b.at({ x: 0.75, y: 2.7, z: 0.9 }, () => dish(b, 2.9, 1.4, 0.45, 0xb9bcb8));
    b.at({ x: 0.6, y: 1.25, z: 0.55 }, () => dish(b, 1.0, 1.0, 0.25, 0xb9bcb8));
  }));
  b.addShade([x - 1.2 * s, y, z - 1.4 * s], [x + 1 * s, y + 2.5 * s, z + 1.4 * s]);
}
/** Netzantenne: gewölbtes Gitter, Front +X, Mitte im Ursprung, dahinter ein Tragrahmen */
export function netAerial(b: Builder, w: number, h: number, color = 0x99a19f, nx = 13, ny = 5): void {
  const at = (u: number, v: number): V3 => [0.16 * w * u * u + 0.1 * h * v * v - 0.1 * w, (v * h * (1 - 0.35 * u * u)) / 2, (u * w) / 2];
  b.whole(() => {
    b.fine(() => {
      b.paint(color, { rough: 0.5, metal: 0.2, wear: 0.4 });
      for (let i = 0; i < nx; i++) b.tube(Array.from({ length: 5 }, (_, k) => at((i / (nx - 1)) * 2 - 1, k / 2 - 1)), 0.035, 5, { thin: true });
      for (let j = 0; j < ny; j++) b.tube(Array.from({ length: 11 }, (_, k) => at(k / 5 - 1, (j / (ny - 1)) * 2 - 1)), j === 0 || j === ny - 1 ? 0.06 : 0.035, 5, { thin: true });
    });
    b.paint(0x4b5255, STEEL).cyl([-0.1 * w, -h * 0.62, 0], [-0.1 * w, 0, 0], 0.13, 0.1, 12);
    for (const u of [-0.55, 0.55]) b.cyl([-0.1 * w - 0.25, -h * 0.3, 0], at(u, 0), 0.05, 0.04, 6);
    b.cyl([-0.1 * w, -h * 0.5, 0], [0.24 * w, -h * 0.42, 0], 0.05, 0.05, 7);
    b.soft(0.24 * w, -h * 0.46, 0, 0.3, 0.3, w * 0.16, 0.05, 1);
  });
}

/** Schornstein mit rundem Querschnitt: nach achtern geneigt (lean), nach aussen gekippt (out), schwarze Kappe */
export function stack(b: Builder, o: { x: number; z?: number; y0: number; y1: number; l: number; w: number; lean?: number; out?: number; color: number; cap?: number; n?: number; hit?: boolean }): void {
  const n = o.n ?? 2.5;
  const [z0, lean, out, cap] = [o.z ?? 0, o.lean ?? 0, o.out ?? 0, o.cap ?? 0.16];
  const ring = (y: number, k: number): V3[] => Array.from({ length: 37 }, (_, i): V3 => {
    const t = -(i / 36) * Math.PI * 2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const r = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n);
    const q = (y - o.y0) / (o.y1 - o.y0);
    return [o.x + (c * r * o.l * k) / 2 - lean * q, y, z0 + (s * r * o.w * k) / 2 + out * q];
  });
  const mid = mix(o.y1, o.y0, cap);
  b.whole(() => {
    b.paint(o.color, { rough: 0.5, wear: 0.8, panel: 0.35, rust: 0.2 });
    b.surface([ring(o.y0, 1.08), ring(mix(o.y0, mid, 0.14), 1), ring(mix(o.y0, mid, 0.6), 0.97), ring(mid, 0.95)], { closed: true });
    b.paint(0x17191a, { rough: 0.85, wear: 0.9 });
    b.surface([ring(mid, 0.98), ring(mix(mid, o.y1, 0.6), 0.99), ring(o.y1, 1.03)], { closed: true });
    b.surface([ring(o.y1, 1.03), ring(o.y1, 0.9)], { closed: true });
    b.surface([ring(o.y1, 0.9), ring(o.y1 - 0.5, 0.86)], { closed: true });
    b.paint(0x050606, { rough: 1 }).surface([ring(o.y1 - 0.5, 0.86), ring(o.y1 - 0.5, 0.02)], { closed: true });
    // Gitter über der Öffnung und Dampfrohr an der Vorderkante
    b.paint(0x2a2e30, STEEL);
    for (const k of [-0.5, 0, 0.5]) b.cyl([o.x - lean + (k * o.l) / 2, o.y1 + 0.02, z0 + out - o.w * 0.42], [o.x - lean + (k * o.l) / 2, o.y1 + 0.02, z0 + out + o.w * 0.42], 0.03, 0.03, 5);
    b.paint(0x70797c, STEEL).tube([[o.x + o.l * 0.54, o.y0, z0], [o.x + o.l * 0.5 - lean * 0.5, mix(o.y0, o.y1, 0.5), z0 + out * 0.5], [o.x + o.l * 0.5 - lean, o.y1 + 0.3, z0 + out]], 0.07, 8, { caps: true });
  }, o.x);
  b.addShade([o.x - o.l / 2, o.y0, z0 - o.w / 2], [o.x + o.l / 2, o.y1, z0 + o.w / 2]);
  if (o.hit !== false) b.addHit([o.x - o.l / 2 - Math.max(0, lean), o.y0, z0 - o.w / 2 + Math.min(0, out)], [o.x + o.l / 2, o.y1, z0 + o.w / 2 + Math.max(0, out)]);
}

/** Lüfter mit gebogenem Hals und weitem Mund, ry = Blickrichtung */
export function cowl(b: Builder, x: number, y: number, z: number, r: number, h: number, ry: number, color: number): void {
  b.whole(() => b.at({ x, y, z, ry }, () => {
    b.paint(color, { rough: 0.5, wear: 0.8, rust: 0.25 });
    b.tube([[0, 0, 0], [0, h * 0.6, 0], [0.05 * h, h * 0.86, 0], [r * 1.1, h, 0], [r * 2.0, h, 0]], r, 14, { radius: (t) => (t < 0.55 ? 0.8 : mix(0.8, 1.5, (t - 0.55) / 0.45)) });
    b.paint(0x3a2320, { rough: 0.95 }).cyl([r * 1.9, h, 0], [r * 1.97, h, 0], r * 1.42, r * 1.42, 16, 2);
  }));
}
/** Dreibeinmast: Pfahl mit zwei Stützen nach achtern */
export function tripod(b: Builder, x: number, y0: number, y1: number, back: number, wide: number, r: number, color: number): void {
  b.whole(() => {
    b.paint(color, { rough: 0.55, metal: 0.15, wear: 0.7, rust: 0.2 }).cyl([x, y0, 0], [x - 0.02 * (y1 - y0), y1, 0], r, r * 0.6, 14);
    b.both(() => b.cyl([x - back, y0, wide], [x - 0.016 * (y1 - y0), mix(y0, y1, 0.82), r * 0.4], r * 0.72, r * 0.5, 10));
    b.fine(() => { for (let i = 1; i < (y1 - y0) / 0.42; i++) b.cyl([x + r + 0.02, y0 + i * 0.42, -0.18], [x + r + 0.02, y0 + i * 0.42, 0.18], 0.018, 0.018, 4, 0); });
  }, x);
}
/** runde Bullaugen in der Seitenwand eines Aufbaus */
export function lights(b: Builder, h: HouseSpec, y: number, xs: readonly number[], r = 0.17, lit = 0.35): void {
  b.both(() => {
    for (const x of xs) b.at(onSide(h, x, y), () => {
      b.paint(0x3a4144, STEEL).cyl([0, 0, -0.05], [0, 0, 0.035], r * 1.3, r * 1.3, 14, 2);
      b.glass(b.rnd() < lit ? 0.6 + b.rnd() * 0.4 : 0).cyl([0, 0, -0.05], [0, 0, 0.05], r, r, 14, 2);
    });
  });
}
/** Munitionskiste, Spind oder Lüfterkasten auf Deck */
export function locker(b: Builder, x: number, y: number, z: number, l: number, h: number, w: number, color: number): void {
  b.paint(color, { rough: 0.55, wear: 0.9, rust: 0.25 }).soft(x, y, z, l, h, w, 0.05, 1);
  b.addShade([x - l / 2, y, z - w / 2], [x + l / 2, y + h, z + w / 2]);
}
/** Raketenwerfer gegen U-Boote: zwölf Rohre im Hufeisen auf einem Drehsockel */
export function rocketRing(b: Builder, x: number, y: number, z: number, ry: number, color: number, s = 1): void {
  b.whole(() => b.at({ x, y, z, ry, s }, () => {
    b.paint(0x4a5155, STEEL).cyl([0, 0, 0], [0, 0.5, 0], 0.95, 0.85, 22);
    b.paint(color, { rough: 0.5, wear: 0.7, rust: 0.15 }).cyl([0, 0.5, 0], [0, 1.2, 0], 0.55, 0.5, 18);
    b.at({ y: 1.55, rz: 0.12 }, () => {
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI * 0.3 + (i / 11) * Math.PI * 1.6;
        const [cy, cz] = [Math.sin(a) * 0.68, Math.cos(a) * 0.68];
        b.paint(color, { rough: 0.5, wear: 0.7, rust: 0.15 }).cyl([-0.8, cy, cz], [1.0, cy, cz], 0.15, 0.15, 10);
        b.paint(DARK, { rough: 1 }).cyl([1.0, cy, cz], [1.012, cy, cz], 0.12, 0.12, 10, 2);
      }
      b.paint(0x4a5155, STEEL).cyl([-0.35, 0, 0], [0.35, 0, 0], 0.55, 0.55, 18);
    });
  }));
  b.addShade([x - s, y, z - s], [x + s, y + 1.6 * s, z + s]);
}
/** Runde Startzellen im Deck: Trommel mit acht Klappen */
export function drumCell(b: Builder, x: number, y: number, z: number, r: number, color: number): void {
  b.whole(() => {
    b.paint(0x565f62, STEEL).cyl([x, y, z], [x, y + 0.16, z], r, r * 0.97, 28, 2);
    b.paint(color, { rough: 0.5, wear: 0.8, rust: 0.12 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.cyl([x + Math.cos(a) * r * 0.67, y + 0.16, z + Math.sin(a) * r * 0.67], [x + Math.cos(a) * r * 0.67, y + 0.3, z + Math.sin(a) * r * 0.67], r * 0.235, r * 0.21, 14, 2);
    }
    b.cyl([x, y + 0.16, z], [x, y + 0.26, z], r * 0.3, r * 0.26, 16, 2);
  });
}
/** Liegender Kranausleger aus Gitterwerk zwischen zwei Punkten */
export function boom(b: Builder, a: V3, c: V3, w0: number, w1: number, color: number, bays = 9): void {
  const [dx, dy] = [c[0] - a[0], c[1] - a[1]];
  const l = Math.hypot(dx, dy);
  const up: V3 = [-dy / l, dx / l, 0];
  const at = (t: number, u: number, v: number): V3 => { const w = mix(w0, w1, t) / 2; return [mix(a[0], c[0], t) + up[0] * u * w, mix(a[1], c[1], t) + up[1] * u * w, mix(a[2], c[2], t) + v * w]; };
  const corners: readonly P2[] = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
  b.whole(() => {
    b.paint(color, { rough: 0.55, metal: 0.15, wear: 0.8, rust: 0.3 });
    for (const [u, v] of corners) b.cyl(at(0, u, v), at(1, u, v), 0.09, 0.07, 6);
    for (let i = 0; i < bays; i++) for (let k = 0; k < 4; k++) {
      const [p, q] = [corners[k]!, corners[(k + 1) % 4]!];
      b.cyl(at(i / bays, p[0], p[1]), at((i + 1) / bays, q[0], q[1]), 0.045, 0.045, 4, 0);
    }
    b.paint(0x1d2022, STEEL).cyl(at(1, 0, 0), [c[0], c[1] - 1.3, c[2]], 0.03, 0.03, 5);
    b.soft(c[0], c[1] - 1.7, c[2], 0.3, 0.45, 0.24, 0.06, 1);
  });
}
/** Trommelantenne mit Rippen (Funkfeuer für die eigenen Flieger) */
export function drum(b: Builder, x: number, y: number, z: number, r: number, h: number, color = 0xa9afac, ribs = 5): void {
  b.whole(() => {
    b.paint(color, { rough: 0.45, wear: 0.4 }).cyl([x, y, z], [x, y + h, z], r, r, 32);
    b.paint(0x59625f, STEEL);
    for (let i = 0; i <= ribs; i++) b.cyl([x, y + (i / ribs) * h - 0.06, z], [x, y + (i / ribs) * h + 0.06, z], r * 1.05, r * 1.05, 32);
  });
}
