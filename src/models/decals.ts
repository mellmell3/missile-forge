/** Aufschriften auf dem Rumpf: Schablonenschrift, Strichliste der versenkten Schiffe, Zeichen. Eigene dünne Flächen über dem Lack. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { DECALS } from '../core/parts.ts';

const W = 512;
const H = 256;
const INK = '#c9c6b8';
const SMOKE = '#1d2022';
/** Farbe der Schablone; Rot steht auf weissen Trägerraketen mit schwarzen Feldern */
export type Ink = 'light' | 'dark' | 'red';
const INKS: Record<Ink, string> = { light: INK, dark: SMOKE, red: '#7c2a1f' };
type Pen = CanvasRenderingContext2D;

/** versenkte Schiffe, das neuste zuletzt: 0 = kleinstes Boot … 1 = grösstes Schiff */
let tally: readonly number[] = [];
const FONT = (size: number): string => `700 ${size}px "DIN Condensed", "Avenir Next Condensed", "Arial Narrow", sans-serif`;

/** Schrift mit Stegen, wie mit der Schablone gesprüht */
function stencil(c: Pen, text: string, size: number): void {
  c.font = FONT(size);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  const { width, actualBoundingBoxAscent: up } = c.measureText(text);
  const k = Math.min(1, (W - 24) / width);
  c.save();
  c.translate(W / 2, H / 2 + (up * k) / 2);
  c.scale(k, k);
  c.fillText(text, 0, 0);
  // Stege: je Zeichen ein schmaler Spalt in der Mitte
  c.globalCompositeOperation = 'destination-out';
  let x = -width / 2;
  for (const letter of text) {
    const w = c.measureText(letter).width;
    c.fillRect(x + w / 2 - size * 0.022, -up - 4, size * 0.044, up * 0.3 + 4);
    c.fillRect(x + w / 2 - size * 0.022, -up * 0.3, size * 0.044, up * 0.3 + 4);
    x += w;
  }
  c.restore();
}
/** Schiff von der Seite, w breit, steht auf y */
function boat(c: Pen, x: number, y: number, w: number, big: number): void {
  const h = w * 0.13;
  c.beginPath();
  c.moveTo(x - w / 2, y - h);
  c.lineTo(x + w / 2, y - h * 1.35);
  c.lineTo(x + w * 0.4, y);
  c.lineTo(x - w * 0.44, y);
  c.fill();
  c.fillRect(x - w * 0.2, y - h * 2.1, w * 0.42, h * 1.2);
  c.fillRect(x - w * 0.02, y - h * 3, w * 0.16, h);
  if (big > 0.35) c.fillRect(x + w * 0.05, y - h * 4.6, w * 0.035, h * 2);
  if (big > 0.6) {
    c.fillRect(x - w * 0.34, y - h * 1.9, w * 0.1, h * 0.9);
    c.fillRect(x + w * 0.27, y - h * 2, w * 0.1, h * 0.9);
  }
}
function star(c: Pen, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.382 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
}
const DRAW: Record<(typeof DECALS)[number], (c: Pen, serial: number) => void> = {
  None() {},
  Number: (c, serial) => stencil(c, String(serial).padStart(2, '0'), 270),
  Navy: (c) => stencil(c, 'NAVY', 230),
  Kills(c) {
    const shown = tally.slice(-10);
    if (!shown.length) {
      // noch nichts versenkt: leere Plätze
      c.setLineDash([9, 7]);
      c.lineWidth = 3;
      for (let i = 0; i < 5; i++) c.strokeRect(24 + i * 96, 96, 78, 60);
      return;
    }
    shown.forEach((big, i) => boat(c, 63 + (i % 5) * 96, shown.length > 5 ? 108 + Math.floor(i / 5) * 108 : 160, 62 + big * 26, big));
  },
  Star(c) {
    c.fillRect(20, 96, W - 40, 64);
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(W / 2, H / 2, 112, 0, 7);
    c.fill();
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = SMOKE;
    c.beginPath();
    c.arc(W / 2, H / 2, 104, 0, 7);
    c.fill();
    c.fillRect(20, 122, 132, 12);
    c.fillRect(W - 152, 122, 132, 12);
    c.fillStyle = INK;
    star(c, W / 2, H / 2 + 6, 98);
  },
  Spade(c) {
    c.fillRect(W / 2 - 84, 10, 168, 236);
    c.fillStyle = SMOKE;
    c.beginPath();
    c.moveTo(W / 2, 48);
    c.bezierCurveTo(W / 2 + 14, 92, W / 2 + 66, 108, W / 2 + 62, 150);
    c.bezierCurveTo(W / 2 + 58, 184, W / 2 + 18, 184, W / 2 + 8, 160);
    c.quadraticCurveTo(W / 2 + 10, 196, W / 2 + 28, 208);
    c.lineTo(W / 2 - 28, 208);
    c.quadraticCurveTo(W / 2 - 10, 196, W / 2 - 8, 160);
    c.bezierCurveTo(W / 2 - 18, 184, W / 2 - 58, 184, W / 2 - 62, 150);
    c.bezierCurveTo(W / 2 - 66, 108, W / 2 - 14, 92, W / 2, 48);
    c.fill();
    c.font = FONT(44);
    c.textAlign = 'center';
    c.fillText('A', W / 2 - 62, 50);
    c.fillText('A', W / 2 + 62, 238);
  },
  Bolt(c) {
    c.beginPath();
    for (const [x, y] of [[20, 74], [246, 40], [226, 112], [492, 84], [262, 216], [282, 146]] as const) c.lineTo(x, y);
    c.closePath();
    c.fill();
  }
};

