/**
 * Werkstatt: dunkler Hangar, in der Mitte die Rakete auf einem Drehständer.
 * Die Kamera bleibt fast fest; gedreht und gekippt wird die Rakete, damit das Licht über das Metall wandert.
 */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, FogExp2, Group,
  HalfFloatType, HemisphereLight, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  NoBlending, OrthographicCamera, PerspectiveCamera, PlaneGeometry, SphereGeometry, PMREMGenerator, Points, Raycaster, Scene, ShaderMaterial, SpotLight,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget, type Camera, type DataTexture, type Object3D, type Texture, type WebGLRenderer
} from 'three';
import type { Air, CreateWorkshop, Joint, Module, Point, Stray, Workshop } from '../contracts.ts';
import { balanceOf, itemAt, layout, lengthOf, sameSpot, stagesOf, type Design, type Fin, type Section, type Spot } from '../core/design.ts';
import { isArm, rackLength, stackOf } from '../core/racks.ts';
import { angleOf, finPart, isFin, partById, PARTS, sectionOf, ringOf, sectionPart, trimKey, type FinId, type Part, type PartId, type SectionId, type Shelf, type Trim } from '../core/parts.ts';
import { dragForce, modelOf, newSwing, stepSwing, tornOff, type Model } from '../core/tunnel.ts';
import { TestStand, type Room } from './stand.ts';
import { createTunnel, newOutline, type Tunnel } from './tunnel.ts';
import { acquireSkin, Builder, createCaps, createModule, createPart, neighbor, RACK_AXIS, RADIUS, skirtOf, tone, type Tone } from './missiles.ts';

const PI = Math.PI;
const DEG = PI / 180;
/** halber Blickwinkel über die Breite des freien Bereichs */
const TAN_WIDE = 0.31;
/** mindestens so viel Blickwinkel in der Höhe, sonst stünde die Kamera im Breitbild zu weit weg */
const TAN_HIGH = 0.235;
/** Kamera schaut leicht nach unten */
const LOOK_DOWN = 0.115;
const MARGIN = 1.045;
/** so weit bleiben lose Teile von der Raketenachse und vom Bildrand weg */
const ROOM = 0.7;
const MAX_PITCH = (50 * PI) / 180;
/** Raketenachse über dem Kippgelenk */
const SADDLE = 0.47;
const REST_HEIGHT = 1.62;

// Hangar: Rückwand mit Tor bei z = BACK, Spalt im Tor
const BACK = -22;
const HALF = 13;
const ROOF = 7.6;
const LAMP_Y = 5.35;
const LAMP_ROWS = [-8.2, -0.9, 6.4] as const;
const GAP: readonly [number, number] = [-5.9, -2.5];

// ───────────────────────────── Lichtumgebung ─────────────────────────────

/** Kleine Lichtkiste nur für Spiegelungen: lange Leuchten oben, kühles Tor hinten, sonst dunkel */
export function makeEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const scene = new Scene();
  const trash: { dispose(): void }[] = [];
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, power: number, side = false) => {
    const g = new BoxGeometry(w, h, d);
    const m = new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(power), side: side ? BackSide : 0 });
    const mesh = new Mesh(g, m);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    trash.push(g, m);
  };
  add(26, 12, 30, 0, 4, 0, 0x2b333b, 0.55, true);
  add(26, 0.2, 30, 0, -1.9, 0, 0x14181c, 0.7);
  add(1.5, 0.1, 17, -3.6, 8.6, 1, 0xe6eef6, 11);
  add(1.1, 0.1, 17, 3.8, 8.6, -1, 0xdfe9f4, 8);
  add(9, 0.7, 0.1, 0, 7.4, 12, 0xffead0, 3.6);
  add(11, 2.6, 0.1, -2, 4.6, 13, 0xe8eef4, 1.25);
  add(4.2, 7.5, 0.1, -4, 2.6, -14.6, 0x93b4d6, 4.2);
  add(4.4, 0.7, 0.1, -4, 0.2, -14.5, 0xffa866, 4);
  add(0.1, 5, 3.4, 12.6, 3.4, 5, 0xbfd3e6, 2.4);
  add(0.1, 3.4, 5, -12.6, 2.2, 6, 0xffe2c4, 1.3);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.012, 0.1, 60);
  pmrem.dispose();
  for (const t of trash) t.dispose();
  return target;
}

// ───────────────────────────── Hangar ─────────────────────────────

const WALL = tone(0x2b3136, 0, 0.8);
const SHEET = tone(0x323a40, 0.35, 0.62, 0.5);
const BEAM = tone(0x272c31, 0.4, 0.6, 0.5);
const RAIL = tone(0x3c4246, 0.8, 0.5);
const OCHRE = tone(0x6d5a2c, 0, 0.7, 0.9);
const BLACK = tone(0x0e1012, 0, 0.8);
const CRATES = [tone(0x3a4136, 0, 0.75, 0.8), tone(0x31383d, 0, 0.7, 0.8), tone(0x443d32, 0, 0.8, 0.7)] as const;

/** Trapezblech in der Ebene x/y, Vorderseite +Z */
export function corrugated(b: Builder, t: Tone, x0: number, x1: number, y0: number, y1: number, pitch = 0.5, depth = 0.07): void {
  const n = Math.max(1, Math.round((x1 - x0) / pitch));
  const p = (x1 - x0) / n;
  const steps: readonly (readonly [number, number])[] = [[0, 0], [0.42, 0], [0.52, 1], [0.9, 1], [1, 0]];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 4; j++) {
      const [a, za] = steps[j]!;
      const [c, zc] = steps[j + 1]!;
      const xa = x0 + (i + a) * p;
      const xc = x0 + (i + c) * p;
      const l = Math.hypot(xc - xa, (zc - za) * depth);
      b.poly([[xa, y0, za * depth], [xc, y0, zc * depth], [xc, y1, zc * depth], [xa, y1, za * depth]],
        [(-(zc - za) * depth) / l, 0, (xc - xa) / l], t);
    }
  }
}

/** Doppel-T-Träger senkrecht */
function column(b: Builder, x: number, z: number, h: number): void {
  b.box(x, h / 2, z - 0.17, 0.36, h, 0.05, BEAM, 0.01);
  b.box(x, h / 2, z + 0.17, 0.36, h, 0.05, BEAM, 0.01);
  b.box(x, h / 2, z, 0.05, h, 0.3, BEAM, 0.01);
  b.box(x, 0.06, z, 0.62, 0.12, 0.62, RAIL, 0.02);
}

function truss(b: Builder, z: number): void {
  const y0 = ROOF - 1.15;
  const y1 = ROOF - 0.1;
  b.box(0, y0, z, HALF * 2, 0.14, 0.16, BEAM, 0.02);
  b.box(0, y1, z, HALF * 2, 0.16, 0.18, BEAM, 0.02);
  const n = 14;
  const p = (HALF * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -HALF + (i + 0.5) * p;
    const a = Math.atan2(y1 - y0, p) * (i % 2 ? -1 : 1);
    b.at(new Matrix4().makeRotationZ(a).setPosition(x, (y0 + y1) / 2, z), () => b.box(0, 0, 0, Math.hypot(p, y1 - y0), 0.08, 0.08, BEAM, 0.01));
  }
}

/** Regal mit Kisten, Front zur Mitte (+X) */
function rack(b: Builder, seed: number, length: number): void {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const z of [-length / 2, 0, length / 2]) for (const x of [-0.45, 0.45]) b.box(x, 1.75, z, 0.08, 3.5, 0.08, BEAM, 0.01);
  for (const y of [0.28, 1.36, 2.44, 3.42]) {
    b.box(0, y, 0, 1.0, 0.07, length + 0.08, RAIL, 0.012);
    if (y > 3) continue;
    let z = -length / 2 + 0.1;
    while (z < length / 2 - 0.4) {
      const w = 0.4 + rnd() * 0.75;
      const h = 0.3 + rnd() * 0.5;
      if (rnd() > 0.2 && z + w < length / 2) {
        b.box((rnd() - 0.5) * 0.1, y + 0.035 + h / 2, z + w / 2, 0.75, h, w - 0.07, CRATES[Math.floor(rnd() * 3)]!, 0.02);
        if (rnd() > 0.5) b.box(0.39, y + 0.035 + h * 0.6, z + w / 2, 0.02, h * 0.16, w * 0.5, RAIL, 0.005);
      }
      z += w;
    }
  }
}

function crate(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, turn: number, t: Tone): void {
  b.at(new Matrix4().makeRotationY(turn).setPosition(x, y, z), () => {
    b.box(0, h / 2 + 0.08, 0, w, h, d, t, 0.02);
    for (const s of [-1, 1]) {
      b.box(s * w * 0.32, 0.04, 0, 0.14, 0.09, d, BEAM, 0.01);
      b.box(s * w * 0.32, h / 2 + 0.08, 0, 0.09, h + 0.03, d + 0.03, RAIL, 0.01);
    }
    b.box(0, h * 0.72, d / 2 + 0.012, w * 0.36, 0.05, 0.03, RAIL, 0.008);
  });
}

