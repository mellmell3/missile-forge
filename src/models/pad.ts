/**
 * Startplatz am Meer: Sockel mit Flammengraben, Turm mit schwenkbaren Armen, Wasserturm, Lichtmasten, Montagehalle.
 * Drei Orte: Sandinsel, Felsküste, Plattform auf Stelzen.
 * Örtlich: +X zum Meer (Flugrichtung), +Y oben, +Z zur Kamera. Ursprung unter der Rakete auf Meereshöhe. Erfundene Anlage.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, PointLight, Vector3 } from 'three';
import { blank, grain, groundMaterial, surfMaterial } from './base-ground.ts';
import { LANDING, PAD } from '../core/landing.ts';
import type { SiteId } from '../core/sites.ts';
import { Builder, mix, random, smooth, type V3 } from './ship-build.ts';
import { crane, lattice, louvre, rail, stairs, STEEL } from './ship-kit.ts';
import { createLamps, createShipMaterials, type Lamp } from './ship-material.ts';
import { RED, WARM } from './ship-types.ts';

/** Heck der Rakete über dem Meer */
export const PAD_TOP = 14.6;
const GROUND = 3;
/** so viel höher als am Land steht die Plattform auf ihren Beinen */
export const liftOf = (place: SiteId): number => (place === 'sea' ? 15 : 0);
const DECK = 12;
/** Achse des Turms */
const TOWER = -15;

export interface Pad {
  group: Group;
  /** wo der Dampf aus dem Graben kommt, örtlich */
  vents: readonly Vector3[];
  /** Arme: 0 = an der Rakete … 1 = weggeschwenkt; fire = Feuerschein 0…1 */
  update(arms: number, fire: number, time: number): void;
  dispose(): void;
}

const CONCRETE = { rough: 0.92, wear: 0.9, panel: 0.35, rust: 0.05 } as const;
const PAINTED = { rough: 0.6, metal: 0.1, wear: 0.75, rust: 0.3 } as const;
const OXIDE = 0x7a4436;