const skins = new Map<string, { material: MeshStandardMaterial; paint(): void }>();
/** Farbe leicht abgerieben: feine Kratzer und Flecken fehlen */
function wear(c: Pen, seed: number): void {
  let s = seed * 7919 + 13;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) {
    c.globalAlpha = 0.25 + next() * 0.6;
    const long = next() < 0.3 ? 6 + next() * 26 : 1 + next() * 4;
    c.fillRect(next() * W, next() * H, long, 1 + next() * 2.4);
  }
  c.globalAlpha = 1;
}
function skinOf(decal: number, serial: number, ink: Ink): MeshStandardMaterial {
  const key = `${decal}/${serial}/${ink}`;
  let skin = skins.get(key);
  if (!skin) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d')!;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const material = new MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    skin = {
      material,
      paint() {
        c.reset();
        c.fillStyle = c.strokeStyle = INKS[ink];
        DRAW[DECALS[decal]!](c, serial);
        wear(c, decal + serial);
        map.needsUpdate = true;
      }
    };
    skin.paint();
    skins.set(key, skin);
  }
  return skin.material;
}
/** Strichliste neu malen, auch auf Raketen, die schon dastehen */
export function setTally(ships: readonly number[]): void {
  if (ships.length === tally.length && ships.every((x, i) => x === tally[i])) return;
  tally = [...ships];
  for (const [key, skin] of skins) if (key.startsWith(`${DECALS.indexOf('Kills')}/`)) skin.paint();
}

/** Bogen, so hoch wie der Winkel: beidseits, liest sich von aussen */
const HALF = 0.5;
const STEPS = 14;
function patch(r: number, wide: number, half: number, side: 1 | -1): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const v = i / STEPS;
    const a = (v * 2 - 1) * half;
    for (const u of [0, 1]) {
      pos.push(side * Math.cos(a) * r, Math.sin(a) * r, side * (0.5 - u) * wide);
      nor.push(side * Math.cos(a), Math.sin(a), 0);
      uv.push(u, v);
    }
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  return g;
}
/** Aufschrift in der Mitte eines Rumpfteils von der Länge long*/
export function createDecal(decal: number, serial: number, r: number, long: number, ink: Ink): { group: Group; dispose(): void } {
  const group = new Group();
  group.name = 'decal';
  const material = skinOf(decal, serial, ink);
  // die Strichliste ist klein geschrieben und darf grösser sein; auf kurzen Teilen wird alles kleiner
  const half = HALF * Math.min(DECALS[decal] === 'Kills' ? 1.6 : 1, (long * 0.92) / (r * HALF * 2 * (W / H)));
  const wide = r * half * 2 * (W / H);
  const meshes = ([1, -1] as const).map((side) => {
    const mesh = new Mesh(patch(r + 0.004, wide, half, side), material);
    mesh.position.z = long / 2;
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    group.add(mesh);
    return mesh;
  });
  return { group, dispose: () => meshes.forEach((m) => m.geometry.dispose()) };
}
