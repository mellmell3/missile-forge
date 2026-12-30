/**
 * Küstenbatterie: Lastwagen mit unserem Startgerät auf einer Landzunge, dahinter Hügel, davor die See.
 * Gleiche Schnittstelle wie das eigene Schiff; Ursprung unter der Rakete auf Meereshöhe, -Z zeigt aufs Meer. Erfundene Anlage.
 */
import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PointLight, Quaternion, Vector3 } from 'three';
import { hills } from '../core/shore.ts';
import { genset, hut, net, pit, ruts, truck } from './land.ts';
import { createRig, type OwnShip } from './own-ship.ts';
import { boulder, grainTile, leafMaterial, pine, shrub, stoneMaterial } from './flora.ts';
import { blend, createSoil, EARTH, HEATH, ROCK, SAND, STRAW } from './shore.ts';
import { Builder, mix, random, smooth, type Paint, type V3 } from './ship-build.ts';
import { lattice, louvre, rail, STEEL, whip } from './ship-kit.ts';
import { createLamps, createShipMaterials } from './ship-material.ts';
import { RED, WARM } from './ship-types.ts';

/** Höhe des Platzes; das Heck der längsten Rakete kommt bis 4.4 m herunter */
const GROUND = 3.15;
/** Ladefläche: darauf steht der Drehkranz des Startgeräts */
const BED = 4.28;
const SEED = 53;
const OLIVE = 0x4b5040;
const PAINTED: Partial<Omit<Paint, 'color'>> = { rough: 0.66, metal: 0.08, wear: 0.9, rust: 0.24 };

const noise = (scale: number, x: number, z: number, shift = 0): number => hills(SEED, x / scale + shift, z / scale + shift * 0.7);
/** Höhe und Abstand zur Strandlinie, landeinwärts positiv */
function groundOf(x: number, z: number): { y: number; inland: number } {
  // die Landzunge springt in der Mitte vor
  const line = -64 + (noise(110, x, 0, 4) - 0.5) * 60 + (noise(31, x, 3, 9) - 0.5) * 16 + smooth(70, 620, Math.abs(x)) * 260;
  const inland = z - line;
  let y = inland < 0 ? Math.max(-12, inland * 0.13) : Math.min(inland, 22) * 0.1;
  if (inland > 0) {
    y += smooth(14, 60, inland) * 1.1 + smooth(24, 90, inland) * ((noise(34, x, z, 3) - 0.5) * 5 + (noise(11, x, z, 8) - 0.5) * 1.8);
    const ridge = 1 - Math.abs(noise(90, x, z, 9) - 0.5) * 2;
    y += smooth(90, 620, inland) * (24 + 120 * noise(230, x, z, 2)) * (0.5 + 0.5 * ridge);
  }
  return { y: mix(y, GROUND - 0.04, smooth(58, 34, Math.hypot(x, z))), inland };
}

function terrain(): Mesh {
  const [nx, nz] = [150, 140];
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const color = new Float32Array(pos.length);
  const index: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [s, t] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1];
    const x = 900 * s * (0.16 + 0.84 * s * s);
    const z = 10 + (t < 0 ? 330 : 860) * t * (0.24 + 0.76 * Math.abs(t));
    const { y, inland } = groundOf(x, z);
    const k = (j * (nx + 1) + i) * 3;
    pos.set([x, y, z], k);
    const steep = Math.hypot(groundOf(x + 3, z).y - y, groundOf(x, z + 3).y - y) / 3;
    let c = blend(HEATH, STRAW, smooth(0.35, 0.75, noise(34, x, z) * 0.6 + noise(7, x, z, 3) * 0.4));
    c = blend(c, ROCK, Math.max(smooth(0.4, 0.75, steep), smooth(50, 110, y) * noise(26, x, z, 7)));
    c = blend(SAND, c, smooth(14, 30, inland + (noise(11, x, z, 5) - 0.5) * 14));
    // der Platz ist zerfahren
    const far = Math.hypot(x, z);
    c = blend(c, EARTH, smooth(26, 14, far + (noise(5, x, z, 2) - 0.5) * 9) * 0.85);
    c = blend(c, EARTH, smooth(5, 2.2, Math.abs(x - 6 * Math.sin(z / 40)) + (noise(5, x, z, 6) - 0.5) * 2) * smooth(4, 16, z) * 0.85);
    const tint = (0.78 + 0.44 * noise(3.4, x, z)) * (1 - 0.5 * smooth(9, 2, inland));
    color.set([c[0] * tint, c[1] * tint, c[2] * tint], k);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    if (Math.max(pos[a * 3 + 1]!, pos[(a + nx + 2) * 3 + 1]!) < -8) continue;
    index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return new Mesh(g);
}

