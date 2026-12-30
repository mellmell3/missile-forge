/** Kennzeichen an Bord: Flagge im Wind, Deckgeschütz mit Leuten, Netze, Antennen. Alles erfunden bis auf die Streifen. */
import { AdditiveBlending, BufferAttribute, CanvasTexture, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace, type Object3D, type Texture } from 'three';
import type { Dress, Flag } from '../core/dress.ts';
import type { ShipId } from '../core/ships.ts';
import { mix, type Builder, type V3 } from './ship-build.ts';
import { whip } from './ship-kit.ts';

const STEEL = { rough: 0.5, metal: 0.35, wear: 0.5 } as const;

/** Standort und Breite der Flagge, Platz des Deckgeschützes */
const SPOTS: Record<ShipId, { flag: V3; wide: number; gun?: V3 }> = {
  dinghy: { flag: [-0.98, 2.45, -0.3], wide: 1.05, gun: [0.95, 0.2, 0] },
  speedboat: { flag: [-2.75, 3.85, 0], wide: 1.6, gun: [4.6, 1.52, 0] },
  trawler: { flag: [-4.9, 9.6, 0], wide: 2.6, gun: [7.2, 3.1, 0] },
  patrol: { flag: [0.7, 13.6, 0], wide: 3.4 },
  corvette: { flag: [5.8, 23.4, 0], wide: 4.8 },
  frigate: { flag: [-19.6, 28.8, 0], wide: 6.2 },
  cruiser: { flag: [18.2, 45, 0], wide: 8.4 },
  carrier: { flag: [-8.9, 57, 26.4], wide: 9 },
  battleship: { flag: [16.4, 47.4, 0], wide: 9 },
  freighter: { flag: [-60.7, 11.6, 0], wide: 4.8 },
  raft: { flag: [0, 3, 0], wide: 1 }
};

