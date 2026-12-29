/** Lackierung und Beschriftung der Flugzeuge: Farbwerte je Anstrich, Schablonen für Bordnummer, Heck und Abschüsse. */
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { MOST_KILLS, type JetLook, type PaintId } from '../core/livery.ts';
import type { JetPaint } from './jet-material.ts';

interface Coat extends Partial<JetPaint> {
  /** Farbe der Beschriftung; ohne = Kennzeichnungsfarbe des Musters */
  ink?: number;
}
const flat = (hex: number): Partial<JetPaint> => ({ top: hex, second: hex, belly: hex, camo: [1, 1, 9] });
export const COATS: Record<PaintId, Coat> = {
  factory: {},
  sea: { ...flat(0x22334a), mark: 0xc4c4b8, rough: 0.4, metal: 0, ink: 0xd2d0c2 },
  silver: { ...flat(0xb3b7b9), mark: 0x33373a, rough: 0.33, metal: 0.88, bare: 0xc4c7c8, ink: 0x15181a },
  gull: { top: 0x93999a, second: 0x93999a, belly: 0xd4d2c8, mark: 0x3a4044, camo: [1, 1, 9], soft: 0.07, rough: 0.48, metal: 0, ink: 0x16191b },
  jungle: { top: 0x4a5337, second: 0x5e5139, belly: 0x9b9b92, mark: 0x23261f, camo: [0.52, 0.66, 0.15], soft: 0.06, rough: 0.7, metal: 0, ink: 0x15170f },
  arctic: { top: 0xb7bec1, second: 0x59656e, belly: 0xb7bec1, mark: 0x30373c, camo: [0.44, 0.58, 0.5], soft: 0.06, rough: 0.62, metal: 0, ink: 0x1a2024 },
  ghost: { top: 0x69737a, second: 0x5b656c, belly: 0x808a90, mark: 0x4a5359, camo: [0.3, 0.4, 0.2], soft: 0.3, rough: 0.66, metal: 0, ink: 0x3c454b },
  night: { ...flat(0x1b1e21), mark: 0x43494d, rough: 0.72, metal: 0, primer: 0x4a4d42, ink: 0x7c3a30 }
};
/** Muster für die Auswahl: oben, zweiter Ton, unten */
export const swatch = (id: PaintId, own: JetPaint): readonly [number, number, number] => {
  const p = { ...own, ...COATS[id] };
  return [p.top, p.camo[2] > 2 ? p.top : p.second, p.belly];
};

/** Feste Plätze im Bogen: links oben Nummer, rechts oben Heck, unten die versenkten Schiffe */
export const W = 512;
export const H = 256;
const ROWS = 3;

/** Schwarzes Blatt, Schrift weiss */
export class Stencil {
  readonly texture: CanvasTexture;
  private canvas = document.createElement('canvas');
  private now = '';

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = NoColorSpace;
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.anisotropy = 8;
  }
  write({ number, tail, kills }: JetLook): void {
    const key = `${number}/${tail}/${kills}`;
    if (key === this.now) return;
    this.now = key;
    const g = this.canvas.getContext('2d', { alpha: false })!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = "700 142px 'DIN Condensed', 'Bahnschrift', 'Arial Narrow', sans-serif";
    // Höhe der Grossbuchstaben ausmessen, sonst sitzt jede Schrift anders
    const cap = g.measureText('H').actualBoundingBoxAscent || 100;
    for (const [text, x] of [[number, W / 4], [tail, (W * 3) / 4]] as const) {
      if (!text) continue;
      const wide = g.measureText(text).width;
      g.save();
      g.translate(x, 122);
      g.scale(Math.min(1.35, 238 / wide), 114 / cap);
      g.fillText(text, 0, 0);
      g.restore();
    }
    const cell = W / (MOST_KILLS / ROWS);
    const row = H / 2 / ROWS;
    for (let i = 0; i < kills; i++) {
      g.save();
      g.translate((i % (MOST_KILLS / ROWS)) * cell + cell / 2, H / 2 + Math.floor(i / (MOST_KILLS / ROWS)) * row + row * 0.8);
      g.beginPath();
      for (const [x, y] of [[-27, -9], [-15, -9], [-13, -15], [-5, -15], [-5, -22], [-2, -22], [-2, -31], [1, -31], [1, -22], [7, -22], [7, -15], [14, -15], [16, -9], [28, -11], [22, 0], [-24, 0]] as const) g.lineTo(x, y);
      g.fill();
      g.restore();
    }
    this.texture.needsUpdate = true;
  }
}
