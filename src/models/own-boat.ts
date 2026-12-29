/**
 * Das eigene U-Boot, aufgetaucht zum Schuss: vorn zwei runde Hangars im Bug, dahinter das Startgerät, dann der Turm.
 * Nach Art der Lenkwaffen-U-Boote der 50er-Jahre, erfundener Entwurf ohne Kennungen.
 * Weltursprung = Startgerät auf Meereshöhe, wie beim Zerstörer; Bootsraum: +X = Bug, +Z = Steuerbord.
 */
import { BufferAttribute, BufferGeometry, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PointLight, RepeatWrapping, Vector3 } from 'three';
import { waveHeight } from '../core/waves.ts';
import { BEAM, createRig, RIG_DECK, type OwnShip } from './own-ship.ts';
import { Builder, clamp, mix, random, smooth, type P2, type V3 } from './ship-build.ts';
import { Hull, taper, tuck } from './ship-hull.ts';
import { bollards, hullRail, radarBar, rail, STEEL, whip } from './ship-kit.ts';
import { createLamps, createShipMaterials } from './ship-material.ts';
import { GREEN, RED, WARM, WHITE } from './ship-types.ts';

const LENGTH = 98;
/** Deck über dem Wasser */
const DECK = 2.0;
/** Ort des Startgeräts im Bootsraum */
const AT = 9;
/** Tore der Hangars */
const DOORS = 18.4;
/** Mitte und Radius eines Hangars */
const TUBE = { y: 2.85, z: 1.72, r: 1.62 };

const HULL = { rough: 0.5, wear: 0.9, panel: 0.8, rust: 0.12 } as const;
const BLACK = 0x23282b;
const steps = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => mix(from, to, i / Math.max(1, count - 1)));

/** Grundriss des Turms: vorn rund, hinten spitz */
const fin = (x0: number, x1: number, half: number, n = 15): P2[] => {
  const side = steps(0, 1, n).map((t): P2 => {
    const x = mix(x0, x1, t);
    return [x, half * Math.min(1, (t / 0.62) ** 0.75) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2))];
  });
  return [...side, ...side.slice(1, -1).reverse().map((p): P2 => [p[0], -p[1]])];
};

function newHull(): Hull {
  const deck = (s: number): number => DECK - 2.9 * smooth(0.13, 0, s) ** 1.4 + 0.7 * smooth(0.8, 1, s);
  return new Hull({
    length: LENGTH, stations: 90,
    nodes: [
      { y: (s) => -4.6 + 3.4 * smooth(0.24, 0, s) + 1.4 * smooth(0.88, 1, s), w: () => 0.1 },
      { y: (s) => Math.min(-0.5, deck(s) - 0.9), w: (s) => 4.05 * taper(0.62, 2.3, 0.01)(s) * tuck(0.12, 0.34)(s), rows: 8, curve: (t) => Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)) },
      { y: (s) => deck(s) - 0.22, w: (s) => 3.05 * taper(0.66, 2.2, 0.03)(s) * tuck(0.1, 0.3)(s), rows: 6, curve: (t) => 1 - Math.sqrt(Math.max(0, 1 - t * t)) },
      { y: deck, w: (s) => 2.86 * taper(0.66, 2.2, 0.02)(s) * tuck(0.08, 0.3)(s), rows: 2 }
    ],
    stem: (y) => -3.4 * clamp(1 - (y + 1.5) / 4.2, 0, 1) ** 1.4,
    stern: () => 0,
    decks: [{ s0: 0, s1: 1, y: deck, cells: 8, edge: 0.02 }]
  });
}