function sailor(b: Builder, x: number, y: number, z: number, turn = 0): void {
  b.at({ x, y, z, ry: turn }, () => {
    b.paint(0x23282a, { rough: 0.9 }).both(() => b.cyl([0, 0, 0.1], [0, 0.82, 0.09], 0.08, 0.1, 8));
    b.paint(0x39423f, { rough: 0.9 }).soft(0, 0.78, 0, 0.26, 0.62, 0.42, 0.1, 3);
    b.both(() => b.cyl([0.02, 1.32, 0.22], [0.36, 1.08, 0.12], 0.06, 0.05, 7));
    b.paint(0xa98a70, { rough: 0.8 }).ball([0.01, 1.56, 0], 0.11, 0.13, 0.1, 12, 8);
    b.paint(0x2c3231, { rough: 0.6 }).ball([0, 1.6, 0], 0.14, 0.12, 0.13, 12, 6, 90, 180);
  });
}
/** Maschinengeschütz auf einem Sockel mit Schild, zwei Leute daran */
function deckGun(b: Builder, [x, y, z]: V3, s: number): void {
  b.whole(() => {
    b.paint(0x4a5155, STEEL).cyl([x, y, z], [x, y + 0.95 * s, z], 0.2 * s, 0.13 * s, 14);
    b.paint(0x5d676c, { rough: 0.55, wear: 0.6 });
    for (const side of [-1, 1]) b.at({ x: x + 0.24 * s, y: y + 1.0 * s, z: z + side * 0.36 * s, ry: -side * 0.3, rz: 0.14 }, () => b.box(0, 0, 0, 0.04, 0.72 * s, 0.56 * s, { bottom: true }));
    b.paint(0x2b3134, { rough: 0.45, metal: 0.6 }).soft(x - 0.1 * s, y + 1.05 * s, z, 0.8 * s, 0.24 * s, 0.24 * s, 0.05, 2);
    b.cyl([x + 0.2 * s, y + 1.18 * s, z], [x + 1.85 * s, y + 1.34 * s, z], 0.06 * s, 0.045 * s, 10);
    b.cyl([x + 1.72 * s, y + 1.33 * s, z], [x + 1.95 * s, y + 1.35 * s, z], 0.085 * s, 0.085 * s, 10);
  });
  sailor(b, x - 0.75 * s, y, z);
  sailor(b, x - 0.55 * s, y, z + 0.62 * s, 0.4);
}
/** dasselbe unter einer Plane: ein eckiger Haufen, vorn schaut das Rohr heraus */
function covered(b: Builder, [x, y, z]: V3, s: number): void {
  b.whole(() => {
    b.paint(0x7a7760, { rough: 0.95, wear: 0.4 }).soft(x, y - 0.05, z, 2.5 * s, 1.75 * s, 1.7 * s, 0.34 * s, 4, (p) => {
      const k = Math.max(0, (p[1] - y) / (1.75 * s));
      return [x + (p[0] - x) * (1 - 0.42 * k) + 0.12 * s * k, p[1] - 0.12 * s * Math.abs(Math.sin(p[2] * 3.1 + p[0] * 2)), z + (p[2] - z) * (1 - 0.5 * k)];
    });
    b.paint(0x24292b, { rough: 0.45, metal: 0.6 }).cyl([x + 0.7 * s, y + 1.22 * s, z], [x + 2.6 * s, y + 1.42 * s, z], 0.075 * s, 0.055 * s, 10);
    b.cyl([x + 2.45 * s, y + 1.4 * s, z], [x + 2.72 * s, y + 1.43 * s, z], 0.1 * s, 0.1 * s, 10);
    b.paint(0x8f8a74, { rough: 0.9 });
    for (const k of [-0.7, 0.2]) b.tube([[x + k * s, y + 0.05, z - 0.92 * s], [x + k * s, y + 1.25 * s, z - 0.52 * s], [x + k * s, y + 1.62 * s, z], [x + k * s, y + 1.25 * s, z + 0.52 * s], [x + k * s, y + 0.05, z + 0.92 * s]], 0.025, 5, { thin: true });
  });
}
/** Schleppnetz vom Besanbaum ins Wasser, dahinter Bojen */
function nets(b: Builder): void {
  const at = (u: number, v: number): V3 => [mix(-12.5, -17.5, u), mix(3.7, -0.4, u ** 0.7) - 0.4 * Math.sin(u * Math.PI), (v - 0.5) * mix(0.9, 6.4, u ** 0.6)];
  b.fine(() => {
    b.paint(0x55604e, { rough: 0.95 });
    for (let i = 0; i <= 14; i++) b.tube(Array.from({ length: 9 }, (_, k) => at(k / 8, i / 14)), 0.03, 4, { thin: true });
    for (let i = 1; i <= 12; i++) b.tube(Array.from({ length: 9 }, (_, k) => at(i / 12, k / 8)), 0.03, 4, { thin: true });
  });
  b.paint(0xd8d4c6, { rough: 0.6 });
  for (let i = 0; i < 9; i++) b.ball([-18.5 - i * 1.5, 0.12, Math.sin(i * 0.9) * 1.1], 0.24, 0.22, 0.24, 10, 7);
}
function masts(b: Builder): void {
  b.whole(() => {
    b.paint(0x8b9294, STEEL);
    for (const [x, z, h] of [[-7.2, 1.7, 8.5], [-7.2, -1.7, 8.5], [-2.6, 1.9, 7], [-2.6, -1.9, 7]] as const) {
      b.cyl([x, 6.1, z], [x, 6.1 + h, z], 0.09, 0.05, 7);
      for (let k = 2; k < 7; k++) b.cyl([x - 0.8 + k * 0.05, 6.1 + (h * k) / 7, z], [x + 0.8 - k * 0.05, 6.1 + (h * k) / 7, z], 0.03, 0.03, 5);
    }
    b.paint(0xc6cac6, { rough: 0.4 }).ball([-5, 7.6, 0], 1.05, 1.05, 1.05, 22, 14);
    b.cyl([-5, 6, 0], [-5, 6.9, 0], 0.4, 0.4, 14);
    for (const [x, z] of [[4.5, 1.6], [4.5, -1.6], [9.5, 0.9]] as const) whip(b, x, 3, z, 9, -0.6, 0.3);
  });
}

export function dressUp(b: Builder, id: ShipId, d: Dress): void {
  const { gun } = SPOTS[id];
  const s = id === 'trawler' ? 1.25 : id === 'speedboat' ? 1 : 0.85;
  if (d.gun && gun) (d.gun === 'tarp' ? covered : deckGun)(b, gun, s);
  if (d.nets && id === 'trawler') nets(b);
  if (d.masts && id === 'trawler') masts(b);
}