/** Fahrgestell mit acht Rädern unter dem Startgerät, Führerhaus vorn (-Z), Stützen ausgefahren */
function chassis(b: Builder): void {
  const y = GROUND;
  b.paint(0x1b1c1a, { rough: 0.95 });
  for (const z of [-5.3, -3.9, 1.1, 2.5]) for (const s of [-1, 1]) {
    b.cyl([s * 0.92, y + 0.56, z], [s * 1.36, y + 0.56, z], 0.56, 0.56, 22);
  }
  b.paint(0x5d6350, PAINTED);
  for (const z of [-5.3, -3.9, 1.1, 2.5]) for (const s of [-1, 1]) b.cyl([s * 1.34, y + 0.56, z], [s * 1.4, y + 0.56, z], 0.27, 0.24, 16);
  // Rahmen und Ladefläche
  b.paint(0x2d302b, PAINTED).box(0, y + 0.62, -1.3, 1.1, 0.34, 9.6, { bottom: true });
  b.paint(OLIVE, PAINTED).soft(0, BED - 0.2, 0.55, 2.75, 0.2, 6.4, 0.04, 1);
  b.soft(0, BED - 0.16, 0, 3.86, 0.16, 3.86, 0.05, 1);
  // Kotflügel
  for (const z of [-4.6, 1.8]) for (const s of [-1, 1]) b.soft(s * 1.16, y + 1.12, z, 0.52, 0.07, 3, 0.03, 1);
  // Führerhaus
  b.soft(0, y + 0.75, -5.75, 2.5, 1.75, 1.75, 0.14, 2, (p) => [p[0] * (p[1] > y + 1.7 ? 0.95 : 1), p[1], p[2] < -6.4 && p[1] > y + 1.7 ? p[2] + (p[1] - y - 1.7) * 0.22 : p[2]]);
  b.glass();
  for (const s of [-1, 1]) {
    b.box(s * 0.56, y + 1.72, -6.55, 0.94, 0.52, 0.05);
    b.box(s * 1.235, y + 1.68, -5.95, 0.04, 0.52, 0.8);
  }
  b.paint(0x2d302b, PAINTED).box(0, y + 0.5, -6.72, 2.5, 0.34, 0.2, { bottom: true });
  b.paint(0xd8d2b4, { rough: 0.3 });
  for (const s of [-1, 1]) b.cyl([s * 0.95, y + 1.02, -6.62], [s * 0.95, y + 1.02, -6.7], 0.13, 0.13, 14);
  louvre(b, 0, y + 0.86, -6.66, Math.PI, 1.1, 0.5);
  // Aggregat hinter dem Führerhaus
  b.paint(0x434838, PAINTED).soft(0, y + 1, -4.15, 2.3, 1.15, 0.95, 0.06, 1);
  b.paint(0x34302b, STEEL).cyl([1.02, y + 2.1, -4.3], [1.02, y + 2.75, -4.3], 0.08, 0.08, 10);
  // Stützen mit Tellern
  for (const z of [-2.75, 3.55]) for (const s of [-1, 1]) {
    b.paint(0x3a3f35, STEEL).box(s * 1.6, BED - 0.36, z, 1.2, 0.16, 0.2, { bottom: true });
    b.cyl([s * 2.15, y + 0.08, z], [s * 2.15, BED - 0.1, z], 0.075, 0.075, 10);
    b.cyl([s * 2.15, y - 0.05, z], [s * 2.15, y + 0.09, z], 0.34, 0.3, 16);
  }
}