/** Hangar: Röhre mit rundem Bug, hinten das Tor. side = Steuerbord 1, Backbord -1 */
function hangars(b: Builder): void {
  const xs = [...steps(DOORS, 34, 12), ...steps(35, 44.6, 12)];
  const size = (x: number): number => TUBE.r * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (x - 33) / 11.8) ** 2.2));
  const path = xs.map((x): V3 => [x, TUBE.y - 1.05 * smooth(33, 45, x), TUBE.z * (1 - 0.55 * smooth(33, 45, x))]);
  b.both((side) => {
    b.paint(BLACK, HULL).tube(path, 1, 32, { radius: (t) => size(xs[Math.round(t * (xs.length - 1))]!) });
    // Kragen und Tor: Steuerbord offen, Backbord zu
    b.paint(0x31383b, STEEL).tube([[DOORS - 0.1, TUBE.y, TUBE.z], [DOORS + 0.35, TUBE.y, TUBE.z]], TUBE.r + 0.07, 32);
    const lid = (x: number, z: number, ry: number): void => b.at({ x, y: TUBE.y, z, ry }, () => {
      b.paint(0x2c3235, HULL).cyl([0, 0, 0], [-0.26, 0, 0], TUBE.r + 0.05, TUBE.r - 0.12, 32);
      b.paint(0x3b4347, STEEL);
      for (const a of steps(0, Math.PI * 2, 9).slice(1)) b.at({ rx: a }, () => b.soft(-0.3, TUBE.r - 0.42, 0, 0.1, 0.4, 0.18, 0.03, 1));
      b.cyl([-0.26, 0, 0], [-0.42, 0, 0], 0.2, 0.16, 16);
      b.fine(() => { for (const a of steps(0, Math.PI * 2, 7).slice(1)) b.cyl([-0.4, 0, 0], [-0.4, Math.sin(a) * 0.5, Math.cos(a) * 0.5], 0.025, 0.025, 6); });
      b.paint(0x7f8a90, STEEL).tube(steps(0, Math.PI * 2, 25).map((a): V3 => [-0.4, Math.cos(a) * 0.5, Math.sin(a) * 0.5]), 0.03, 6, { closed: true });
    });
    if (side < 0) lid(DOORS - 0.1, TUBE.z, 0);
    else {
      lid(DOORS - 0.5, TUBE.z + TUBE.r + 0.25, 1.95);
      // Blick hinein: helle Wand, Schienen, Rückwand
      b.paint(0x9aa39c, { rough: 0.7, wear: 0.5, glow: 0.16 });
      const ring = (x: number): V3[] => steps(0, -Math.PI * 2, 33).map((a): V3 => [x, TUBE.y + Math.cos(a) * (TUBE.r - 0.1), TUBE.z - Math.sin(a) * (TUBE.r - 0.1)]);
      b.surface([ring(DOORS - 0.1), ring(DOORS + 7)], { closed: true });
      b.paint(0x5d665f, { rough: 0.8, wear: 0.8, glow: 0.1 }).cyl([DOORS + 7, TUBE.y, TUBE.z], [DOORS + 7.1, TUBE.y, TUBE.z], TUBE.r - 0.1, TUBE.r - 0.1, 32, 1);
      b.paint(0x3b4347, STEEL);
      for (const x of steps(DOORS + 0.9, DOORS + 6.4, 5)) b.tube(steps(0.4, Math.PI * 2 - 0.4, 25).map((a): V3 => [x, TUBE.y - Math.cos(a) * (TUBE.r - 0.16), TUBE.z + Math.sin(a) * (TUBE.r - 0.16)]), 0.05, 6);
      b.box(DOORS + 3.4, TUBE.y - TUBE.r + 0.16, TUBE.z, 7.2, 0.12, 1.2);
    }
    b.addShade([DOORS, DECK, 0.2], [36, TUBE.y + TUBE.r * 0.8, TUBE.z + TUBE.r * 0.85]);
    // Schiene vom Hangar zum Startgerät
    b.paint(0x8b9495, { rough: 0.35, metal: 0.6, wear: 0.7 }).at({ x: (DOORS + AT + 2.2) / 2, y: DECK, z: TUBE.z * 0.62, ry: 0.13 }, () => { for (const z of [-0.35, 0.35]) b.box(0, 0, z, DOORS - AT - 2.4, 0.11, 0.1); });
  });
  // Mulde dazwischen verkleidet, darauf ein Laufsteg
  b.paint(BLACK, HULL).soft(27, DECK - 0.1, 0, 17, 1.75, 1.7, 0.2, 2);
  b.paint(0x30373a, { rough: 0.9, wear: 1 }).box(26.8, DECK + 1.65, 0, 15.6, 0.06, 1.0);
}