const cloths = new Map<Flag, Texture>();
function cloth(kind: Flag): Texture {
  const old = cloths.get(kind);
  if (old) return old;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [320, 192];
  const c = canvas.getContext('2d')!;
  const fill = (color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  if (kind === 'stars') {
    for (let i = 0; i < 13; i++) fill(i % 2 ? '#dcd8cc' : '#8e2a2c', 0, (i * 192) / 13, 320, 192 / 13 + 1);
    fill('#1f2c4c', 0, 0, 132, (192 * 7) / 13);
    c.fillStyle = '#e8e6de';
    for (let r = 0; r < 6; r++) for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(13 + k * 21.5, 11 + r * 16.4, 4, 0, 7); c.fill(); }
  } else if (kind === 'orange') {
    fill('#d8702a', 0, 0, 320, 192);
    c.fillStyle = '#16181a';
    c.beginPath();
    c.arc(150, 96, 58, 0, 7);
    c.fill();
  } else {
    fill('#e4e0d4', 0, 0, 320, 192);
    fill('#2a5a4c', 0, 0, 320, 48);
    fill('#2a5a4c', 0, 144, 320, 48);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  cloths.set(kind, t);
  return t;
}
export interface Banner { mesh: Mesh; wave(time: number): void; dispose(): void }
/** Flagge am Mast, weht nach achtern */
export function banner(id: ShipId, kind: Flag): Banner {
  const { flag: [x, y, z], wide } = SPOTS[id];
  const tall = wide * 0.62;
  const g = new PlaneGeometry(wide, tall, 14, 5);
  // Mast links im Bild der Fahne: Vorderkante am Mast, Tuch nach hinten
  g.translate(-wide / 2, 0, 0);
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  const rest = Float32Array.from(g.getAttribute('position').array);
  const mesh = new Mesh(g, new MeshStandardMaterial({ map: cloth(kind), roughness: 0.9, side: DoubleSide }));
  mesh.position.set(x, y - tall / 2, z);
  mesh.castShadow = true;
  const pos = g.getAttribute('position') as BufferAttribute;
  return {
    mesh,
    wave(time) {
      for (let i = 0; i < pos.count; i++) {
        const back = -rest[i * 3]! / wide;
        const a = back * 7 - time * 7.5 + rest[i * 3 + 1]! * 0.4;
        pos.setXYZ(i, rest[i * 3]! * 0.95, rest[i * 3 + 1]! - back * back * tall * 0.2 + Math.sin(a * 0.7) * back * tall * 0.05, Math.sin(a) * back * wide * 0.09);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
    },
    dispose() {
      g.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    }
  };
}

/** Platz der Signallampe an der Brücke */
const LAMP: Record<ShipId, V3> = {
  dinghy: [-0.3, 1.9, 0], speedboat: [-0.6, 3.6, 0], trawler: [-1.4, 7.6, 0], patrol: [7.4, 9.0, 0],
  corvette: [16.8, 14.2, 0], frigate: [26.4, 17.6, 0], cruiser: [42.9, 20, 0], carrier: [4.2, 33.4, 26.4], battleship: [32, 22.6, 0], freighter: [-42, 24, 0], raft: [0, 3.5, 0]
};
export interface SignalLamp { set(on: boolean, distance: number, fov: number, gain: number): void }
/** Morselampe: ein heller Punkt, der im Bild immer gut zu sehen ist */
export function createSignal(id: ShipId, ship: { group: Object3D }): SignalLamp {
  const glow = new Sprite(new SpriteMaterial({ map: flare(), color: 0xffffff, blending: AdditiveBlending, depthWrite: false, depthTest: false, fog: false, transparent: true }));
  glow.position.set(...LAMP[id]);
  glow.visible = false;
  glow.renderOrder = 9;
  ship.group.add(glow);
  return {
    set(on, distance, fov, gain) {
      glow.visible = on;
      // immer gleich gross und gleich hell im Bild
      glow.scale.setScalar(2 * distance * Math.tan((fov * Math.PI) / 360) * 0.17);
      glow.material.color.setScalar(3.4 / gain);
    }
  };
}
let spark: Texture | null = null;
function flare(): Texture {
  if (spark) return spark;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.12, 0.95], [0.2, 0.32], [0.5, 0.07], [1, 0]] as const) g.addColorStop(t, `rgb(255 255 255 / ${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return (spark = new CanvasTexture(canvas));
}