/** Was ringsum steht und sich nicht mitdreht */
function camp(b: Builder): void {
  const y = GROUND;
  const s = b;
  ruts(s, y + 0.02, [[1, 60], [4, 34], [2.5, 16], [-1, 7]]);
  ruts(s, y + 0.021, [[4, 34], [15, 20], [24, 12]]);
  // Feuerleitwagen mit Funkmast, Ladewagen unter dem Netz
  truck(s, -21, y, -7, 0.35);
  lattice(s, -25.5, y, y + 11, 0.62, 0.3, 0x565b4e, 5);
  whip(s, -25.5, y + 11, 0, 3.4);
  truck(s, 23, y, 6, 2.5, 0x545845);
  net(s, 23, y, 6, 13, 10, 4.6);
  for (const [x, z, a] of [[14.5, -13, 0.2], [15.4, -11.4, 0.24]] as const) s.at({ x, y, z, ry: a }, () => {
    s.paint(0x5b604c, { ...PAINTED, panel: 0.3 }).soft(0, 0.18, 0, 5.4, 0.86, 0.9, 0.05, 1);
    s.paint(0x3b3f33, STEEL);
    for (const x2 of [-1.7, 0, 1.7]) s.box(x2, 0.14, 0, 0.12, 0.95, 0.98, { bottom: true });
    s.paint(0x8a7a5c, { rough: 0.95 });
    for (const x2 of [-1.9, 1.9]) s.box(x2, 0, 0, 0.2, 0.18, 1.1, { bottom: true });
  });
  genset(s, -14, y - 0.34, 15);
  for (const [x, z, a] of [[-27, 9, 0.5], [30, -9, -0.4]] as const) hut(s, { x, y: y - 0.1, z, ry: a }, 8, 2.4, 0x5c614c);
  pit(s, -13, y, -19, 2.3);
  pit(s, 12, y, -24, 2.3);
  // Kisten, Fässer, Kabel
  s.paint(0x6b6046, { rough: 0.95, wear: 1, panel: 0.5 });
  for (const [x, z, a, h] of [[-9.6, 9.2, 0.2, 0], [-9.4, 10.5, 0.1, 0], [-9.6, 9.8, 0.3, 0.7], [9.8, 10.4, -0.3, 0]] as const) s.at({ x, y: y + h, z, ry: a }, () => s.box(0, 0, 0, 1.5, 0.7, 0.9, { bottom: true }));
  s.paint(0x4a4f3e, PAINTED);
  for (const [x, z] of [[11.2, 9.2], [11.9, 9.7], [11.3, 10]] as const) s.cyl([x, y, z], [x, y + 0.92, z], 0.31, 0.31, 18);
  s.paint(0x191a19, { rough: 0.8 });
  s.tube([[-1.4, y + 0.05, 3.4], [-4, y + 0.04, 6], [-8, y + 0.04, 9.6], [-10.6, y + 0.04, 13], [-11, y + 0.7, 14.6]], 0.05, 6);
  s.tube([[-1.5, y + 0.05, -3], [-6, y + 0.04, -4], [-12, y + 0.04, -4.2], [-17.6, y + 0.04, -6.4], [-18, y + 0.9, -6.8]], 0.05, 6);
  // Geländer am Hang zur See
  rail(s, Array.from({ length: 13 }, (_, i): V3 => { const x = -30 + i * 5; const z = -30 - 5 * Math.cos(x / 22); return [x, groundOf(x, z).y, z]; }), { h: 1.15, step: 2.5, wires: 2, r: 0.04, color: 0x55584f });
}