function sail(b: Builder): void {
  const [low, high] = [fin(-15.5, -1.2, 1.28), fin(-14.6, -2.1, 1.0)];
  const [y0, y1] = [DECK - 0.1, DECK + 6.1];
  const round = (p: readonly P2[], y: number): V3[] => [...p, p[0]!].map((q): V3 => [q[0], y, q[1]]);
  b.paint(BLACK, HULL).surface(steps(0, 1, 7).map((t) => round(low.map((p, i): P2 => [mix(p[0], high[i]![0], t), mix(p[1], high[i]![1], t)]), mix(y0, y1, t))), { closed: true });
  b.fan(high.map((p): V3 => [p[0], y1, p[1]]), [0, 1, 0]);
  b.addShade([-15, y0, -0.95], [-1.8, y1, 0.95]);
  // Brücke: Mulde mit Schanzkleid und Windabweiser
  b.paint(0x14181a, { rough: 0.95, wear: 1 }).soft(-4.4, y1 - 0.06, 0, 2.5, 0.1, 1.45, 0.04, 1);
  b.paint(BLACK, HULL).tube(fin(-6, -2.35, 0.86, 13).concat([fin(-6, -2.35, 0.86, 13)[0]!]).map((p): V3 => [p[0], y1 + 0.32, p[1]]), 0.09, 8);
  b.whole(() => b.surface([y1 - 0.02, y1 + 0.34].map((y) => round(fin(-6, -2.35, 0.86, 13), y)), { closed: true }));
  // Fenster vorn, Tür unten, Steigeisen
  b.both(() => {
    for (const x of [-3.05, -3.75, -4.45]) b.at({ x, y: y1 - 1.05, z: 0.985 + (x + 3.05) * -0.045, ry: 0.06, rx: -0.045 }, () => {
      b.paint(0x3a4245, STEEL).soft(0, 0, 0, 0.5, 0.42, 0.1, 0.03, 1);
      b.glass(0.12).box(0, 0.07, 0.03, 0.36, 0.28, 0.05);
    });
    b.at({ x: -9.6, y: DECK + 0.25, z: 1.3, rx: -0.045 }, () => {
      b.paint(0x2b3134, STEEL).soft(0, 0, 0, 0.85, 1.75, 0.1, 0.05, 2);
      b.paint(0x596367, STEEL).cyl([0.22, 0.85, 0.04], [0.22, 0.85, 0.13], 0.12, 0.12, 12);
    });
    b.paint(0x4b5558, STEEL).fine(() => { for (const y of steps(DECK + 0.6, y1 - 0.4, 14)) b.tube([[-8.2, y, 1.2 - (y - DECK) * 0.045], [-8.2, y, 1.36 - (y - DECK) * 0.045], [-7.8, y, 1.36 - (y - DECK) * 0.045], [-7.8, y, 1.2 - (y - DECK) * 0.045]], 0.018, 5); });
    b.paint(0x4b5558, STEEL).tube([[-14.2, DECK + 1.15, 0.72], [-11.5, DECK + 1.15, 1.32], [-7, DECK + 1.15, 1.35], [-3.4, DECK + 1.15, 1.24]], 0.025, 6);
  });
  // Masten: zwei Sehrohre, Schnorchel, Funkpeiler
  b.whole(() => {
    b.paint(0x596367, { rough: 0.4, metal: 0.4, wear: 0.5 });
    for (const [x, h, r] of [[-7.1, 4.9, 0.13], [-8.0, 3.6, 0.15]] as const) {
      b.cyl([x, y1 - 0.1, 0], [x, y1 + 0.5, 0], r * 2.1, r * 1.8, 18);
      b.cyl([x, y1 + 0.4, 0], [x, y1 + h, 0], r, r * 0.8, 16);
      b.soft(x, y1 + h, 0, 0.17, 0.42, 0.17, 0.06, 2);
      b.glass(0.02).box(x + 0.08, y1 + h + 0.2, 0, 0.03, 0.14, 0.1);
      b.paint(0x596367, { rough: 0.4, metal: 0.4, wear: 0.5 });
    }
    b.paint(0x353c3f, HULL).cyl([-10.6, y1 - 0.1, 0], [-10.6, y1 + 1.9, 0], 0.32, 0.3, 18);
    b.soft(-10.75, y1 + 1.75, 0, 1.1, 0.62, 0.72, 0.18, 3);
    b.paint(0x596367, STEEL).cyl([-12.2, y1 - 0.1, 0], [-12.2, y1 + 1.5, 0], 0.12, 0.1, 12);
    b.tube(steps(0, Math.PI * 2, 25).map((a): V3 => [-12.2, y1 + 1.95 + Math.cos(a) * 0.45, Math.sin(a) * 0.45]), 0.045, 8, { closed: true });
  });
  whip(b, -13.6, y1 - 0.1, 0.35, 5.4, -0.7, 0.2);
  rail(b, [[-6.4, y1, 0.86], [-13.2, y1, 0.66], [-13.2, y1, -0.66], [-6.4, y1, -0.86]], { h: 0.8, step: 1.5, wires: 2 });
}

