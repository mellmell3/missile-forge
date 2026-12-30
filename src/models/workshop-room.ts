/** Werkstatt: Lichtumgebung, Hangar, Boden mit Spiegelung, Ständer und Dunst */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, type Camera, CanvasTexture, Color, CylinderGeometry, type DataTexture,
  FogExp2, Group, HalfFloatType, HemisphereLight, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, Scene, ShaderMaterial, SphereGeometry, SpotLight,
  SRGBColorSpace, type Texture, Vector3, type WebGLRenderer, WebGLRenderTarget
} from 'three';
import { acquireSkin, Builder, RADIUS, tone, type Tone } from './missiles.ts';

export const PI = Math.PI;
/** Raketenachse über dem Kippgelenk */
export const SADDLE = 0.47;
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
/** Halle, Licht, Boden und Ständer; own merkt sich, was am Schluss weg muss */
export function buildHall(renderer: WebGLRenderer) {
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
  return { scene, camera, env, owned, own, warm, dust, floor, table, lift, head, cradle, glows, knots };
}