export function createShoreBattery(): OwnShip {
  const mats = createShipMaterials({ bottom: 0x6b675d, bootTop: -60, frame: 6, tear: 1 });
  const { material } = mats.halves[0];
  const solid = (b: Builder): Mesh => {
    const mesh = new Mesh(b.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const group = new Group();
  group.name = 'shore-battery';
  const { material: soil, uniforms } = createSoil();
  const land = terrain();
  land.material = soil;
  land.receiveShadow = true;
  const still = new Builder(61);
  camp(still);
  still.bakeShade((_x, y) => Math.max(0, y - GROUND), 2.2);
  group.add(land, solid(still), createLamps([
    { x: -25.5, y: GROUND + 14.4, z: 0, color: RED, size: 1.5 }, { x: -18.4, y: GROUND + 3.1, z: -5.2, color: WARM, size: 1.3 }, { x: -24, y: GROUND + 2.2, z: 7, color: WARM, size: 1.2 }
  ], mats.uniforms.uPower));
  const lamp = new PointLight(0xffd9a0, 46, 26, 1.6);
  lamp.position.set(-13, GROUND + 4.6, 3);
  group.add(lamp);
  const rig = createRig(solid, chassis, 0x5c624e);
  group.add(rig.mount);

  // Bewuchs und Steine
  const owned: { dispose(): void }[] = [soil, material, land.geometry];
  const rnd = random(97);
  const [m4, at, turn, size, up, tone] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(), new Vector3(0, 1, 0), new Color()];
  const tile = grainTile();
  const [leaf, stone] = [leafMaterial(tile), stoneMaterial(tile)];
  owned.push(leaf, stone);
  const strew = (shape: BufferGeometry, stuff: MeshStandardMaterial, tints: readonly number[], count: number, big: number, wide: number, fits: (inland: number, y: number, far: number) => boolean, look: (s: number) => void) => {
    const mesh = new InstancedMesh(shape, stuff, count);
    let k = 0;
    for (let i = 0; i < count * 12 && k < count; i++) {
      const [x, z] = [(rnd() * 2 - 1) * wide, -90 + rnd() ** 1.4 * (wide + 90)];
      const { y, inland } = groundOf(x, z);
      const far = Math.hypot(x, z);
      if (y < 0.4 || far < 33 || (Math.abs(x - 3) < 7 && z > 0) || !fits(inland, y, far)) continue;
      const s = big * (0.6 + 0.8 * rnd());
      look(s);
      mesh.setMatrixAt(k, m4.compose(at.set(x, y - 0.15 * s, z), turn.setFromAxisAngle(up, rnd() * 6.28), size));
      mesh.setColorAt(k++, tone.setHex(tints[Math.floor(rnd() * tints.length)]!).multiplyScalar(0.8 + 0.5 * rnd()));
    }
    mesh.count = k;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    owned.push(shape, mesh);
  };
  for (const seed of [3, 9]) strew(pine(seed), leaf, [0x2b3622, 0x333d26, 0x263120, 0x2e3a25], 210, 0.9, 520, (inland, y) => inland > 95 && y < 95, (s) => size.set(s, s * (0.9 + rnd() * 0.25), s));
  for (const seed of [5, 6]) strew(shrub(seed, true), leaf, [0x323a21, 0x3f4226, 0x28301d], 210, 0.85, 230, (inland) => inland > 24, (s) => size.set(s * (0.8 + rnd() * 0.7), s, s));
  for (const seed of [21, 34]) strew(boulder(seed), stone, [0x837d70, 0x756f64, 0x8f897b], 120, 1.4, 260, (inland) => inland < 26 || rnd() < 0.1, (s) => size.set(s * (0.7 + rnd() * 0.9), s * (0.5 + rnd() * 0.5), s));
  return {
    group,
    aim: (yaw, side = 1) => rig.aim(yaw, side < 0 ? -1 : 1),
    warn: rig.warn, ignite: rig.ignite, lookout: rig.lookout,
    update(time, dt) {
      uniforms.uTime.value = time;
      rig.update(time, dt);
    },
    dispose() {
      group.traverse((o) => (o as Mesh).geometry?.dispose());
      rig.dispose();
      for (const x of owned) x.dispose();
    }
  };
}