function plan(): { build: Builder; hull: Hull } {
  const b = new Builder(83);
  const hull = newHull();
  hull.build(b, {
    side: () => b.paint(BLACK, { ...HULL, kind: 1 }),
    deck: () => b.paint(0x2c3133, { rough: 0.9, wear: 1, panel: 0.35, rust: 0.06 })
  });
  // Flutschlitze im Oberdeck, damit das Wasser beim Auftauchen ablaufen kann
  b.both(() => {
    b.paint(0x0b0d0e, { rough: 1 });
    for (const x of steps(-36, 38, 62)) {
      const y = 0.98;
      const s = hull.station(x, y);
      b.at({ x, y, z: hull.half(s, y) - 0.03, ry: Math.atan2(hull.half(hull.station(x - 0.5, y), y) - hull.half(hull.station(x + 0.5, y), y), 1), rx: -0.5 }, () => b.soft(0, 0, 0, 0.62, 0.17, 0.12, 0.05, 1));
    }
    for (const x of [-32, -21, 14.8, 40]) bollards(b, x, hull.deck(hull.station(x, DECK)) - 0.01, Math.max(0.35, hull.half(hull.station(x, DECK), DECK) - 0.45), 0.6);
  });
  hangars(b);
  sail(b);
  // Luken im Achterdeck
  for (const x of [-19, -25.5, -33]) {
    b.paint(0x343b3e, STEEL).cyl([x, DECK - 0.02, 0], [x, DECK + 0.2, 0], 0.55, 0.52, 24);
    b.paint(0x262c2f, STEEL).ball([x, DECK + 0.19, 0], 0.5, 0.13, 0.5, 20, 5, 90, 180);
    b.paint(0x7f8a90, STEEL).tube(steps(0, Math.PI * 2, 17).map((a): V3 => [x + Math.cos(a) * 0.17, DECK + 0.4, Math.sin(a) * 0.17]), 0.022, 6, { closed: true });
  }
  // Seitenruder achtern schaut aus dem Wasser
  b.whole(() => b.paint(BLACK, HULL).prism(fin(-49.6, -46, 0.2, 9), -1.6, 1.9, { top: fin(-49.4, -46.9, 0.13, 9), rows: 3 }));
  // Fundament des Startgeräts, Hitzebleche nach beiden Seiten
  b.paint(0x3f484c, { rough: 0.6, wear: 0.8, rust: 0.25 }).cyl([AT, DECK, 0], [AT, DECK + 0.62, 0], 2.02, 1.98, 40);
  b.addShade([AT - 1.7, DECK, -1.7], [AT + 1.7, DECK + 1.6, 1.7]);
  b.paint(0x17191a, { rough: 0.95, wear: 1, rust: 0.4 });
  b.both(() => { for (const x of [-1.35, 0, 1.35]) b.soft(AT + x, DECK - 0.01, 2.36, 1.28, 0.05, 0.8, 0.02, 1); });
  hullRail(b, hull, 0.2, 0.345, { in: 0.12, step: 2.2, wires: 2 });
  return { build: b, hull };
}