/** Küste: flache Sandinsel mit Gestrüpp, oder raue Felsküste mit Klippen und Hügeln dahinter; davor Brandung */
function island(rocky: boolean) {
  const rnd = random(rocky ? 131 : 77);
  const lattice64 = new Float32Array(64 * 64).map(() => rnd());
  const noise = (x: number, z: number): number => {
    const [u, v] = [((x % 64) + 64) % 64, ((z % 64) + 64) % 64];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [smooth(0, 1, u - i), smooth(0, 1, v - j)];
    const at = (p: number, q: number) => lattice64[(q % 64) * 64 + (p % 64)]!;
    return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
  };
  const inlandAt = (x: number, z: number): number => {
    const edge = noise(x / 90 + 7, z / 90) * 110 + noise(x / 31, z / 31) * 26;
    return Math.min(150 - x - edge * 0.7, x + 960 - edge, 830 - Math.abs(z) - edge * 1.6);
  };
  const spot = LANDING.cape;
  const [nx, nz] = [220, 190];
  const pos: number[] = [];
  const shore: number[] = [];
  const index: number[] = [];
  const flatSea: number[] = [];
  const depth: number[] = [];
  const surfIndex: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    // in der Mitte feiner; der Rand liegt draussen im Wasser
    const [s, t] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1];
    const x = -420 + 480 * s * (0.35 + 0.65 * Math.abs(s)) * 1.36;
    const z = 960 * t * (0.3 + 0.7 * Math.abs(t));
    const inland = inlandAt(x, z);
    flatSea.push(x, 0.55, z);
    depth.push(-inland * 0.8, 0);
    // auch rund um den Landeplatz und seine Zufahrt ist es eben
    // davor auch, dort steht die Kamera
    const front = Math.min(170, Math.max(0, z - spot.z));
    const clear = smooth(40, 95, Math.hypot(x - spot.x + front * 0.3, z - spot.z - front)) * (z > 0 && z < spot.z ? smooth(12, 40, Math.abs(x - spot.x)) : 1);
    const flat = smooth(95, 135, Math.hypot(x, z)) * clear;
    // unter den Platten liegt der Boden tiefer, sonst schimmert er von weit oben durch
    const under = 1.6 * (Math.max(smooth(75, 66, Math.hypot(x, z)), smooth(24, 15, Math.hypot(x - spot.x, z - spot.z))));
    if (rocky) {
      const free = smooth(110, 230, Math.hypot(x * 0.8, z)) * clear;
      // Zufahrt bleibt flach
      const road = 1 - smooth(60, 22, Math.abs(z)) * smooth(-40, -90, x);
      const rough = Math.abs(noise(x / 40 + 11, z / 40) - 0.5) * 2;
      const crag = (1 - rough) * 15 + noise(x / 13, z / 13) * 5 + noise(x / 5 + 3, z / 5) * 1.6;
      const hill = smooth(-260, -900, x) * (60 + 90 * noise(x / 210 + 2, z / 210)) * smooth(0, 160, inland) * smooth(70, 260, Math.abs(z + 30)) * (z > 0 ? smooth(60, 200, Math.hypot(x - spot.x, z - spot.z)) : 1);
      pos.push(x, Math.min(GROUND - 0.25, -5 + inland * 0.34) + (crag * smooth(2, 46, inland) * free + hill) * road - under, z);
      const bare = Math.min(1, smooth(0.35, 0.7, noise(x / 9 + 40, z / 9) * 0.7 + rough * 0.4) * (0.35 + 0.65 * free) + smooth(40, 14, inland));
      shore.push(inland, bare, noise(x / 120 + 1, z / 120 + 4));
      continue;
    }
    const dune = (noise(x / 24, z / 24) * 1.7 + noise(x / 9, z / 9) * 0.5) * flat * smooth(6, 70, inland);
    pos.push(x, Math.min(GROUND - 0.25, -3 + inland * 0.09) + dune - under, z);
    // breiter Strand: Der Boden hält ihn für näher am Wasser, als er ist
    const scrub = smooth(0.36, 0.62, noise(x / 17 + 30, z / 17) * 0.6 + noise(x / 5, z / 5 + 9) * 0.4);
    shore.push(inland * 0.36, scrub * (0.4 + 0.6 * flat), noise(x / 120 + 1, z / 120 + 4) * 0.7 + 0.3);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    const near = [a, a + 1, a + nx + 1, a + nx + 2].map((n) => depth[n * 2]! / -0.8);
    if (near.some((d) => d > -60)) index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    if (near.some((d) => d > -130 && d < 12)) surfIndex.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('shore', new BufferAttribute(new Float32Array(shore), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const [tile, none] = [grain(), blank()];
  const material = groundMaterial({ pave: none, mask: none, tile, area: { x: 9e4, z: 9e4, w: 1, h: 1 } }, rocky);
  const land = new Mesh(g, material);
  land.receiveShadow = true;
  const w = new BufferGeometry();
  w.setAttribute('position', new BufferAttribute(new Float32Array(flatSea), 3));
  w.setAttribute('depth', new BufferAttribute(new Float32Array(depth), 2));
  w.setIndex(surfIndex);
  const surf = surfMaterial(tile);
  const water = new Mesh(w, surf.material);
  water.renderOrder = 950;
  return {
    meshes: [land, water],
    update: (time: number) => { surf.uTime.value = time; },
    dispose() {
      for (const x of [g, w, material, surf.material, tile, none]) x.dispose();
    }
  };
}

/** Plattform auf hoher See: Deck auf dicken Beinen, Verstrebungen, Hubschrauberdeck, Wohnblock, Kräne */
function rig(b: Builder, lamps: Lamp[]): void {
  const [x0, x1, z0, z1] = [-118, 62, -74, 74];
  const mid = (x0 + x1) / 2;
  const low = -15 - liftOf('sea');
  b.paint(0x4b5150, { ...PAINTED, panel: 0.8, rust: 0.5 }).box(mid, GROUND - 5, 0, x1 - x0, 5, z1 - z0, { bottom: true });
  b.paint(0x474d4c, { ...PAINTED, panel: 1.2, wear: 1, rust: 0.35 }).box(mid, GROUND - 0.02, 0, x1 - x0 - 1, 0.12, z1 - z0 - 1);
  // Fahrwege und Kreis um den Sockel in verblasstem Gelb
  b.paint(0x9c8438, { ...PAINTED, wear: 1 });
  for (const z of [-21, 21]) for (let x = x0 + 40; x < x1 - 6; x += 9) b.box(x, GROUND + 0.1, z, 6, 0.03, 0.5);
  for (const x of [-34, 40]) for (let z = z0 + 6; z < z1 - 6; z += 9) b.box(x, GROUND + 0.1, z, 0.5, 0.03, 6);
  // dicke Beine, unten rostig, dazwischen Streben
  const legs = [x0 + 16, mid, x1 - 16];
  const sides = [z0 + 14, z1 - 14];
  b.paint(0xa08a3c, { ...PAINTED, rust: 0.5, wear: 1 });
  for (const x of legs) for (const z of sides) b.cyl([x, low + 13, z], [x, GROUND - 4.8, z], 5.2, 5.2, 28);
  b.paint(0x4a3a28, { ...STEEL, rust: 0.9, wear: 1 });
  for (const x of legs) for (const z of sides) b.cyl([x, low, z], [x, low + 18.5, z], 5.35, 5.35, 28);
  b.paint(0x4c5252, { ...STEEL, rust: 0.5 });
  for (const z of sides) for (let i = 0; i < 2; i++) {
    b.cyl([legs[i]!, low + 20, z], [legs[i + 1]!, low + 20, z], 1.3, 1.3, 12);
    b.cyl([legs[i]!, low + 20, z], [legs[i + 1]!, GROUND - 5, z], 0.9, 0.9, 10);
    b.cyl([legs[i]!, GROUND - 5, z], [legs[i + 1]!, low + 20, z], 0.9, 0.9, 10);
  }
  for (const x of legs) b.cyl([x, low + 20, sides[0]!], [x, low + 20, sides[1]!], 1.3, 1.3, 12);
  // Rohre unter dem Rand
  b.paint(0x8b8f8c, { rough: 0.5, metal: 0.4, wear: 0.8 });
  for (const y of [1.2, 2.2]) for (const z of [z0 - 0.7, z1 + 0.7]) b.cyl([x0 + 3, GROUND - y - 1, z], [x1 - 3, GROUND - y - 1, z], 0.32, 0.32, 8);
  // Behälter, in Reihen gestapelt
  const box = random(91);
  const paints = [0x6d3a30, 0x52594f, 0x4c5b66, 0x8b887c, 0x7a6a3c];
  for (let i = 0; i < 9; i++) for (let k = 0; k < (box() > 0.55 ? 2 : 1); k++) {
    b.paint(paints[Math.floor(box() * paints.length)]!, { ...PAINTED, panel: 0.25, rust: 0.45, wear: 1 }).box(-6 + (i % 3) * 13, GROUND + 0.1 + k * 2.65, z1 - 9 - Math.floor(i / 3) * 3.4, 12, 2.6, 2.44, { bottom: true });
  }
  // zwei Drehkräne am Rand
  for (const [x, z, way] of [[x1 - 9, z0 + 10, 1], [x0 + 52, z1 - 10, -1]] as const) b.at({ x, z }, () => {
    b.paint(0x9c8438, { ...PAINTED, wear: 1 }).cyl([0, GROUND, 0], [0, GROUND + 15, 0], 1.7, 1.4, 16);
    b.paint(0x8d9089, { ...PAINTED, panel: 0.5 }).box(0, GROUND + 15, 0, 5, 3.6, 4.4, { bottom: true });
    b.paint(0x9c8438, { ...PAINTED, wear: 1 });
    const tip: V3 = [-26 * way, GROUND + 34, 9 * way];
    for (const e of [-1, 1]) b.cyl([0, GROUND + 17.5, e], [tip[0], tip[1], tip[2] + e * 0.4], 0.24, 0.16, 6);
    for (let n = 1; n < 12; n++) {
      const t = n / 12;
      b.cyl([tip[0] * t, GROUND + 17.5 + 16.5 * t, tip[2] * t - (1 - t * 0.6)], [tip[0] * (t + 0.06), GROUND + 17.5 + 16.5 * (t + 0.06), tip[2] * (t + 0.06) + (1 - t * 0.6)], 0.09, 0.09, 5, 0);
    }
    b.cyl([0, GROUND + 18.6, 0], [0, GROUND + 27, 0], 0.4, 0.2, 6);
    b.cyl([0, GROUND + 27, 0], tip, 0.07, 0.07, 5);
    b.cyl(tip, [tip[0], GROUND + 13, tip[2]], 0.06, 0.06, 5);
  });
  rail(b, [[x0, GROUND, z1 - 0.5], [x1, GROUND, z1 - 0.5], [x1, GROUND, z0 + 0.5], [x0, GROUND, z0 + 0.5], [x0, GROUND, z1 - 0.5]], { h: 1.2, step: 4, wires: 2, r: 0.06 });
  // Wohnblock und Kommandostand ganz links
  b.at({ x: -98, z: -34 }, () => {
    for (let i = 0; i < 4; i++) {
      b.paint(i % 2 ? 0x9b9d95 : 0x8d9089, { ...PAINTED, panel: 0.7 }).box(0, GROUND + i * 5, 0, 30 - i * 2, 4.9, 52 - i * 3, { bottom: true });
      b.paint(0x1c2528, { rough: 0.15, metal: 0.3 });
      for (let k = 0; k < 9; k++) b.box(15.05 - i, GROUND + 1.9 + i * 5, -20 + k * 5, 0.2, 1.5, 2.6, { bottom: true });
    }
    b.paint(0x7c8386, STEEL).cyl([-6, GROUND + 20, 8], [-6, GROUND + 42, 8], 0.5, 0.15, 8);
    lamps.push({ x: -104, y: GROUND + 42.4, z: -26, color: RED, size: 1.8 }, { x: -82, y: GROUND + 15, z: -34, color: WARM, size: 1.2 });
  });
  // Hubschrauberdeck
  b.at({ x: -100, z: 48 }, () => {
    b.paint(0x4a5150, { ...PAINTED, wear: 1 }).cyl([0, GROUND + 7, 0], [0, GROUND + 8, 0], 17, 17, 8);
    b.paint(0xbfc0b8, PAINTED);
    for (const x of [-3.4, 3.4]) b.box(x, GROUND + 8, 0, 1.2, 0.05, 10);
    b.box(0, GROUND + 8, 0, 6.8, 0.05, 1.2);
    b.paint(0x4c5252, STEEL);
    for (const [x, z] of [[-9, -9], [9, -9], [9, 9], [-9, 9]] as const) b.cyl([x, GROUND, z], [x * 1.15, GROUND + 7, z * 1.15], 0.6, 0.6, 8);
  });
}

/** Landeplatz: Betonscheibe an Land, auf See ein Lastkahn mit eigenem Deck. Ring und Kreuz zeigen die Mitte */
function landing(b: Builder, lamps: Lamp[], place: SiteId): void {
  const spot = LANDING[place];
  const y = spot.y - liftOf(place);
  b.at({ x: spot.x, z: spot.z }, () => {
    if (spot.land) {
      b.paint(0x8b8981, CONCRETE).cyl([0, 0.4, 0], [0, y, 0], PAD.half + 10, PAD.half + 8, 64, 2);
      b.paint(0x716f68, { ...CONCRETE, wear: 1, panel: 0.6 }).cyl([0, y - 0.1, 0], [0, y + 0.05, 0], PAD.half, PAD.half, 64, 2);
      b.paint(0x5d5b55, { ...CONCRETE, wear: 1 }).box(0, 1.9, -spot.z / 2 - 6, 11, 1.02, spot.z - 40);
      // Wasserwerfer gegen den Brand danach
      for (const [x, z] of [[-31, -14], [31, 14]] as const) {
        b.paint(0x7c2f24, PAINTED).cyl([x, y, z], [x, y + 1.8, z], 0.5, 0.4, 12);
        b.cyl([x, y + 1.9, z], [x - Math.sign(x) * 2.6, y + 2.7, z * 0.94], 0.24, 0.15, 10);
      }
    } else {
      const [w, d] = [PAD.half * 2 + 34, PAD.half * 2 + 6];
      const low = y - spot.y - 3;
      b.paint(0x3d4446, { ...PAINTED, panel: 0.8, rust: 0.6 }).prism([[-w / 2, d / 2 - 5], [-w / 2 + 6, d / 2], [w / 2 - 6, d / 2], [w / 2, d / 2 - 5], [w / 2, 5 - d / 2], [w / 2 - 6, -d / 2], [6 - w / 2, -d / 2], [-w / 2, 5 - d / 2]], low, y - 0.05);
      b.paint(0x4a5052, { ...PAINTED, panel: 1.2, wear: 1, rust: 0.3 }).box(0, y - 0.05, 0, w - 13, 0.1, d - 1);
      // an beiden Enden Wände, dahinter Aggregate
      for (const s of [-1, 1]) {
        b.paint(0x596063, { ...PAINTED, panel: 0.5 }).box(s * (w / 2 - 8), y, 0, 0.8, 5.4, d - 14, { bottom: true });
        b.paint(0x8d9089, { ...PAINTED, panel: 0.4 }).box(s * (w / 2 - 4.4), y, -9, 5, 4.4, 9, { bottom: true });
        b.paint(0x6d3a30, { ...PAINTED, rust: 0.45 }).box(s * (w / 2 - 4.4), y, 7, 4.6, 2.6, 7, { bottom: true });
      }
    }
    const ring = (r: number, wide: number, color: number, n = 72) => {
      b.paint(color, { rough: 0.7, wear: 1 });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        b.at({ x: Math.cos(a) * r, z: Math.sin(a) * r, ry: -a }, () => b.box(0, y + 0.06, 0, wide, 0.05, (2 * Math.PI * r) / n + 0.05));
      }
    };
    ring(PAD.half - 2, 1.3, 0xc4c2b4);
    ring(PAD.dot, 0.9, 0xb99a3a, 40);
    b.paint(0xc4c2b4, { rough: 0.7, wear: 1 });
    for (const a of [Math.PI / 4, -Math.PI / 4]) b.at({ ry: a }, () => b.box(0, y + 0.06, 0, 8.6, 0.05, 1.1));
    // Russ von früheren Landungen
    b.paint(0x3c3a37, { rough: 0.95, wear: 1 });
    for (let i = 0; i < 7; i++) b.at({ x: Math.cos(i * 2.4) * (3 + i * 1.6), z: Math.sin(i * 2.4) * (3 + i * 1.6), ry: i }, () => b.box(0, y + 0.055, 0, 2.4 + (i % 3), 0.02, 0.5));
    for (let i = 0; i < 12; i++) lamps.push({ x: spot.x + Math.cos((i / 12) * Math.PI * 2) * (PAD.half + 1), y: y + 0.7, z: spot.z + Math.sin((i / 12) * Math.PI * 2) * (PAD.half + 1), color: i % 3 ? WARM : RED, size: 0.9 });
  });
}