/** Alles Feste im Raum als eine Geometrie */
function hangarGeometry(): BufferGeometry {
  const b = new Builder();
  // Rückwand über und neben dem Tor
  const gate = 5.5;
  b.at(new Matrix4().makeTranslation(0, 0, BACK - 0.5), () => {
    corrugated(b, WALL, -HALF, -11, 0, ROOF, 0.6);
    corrugated(b, WALL, 11, HALF, 0, ROOF, 0.6);
    corrugated(b, WALL, -11, 11, gate, ROOF, 0.6);
  });
  b.box(0, gate + 0.12, BACK - 0.1, 23, 0.34, 0.5, RAIL, 0.02);
  // zwei Torflügel, der Spalt bleibt offen
  const leaf = (x0: number, x1: number, z: number, edge: number) => {
    b.at(new Matrix4().makeTranslation(0, 0, z), () => {
      corrugated(b, SHEET, x0, x1, 0.12, gate, 0.46, 0.06);
      for (const y of [0.16, 1.55, 3.4, gate - 0.12]) b.box((x0 + x1) / 2, y, 0.1, x1 - x0, 0.2, 0.13, BEAM, 0.015);
      for (let x = x0 + 0.12; x < x1; x += 2.35) b.box(x, gate / 2, 0.12, 0.16, gate, 0.13, BEAM, 0.015);
      // abgenutzte Warnstreifen an der Kante
      const side = edge === x1 ? -1 : 1;
      b.box(edge + side * 0.11, gate / 2, 0.14, 0.24, gate, 0.2, BLACK, 0.015);
      for (let y = 0.35; y < 2.9; y += 0.42) {
        const m = new Matrix4().makeRotationZ(0.6).setPosition(edge + side * 0.11, y, 0.243);
        b.at(m, () => b.box(0, 0, 0, 0.25, 0.13, 0.008, OCHRE, 0.002));
      }
    });
  };
  leaf(-11, GAP[0], BACK, GAP[0]);
  leaf(GAP[1], 11.1, BACK + 0.36, GAP[1]);

  // Seitenwände, Stützen, Dach
  for (const s of [-1, 1]) {
    b.at(new Matrix4().makeRotationY((-s * PI) / 2).setPosition(s * HALF, 0, -4), () => {
      corrugated(b, WALL, -18.5, 18.5, 1.3, ROOF, 0.6);
    });
    b.box(s * (HALF - 0.08), 0.65, -4, 0.3, 1.3, 37, WALL, 0.03);
    b.box(s * (HALF - 0.55), 5.7, -4, 0.34, 0.4, 37, RAIL, 0.03);
    for (let z = BACK + 1; z < 14; z += 4.4) column(b, s * (HALF - 0.55), z, ROOF);
  }
  for (let z = BACK + 1; z < 10; z += 4.4) truss(b, z);
  b.at(new Matrix4().makeRotationX(PI / 2).setPosition(0, ROOF + 0.1, -4), () => corrugated(b, WALL, -HALF, HALF, -18.5, 18.5, 0.8, 0.09));
  for (const x of [-9, -5.4, 5.4, 9]) b.box(x, ROOF - 0.2, -4, 0.12, 0.2, 36, BEAM, 0.02);

  // Laufkran
  const cz = -17.6;
  for (const o of [-0.45, 0.45]) b.box(0, 6.15, cz + o, HALF * 2 - 1.4, 0.42, 0.2, OCHRE, 0.03);
  b.box(3.4, 6.05, cz, 1.1, 0.6, 1.3, BEAM, 0.05);
  for (const o of [-0.12, 0.12]) b.box(3.4 + o, 5.0, cz, 0.025, 1.7, 0.025, RAIL, 0.004);
  b.box(3.4, 4.05, cz, 0.42, 0.34, 0.2, OCHRE, 0.05);
  b.at(new Matrix4().makeTranslation(3.4, 3.73, cz), () => b.turn([RAIL, [0.09, -0.05], [0.13, -0.05], [0.13, 0.05], [0.09, 0.05], [0.09, -0.05]], 20, 0.008));
  // Lampenschienen mit Hängern
  for (const x of LAMP_ROWS) {
    b.box(x, LAMP_Y + 0.12, -12.4, 0.2, 0.14, 17.6, BEAM, 0.02);
    for (let z = -20; z < -4; z += 4.4) b.box(x, (LAMP_Y + ROOF) / 2, z, 0.03, ROOF - LAMP_Y, 0.03, BEAM, 0.004);
  }
  // fahrbare Treppe als Scherenschnitt vor dem Tor
  b.at(new Matrix4().makeRotationY(-0.5).setPosition(-1.5, 0, -18.4), () => {
    for (const x of [-0.45, 0.45]) {
      for (let i = 0; i < 2; i++) b.box(x, 1.25, -0.55 - i * 0.9, 0.05, 2.5, 0.05, BEAM, 0.008);
      const m = new Matrix4().makeRotationX(0.86).setPosition(x, 1.25, 0.55);
      b.at(m, () => b.box(0, 0, 0, 0.05, 0.16, 3.25, RAIL, 0.01));
      b.at(new Matrix4().makeRotationX(0.86).setPosition(x, 2.2, 0.55), () => b.box(0, 0, 0, 0.04, 0.04, 3.1, RAIL, 0.008));
      b.box(x, 3.45, -1.0, 0.04, 0.04, 0.95, RAIL, 0.008);
      for (const z of [-0.55, -1.45]) b.box(x, 2.95, z, 0.04, 1.0, 0.04, RAIL, 0.008);
    }
    for (let i = 0; i < 9; i++) b.box(0, 0.24 + i * 0.27, 1.45 - i * 0.235, 0.9, 0.04, 0.24, RAIL, 0.006);
    b.box(0, 2.48, -1.0, 0.95, 0.06, 0.98, RAIL, 0.01);
  });

  // Regale links, Werkbank und Raketengestell rechts, Kistenstapel
  b.at(new Matrix4().makeTranslation(-11, 0, -14.4), () => rack(b, 77, 5.4));
  b.at(new Matrix4().makeTranslation(-11, 0, -7.4), () => rack(b, 1234, 5.4));
  b.at(new Matrix4().makeRotationY(PI).setPosition(11, 0, -16.4), () => rack(b, 901, 5));
  crate(b, -7.6, 0, -16.6, 1.9, 1.2, 1.4, 0.18, CRATES[0]);
  crate(b, -7.7, 1.33, -16.6, 1.3, 0.8, 1.1, 0.05, CRATES[1]);
  crate(b, -8.4, 0, -13.9, 1.4, 0.9, 1.2, -0.3, CRATES[2]);
  crate(b, 1.7, 0, -19.6, 2.3, 1.3, 1.3, 0.05, CRATES[1]);
  crate(b, 1.5, 1.43, -19.7, 1.5, 0.8, 1.1, 0.16, CRATES[0]);
  crate(b, 8.7, 0, -19.2, 1.7, 1.5, 1.5, -0.1, CRATES[0]);

  // Gestell mit Rohlingen
  b.at(new Matrix4().makeRotationY(-0.16).setPosition(6.4, 0, -11.6), () => {
    for (const x of [-1.7, 1.7]) {
      for (const z of [-0.75, 0.75]) b.box(x, 1.2, z, 0.1, 2.4, 0.1, BEAM, 0.012);
      for (const y of [0.45, 1.3, 2.15]) b.box(x, y, 0, 0.12, 0.1, 1.7, RAIL, 0.012);
    }
    [[0.74, -0.4], [0.74, 0.32], [1.59, -0.36], [1.59, 0.36], [2.44, 0]].forEach(([y, z], i) => {
      b.at(new Matrix4().makeRotationY(PI / 2).setPosition(0, y!, z!), () => {
        const t = [CRATES[1], CRATES[0], RAIL][i % 3]!;
        b.turn([t, [0, -2.1], [0.05, -2.05], [0.17, -1.7], [0.225, -1.25], [0.225, 1.6], RAIL, [0.235, 1.6], [0.235, 1.7], BLACK, [0.16, 1.7], [0.16, 1.85], [0, 1.85]], 28, 0.01);
      });
    });
  });
  // Werkbank
  b.at(new Matrix4().makeTranslation(10.6, 0, -6.2), () => {
    b.box(0, 0.95, 0, 1.1, 0.09, 4.2, RAIL, 0.015);
    for (const z of [-1.95, -0.6, 0.8, 1.95]) b.box(0.05, 0.46, z, 0.9, 0.92, z === 0.8 ? 1 : 0.1, BEAM, 0.02);
    b.box(0.62, 1.9, 0, 0.06, 1.5, 4.2, SHEET, 0.01);
    for (let i = 0; i < 9; i++) b.box(0.56, 1.7 + (i % 3) * 0.22, -1.7 + i * 0.42, 0.05, 0.42 - (i % 4) * 0.07, 0.06 + (i % 2) * 0.05, i % 3 ? RAIL : BLACK, 0.01);
    b.box(-0.05, 1.13, 1.1, 0.5, 0.28, 0.75, CRATES[0], 0.02);
  });
  // Fässer
  for (const [x, z] of [[-9.3, -10.8], [-9.0, -10.1], [-9.75, -10.05], [9.6, -2.9], [9.9, -2.2]] as const) {
    b.at(new Matrix4().makeRotationX(PI / 2).setPosition(x, 0.45, z), () => b.turn([
      CRATES[1], [0, -0.45], [0.25, -0.45], [0.25, -0.43], [0.27, -0.45], [0.29, -0.45], [0.29, -0.16], [0.3, -0.15], [0.29, -0.14], [0.29, 0.14], [0.3, 0.15], [0.29, 0.16], [0.29, 0.45], [0, 0.45]
    ], 28, 0.008));
  }
  return b.build();
}

/** Leuchten: Mitte hell, Farbe linear und heller als weiss */
function lampGeometry(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (x: number, y: number, z: number, w: number, h: number, d: number, c: Color) => {
    const g = new BoxGeometry(w, h, d).toNonIndexed();
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  };
  const cool = new Color(0xdce9f5);
  for (const x of LAMP_ROWS) {
    for (let i = 0; i < 4; i++) {
      const z = -19.2 + i * 4.4;
      // zwei Leuchten sind aus
      const on = (x === LAMP_ROWS[2] && i === 1) || (x === LAMP_ROWS[0] && i === 2) ? 0.06 : 1.7;
      for (const o of [-0.06, 0.06]) quad(x + o, LAMP_Y, z, 0.07, 0.05, 3.3, cool.clone().multiplyScalar(on));
    }
  }
  quad(HALF - 1.0, 2.75, -6.2, 0.05, 0.06, 2.6, new Color(0xffc27a).multiplyScalar(2.2));
  quad(HALF - 0.85, 2.2, BACK + 5.6, 0.05, 0.12, 0.12, new Color(0xff3a22).multiplyScalar(1.4));
  quad(GAP[1] + 0.95, 2.1, BACK + 0.62, 0.1, 0.1, 0.05, new Color(0x57d68a).multiplyScalar(0.7));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return g;
}