/** Schaum am Rumpf: ein Band rundum, das auf den Wellen liegt */
function newFoam(hull: Hull): { mesh: Mesh; update(time: number): void; dispose(): void } {
  const SIZE = 128;
  const rnd = random(19);
  const field = new Float32Array(SIZE * SIZE);
  for (let k = 0; k < 520; k++) {
    // Ringe wie Seifenschaum
    const [cx, cy, r, p] = [rnd() * SIZE, rnd() * SIZE, 2.5 + 7 * rnd() ** 2, 0.35 + 0.5 * rnd()];
    const n = Math.ceil(r + 2);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const [x, y] = [((Math.round(cx) + i) % SIZE + SIZE) % SIZE, ((Math.round(cy) + j) % SIZE + SIZE) % SIZE];
      const d = Math.abs(Math.hypot(i, j) - r);
      if (d < 1.6) field[y * SIZE + x]! += p * (1 - d / 1.6);
    }
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  field.forEach((f, i) => data.fill(Math.round(255 * Math.min(1, f)), i * 4, i * 4 + 4));
  const map = new DataTexture(data, SIZE, SIZE);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const along = steps(0, 1, 56);
  // Umriss in Höhe der Wasserlinie: Steuerbord nach vorn, Backbord zurück
  const edge = [...along.map((s) => [s, 1] as const), ...along.slice().reverse().map((s) => [s, -1] as const)];
  const lanes = [[-0.5, 0.9], [0.35, 1], [1.3, 0.55], [3.2, 0.2], [6.4, 0]] as const;
  const [pos, uv, color, index]: number[][] = [[], [], [], []];
  edge.forEach(([s, side], i) => {
    const [x, w] = [hull.x(s, 0), hull.half(s, 0)];
    for (const [out, alpha] of lanes) {
      // Kielwasser: hinten breiter und kräftiger, am Bug schmal
      const wide = out > 0 ? out * (0.45 + 1.1 * (1 - s)) : out;
      pos.push(x - (s < 0.04 && out > 0 ? out * 2 : 0) + (s > 0.97 && out > 0 ? out * 0.25 : 0), 0, side * Math.max(0, w + wide));
      uv.push(x / 7, side * (w + wide) / 7 + (side < 0 ? 0.37 : 0));
      color.push(1, 1, 1, alpha * (0.62 + 0.38 * smooth(0.55, 1, s) + 0.3 * smooth(0.2, 0, s)));
    }
    if (i) for (let k = 0; k < lanes.length - 1; k++) {
      const [a, b] = [(i - 1) * lanes.length + k, i * lanes.length + k];
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 4));
  geometry.setIndex(index);
  const material = new MeshStandardMaterial({ color: 0xd4dcde, roughness: 1, vertexColors: true, alphaMap: map, transparent: true, depthWrite: false, side: 2 });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const at = geometry.getAttribute('position') as BufferAttribute;
  const p = new Vector3();
  return {
    mesh,
    update(time) {
      map.offset.x = time * 0.09;
      mesh.updateWorldMatrix(true, false);
      const e = mesh.matrixWorld.elements;
      for (let i = 0; i < at.count; i++) {
        p.set(at.getX(i), 0, at.getZ(i));
        at.setY(i, waveHeight(e[0]! * p.x + e[8]! * p.z + e[12]!, e[2]! * p.x + e[10]! * p.z + e[14]!, time) + 0.12);
      }
      at.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
    }
  };
}

export function createOwnBoat(): OwnShip {
  const { build, hull } = plan();
  build.bakeShade((x, y, z) => (x < -LENGTH / 2 ? 99 : hull.ground(x, y, z)), 1);
  const mats = createShipMaterials({ bottom: 0x1b1f21, bootTop: 0.3, frame: 1.2, tear: 1 });
  const { material } = mats.halves[0];
  const solid = (b: Builder): Mesh => {
    const mesh = new Mesh(b.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const group = new Group();
  group.name = 'own-boat';
  const turn = new Group();
  // rollt um seine Längsachse; das Startgerät bleibt ruhig wie auf dem Zerstörer
  const sway = new Group();
  const body = new Group();
  body.position.x = -AT;
  const top = DECK + 6.1;
  body.add(solid(build), createLamps([
    { x: -12.2, y: top + 2.5, z: 0, color: WHITE, size: 1.6 }, { x: -5, y: top - 0.6, z: 1.1, color: GREEN, size: 0.9 }, { x: -5, y: top - 0.6, z: -1.1, color: RED, size: 0.9 },
    { x: DOORS + 1.4, y: TUBE.y + 1.2, z: TUBE.z, color: WARM, size: 1.3 }
  ], mats.uniforms.uPower));
  const bar = new Builder(6);
  radarBar(bar, 2.2, 0x6d777a);
  const radar = solid(bar);
  radar.position.set(-9.2, top + 1.5, 0);
  const post = new Builder(7);
  post.paint(0x596367, STEEL).cyl([-9.2, top - 0.1, 0], [-9.2, top + 1.3, 0], 0.13, 0.11, 14);
  const lamp = new PointLight(0xffd9a0, 26, 14, 1.6);
  lamp.position.set(DOORS + 1.6, TUBE.y + 0.9, TUBE.z);
  body.add(radar, solid(post), lamp);
  group.add(turn.add(sway.add(body)));
  const foam = newFoam(hull);
  foam.mesh.position.x = -AT;
  turn.add(foam.mesh);
  const rig = createRig(solid, undefined, 0x4a5458, [1.6, 1.9]);
  const sink = RIG_DECK - DECK;
  rig.mount.position.y = -sink;
  group.add(rig.mount);
  return {
    group, sink,
    // das Boot dreht sich vor dem Schuss quer zum Ziel: So bleiben Turm und Hangars aus dem Strahl und aus dem Bild
    aim(yaw, side = BEAM) {
      const hand = side < 0 ? -1 : 1;
      rig.aim(yaw, hand);
      turn.rotation.y = yaw + hand * BEAM + Math.PI / 2;
    },
    warn: rig.warn, ignite: rig.ignite,
    lookout(aspect, t, out) {
      rig.lookout(aspect, t, out);
      out.y -= sink;
    },
    update(time, dt) {
      sway.rotation.set(0.016 * Math.sin(time * 0.8) + 0.006 * Math.sin(time * 1.31 + 2), 0, 0.004 * Math.sin(time * 0.7 + 1));
      radar.rotation.y = -time * 1.9;
      foam.update(time);
      rig.update(time, dt);
    },
    dispose() {
      group.traverse((o) => (o as Mesh).geometry?.dispose());
      rig.dispose();
      foam.dispose();
      material.dispose();
    }
  };
}