function works(b: Builder, lamps: Lamp[], tall: number, place: SiteId): void {
  const sea = place === 'sea';
  if (sea) rig(b, lamps);
  // Platte, Zufahrt
  else {
  b.paint(0x8b8981, CONCRETE).cyl([0, 0, 0], [0, GROUND, 0], 78, 76, 48, 2);
  b.paint(0x5d5b55, { ...CONCRETE, wear: 1 }).box(-330, 1.8, 0, 520, 1.02, 17);
  }
  // Sockel: vier Pfeiler und ein Ring, darunter läuft der Graben von links nach rechts durch
  b.paint(0x98968d, CONCRETE);
  for (const x of [-10, 10]) for (const z of [-10, 10]) b.prism([[x - 4, z + 4], [x + 4, z + 4], [x + 4, z - 4], [x - 4, z - 4]], GROUND - 0.2, DECK - 2);
  for (const z of [-9.4, 9.4]) b.box(0, DECK - 2, z, 30, 2, 10.6, { bottom: true });
  for (const x of [-9.6, 9.6]) b.box(x, DECK - 2, 0, 10.8, 2, 8.2, { bottom: true });
  // Wangen des Grabens und Umlenkkeil aus Stahl
  for (const z of [-6.6, 6.6]) for (const s of [-1, 1]) b.box(s * 31, GROUND - 0.2, z, 34, 3.4, 1.6);
  b.paint(0x4d4a46, { ...STEEL, rust: 0.7, wear: 1 }).surface([-5.6, 5.6].map((z) => Array.from({ length: 13 }, (_, i): V3 => {
    const t = i / 6 - 1;
    return [t * 13, GROUND + 0.1 + 7 * (1 - Math.abs(t)) ** 1.7, z];
  })));
  // Auflager: Ring auf vier Böcken
  b.paint(0x555c5f, STEEL);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.cyl([Math.cos(a) * 4.6, DECK, Math.sin(a) * 4.6], [Math.cos(a) * 2.5, PAD_TOP + 0.3, Math.sin(a) * 2.5], 0.42, 0.3, 10);
    b.box(Math.cos(a) * 4.7, DECK, Math.sin(a) * 4.7, 1.8, 0.7, 1.8);
  }
  const loop = (y: number, r: number): V3[] => Array.from({ length: 33 }, (_, i): V3 => [Math.cos((i / 16) * Math.PI) * r, y, Math.sin((i / 16) * Math.PI) * r]);
  b.tube(loop(PAD_TOP - 1.6, 3.4), 0.28, 8, { closed: true });
  b.paint(0x9aa0a0, { rough: 0.4, metal: 0.6, wear: 0.6 }).tube(loop(DECK + 0.5, 6.6), 0.22, 8, { closed: true });
  rail(b, [[-15, DECK, 14.4], [15, DECK, 14.4], [15, DECK, -14.4], [-15, DECK, -14.4]], { h: 1.2, step: 3, wires: 2, r: 0.05 });
  stairs(b, 17.5, GROUND, 11, DECK, 9, 1.4);

  // Turm: Fachwerk mit Bühnen, Aufzug, Kran
  const top = PAD_TOP + tall + 9;
  lattice(b, TOWER, DECK, top, 3.7, 3.4, OXIDE, Math.round((top - DECK) / 6.6));
  b.paint(0x5c6467, { ...PAINTED, panel: 0.5 }).box(TOWER - 1.3, DECK, 0, 2.2, top - DECK + 1.5, 2.6);
  b.paint(0x9aa0a0, { rough: 0.45, metal: 0.4, wear: 0.6 });
  for (const z of [-1.9, -1.5, 2]) b.cyl([TOWER + 1.6, DECK, z], [TOWER + 1.6, top - 3, z], 0.16, 0.16, 8);
  for (let y = DECK + 9; y < top; y += 9) {
    b.paint(OXIDE, PAINTED).box(TOWER, y, 0, 8.6, 0.3, 9.2, { bottom: true });
    rail(b, [[TOWER - 4.3, y + 0.3, 4.6], [TOWER + 4.3, y + 0.3, 4.6], [TOWER + 4.3, y + 0.3, -4.6], [TOWER - 4.3, y + 0.3, -4.6]], { h: 1.1, step: 2.1, wires: 2, r: 0.045, color: 0x8d8f8a });
  }
  crane(b, TOWER, top, 0, 13, OXIDE);
  b.paint(0x7c8386, STEEL).cyl([TOWER - 2, top, 0], [TOWER - 2, top + 13, 0], 0.16, 0.05, 6);
  lamps.push({ x: TOWER - 2, y: top + 13.2, z: 0, color: RED, size: 1.6 }, { x: TOWER, y: top - 8, z: 4.8, color: WARM, size: 1.1 }, { x: TOWER, y: DECK + 14, z: 4.8, color: WARM, size: 1.1 });

  // Lichtmasten
  for (const [x, z] of [[44, 50], [44, -52], [-48, 54], [-46, -56]] as const) {
    b.at({ z }, () => lattice(b, x, GROUND, 40, 1.5, 0.7, 0x6d7375, 6));
    b.paint(0x43494b, STEEL).box(x, 40, z, 5, 2.4, 1.2, { bottom: true });
    for (const k of [-1.6, 0, 1.6]) lamps.push({ x: x + k, y: 41.2, z, color: WARM, size: 1.7 });
  }
  if (sea) {
    // Tanks stehen hier dicht am Rand
    b.paint(0xb4b5ae, { ...PAINTED, wear: 0.6 });
    for (const [x, z, r] of [[-56, -52, 6.4], [-38, -54, 6.4], [-54, 50, 5]] as const) {
      b.ball([x, GROUND + r + 1.4, z], r, r, r, 28, 16);
      for (let i = 0; i < 6; i++) b.cyl([x + Math.cos(i * 1.047) * r * 0.86, GROUND, z + Math.sin(i * 1.047) * r * 0.86], [x + Math.cos(i * 1.047) * r * 0.94, GROUND + r + 1, z + Math.sin(i * 1.047) * r * 0.94], 0.26, 0.26, 7);
    }
    return;
  }
  // Wasserturm
  b.at({ x: -62, z: -44 }, () => {
    b.paint(0xa3a39b, { ...PAINTED, panel: 0.3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.cyl([Math.cos(a) * 6.4, GROUND, Math.sin(a) * 6.4], [Math.cos(a) * 5.2, 40, Math.sin(a) * 5.2], 0.42, 0.42, 8);
      for (const y of [15, 27]) b.cyl([Math.cos(a) * 6, y, Math.sin(a) * 6], [Math.cos(a + 1.047) * 6, y, Math.sin(a + 1.047) * 6], 0.18, 0.18, 6);
    }
    b.cyl([0, GROUND, 0], [0, 38, 0], 0.9, 0.9, 14);
    b.ball([0, 45, 0], 9.2, 7.2, 9.2, 32, 18);
    lamps.push({ x: -62, y: 53, z: -44, color: RED, size: 1.2 });
  });
  // Tanks für die Treibstoffe
  b.paint(0xb4b5ae, { ...PAINTED, wear: 0.6 });
  for (const [x, z, r] of [[-30, -92, 7], [-50, -98, 7], [-26, 92, 5.4]] as const) {
    b.ball([x, GROUND + r + 1.4, z], r, r, r, 28, 16);
    for (let i = 0; i < 6; i++) b.cyl([x + Math.cos(i * 1.047) * r * 0.86, GROUND - 1, z + Math.sin(i * 1.047) * r * 0.86], [x + Math.cos(i * 1.047) * r * 0.94, GROUND + r + 1, z + Math.sin(i * 1.047) * r * 0.94], 0.26, 0.26, 7);
  }
  b.paint(0x9aa0a0, { rough: 0.45, metal: 0.4, wear: 0.6 });
  for (const z of [-1, 1]) b.tube([[-30, GROUND + 1.2, z * 84], [-26, GROUND + 1.2, z * 60], [-24, GROUND + 1.2, z * 20], [-16, GROUND + 1.4, z * 14]], 0.3, 8);

  // Bunker, Werkstätten, Montagehalle mit hohen Toren
  b.at({ x: -190, z: 74 }, () => {
    b.paint(0x86847b, CONCRETE).cyl([0, 1, 0], [0, 5, 0], 15, 14, 32);
    b.ball([0, 4.6, 0], 13.6, 4.4, 13.6, 32, 10, 90);
    lamps.push({ x: -190, y: 10, z: 74, color: WARM, size: 1 });
  });
  for (const [x, z, w, d, t] of [[-250, -60, 40, 20, 9], [-300, -88, 28, 18, 7], [-270, 62, 34, 16, 8]] as const) {
    b.paint(0x8e9088, { ...PAINTED, panel: 0.6 }).box(x, 1.5, z, w, t, d);
    b.paint(0x50565a, { ...PAINTED, panel: 0.3 }).box(x, 1.5 + t, z, w + 1, 0.7, d + 1, { bottom: true });
    louvre(b, x + w * 0.2, 4, z + d / 2 + 0.05, 0, 5, 2.4);
  }
  b.at({ x: -560, z: -70 }, () => {
    b.paint(0x9a9c95, { ...PAINTED, panel: 0.9, rust: 0.12 }).box(0, 1, 0, 78, 84, 92);
    b.paint(0x70757a, { ...PAINTED, panel: 0.5 });
    for (const z of [-23, 23]) for (let i = 0; i < 7; i++) b.box(39.3, 6 + i * 10.4, z, 0.8, 10, 22, { bottom: true });
    b.paint(0x3d4347, PAINTED).box(0, 85, 0, 79.5, 2, 93.5, { bottom: true });
    b.paint(0x8b8d86, { ...PAINTED, panel: 0.8 }).box(-8, 1, 74, 60, 30, 56);
    for (const [x, z] of [[-36, -44], [36, 44], [36, -44]] as const) lamps.push({ x: -560 + x, y: 90, z: -70 + z, color: RED, size: 2.2 });
  });
}