/** Abendhimmel hinter dem Torspalt */
export function duskTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [[0, '#1d262e'], [0.5, '#2f3c47'], [0.74, '#4a565f'], [0.83, '#6b655f'], [0.868, '#b07a4c'], [0.882, '#8a6446'], [0.888, '#2b353c'], [0.93, '#1c252c'], [1, '#141b21']] as const) {
    sky.addColorStop(at, color);
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, 128, 512);
  // Wolkenbänke
  for (let i = 0; i < 34; i++) {
    const y = 20 + ((i * 97) % 400);
    const x = (i * 53) % 128;
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, i % 3 ? 'rgba(24,31,38,0.55)' : 'rgba(126,134,140,0.22)');
    r.addColorStop(1, 'rgba(60,68,76,0)');
    g.save();
    g.translate(x, y);
    g.scale(70, 7 + (i % 5) * 4);
    g.fillStyle = r;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  // Meer: schwacher Glanz unter dem Licht
  for (let i = 0; i < 60; i++) {
    const y = 456 + i * 0.9;
    g.fillStyle = `rgba(196,140,96,${0.2 * (1 - i / 60) * (0.3 + ((i * 37) % 10) / 14)})`;
    g.fillRect(64 - 20 + ((i * 29) % 17), y, 30 + ((i * 13) % 20), 0.8);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ───────────────────────────── Boden mit Spiegelung ─────────────────────────────

/** Rauer, glatt polierter Beton: Fugen, Flecken, weiche Spiegelung, weicher Schatten unter der Rakete */
export interface FloorLook {
  name: string;
  size: readonly [number, number];
  z: number;
  /** wie dick der Schatten unter dem Stück ist, 1 = Rakete */
  girth: number;
  /** Betonfarbe dunkel und hell */
  dark: string;
  light: string;
  /** GLSL: setzt flBase aus flP (Meter) und flWorn */
  marks: string;
  /** GLSL: Lichtstreifen durch die Öffnung, Rand flSoft aus flGo */
  beam: string;
}
const SHOP_FLOOR: FloorLook = {
  name: 'workshop', size: [HALF * 2 + 10, 50], z: 1.4, girth: 1, dark: 'vec3(0.030, 0.033, 0.036)', light: 'vec3(0.078, 0.080, 0.081)',
  marks: `
// Plattenfugen und feine Risse
vec2 flCell = abs(fract(flP / 5.6 + vec2(0.5, 0.36)) - 0.5) * 5.6;
flJoint = max(flLine(2.8 - flCell.x, 0.007), flLine(2.8 - flCell.y, 0.007));
flBase *= 1.0 - 0.5 * flJoint;
flBase *= 1.0 - 0.25 * flB.g;
// abgetretene Markierung um den Ständer und die Fahrspur zum Tor
float flRing = flLine(length(flP) - 3.5, 0.035);
float flLane = max(flLine(flP.x + 6.4, 0.05), flLine(flP.x + 1.1, 0.05)) * step(flP.y, -3.9);
flBase = mix(flBase, vec3(0.13, 0.112, 0.07), max(flRing, flLane) * flWorn * 0.6);`,
  beam: `
float flGo = vFloor.z - uGap.z;
float flSoft = 0.15 + flGo * 0.13;
float flBeam = smoothstep(uGap.x - flSoft, uGap.x + flSoft, vFloor.x + flGo * -0.12) * (1.0 - smoothstep(uGap.y - flSoft, uGap.y + flSoft, vFloor.x + flGo * -0.12)) * 2.6 * exp(-flGo * 0.085);`
};

export class Floor {
  readonly mesh: Mesh<PlaneGeometry, MeshLambertMaterial>;
  /** Achse der Rakete für den weichen Schatten */
  readonly tip = new Vector3();
  readonly tail = new Vector3();
  private target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  private mirror = new PerspectiveCamera();
  private hidden: readonly Object3D[];
  private flip = new Matrix4().makeScale(-1, 1, 1);
  private under = new Matrix4().makeScale(1, -1, 1);

  constructor(grunge: DataTexture, hidden: readonly Object3D[], look = SHOP_FLOOR) {
    this.hidden = hidden;
    this.mirror.matrixAutoUpdate = false;
    this.mirror.matrixWorldAutoUpdate = false;
    // Lambert genügt: Der Glanz kommt aus dem Spiegelbild, das spart viel Rechnung
    const material = new MeshLambertMaterial();
    const uniforms = {
      uGrunge: { value: grunge as Texture }, uMirror: { value: this.target.texture }, uTip: { value: this.tip }, uTail: { value: this.tail },
      uGap: { value: new Vector3(GAP[0], GAP[1], BACK) }
    };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFloor;\nvarying vec4 vScreen;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFloor = (modelMatrix * vec4(position, 1.0)).xyz;\nvScreen = gl_Position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uGrunge;
uniform sampler2D uMirror;
uniform vec3 uTip;
uniform vec3 uTail;
uniform vec3 uGap;
varying vec3 vFloor;
varying vec4 vScreen;
float flLine(float d, float w) { float a = fwidth(d) + 0.0001; return 1.0 - smoothstep(w, w + a, abs(d)); }`)
        .replace('#include <color_fragment>', `
vec2 flP = vFloor.xz;
vec4 flA = texture2D(uGrunge, flP * 0.11);
vec4 flB = texture2D(uGrunge, flP.yx * 0.37 + 0.3);
vec4 flC = texture2D(uGrunge, flP * 1.3);
float flStain = flA.r * 0.6 + flB.r * 0.4;
vec3 flBase = mix(${look.dark}, ${look.light}, flStain);
flBase *= 0.86 + 0.28 * flC.b;
float flJoint = 0.0;
float flWorn = smoothstep(0.3, 0.62, flC.b * 0.5 + flB.a * 0.5);
${look.marks}
diffuseColor.rgb = flBase;
// Schatten der Rakete: Verdeckung durch eine Walze
vec3 flAxis = uTail - uTip;
vec3 flTo = vFloor - uTip;
vec3 flD = flTo - flAxis * clamp(dot(flTo, flAxis) / dot(flAxis, flAxis), 0.0, 1.0);
float flL = length(flD);
float flShade = 1.0 - clamp(-flD.y * ${(0.85 * look.girth).toFixed(3)} / (flL * flL * flL), 0.0, 0.72);
${look.name === 'workshop' ? 'flShade *= 1.0 - 0.55 * exp(-max(length(flP) - 0.98, 0.0) * 5.5);' : ''}`)
        .replace('#include <envmap_fragment>', '')
        .replace('#include <aomap_fragment>', `
reflectedLight.indirectDiffuse *= flShade;
reflectedLight.directDiffuse *= mix(1.0, flShade, 0.6);
// Licht durch den Torspalt, wird nach vorn breiter und schwächer
${look.beam}
reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.72, 0.86, 1.0) * flBeam;
// Spiegelbild, nach unten verwischt; Flecken machen es unruhig
vec2 flUv = vScreen.xy / vScreen.w * 0.5 + 0.5;
flUv.x = 1.0 - flUv.x;
flUv += (vec2(flB.r, flC.r) - 0.5) * 0.006;
float flBlur = 1.3 + 2.3 * flStain;
vec3 flM = textureLod(uMirror, flUv, flBlur).rgb * 0.34;
flM += textureLod(uMirror, flUv + vec2(0.004, 0.012), flBlur + 0.4).rgb * 0.2;
flM += textureLod(uMirror, flUv - vec2(0.004, 0.014), flBlur + 0.4).rgb * 0.2;
flM += textureLod(uMirror, flUv + vec2(-0.005, 0.030), flBlur + 1.0).rgb * 0.13;
flM += textureLod(uMirror, flUv - vec2(-0.005, 0.034), flBlur + 1.0).rgb * 0.13;
float flFacing = saturate(dot(geometryViewDir, geometryNormal));
float flGloss = (0.13 + 0.72 * pow(1.0 - flFacing, 2.6)) * (1.25 - 0.95 * flStain) * (1.0 - 0.6 * flJoint);
reflectedLight.indirectDiffuse += flM * flGloss;`);
    };
    material.customProgramCacheKey = () => `${look.name}-floor`;
    const plane = new PlaneGeometry(...look.size);
    plane.rotateX(-PI / 2);
    this.mesh = new Mesh(plane, material);
    this.mesh.position.set(0, 0, look.z);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'floor';
    // zuerst zeichnen: so wechselt das Ziel fürs Spiegelbild vor dem Bild und nicht mittendrin
    this.mesh.renderOrder = -1;
    this.mesh.onBeforeRender = (renderer, scene, camera) => this.reflect(renderer, scene as Scene, camera);
  }

  resize(width: number, height: number): void {
    const k = Math.min(1, 440 / Math.max(width, height));
    this.target.setSize(Math.max(4, Math.round(width * k)), Math.max(4, Math.round(height * k)));
  }

  /** Spiegelbild klein vorab zeichnen (Kamera unter dem Boden) */
  private reflect(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    const before = renderer.getRenderTarget();
    if (before === this.target) return;
    const m = this.mirror;
    m.matrixWorldInverse.copy(this.flip).multiply(camera.matrixWorldInverse).multiply(this.under);
    m.matrixWorld.copy(m.matrixWorldInverse).invert();
    m.projectionMatrix.copy(camera.projectionMatrix);
    // seitenverkehrt, also auch den Versatz des Bildausschnitts umdrehen
    m.projectionMatrix.elements[8] *= -1;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    this.mesh.visible = false;
    for (const o of this.hidden) o.visible = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, m);
    renderer.setRenderTarget(before);
    for (const o of this.hidden) o.visible = true;
    this.mesh.visible = true;
    renderer.shadowMap.autoUpdate = auto;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}

// ───────────────────────────── Ständer ─────────────────────────────

const STEEL = tone(0x8e9397, 1, 0.3);
const GUN = tone(0x3b4045, 0.85, 0.42, 0.4);
const PAD = tone(0x17191b, 0, 0.85);

/** Drehteil senkrecht: Profil [Radius, Höhe] von oben nach unten */
export const upright = (b: Builder, items: Parameters<Builder['turn']>[0], seg = 64, bevel = 0.006): void => {
  b.at(new Matrix4().makeRotationX(PI / 2), () => b.turn(items, seg, bevel));
};
/** y → z im Drehteil (oben = kleines z) */
export const h = (r: number, y: number): readonly [number, number] => [r, -y];

function baseGeometry(): BufferGeometry {
  const b = new Builder();
  upright(b, [GUN, h(0, 0.12), h(0.3, 0.12), h(0.3, 0.135), h(0.86, 0.135), h(0.9, 0.12), STEEL, h(0.94, 0.12), h(0.94, 0.095), GUN, h(0.92, 0.09), h(0.92, 0.07), h(0.98, 0.065), h(0.98, 0)], 96);
  upright(b, [GUN, h(0.12, 0.62), h(0.135, 0.62), STEEL, h(0.15, 0.6), h(0.15, 0.56), GUN, h(0.13, 0.55), h(0.13, 0.3), h(0.2, 0.17), h(0.24, 0.13)], 48);
  b.at(new Matrix4().makeRotationX(-PI / 2), () => {
    b.around(18, 0, () => b.at(new Matrix4().makeRotationX(-PI / 2).setPosition(0, 0.8, 0.135), () => b.bolt(0, 0, 0, 0.018)));
    b.around(6, 0, () => b.box(0, 0.24, 0.24, 0.03, 0.18, 0.22, GUN, 0.01));
  });
  return b.build();
}

/** ausfahrbares Rohr, oben das Gelenklager. Ursprung = Gelenk */
function liftGeometry(): BufferGeometry {
  const b = new Builder();
  upright(b, [STEEL, h(0, -0.12), h(0.07, -0.12), h(0.07, -2.9)], 40);
  upright(b, [GUN, h(0.07, -0.1), h(0.1, -0.12), h(0.1, -0.2), h(0.075, -0.22)], 40);
  for (const s of [-1, 1]) {
    b.box(s * 0.066, -0.06, 0, 0.026, 0.19, 0.13, GUN, 0.008);
    b.at(new Matrix4().makeRotationY(PI / 2).setPosition(s * 0.082, 0, 0), () => b.turn([
      STEEL, [0, s < 0 ? -0.02 : -0.004], [0.036, s < 0 ? -0.02 : -0.004], [0.036, s < 0 ? 0.004 : 0.02], [0, s < 0 ? 0.004 : 0.02]], 24, 0.004));
  }
  return b.build();
}

/** Sattel, kippt mit der Rakete. Ursprung = Gelenk, Raketenachse SADDLE darüber */
function saddleGeometry(): BufferGeometry {
  const b = new Builder();
  b.box(0, 0.02, 0, 0.1, 0.13, 0.11, GUN, 0.02);
  b.box(0, 0.115, 0, 0.09, 0.09, 0.62, GUN, 0.02);
  const arc = (z: number, r0: number, r1: number, width: number, span: number, t: Tone) => {
    const n = 10;
    const p = (r: number, i: number): [number, number] => {
      const a = -PI / 2 + ((i / n) * 2 - 1) * span;
      return [r * Math.cos(a), SADDLE + r * Math.sin(a)];
    };
    const nrm = (i: number, s: number): [number, number, number] => {
      const a = -PI / 2 + ((i / n) * 2 - 1) * span;
      return [s * Math.cos(a), s * Math.sin(a), 0];
    };
    for (let i = 0; i < n; i++) {
      const [a, c, d, e] = [p(r0, i), p(r0, i + 1), p(r1, i + 1), p(r1, i)];
      for (const s of [-1, 1]) b.poly([[...a, z + (s * width) / 2], [...c, z + (s * width) / 2], [...d, z + (s * width) / 2], [...e, z + (s * width) / 2]], [0, 0, s], t);
      b.poly([[...e, z - width / 2], [...d, z - width / 2], [...d, z + width / 2], [...e, z + width / 2]], [nrm(i, 1), nrm(i + 1, 1), nrm(i + 1, 1), nrm(i, 1)], t);
      b.poly([[...a, z - width / 2], [...c, z - width / 2], [...c, z + width / 2], [...a, z + width / 2]], [nrm(i, -1), nrm(i + 1, -1), nrm(i + 1, -1), nrm(i, -1)], t);
    }
    for (const [i, s] of [[0, -1], [n, 1]] as const) {
      const [a, e] = [p(r0, i), p(r1, i)];
      b.poly([[...a, z - width / 2], [...e, z - width / 2], [...e, z + width / 2], [...a, z + width / 2]], [s, 0.4, 0], t, 0.6);
    }
  };
  for (const z of [-0.26, 0.26]) {
    arc(z, RADIUS + 0.004, RADIUS + 0.034, 0.07, 0.5, PAD);
    arc(z, RADIUS + 0.032, RADIUS + 0.058, 0.09, 0.53, GUN);
    b.box(0, 0.165, z, 0.07, 0.07, 0.08, GUN, 0.012);
  }
  return b.build();
}

// ───────────────────────────── Dunst und Staub ─────────────────────────────

function hazeMaterial(color: number, power: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
    uniforms: { uColor: { value: new Color(color).multiplyScalar(power) } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float d = clamp(1.0 - dot(vUv, vUv), 0.0, 1.0);
  // Streuung gegen Farbstufen
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(max(uColor * d * d * d + n * 0.0006, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
}

function makeDust(): Points<BufferGeometry, ShaderMaterial> {
  const n = 110;
  const seed = new Float32Array(n * 3);
  let s = 41;
  for (let i = 0; i < n * 3; i++) seed[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(seed, 3));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSize: { value: 1 } },
    vertexShader: `uniform float uTime;
uniform float uSize;
varying float vGlow;
void main() {
  vec3 p = position;
  p.x = fract(p.x + uTime * 0.0035 * (0.5 + p.z) + 0.02 * sin(uTime * 0.23 + p.y * 40.0));
  p.y = fract(p.y - uTime * 0.0028 * (0.4 + p.x));
  vec3 w = vec3((p.x - 0.5) * 11.0, 0.2 + p.y * 5.2, (p.z - 0.5) * 9.0 - 0.5);
  vec4 v = modelViewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * v;
  float edge = smoothstep(0.0, 0.12, p.x) * smoothstep(1.0, 0.88, p.x) * smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.85, p.y);
  vGlow = edge * (0.45 + 0.55 * sin(uTime * 0.9 + position.x * 90.0));
  gl_PointSize = clamp(uSize * (0.6 + position.z) / -v.z, 1.0, 9.0);
}`,
    fragmentShader: `varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vec3(0.17, 0.165, 0.15) * max(vGlow, 0.0) * smoothstep(1.0, 0.0, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  const points = new Points(g, m);
  points.frustumCulled = false;
  return points;
}

// ───────────────────────────── Vorschaubilder ─────────────────────────────

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Alle Eckpunkte im Weltraum (matrixWorld muss stimmen); p wird wiederverwendet */
function eachVertex(root: Object3D, visit: (p: Vector3) => void): void {
  const p = new Vector3();
  const m = new Matrix4();
  root.traverse((o) => {
    if (!(o instanceof Mesh) || o.name === 'flame') return;
    const pos = o.geometry.attributes.position as BufferAttribute;
    const copies = o instanceof InstancedMesh ? o.count : 1;
    for (let k = 0; k < copies; k++) {
      m.copy(o.matrixWorld);
      if (o instanceof InstancedMesh) {
        o.getMatrixAt(k, m);
        m.premultiply(o.matrixWorld);
      }
      for (let i = 0; i < pos.count; i++) visit(p.fromBufferAttribute(pos, i).applyMatrix4(m));
    }
  });
}

/** Blick je Fach: [Drehung, Neigung, Kippen im Bild] */
const VIEWS: Record<Shelf, readonly [number, number, number]> = {
  nose: [2.35, 0.32, 0.12], body: [2.42, 0.3, 0.62], wings: [2.42, 0.42, 0.1], engine: [-0.72, 0.3, 0.1], stage: [2.42, 0.36, 0.3]
};
/** kleinere Teile füllen etwas weniger Platz */
const FILL: Partial<Record<PartId, number>> = {
  'nose-1': 0.84, 'nose-3': 0.95, 'body-1': 0.8, 'body-2': 0.9, 'charge-1': 0.66, 'charge-2': 0.78, 'charge-3': 0.92, 'ballast-1': 0.6, 'brain-1': 0.66, 'fin-1': 0.84, 'fin-2': 0.92, 'engine-1': 0.84, 'engine-2': 0.94, 'split-1': 0.6, 'split-2': 0.7,
  'body-4': 0.9, 'seek-1': 0.64, 'seek-2': 0.68, 'seek-3': 0.64, 'seek-4': 0.62, 'seek-5': 0.64, 'body-5': 0.82, 'jam-1': 0.68, 'fin-4': 0.84, 'engine-7': 0.9
};

function renderThumbnails(renderer: WebGLRenderer, env: Texture, size: number): Record<PartId, string> {
  const edge = Math.max(16, Math.round(size));
  const cell = Math.min(640, edge * 2);
  const cols = 4;
  const rows = Math.ceil(PARTS.length / cols);
  const scene = new Scene();
  scene.environment = env;
  scene.environmentIntensity = 1.3;
  const light = (hex: number, power: number, x: number, y: number, z: number) => {
    const l = new DirectionalLight(hex, power);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(0xfff1dd, 3.7, -2, 6, 6);
  light(0xa9cdf2, 5.5, -6, 3, -3.5);
  light(0xbfd6ee, 4.2, 6, 1.5, -4);
  scene.add(new HemisphereLight(0xaebccb, 0x39414a, 0.55));

  const shot = new WebGLRenderTarget(cell, cell, { type: HalfFloatType, samples: 4 });
  const sheet = new WebGLRenderTarget(cols * cell, rows * cell, { depthBuffer: false });
  // Tonwerte und sRGB von Hand, weil three das nur auf der Leinwand macht
  const develop = new ShaderMaterial({
    blending: NoBlending, depthTest: false, depthWrite: false,
    uniforms: { uShot: { value: shot.texture }, toneMappingExposure: { value: renderer.toneMappingExposure } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D uShot;
varying vec2 vUv;
#include <tonemapping_pars_fragment>
void main() {
  vec4 c = texture2D(uShot, vUv);
  vec3 rgb = ACESFilmicToneMapping(c.rgb / max(c.a, 0.001));
  rgb = mix(1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, rgb * 12.92, vec3(lessThanEqual(rgb, vec3(0.0031308))));
  gl_FragColor = vec4(rgb, c.a);
}`
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), develop);
  quad.frustumCulled = false;
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const oldTarget = renderer.getRenderTarget();
  const oldFace = renderer.getActiveCubeFace();
  const oldMip = renderer.getActiveMipmapLevel();
  const oldColor = renderer.getClearColor(new Color());
  const oldAlpha = renderer.getClearAlpha();
  const oldAuto = renderer.autoClear;
  renderer.setClearColor(0x000000, 0);

  const camera = new PerspectiveCamera();
  const distance = 9;
  camera.position.set(0, 0, distance);
  camera.updateMatrixWorld();
  PARTS.forEach((part, i) => {
    const object = createPart(part.id);
    const [yaw, pitch, roll] = VIEWS[part.shelf];
    const pose = new Group();
    pose.rotation.set(0, 0, roll);
    const tilt = new Group();
    tilt.rotation.set(pitch, yaw, 0);
    tilt.add(object);
    pose.add(tilt);
    scene.add(pose);
    scene.updateMatrixWorld(true);
    // Ausschnitt genau um das Teil legen
    let [l, r, b, t] = [9, -9, 9, -9];
    eachVertex(object, (p) => {
      const w = distance - p.z;
      l = Math.min(l, p.x / w);
      r = Math.max(r, p.x / w);
      b = Math.min(b, p.y / w);
      t = Math.max(t, p.y / w);
    });
    const half = (Math.max(r - l, t - b) / 2) * (1.05 / (FILL[part.id] ?? 1));
    const cx = (l + r) / 2;
    const cy = (b + t) / 2;
    const near = 1;
    camera.projectionMatrix.makePerspective((cx - half) * near, (cx + half) * near, (cy + half) * near, (cy - half) * near, near, 30, renderer.coordinateSystem);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.autoClear = true;
    renderer.setRenderTarget(shot);
    renderer.render(scene, camera);
    sheet.viewport.set((i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
    renderer.autoClear = false;
    renderer.setRenderTarget(sheet);
    renderer.render(quad, lens);
    pose.removeFromParent();
    (object.userData.dispose as () => void)();
  });

  const pixels = new Uint8Array(cols * cell * rows * cell * 4);
  renderer.readRenderTargetPixels(sheet, 0, 0, cols * cell, rows * cell, pixels);
  renderer.setRenderTarget(oldTarget, oldFace, oldMip);
  renderer.setClearColor(oldColor, oldAlpha);
  renderer.autoClear = oldAuto;

  const big = document.createElement('canvas');
  big.width = big.height = cell;
  const small = document.createElement('canvas');
  small.width = small.height = edge;
  const from = big.getContext('2d')!;
  const to = small.getContext('2d')!;
  to.imageSmoothingQuality = 'high';
  const image = from.createImageData(cell, cell);
  const out = {} as Record<PartId, string>;
  PARTS.forEach((part: Part, i) => {
    const x = (i % cols) * cell * 4;
    const y0 = Math.floor(i / cols) * cell;
    // Zeile 0 liegt in WebGL unten
    for (let y = 0; y < cell; y++) {
      const start = (y0 + cell - 1 - y) * cols * cell * 4 + x;
      image.data.set(pixels.subarray(start, start + cell * 4), y * cell * 4);
    }
    from.putImageData(image, 0, 0);
    to.clearRect(0, 0, edge, edge);
    to.drawImage(big, 0, 0, edge, edge);
    out[part.id] = small.toDataURL('image/png');
  });
  shot.dispose();
  sheet.dispose();
  develop.dispose();
  quad.geometry.dispose();
  return out;
}

// ───────────────────────────── Werkstatt ─────────────────────────────

/** Äusserste Punkte eines Teils, für die der Bildausschnitt gerechnet wird (Raum des Teils, einmal je Teil) */
type Item = { readonly id: PartId } & Trim;
const long = (item: Item): number => sectionOf(item as Item & { id: SectionId }).length;
/** Länge eines Stücks; ein Kranz zählt wie ein kurzes Teil */
const longOf = (what: Stray['what']): number => (Array.isArray(what) ? lengthOf(what as Design) : 0.5);
const outlines = new Map<string, Float32Array>();
function outline(item: Item, group: Object3D): Float32Array {
  const { id } = item;
  const key = `${id}/${item.size ?? 0}`;
  const known = outlines.get(key);
  if (known) return known;
  const slices = 7;
  const sectors = 16;
  const [z0, z1] = isFin(id) ? [-finPart(id).reach[0], finPart(id).reach[1]] : [0, long(item)];
  const best = new Float32Array(slices * sectors * 4).fill(-1);
  group.updateWorldMatrix(true, true);
  const root = group.matrixWorld.clone().invert();
  eachVertex(group, (p) => {
    p.applyMatrix4(root);
    const s = clamp(Math.floor(((p.z - z0) / (z1 - z0)) * slices), 0, slices - 1);
    const a = Math.floor(((Math.atan2(p.y, p.x) + PI) / (2 * PI)) * sectors) % sectors;
    const r = Math.hypot(p.x, p.y);
    const at = (s * sectors + a) * 4;
    if (r <= best[at]!) return;
    best.set([r, p.x, p.y, p.z], at);
  });
  const out: number[] = [];
  for (let i = 0; i < best.length; i += 4) if (best[i]! >= 0) out.push(best[i + 1]!, best[i + 2]!, best[i + 3]!);
  const points = new Float32Array(out);
  outlines.set(key, points);
  return points;
}

/** Zwei sortierte Reihen paaren, ohne die Reihenfolge zu kreuzen; kürzester Weg gewinnt */
function pairUp(a: readonly number[], b: readonly number[]): [number, number][] {
  if (a.length > b.length) return pairUp(b, a).map(([i, k]) => [k, i]);
  const memo = new Map<string, { cost: number; pairs: [number, number][] }>();
  const best = (i: number, k: number): { cost: number; pairs: [number, number][] } => {
    if (i === a.length) return { cost: 0, pairs: [] };
    const key = `${i},${k}`;
    const known = memo.get(key);
    if (known) return known;
    const next = best(i + 1, k + 1);
    let out = { cost: Math.abs(a[i]! - b[k]!) + next.cost, pairs: [[i, k] as [number, number], ...next.pairs] };
    if (b.length - k > a.length - i) {
      const skip = best(i, k + 1);
      if (skip.cost < out.cost) out = skip;
    }
    memo.set(key, out);
    return out;
  };
  return best(0, 0).pairs;
}

/** Ein Teil im Bild; Ort im Raum der Rakete (z = 0 am Ständer), federt zum Ziel */
interface View {
  item: Item;
  /** Anpassungen, mit denen das Modell gebaut ist */
  look: string;
  module: Module;
  /** Teil im Bauplan, null = hängt am Zeiger oder schwebt lose daneben */
  spot: Spot | null;
  /** schwebt lose: Teil n von diesem Stück */
  lie: Stray | null;
  n: number;
  /** gekippt um die Querachse, im Bogenmass; geht an der Rakete auf 0 */
  lean: number;
  at: Vector3;
  goal: Vector3;
  speed: Vector3;
  /** Drehung um die Längsachse; copy = die wievielte rundherum, nur an Seitenträgern */
  roll: number;
  copy: number;
  /** vorderstes oder hinterstes Teil: Man sähe hinein */
  open: boolean;
  /** Flossen fliegen von aussen ein: 0.6 → 0 */
  spread: number;
  /** Platten an den offenen Enden, solange alles auseinandergezogen ist */
  caps?: ReturnType<typeof createCaps> | undefined;
}
/** Lücke zwischen auseinandergezogenen Teilen in m */
const APART = 0.3;
interface Place {
  item: Item;
  spot: Spot | null;
  z: number;
  /** Teil davor, für die Verkleidung am Trennring */
  behind?: SectionId | undefined;
  /** am Seitenstapel: Winkel, und die wievielte Kopie */
  angle?: number;
  copy?: number;
  open?: boolean;
  lie?: Stray;
  n?: number;
}
const isOpen = (list: readonly Section[], i: number): boolean =>
  !sectionPart(list[i]!.id).space && ((i === 0 && sectionPart(list[i]!.id).kind !== 'nose') || (i === list.length - 1 && (sectionPart(list[i]!.id).kind !== 'engine' || !!list[i]!.flip)));
/** Stück, das nicht an der Rakete ist, um seine Mitte */
function apiece(what: readonly Section[] | Item): Place[] {
  const out: Place[] = [];
  if (Array.isArray(what)) {
    const design = what as Design;
    const part = layout(design);
    const mid = part.length / 2;
    design.forEach((s, i) => out.push({ item: s, spot: null, z: part.starts[i]! - mid, behind: neighbor(design, i), open: isOpen(design, i) }));
    for (const f of part.fins) out.push({ item: f.item, spot: null, z: f.z - mid }, ...besides(f.item, null, f.z - mid));
  } else out.push({ item: what as Item, spot: null, z: 0 }, ...besides(what as Fin, null, 0));
  return out;
}
/** Teile an einem Seitenträger bei z, einmal je Kopie */
function besides(arm: Fin, spot: Spot | null, z: number): Place[] {
  const stack = stackOf(arm);
  const n = ringOf(arm);
  let at = z - rackLength(stack) / 2;
  return stack.flatMap((item, sub) => {
    const front = at;
    at += sectionOf(item).length;
    return Array.from({ length: n }, (_, copy): Place => ({ item, spot: spot && { ...spot, sub }, z: front, angle: angleOf(arm) + (copy / n) * 2 * PI, copy, open: isOpen(stack, sub) }));
  });
}

export const createWorkshop: CreateWorkshop = (renderer): Workshop => {
  const scene = new Scene();
  scene.name = 'workshop';
  scene.background = new Color(0x0c1014);
  scene.fog = new FogExp2(0x18212a, 0.021);
  const camera = new PerspectiveCamera(40, 1, 0.3, 260);
  const env = makeEnvironment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.75;

  const skin = acquireSkin();
  const owned: { dispose(): void }[] = [env, { dispose: () => skin.release() }];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const solid = (g: BufferGeometry, shadow: boolean): Mesh => {
    const mesh = new Mesh(own(g), skin.material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    return mesh;
  };

  // Raum
  const hangar = solid(hangarGeometry(), false);
  hangar.name = 'hangar';
  const lamps = new Mesh(own(lampGeometry()), own(new MeshBasicMaterial({ vertexColors: true })));
  const dusk = new Mesh(own(new PlaneGeometry(130, 60)), own(new MeshBasicMaterial({ map: own(duskTexture()), fog: false, color: new Color(1.7, 1.7, 1.7) })));
  // Horizont auf Augenhöhe, weit weg
  dusk.position.set(-20, 26.2, -130);
  scene.add(hangar, lamps, dusk);

  // Dunst: Schein am Tor, Lichtkegel über der Rakete, Staub
  const glow = new Mesh(own(new PlaneGeometry(1, 1)), own(hazeMaterial(0x7f9fbe, 0.045)));
  glow.position.set((GAP[0] + GAP[1]) / 2, 3.4, BACK + 1.6);
  glow.scale.set(17, 13, 1);
  const warm = new Mesh(glow.geometry, own(hazeMaterial(0xff9d5c, 0.05)));
  warm.position.set((GAP[0] + GAP[1]) / 2, 3.25, BACK + 1.7);
  warm.scale.set(8, 1.5, 1);
  const pool = new Mesh(glow.geometry, own(hazeMaterial(0x9fb4c8, 0.016)));
  pool.position.set(0, 3.6, -6);
  pool.scale.set(17, 11, 1);
  const dust = makeDust();
  own(dust.geometry);
  own(dust.material);
  glow.renderOrder = 1;
  warm.renderOrder = 1;
  pool.renderOrder = 2;
  dust.renderOrder = 6;
  scene.add(glow, warm, pool, dust);

  // Licht: warmes Hauptlicht von vorn oben, zwei kühle Kanten von hinten
  const spot = (hex: number, power: number, x: number, y: number, z: number, angle: number): SpotLight => {
    const l = new SpotLight(hex, power, 0, angle, 0.85, 2);
    l.position.set(x, y, z);
    l.target.position.set(0, 1.4, 0);
    scene.add(l, l.target);
    return l;
  };
  const key = spot(0xffecd6, 600, -3.4, 8.2, 6.2, 0.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 3;
  key.shadow.camera.far = 16;
  key.shadow.radius = 2.2;
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.0006;
  own(key);
  const rims = [spot(0xa8cbee, 640, 6.4, 6.2, -7.6, 0.4), spot(0x8fb6e2, 460, -7.4, 4.4, -6.8, 0.4)];
  for (const l of rims) own(l);
  scene.add(new HemisphereLight(0x8ba0b4, 0x1c2126, 0.7));

  const floor = own(new Floor(skin.grunge, [glow, warm, pool, dust]));
  scene.add(floor.mesh);

  // Ständer: dreht mit, Rohr fährt beim Kippen aus, Sattel kippt
  const table = new Group();
  const base = solid(baseGeometry(), true);
  const lift = solid(liftGeometry(), true);
  const head = new Group();
  const cradle = new Group();
  cradle.position.y = SADDLE;
  head.add(solid(saddleGeometry(), true), cradle);
  const ring = new Mesh(own(new PlaneGeometry(2.2, 2.2)), own(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec2 vP;\nvoid main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP;
void main() {
  float d = abs(length(vP) - 0.985);
  float line = smoothstep(0.014, 0.004, d);
  gl_FragColor = vec4(vec3(0.62, 0.8, 1.0) * (line * 0.9 + exp(-d * 26.0) * 0.05 * smoothstep(0.115, 0.05, d)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  })));
  ring.rotation.x = -PI / 2;
  ring.position.y = 0.006;
  ring.renderOrder = 1;
  table.add(base, lift, head, ring);
  scene.add(table);

  // Leuchtringe an den Nähten des gewählten Teils
  const glowRing = own(new CylinderGeometry(RADIUS + 0.013, RADIUS + 0.013, 0.02, 64, 1, true).rotateX(PI / 2));
  const glowSkin = own(new MeshBasicMaterial({ color: new Color(0.75, 1.25, 1.9), transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
  const glows = Array.from({ length: 12 }, () => {
    const mesh = new Mesh(glowRing, glowSkin);
    mesh.visible = false;
    cradle.add(mesh);
    return mesh;
  });

  // Knoten an den freien Nähten, solange ein Teil in der Hand ist
  const knots = new InstancedMesh(own(new SphereGeometry(0.036, 20, 14)), own(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, fog: false })), 96);
  knots.count = 0;
  knots.renderOrder = 7;
  knots.frustumCulled = false;
  cradle.add(knots);
  let nodes: readonly Joint[] = [];
  let pulse = 0;
  let taken = -1;
  /** beim Umstecken dreht sich die Rakete um ihre Achse, damit Seitenstapel nicht vor dem Rumpf liegen; now folgt goal */
  const turn = { now: 0, goal: 0 };
  /** so viel höher liegt sie auf dem Sattel, weil unten ein Seitenstapel hängt */
  const rise = { now: 0, goal: 0 };
  const [free1, taken1, spare] = [new Color(0.75, 1.25, 1.9), new Color(2.1, 1.35, 0.45), new Matrix4()];

  // Zustand
  let views: View[] = [];
  let shown: Design = [];
  let mark: Spot | null = null;
  /** Rakete ohne das gehaltene Teil; steht still, solange umgesteckt wird */
  let still: Design | null = null;
  /** hervorgehobene Stufe */
  let focus: number | null = null;
  /** Vergrösserung: 1 = ganze Rakete; zoomAt = Stelle, die dabei in der Mitte bleibt */
  let zoom = 1;
  let zoomAt = 0;
  let look = 0;
  /** Lage der vordersten Rumpfnaht, solange still gilt */
  let anchor = 0;
  /** Lage der Spitze im Raum der Rakete */
  let origin = 0;
  let length = 4;
  const loose = new Vector3();
  /** Teil am Zeiger: so weit gekippt, im Bogenmass */
  let tilted = 0;
  let strays: readonly Stray[] = [];
  const balance = { weight: 0, air: 0 };
  const smooth = { weight: 0, air: 0 };
  let hull: Float32Array = new Float32Array(0);
  let yaw = 2.15;
  let pitch = 0.1;
  let side = yaw;
  let yawSpeed = 0;
  let pitchSpeed = 0;
  let movedX = 0;
  let movedY = 0;
  let held = false;
  let tanH = TAN_WIDE;
  let tanV = TAN_WIDE;
  let distance = 9;
  let goal = 9;
  let screen = { width: 1, height: 1 };

  // Windkanal
  let tunnel: Tunnel | null = null;
  /** eingestellter Wind; null = aus */
  let wind: number | null = null;
  let model: Model | null = null;
  let swing = newSwing();
  let news: 'bang' | 'snap' | null = null;
  /** Nase links: Der Wind kommt von links */
  const facing = () => PI / 2 + Math.round((yaw - PI / 2) / (2 * PI)) * 2 * PI;
  /** 0 = Werkbank, 1 = Kanal steht */
  const inside = { now: 0, goal: 0 };
  /** verschoben, damit der Schwerpunkt über dem Gelenk liegt */
  const slip = { now: 0, goal: 0 };
  /** abgerissen: diese Teile fliegen davon und kommen nach einer Weile zurück */
  let gone: { of(spot: Spot): boolean; for: number } | null = null;
  // Prüfstand
  const stand = new TestStand(scene);
  owned.push(stand);
  const room: Room = { height: 1.6, turn: 0, world: (out) => cradle.localToWorld(out) };
  const target = new Vector3();
  const aimAt = new Vector3();
  const buffer = new Vector2();
  const ray = new Raycaster();
  const v = new Vector3();
  const w = new Vector3();
  const w1 = new Vector3();

  /** kleinster Abstand, bei dem die Rakete in jeder Lage im freien Bereich bleibt */
  function fit(): number {
    const cd = Math.cos(LOOK_DOWN);
    const sd = Math.sin(LOOK_DOWN);
    let d = 0;
    for (let k = -2; k <= 2; k++) {
      const cp = Math.cos((k / 2) * MAX_PITCH);
      const sp = Math.sin((k / 2) * MAX_PITCH);
      for (let i = 0; i < hull.length; i += 3) {
        const x0 = hull[i]!;
        const along = hull[i + 2]! + slip.goal;
        const y0 = hull[i + 1]! * cp - along * sp;
        const z0 = hull[i + 1]! * sp + along * cp;
        for (let j = 0; j < 36; j++) {
          const a = (j / 36) * 2 * PI;
          const x = x0 * Math.cos(a) + z0 * Math.sin(a);
          const z1 = -x0 * Math.sin(a) + z0 * Math.cos(a);
          const y = y0 * cd - z1 * sd;
          const z = y0 * sd + z1 * cd;
          d = Math.max(d, z + Math.abs(x) / tanH, z + Math.abs(y) / tanV);
        }
      }
    }
    // einzelne Teile nicht riesig zeigen, sonst fehlt der Platz zum Ziehen
    // im Kanal braucht es vorn und hinten Platz für den Wind
    // lose Teile bleiben von der Seite im Bild
    if (!stand.on && wind === null && !apart) for (const { what, at } of strays) d = Math.max(d, (Math.abs(at[2]) + longOf(what) / 2) / tanH, (Math.abs(at[1]) + ROOM) / tanV);
    return Math.max(d, 1.6 * Math.hypot(1, 1 / tanH)) * (stand.on ? 1.34 : wind === null ? MARGIN : 1.24);
  }

  /** Winkel, bei dem jeder Seitenstapel möglichst weit neben dem Rumpf zu sehen ist */
  function spread(angles: readonly number[]): number {
    let best = { score: -1, roll: 0 };
    for (let k = 0; angles.length && k <= 12; k++) for (const s of [-1, 1]) {
      const roll = (s * k * PI) / 24;
      const score = Math.min(...angles.map((a) => Math.abs(Math.sin(a + roll)))) - k * 0.004;
      if (score > best.score) best = { score, roll };
    }
    return best.roll;
  }
  /** Platz für einen Stapel, der unten über dem Sattel hängt */
  function settle(): void {
    rise.goal = Math.max(0, ...layout(shown).fins.map(({ item, z }) => {
      const half = Math.max(0.17, rackLength(stackOf(item)) / 2);
      if (!isArm(item) || Math.abs(origin + slip.goal + z) > half + 0.3) return 0;
      const n = ringOf(item);
      const low = Math.max(...Array.from({ length: n }, (_, i) => -Math.sin(angleOf(item) + (i / n) * 2 * PI + turn.goal)));
      return clamp((low - 0.6) / 0.3, 0, 1) * (stackOf(item).length ? RACK_AXIS : 0.09);
    }));
  }
  function pose(): void {
    const saddle = SADDLE + rise.now;
    cradle.position.set(0, saddle, slip.now);
    cradle.rotation.z = turn.now;
    const reach = Math.max(-origin - slip.now, origin + length + slip.now);
    // im Kanal bleibt das Gelenk auf einer Höhe
    const tilt = Math.abs(pitch) + (MAX_PITCH - Math.abs(pitch)) * inside.now;
    const height = Math.max(REST_HEIGHT, reach * Math.sin(tilt) + 0.78 * Math.cos(tilt) + 0.34) + rise.now * 0.7;
    const joint = height - saddle * Math.cos(pitch);
    table.rotation.y = yaw;
    lift.position.y = joint;
    head.position.y = joint;
    head.rotation.x = pitch;
    // das Gestell zittert unter dem Schub
    if (stand.shake) head.position.y += stand.shake * 0.004 * Math.sin(pulse * 71) * Math.sin(pulse * 113 + 1);
    // Mitte der Rakete in der Welt
    const back = saddle * Math.sin(pitch);
    target.set(Math.sin(yaw) * back, height, Math.cos(yaw) * back);
    // vergrössert: der Blick rückt zur angeschauten Stelle
    const flat0 = Math.cos(pitch) * look;
    aimAt.set(target.x + Math.sin(yaw) * flat0, height - Math.sin(pitch) * look, target.z + Math.cos(yaw) * flat0);
    const end = (out: Vector3, at: number) => {
      const z = at + slip.now;
      const flat = Math.cos(pitch) * z;
      out.set(target.x + Math.sin(yaw) * flat, height - Math.sin(pitch) * z, target.z + Math.cos(yaw) * flat);
    };
    end(floor.tip, origin);
    end(floor.tail, origin + length);
    camera.position.set(aimAt.x, aimAt.y + Math.sin(LOOK_DOWN) * distance, aimAt.z + Math.cos(LOOK_DOWN) * distance);
    camera.rotation.set(-LOOK_DOWN, 0, 0);
    camera.updateMatrixWorld();
    table.updateMatrixWorld();
    // der warme Schein bleibt am Horizont, also auf Augenhöhe
    warm.position.y = camera.position.y + 0.1;
  }

  /** Teile auf die gewünschten Plätze verteilen; gleiche Teile behalten Modell und Reihenfolge */
  function arrange(places: Place[], first: boolean): void {
    const kept = new Map<Place, View>();
    const used = new Set<View>();
    const keep = (place: Place, test: (x: View) => boolean) => {
      const view = !kept.has(place) && views.find((x) => x.item.id === place.item.id && x.copy === (place.copy ?? -1) && !used.has(x) && test(x));
      if (!view) return;
      kept.set(place, view);
      used.add(view);
    };
    // lose Teile bleiben, wo sie sind; was eben noch in der Hand war, ist beim Loslassen das gleiche Stück
    for (const p of places) if (p.lie) keep(p, (x) => x.lie === p.lie && x.n === p.n);
    for (const p of places) if (!p.spot) keep(p, (x) => !x.spot && x.n === p.n && (!x.lie || !strays.includes(x.lie)));
    for (const id of new Set(places.map((p) => p.item.id))) {
      // erst jede Kopie eines Seitenstapels für sich, dann alles, was übrig ist
      const lanes = [...new Set(places.filter((p) => p.item.id === id).map((p) => p.copy ?? -1))];
      for (const lane of [...lanes, null]) {
        const spots = places.filter((p) => p.item.id === id && !kept.has(p) && (lane === null || (p.copy ?? -1) === lane)).map((place) => ({ place, z: place.spot ? place.z : (place.lie?.at[2] ?? loose.z) + place.z })).sort((a, b) => a.z - b.z);
        const have = views.filter((x) => x.item.id === id && !used.has(x) && (lane === null || x.copy === lane)).map((view) => ({ view, z: view.spot ? view.goal.z : view.at.z })).sort((a, b) => a.z - b.z);
        for (const [i, k] of pairUp(have.map((x) => x.z), spots.map((x) => x.z))) {
          kept.set(spots[k]!.place, have[i]!.view);
          used.add(have[i]!.view);
        }
      }
    }
    for (const view of views) if (!used.has(view)) {
      view.caps?.dispose();
      view.module.dispose();
    }
    views = places.map((place) => {
      let view = kept.get(place);
      const { item, angle } = place;
      const [x, y, roll] = angle === undefined ? [0, 0, 0] : [Math.cos(angle) * RACK_AXIS, Math.sin(angle) * RACK_AXIS, angle - PI / 2];
      const { kind: role } = partById(item.id)!;
      const behind = (role === 'split' && skirtOf(place.behind)) || (place.behind && { engine: 'mount', nose: 'bus' }[role as string] === partById(place.behind)!.kind) ? place.behind : undefined;
      const look = `${trimKey(item)}${behind ?? ''}/${item.decal ?? 0}.${item.serial ?? 0}`;
      if (view && !!view.item.flip !== !!item.flip && !isFin(item.id)) {
        // umgekehrt: Es dreht sich um seine Mitte weiter, statt zu springen
        const half = long(item) / 2;
        const mid = v.set(0, -Math.sin(view.lean) * half, Math.cos(view.lean) * half).add(view.at);
        view.lean += view.lean > 0 ? -PI : PI;
        view.at.set(mid.x, mid.y + Math.sin(view.lean) * half, mid.z - Math.cos(view.lean) * half);
      }
      if (view && view.look !== look) {
        // angepasst: neues Modell am gleichen Ort
        view.caps?.dispose();
        view.caps = undefined;
        view.module.dispose();
        view.module = createModule(item.id, item, behind);
        view.look = look;
        cradle.add(view.module.group);
      }
      if (!view) {
        const module = createModule(item.id, item, behind);
        view = { item, look, module, spot: place.spot, lie: null, n: 0, lean: 0, at: new Vector3(x, y, place.z), goal: new Vector3(), speed: new Vector3(), spread: 0, roll, copy: -1, open: false };
        if (!first && place.spot) {
          const kind = isFin(item.id) ? 'fin' : sectionPart(item.id).kind;
          if (angle !== undefined) view.at.set(x * 2, y * 2, place.z);
          else if (kind === 'fin') view.spread = 0.6;
          else if (kind === 'nose') view.at.z -= 0.5;
          else if (kind === 'engine') view.at.z += 0.5;
          else view.at.y += 0.55;
        } else if (!place.spot) {
          view.at.set(x, y, place.z);
          view.lean = place.lie ? place.lie.tilt * DEG : tilted;
          afloat(place.lie ?? null, view.at);
        }
        cradle.add(module.group);
      }
      view.item = item;
      view.spot = place.spot;
      view.lie = place.lie ?? null;
      view.n = place.n ?? 0;
      // bei losen Teilen nur die Lage innerhalb der Gruppe
      view.goal.set(x, y, place.z);
      view.roll = roll;
      view.copy = place.copy ?? -1;
      view.open = !!place.open;
      return view;
    });
  }

  /** Schwerpunkt und Druckpunkt: der ganzen Rakete oder in dem Moment, in dem die hervorgehobene Stufe fliegt */
  function weigh(): void {
    const stages = stagesOf(shown);
    const part = focus === null ? shown : shown.slice(0, stages[focus]!.to + 1);
    Object.assign(balance, balanceOf(part));
  }

  /** Umriss für den Wind: Rumpf, Seitenstapel und wo es wirbelt */
  function trace(): void {
    if (!tunnel || !shown.length) return;
    const o = newOutline(origin + slip.goal, origin + slip.goal + length);
    const n = o.core.length;
    for (const view of views) {
      if (!view.spot || (gone && gone.of(view.spot))) continue;
      const { item } = view;
      const points = outline(item, view.module.group);
      const fin = isFin(item.id);
      const [z0, z1] = fin ? [-finPart(item.id as FinId).reach[0], finPart(item.id as FinId).reach[1]] : [0, long(item as Section)];
      const rings = new Float32Array(7);
      for (let i = 0; i < points.length; i += 3) {
        const j = clamp(Math.floor(((points[i + 2]! - z0) / (z1 - z0)) * 7), 0, 6);
        rings[j] = Math.max(rings[j]!, Math.hypot(points[i]!, points[i + 1]!));
      }
      const { drag, kind } = partById(item.id)!;
      const rough = fin ? drag * 6 : kind === 'nose' ? Math.max(0, drag - 0.3) * 1.5 : drag * 1.6;
      const span = Math.max(...rings);
      const base = view.goal.z + slip.goal - o.from;
      for (let k = Math.max(0, Math.ceil((base + z0) / o.step)); k < n && k * o.step <= base + z1 + 1e-6; k++) {
        const t = clamp(((k * o.step - base - z0) / (z1 - z0)) * 7 - 0.5, 0, 6);
        const j = Math.min(5, Math.floor(t));
        const r = rings[j]! + (rings[j + 1]! - rings[j]!) * (t - j);
        o.rough[k] = Math.min(1.6, o.rough[k]! + rough);
        o.reach[k] = Math.max(o.reach[k]!, fin ? span : r + 0.05);
        if (fin) continue;
        if (view.copy < 0) o.core[k] = Math.max(o.core[k]!, r);
        o.top[k] = Math.max(o.top[k]!, view.goal.y + r);
        o.low[k] = Math.max(o.low[k]!, r - view.goal.y);
      }
    }
    // flache Stirn: Die Luft reisst sofort ab
    if (partById(shown[0]!.id)!.kind !== 'nose') for (let k = 0; k < 6 && k < n; k++) {
      o.rough[k] = 1.5;
      o.reach[k] = Math.max(o.reach[k]!, o.core[k]! + 0.16);
    }
    tunnel.shape(o);
  }
  /** Schwerpunkt übers Gelenk rücken und neu wägen, solange der Kanal läuft */
  function hang(): void {
    model = wind === null ? null : modelOf(shown);
    slip.goal = wind === null || !shown.length ? 0 : -(origin + balanceOf(shown).weight);
    if (gone && !shown.some((_, section) => gone!.of({ section }) || shown[section]!.fins.some((_, fin) => gone!.of({ section, fin })))) gone = null;
  }
  function frameHull(): void {
    const all: number[] = [];
    for (const view of views) {
      if (!view.spot) continue;
      const points = outline(view.item, view.module.group);
      aside(view, v.copy(view.goal));
      const [c, s] = [Math.cos(view.roll), Math.sin(view.roll)];
      for (let i = 0; i < points.length; i += 3) all.push(points[i]! * c - points[i + 1]! * s + v.x, points[i]! * s + points[i + 1]! * c + v.y, points[i + 2]! + v.z);
    }
    hull = new Float32Array(all);
  }

  let apart = false;
  /** auseinandergezogen: Stapel längs, Seitenstapel dazu nach aussen */
  const aside = (view: View, out: Vector3): void => {
    if (!apart || !view.spot) return;
    out.z += (view.spot.section - (shown.length - 1) / 2) * APART;
    if (view.spot.sub === undefined) return;
    const { stack } = itemAt(shown, { section: view.spot.section, fin: view.spot.fin! }) as Fin;
    out.set(out.x * 1.75, out.y * 1.75, out.z + (view.spot.sub - (stack!.length - 1) / 2) * APART * 0.8);
  };
  /** Platten an die offenen Enden setzen oder wegnehmen */
  function cap(): void {
    for (const view of views) {
      if (isFin(view.item.id)) continue;
      if ((apart || view.open) && !view.caps && (view.spot || view.open) && !view.look.includes('bus-')) view.module.group.add((view.caps = createCaps(view.item.id, view.item)).mesh);
      // erst wenn die Teile wieder beisammen sind, sieht man die Platten nicht mehr
      if (!apart && !view.open && view.caps && Math.abs(view.at.z - view.goal.z) < 0.004) {
        view.caps.dispose();
        view.caps = undefined;
      }
    }
  }

  /** von der Lage im Stück zur Lage im Raum der Rakete; lie null = am Zeiger */
  function afloat(lie: Stray | null, out: Vector3): void {
    const a = lie ? lie.tilt * DEG : tilted;
    out.set(out.x, out.y * Math.cos(a) - out.z * Math.sin(a), out.y * Math.sin(a) + out.z * Math.cos(a));
    if (lie) out.add(w1.set(...lie.at));
    else out.add(loose);
  }
  /** Teile federn an ihren Platz */
  function slide(dt: number): void {
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    for (const view of views) {
      const free = view.spot === null;
      if (gone && view.spot && gone.of(view.spot)) {
        // weg mit dem Wind, taumelnd
        view.speed.z = Math.min(16, view.speed.z + 26 * dt);
        view.speed.y += ((view.at.y >= 0 ? 2.2 : -2.2) - view.speed.y) * Math.min(1, dt * 3);
        view.at.addScaledVector(view.speed, dt);
        view.module.group.position.copy(view.at);
        view.module.group.rotation.set(gone.for * (2.2 + (view.spot.section % 3) * 0.7), 0, view.roll);
        continue;
      }
      if (stand.on && view.spot && stand.place(view)) continue;
      if (view.lie) view.module.group.visible = !apart && wind === null && !stand.on;
      const lean = view.spot ? 0 : view.lie ? view.lie.tilt * DEG : tilted;
      view.lean += (lean - view.lean) * (1 - Math.exp(-dt / 0.06));
      if (Math.abs(lean - view.lean) < 1e-4) view.lean = lean;
      view.module.group.rotation.set(view.lean, 0, view.roll);
      w.copy(view.goal);
      aside(view, w);
      if (free) afloat(view.lie, w);
      const k = free ? 900 : 460;
      const c = 2 * Math.sqrt(k) * (free ? 1 : 0.72);
      for (let i = 0; i < steps && dt > 0; i++) {
        view.speed.addScaledVector(v.copy(w).sub(view.at), k * h).multiplyScalar(1 / (1 + c * h));
        view.at.addScaledVector(view.speed, h);
      }
      view.spread *= Math.exp(-dt / 0.07);
      view.module.group.position.copy(view.at);
      view.module.group.scale.set(1 + view.spread, 1 + view.spread, 1);
      // Klappflügel gehen beim Anstecken auf
      view.module.unfold(1 - Math.min(1, view.spread / 0.5));
      view.module.brake(Math.min(1, view.spread * 2.4));
    }
    knots.count = still ? nodes.length : 0;
    for (let i = 0; i < knots.count; i++) {
      const big = i === taken ? 1.35 : 1 + 0.12 * Math.sin(pulse * 5);
      knots.setMatrixAt(i, spare.makeScale(big, big, big).setPosition(...sideways(nodes[i]!.angle), origin + nodes[i]!.z));
      knots.setColorAt(i, i === taken ? taken1 : free1);
    }
    if (knots.count) {
      knots.instanceMatrix.needsUpdate = true;
      knots.instanceColor!.needsUpdate = true;
    }
    cap();
    const ease = dt > 0 ? 1 - Math.exp(-dt / 0.08) : 1;
    smooth.weight += (origin + balance.weight - smooth.weight) * ease;
    smooth.air += (origin + balance.air - smooth.air) * ease;
    // Ringe an beiden Enden des gewählten Teils, bei Spitze und Antrieb nur an der Naht
    const chosen = views.filter((x) => sameSpot(x.spot, mark));
    const stage = !chosen.length && focus !== null && !still && !apart ? stagesOf(shown)[focus] : undefined;
    glows.forEach((mesh, i) => {
      if (stage) {
        const { starts, length: all } = layout(shown);
        mesh.visible = i === 0 ? stage.from > 0 : i === 1 && stage.to < shown.length - 1;
        mesh.position.set(0, 0, origin + (i ? starts[stage.to + 1] ?? all : starts[stage.from]!));
        return;
      }
      const view = chosen[i >> 1];
      const end = i % 2;
      mesh.visible = !!view;
      if (!view) return;
      const { id } = view.item;
      if (isFin(id)) {
        const { reach } = finPart(id);
        mesh.position.set(0, view.at.y, view.at.z + (end ? reach[1] : -reach[0]));
        return;
      }
      const { kind } = sectionPart(id);
      mesh.visible = !((kind === 'nose' && !end) || (kind === 'engine' && end));
      mesh.position.set(view.at.x, view.at.y, view.at.z + (end ? long(view.item) : 0));
    });
  }

  /** Punkt auf der Achse oder daneben → CSS-Pixel, w = Tiefe */
  function project(z: number, x = 0, y = 0): Point & { w: number } {
    v.set(x, y, z).applyMatrix4(cradle.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    v.applyMatrix4(camera.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * screen.width, y: (0.5 - v.y * 0.5) * screen.height, w: depth };
  }
  const sideways = (angle?: number): [number, number] => (angle === undefined ? [0, 0] : [Math.cos(angle) * RACK_AXIS, Math.sin(angle) * RACK_AXIS]);
  const aim = (x: number, y: number) => ray.setFromCamera(new Vector2((x / screen.width) * 2 - 1, 1 - (y / screen.height) * 2), camera);

  const workshop: Workshop = {
    scene,
    camera,
    show(design, chosen = null, free = null, others = []) {
      const first = views.length === 0 && shown.length === 0;
      const plan = layout(design);
      if (stand.on && design !== shown) stand.stop(views);
      shown = design;
      mark = chosen;
      length = plan.length;
      origin = still ? anchor - plan.hull[0] : -length / 2;
      const places: Place[] = design.map((s, section) => ({ item: s, spot: { section }, z: origin + plan.starts[section]!, behind: neighbor(design, section), open: isOpen(design, section) }));
      for (const f of plan.fins) {
        places.push({ item: f.item, spot: f.spot, z: origin + f.z });
        if (isArm(f.item)) places.push(...besides(f.item, f.spot, origin + f.z));
      }
      strays = others;
      if (free) places.push(...apiece(free).map((p, n) => ({ ...p, n })));
      for (const lie of strays) places.push(...apiece(lie.what).map((p, n) => ({ ...p, n, lie })));
      arrange(places, first);
      settle();
      if (focus !== null && focus >= stagesOf(design).length) focus = null;
      weigh();
      hang();
      if (!still) {
        frameHull();
        trace();
        goal = hull.length ? fit() : goal;
      }
      if (first) {
        distance = goal;
        slide(0);
      }
      pose();
    },
    pull(x, y, tilt = 0) {
      tilted = tilt * DEG;
      // Ebene durch die Rakete, quer zum Blick
      aim(x, y);
      const { origin: from, direction: to } = ray.ray;
      camera.getWorldDirection(v);
      const t = w.copy(target).sub(from).dot(v) / to.dot(v);
      cradle.worldToLocal(loose.copy(from).addScaledVector(to, t));
    },
    spare(size) {
      const [half, top] = [size / 2, Math.max(0.8, (goal * tanV) / MARGIN - ROOM)];
      const wide = Math.max(half, (goal * tanH) / MARGIN - half);
      const z = clamp(loose.z, -wide, wide);
      // nicht im Rumpf und nicht im Gestell darunter
      const over = z + half > origin - 0.1 && z - half < origin + length + 0.1;
      const y = clamp(over && Math.abs(loose.y) < ROOM ? (loose.y < 0 ? -ROOM : ROOM) : loose.y, -Math.min(top, REST_HEIGHT - 0.3), top);
      const post = y < 0 && Math.abs(z) < half + 0.3;
      return [post ? Math.sign(cradle.worldToLocal(w.copy(camera.position)).x) * 0.5 : 0, y, z].map((q) => Math.round(q * 100) / 100) as [number, number, number];
    },
    hold(next, extra = 0, angles = []) {
      turn.goal = next ? spread(angles) : 0;
      if (next) {
        workshop.explode(false);
        workshop.burn(null);
        const { hull: seam, length: long } = layout(next);
        // die vorderste Naht bleibt, wo sie ist
        if (!still) anchor = origin + layout(shown).hull[0];
        still = next;
        side = wind === null ? PI / 2 + Math.round((yaw - PI / 2) / PI) * PI : facing();
        // Platz für die Rakete samt Teil, auch wenn sie dann nicht mehr in der Mitte steht
        const reach = Math.max(seam[0] - anchor, long + extra - seam[0] + anchor, extra) + 0.15;
        goal = Math.max(goal, (reach / tanH) * MARGIN);
      } else still = null;
      settle();
      yawSpeed = pitchSpeed = 0;
    },
    joints(at, on = -1) {
      nodes = at.slice(0, 96);
      taken = on;
    },
    point: ({ z, angle }) => project(origin + z, ...sideways(angle)),
    touch(x, y) {
      const from = still ? anchor - layout(still).hull[0] : origin;
      const long = Math.max(1, still ? layout(still).length : length);
      const a = project(from);
      const b = project(from + long);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const size = Math.max(1, Math.hypot(dx, dy));
      const s = ((x - a.x) * dx + (y - a.y) * dy) / (size * size);
      const z = (long * s * a.w) / (s * a.w + (1 - s) * b.w);
      const off = Math.abs((x - a.x) * dy - (y - a.y) * dx) / size;
      let spot: Spot | null = null;
      aim(x, y);
      const near = views.filter((q) => (q.spot || q.lie) && q.module.group.visible);
      const hit = ray.intersectObjects(near.map((q) => q.module.group), true).find((q) => q.object.name !== 'flame');
      let over: Object3D | null = hit?.object ?? null;
      while (over && !near.some((q) => q.module.group === over)) over = over.parent;
      const under = over && near.find((q) => q.module.group === over);
      if (under) spot = under.spot;
      if (under && under.lie) return { z, off, spot: null, stray: strays.indexOf(under.lie) };
      // knapp daneben zählt auch, die Rakete ist am Handy dünn
      if (!spot && !still && off < 20 && z >= 0 && z <= long) {
        const { starts } = layout(shown);
        spot = { section: starts.findLastIndex((q) => q <= z) };
      }
      return { z, off, spot, stray: -1 };
    },
    explode(on) {
      if (on) {
        workshop.blow(null);
        workshop.burn(null);
      }
      if (on === apart) return;
      apart = on;
      frameHull();
      if (hull.length) goal = fit();
    },
    get apart() { return apart; },
    parts: () => views.flatMap((view) => (view.spot && view.copy < 1 ? [{ spot: view.spot, at: project(view.at.z + (isFin(view.item.id) ? 0 : long(view.item) / 2), view.at.x, view.at.y) }] : [])),
    focus(stage) {
      if (stage === focus) return;
      focus = stage;
      weigh();
    },
    zoom(factor, x, y) {
      if (zoom >= 1 && factor < 1) zoomAt = 0;
      // die Stelle unter dem Zeiger kommt näher
      if (factor < 1) {
        const at = workshop.touch(x, y).z + origin;
        zoomAt += (clamp(at, origin, origin + length) - zoomAt) * 0.35;
      }
      zoom = clamp(zoom * factor, 0.3, 1.25);
    },
    get scale() {
      const a = project(-0.5);
      const b = project(0.5);
      // von vorn gesehen ist sie kurz, darum über die Tiefe
      return Math.max(Math.hypot(b.x - a.x, b.y - a.y), screen.height / (2 * a.w * Math.tan((camera.fov * PI) / 360)));
    },
    marks: () => ({ weight: project(smooth.weight), air: project(smooth.air) }),
    burn(run) {
      stand.stop(views);
      if (run && shown.length && !still) {
        workshop.explode(false);
        workshop.blow(null);
        zoom = 1;
        zoomAt = 0;
        stand.start(run);
      }
      if (hull.length) goal = fit();
    },
    get stand() { return stand.void ? null : stand; },
    blow(to) {
      if (to !== null) {
        workshop.burn(null);
        workshop.explode(false);
        if (!tunnel) {
          tunnel = own(createTunnel());
          scene.add(tunnel.root);
        }
        if (wind === null) {
          swing = newSwing();
          tunnel.clear();
          zoom = 1;
          zoomAt = 0;
        }
      }
      if (to === wind) return;
      const turned = (to === null) !== (wind === null);
      wind = to;
      if (!turned) return;
      if (to === null) gone = null;
      hang();
      if (hull.length) goal = fit();
      trace();
    },
    nudge() {
      if (wind !== null && !still) swing.rate += 2.6;
    },
    get air(): Air | null {
      if (wind === null || !model) return null;
      return {
        goal: wind, wind: swing.wind, angle: swing.angle, drag: dragForce(model, swing.wind, swing.angle), model, torn: !!gone,
        take: () => { const was = news; news = null; return was; }
      };
    },
    drag(dx, dy, x) {
      held = true;
      if (stand.on) return;
      if (wind !== null) {
        // wer am Heck zieht, hebt das Heck
        const tail = x !== undefined && x > project(-slip.now).x;
        pitch = clamp(pitch + (tail ? dy : -dy) * 0.0062, -MAX_PITCH, MAX_PITCH);
        return;
      }
      movedX += dx;
      movedY += dy;
      yaw += dx * 0.0085;
      pitch = clamp(pitch - dy * 0.0062, -MAX_PITCH, MAX_PITCH);
    },
    release() {
      held = false;
    },
    resize(width, height, free) {
      screen = { width, height };
      const w = Math.max(1, free.width);
      const f = Math.max(1, free.height);
      tanH = Math.max(TAN_WIDE, (TAN_HIGH * w) / f);
      tanV = (tanH * f) / w;
      const cx = free.x + w / 2;
      const cy = free.y + f / 2;
      camera.aspect = width / height;
      camera.fov = (2 * Math.atan((tanH * height) / w) * 180) / PI;
      camera.setViewOffset(width, height, width / 2 - cx, height / 2 - cy, width, height);
      const ratio = renderer.getPixelRatio();
      floor.resize(width * ratio, height * ratio);
      if (hull.length) goal = distance = fit();
      pose();
    },
    update(time, dt) {
      const step = clamp(dt, 0, 0.1);
      pulse = time;
      inside.goal = wind === null ? 0 : 1;
      if (step > 0 && stand.on) {
        // eingespannt, Nase links
        yaw += (facing() - yaw) * (1 - Math.exp(-step / 0.12));
        pitch += (0 - pitch) * (1 - Math.exp(-step / 0.1));
        yawSpeed = pitchSpeed = 0;
      } else if (step > 0 && wind !== null && model) {
        const face = facing();
        yaw += (face - yaw) * (1 - Math.exp(-step / 0.12));
        yawSpeed = pitchSpeed = 0;
        if (still) pitch += (0 - pitch) * (1 - Math.exp(-step / 0.09));
        swing.held = held || !!still || inside.now < 0.8;
        if (swing.held) swing.angle = pitch;
        const what = stepSwing(swing, model, gone ? 0 : wind, step);
        if (!swing.held) pitch = swing.angle;
        if (what) news = what;
        if (what === 'snap') {
          gone = { of: tornOff(shown, model.snap!), for: 0 };
          for (const view of views) view.speed.set(0, 0, 0);
          trace();
        } else if (gone && (gone.for += step) > 2.8) {
          // zurück an den Platz: Es war nur ein Versuch
          for (const view of views) if (view.spot && gone.of(view.spot)) view.at.sub(view.goal).clampLength(0, 4).add(view.goal);
          gone = null;
          swing.torn = false;
          swing.angle = pitch;
          swing.rate = 0;
          trace();
        }
      } else if (step > 0) {
        if (still) {
          yaw += (side - yaw) * (1 - Math.exp(-step / 0.09));
          pitch += (0 - pitch) * (1 - Math.exp(-step / 0.09));
        } else if (held) {
          // Tempo des Fingers glätten, für den Schwung beim Loslassen
          const k = 1 - Math.exp(-step / 0.05);
          yawSpeed += ((movedX * 0.0085) / step - yawSpeed) * k;
          pitchSpeed += ((-movedY * 0.0062) / step - pitchSpeed) * k;
        } else {
          const slow = Math.exp(-step / 0.4);
          yawSpeed = clamp(yawSpeed, -9, 9) * slow;
          pitchSpeed = clamp(pitchSpeed, -5, 5) * slow;
          yaw += yawSpeed * step;
          pitch = clamp(pitch + pitchSpeed * step, -MAX_PITCH, MAX_PITCH);
        }
      }
      if (step > 0) {
        movedX = movedY = 0;
        for (const x of [turn, rise, slip]) x.now += (x.goal - x.now) * (1 - Math.exp(-step / 0.09));
        inside.now += clamp(inside.goal - inside.now, -step / 0.45, step / 0.45);
        const near = still ? 1 : zoom;
        distance += (goal * near - distance) * (1 - Math.exp(-step / 0.11));
        look += ((near < 1 ? clamp(zoomAt, origin, origin + length) * Math.min(1, (1 - near) * 2.2) : 0) - look) * (1 - Math.exp(-step / 0.11));
      }
      const burning = stand.on;
      room.height = head.position.y + cradle.position.y;
      room.turn = turn.now;
      stand.update(step, time, views, room, camera);
      if (burning && !stand.on && hull.length) goal = fit();
      slide(step);
      pose();
      if (tunnel) {
        tunnel.root.visible = inside.now > 0.01;
        // geblasen wird erst, wenn alles steht
        if (inside.now < 1) tunnel.clear();
        if (tunnel.root.visible) tunnel.update(step, {
          speed: inside.now < 1 ? 0 : swing.wind, angle: pitch, x: target.x, y: target.y, mid: target.y, half: tanH * goal + (1 - inside.now) * 3,
          arc: Math.max(-origin - slip.now, origin + length + slip.now) + 0.1
        });
      }
      dust.material.uniforms.uTime!.value = time % 3600;
      renderer.getDrawingBufferSize(buffer);
      dust.material.uniforms.uSize!.value = buffer.y * 0.028;
    },
    thumbnails: (size) => renderThumbnails(renderer, env.texture, size),
    dispose() {
      for (const view of views) {
        view.caps?.dispose();
        view.module.dispose();
      }
      views = [];
      shown = [];
      for (const x of owned) x.dispose();
      owned.length = 0;
      scene.clear();
    }
  };
  pose();
  return workshop;
};