export function createPad(tall: number, joints: readonly number[], place: SiteId = 'cape'): Pad {
  const lamps: Lamp[] = [];
  const b = new Builder(53);
  works(b, lamps, tall, place);
  landing(b, lamps, place);
  b.bakeShade((_x, y) => Math.max(0, y - GROUND), 3);
  // auf See fängt der Rost an den Beinen erst weit unten an
  const mats = createShipMaterials({ bottom: 0x6b675d, bootTop: -60, frame: 6, tear: 1 });
  const { material } = mats.halves[0];
  const group = new Group();
  group.name = 'pad';
  const solid = (from: Builder): Mesh => {
    const mesh = new Mesh(from.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const land = place === 'sea' ? null : island(place === 'west');
  const flood = createLamps(lamps, mats.uniforms.uPower);
  const main = solid(b);
  if (land) group.add(...land.meshes);
  group.add(main, flood);

  // Arme: greifen vom Turm an die Rakete, abwechselnd nach beiden Seiten weg
  const arms = joints.map((y, i) => {
    const arm = new Builder(60 + i);
    const long = -TOWER - 3.6 - 2.5;
    arm.paint(OXIDE, PAINTED);
    for (const z of [-0.8, 0.8]) for (const h of [0, 1.9]) arm.box(long / 2, h, z, long, 0.2, 0.2, { bottom: true });
    for (let k = 0; k <= 5; k++) for (const z of [-0.8, 0.8]) {
      arm.box((long * k) / 5, 0, z, 0.16, 2, 0.16, { bottom: true });
      if (k < 5) arm.cyl([(long * k) / 5, 0.1, z], [(long * (k + 1)) / 5, 1.95, z], 0.07, 0.07, 5, 0);
    }
    arm.paint(0x767b7a, STEEL).box(long / 2, 0.16, 0, long, 0.1, 1.6, { bottom: true });
    arm.paint(0xb0b1aa, PAINTED).soft(long - 0.7, 0.3, 0, 1.7, 1.9, 2, 0.2, 2);
    arm.paint(0x24282a, { rough: 0.8 }).tube([[0, 2, 0.4], [long * 0.4, 1.6, 0.5], [long * 0.8, 2.2, 0.4], [long, 1.6, 0.3]], 0.14, 6);
    const mesh = solid(arm);
    mesh.position.set(TOWER + 3.6, y, 0);
    group.add(mesh);
    return { mesh, way: i % 2 ? 1 : -1 };
  });
  group.position.y = liftOf(place);
  const flame = new PointLight(0xffa050, 0, 260, 1.7);
  flame.position.set(0, PAD_TOP - 5, 0);
  group.add(flame);
  return {
    group,
    vents: [new Vector3(46, 7, 0), new Vector3(-44, 7, 0), new Vector3(24, 8, 0), new Vector3(-22, 8, 0)],
    update(open, fire, time) {
      land?.update(time);
      const t = open * open * (3 - 2 * open);
      for (const { mesh, way } of arms) mesh.rotation.y = way * t * 1.75;
      flame.intensity = fire ? 17_000 * fire * (0.86 + 0.14 * Math.sin(time * 61) * Math.sin(time * 37)) : 0;
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of [main, ...arms.map((a) => a.mesh)]) mesh.geometry.dispose();
      land?.dispose();
      flood.geometry.dispose();
      flame.dispose();
      mats.dispose();
    }
  };
}
