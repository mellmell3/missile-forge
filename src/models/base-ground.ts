/**
 * Boden der Basis: gemaltes Luftbild (Strassen, Piste, Plätze mit Rissen, Flicken und Reifenspuren) auf einem Gelände,
 * dessen Gras, Erde und Strand je Bildpunkt gemischt werden. Davor flaches Wasser mit Brandung.
 * Meter; +X rechts, +Z zur Kamera. Alles gerechnet, keine Bilddateien.
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RepeatWrapping, RGBAFormat,
  ShaderMaterial, SRGBColorSpace, Vector3, type Texture
} from 'three';
import { mix, random, smooth } from './ship-build.ts';

/** Höhe des Geländes über dem Meer */
export const G = 3;
/** Mitte der Piste */
export const RUN = 178;
/** Startplatz auf der Landzunge */
export const PAD_X = 272;
/** Ausschnitt des gemalten Bodens */
const AREA = { x: -560, z: -250, w: 1120, h: 560 };
/** Kai: bis hier ist die Küste gerade */
const QUAY = { x0: -346, x1: 42 };

type Spot2 = readonly [number, number];

function field(seed: number): (x: number, z: number) => number {
  const rnd = random(seed);
  const grid = new Float32Array(64 * 64).map(() => rnd());
  return (x, z) => {
    const [u, v] = [((x % 64) + 64) % 64, ((z % 64) + 64) % 64];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [smooth(0, 1, u - i), smooth(0, 1, v - j)];
    const at = (p: number, q: number) => grid[(q % 64) * 64 + (p % 64)]!;
    return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
  };
}
const noise = field(211);

/** wie weit ein Ort im Land liegt (negativ = im Wasser), und wie sehr er zum Kai gehört */
export function shore(x: number, z: number): { inland: number; quay: number } {
  const quay = 1 - smooth(196, 250, Math.abs(x + 152));
  const wobble = (noise(x / 70 + 3, z / 70) - 0.5) * 46 + (noise(x / 23, z / 23 + 5) - 0.5) * 14;
  const main = z - (-72 + smooth(420, 820, Math.abs(x)) * 460) - wobble * (1 - quay);
  // Landzunge mit dem Startplatz
  const t = Math.min(1, Math.max(0, (-60 - z) / 110));
  const cape = 90 - Math.hypot(x - PAD_X, z - (-60 - t * 110)) + wobble * 0.5;
  return { inland: Math.max(main, cape), quay };
}
export function heightAt(x: number, z: number): number {
  const { inland } = shore(x, z);
  if (inland < 0) return Math.max(-9, inland * 0.22 - 0.6);
  // die Anlage steht eben, ringsum Hügel
  const wild = Math.max(smooth(440, 700, Math.abs(x)), smooth(236, 420, z));
  const bump = noise(x / 34 + 9, z / 34) * 0.7 + noise(x / 11, z / 11 + 2) * 0.3;
  return Math.min(G, -0.6 + inland * 0.24) + wild * smooth(20, 140, inland) * (4 + bump * 46);
}

/** Rauschen als Kachel: fein, Büschel, Streifen, gross */
export function grain(): DataTexture {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  const layer = (seed: number, octaves: readonly number[], gain: number) => {
    const rnd = random(seed);
    const out = new Float32Array(n * n);
    let sum = 0;
    let amp = 1;
    for (const cells of octaves) {
      const g = new Float32Array(cells * cells).map(() => rnd());
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const [u, v] = [(x / n) * cells, (y / n) * cells];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [a, b] = [smooth(0, 1, u - i), smooth(0, 1, v - j)];
        const at = (p: number, q: number) => g[(q % cells) * cells + (p % cells)]!;
        out[y * n + x]! += amp * mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
      }
      sum += amp;
      amp *= gain;
    }
    // auf den ganzen Bereich strecken
    const sorted = [...out].sort((a, b) => a - b);
    const [lo, hi] = [sorted[Math.floor(sorted.length * 0.01)]!, sorted[Math.floor(sorted.length * 0.99)]!];
    void sum;
    return out.map((v) => Math.min(1, Math.max(0, (v - lo) / (hi - lo))));
  };
  const parts = [layer(1, [16, 32, 64, 128, 256], 0.8), layer(2, [24, 48, 96], 0.55), layer(3, [64, 128, 256], 1), layer(4, [4, 8, 16, 32, 64], 0.55)];
  for (let i = 0; i < n * n; i++) for (let k = 0; k < 4; k++) data[i * 4 + k] = Math.round(parts[k]![i]! * 255);
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const css = (hex: number, a = 1): string => `rgb(${(hex >> 16) & 255} ${(hex >> 8) & 255} ${hex & 255} / ${a})`;
const TAR = 0x3f4142;
const SLAB = 0x7d7b73;
const WHITE = 0xc3c1b5;
const YELLOW = 0xb08f35;
const EARTH = 0x7a6a4e;

/** Strassen: Mittellinie, Breite */
const ROADS: readonly { way: readonly Spot2[]; wide: number; line?: boolean }[] = [
  { way: [[-348, -9], [18, -9]], wide: 8.5, line: true },
  { way: [[14, -30], [236, -30], [262, -62], [PAD_X - 4, -100]], wide: 8.5, line: true },
  // Zufahrt zum Landeplatz
  { way: [[256, -56], [PAD_X - 60, -100]], wide: 6.5 },
  { way: [[-200, -9], [-200, 96]], wide: 8, line: true },
  // Hofflächen vor den Toren
  { way: [[-330, -14], [-182, -14]], wide: 7 },
  { way: [[-58, -14], [14, -14]], wide: 7 },
  { way: [[-240, 96], [-196, 96]], wide: 7 },
  { way: [[18, -30], [18, 160]], wide: 7.5, line: true },
  { way: [[18, 40], [162, 40]], wide: 7 },
  { way: [[130, -30], [130, -42]], wide: 6 },
  { way: [[200, 34], [200, 106], [250, 106]], wide: 6 },
  { way: [[-115, 160], [-115, 146]], wide: 18 }
];
/** Feldwege */
const TRACKS: readonly (readonly Spot2[])[] = [
  [[-280, 122], [-300, 146], [-380, 152], [-430, 118], [-520, 96]],
  [[60, -34], [84, -52], [108, -46], [152, -46], [170, -34]],
  [[250, 106], [286, 104], [330, 128], [420, 122], [540, 138]],
  [[18, 150], [40, 156], [150, 152], [262, 146]],
  [[-60, 200], [-70, 236], [-10, 268], [110, 262], [240, 300]]
];

function paintGround(): { pave: HTMLCanvasElement; mask: HTMLCanvasElement } {
  const pave = document.createElement('canvas');
  [pave.width, pave.height] = [4096, 2048];
  const g = pave.getContext('2d')!;
  const k = pave.width / AREA.w;
  g.setTransform(k, 0, 0, k, -AREA.x * k, -AREA.z * k);
  const rnd = random(77);
  const range = (a: number, b: number) => a + (b - a) * rnd();
  g.lineJoin = 'round';
  g.lineCap = 'butt';
  const path = (way: readonly Spot2[]) => {
    g.beginPath();
    way.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  };
  const line = (way: readonly Spot2[], wide: number, color: string, dash: number[] = []) => {
    path(way);
    g.setLineDash(dash);
    g.lineWidth = wide;
    g.strokeStyle = color;
    g.stroke();
    g.setLineDash([]);
  };
  /** unregelmässiger Fleck */
  const blot = (x: number, z: number, r: number, color: string, n = 11) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const q = r * range(0.65, 1.15);
      if (i) g.lineTo(x + Math.cos(a) * q * 1.3, z + Math.sin(a) * q);
      else g.moveTo(x + Math.cos(a) * q * 1.3, z + Math.sin(a) * q);
    }
    g.fillStyle = color;
    g.fill();
  };
  /** Riss: dünn, unruhig */
  const crack = (x: number, z: number, angle: number, long: number, color = css(0x1f2020, 0.5)) => {
    g.beginPath();
    g.moveTo(x, z);
    let a = angle;
    for (let s = 0; s < long; s += 2) {
      a += range(-0.5, 0.5);
      a = mix(a, angle, 0.3);
      x += Math.cos(a) * 2;
      z += Math.sin(a) * 2;
      g.lineTo(x, z);
    }
    g.lineWidth = 0.28;
    g.strokeStyle = color;
    g.stroke();
  };
  const clip = (x0: number, x1: number, z0: number, z1: number, fn: () => void) => {
    g.save();
    g.beginPath();
    g.rect(x0, z0, x1 - x0, z1 - z0);
    g.clip();
    fn();
    g.restore();
  };
  /** Betonplatz aus einzelnen Platten, jede etwas anders */
  const slab = (x0: number, x1: number, z0: number, z1: number, cell = 6.5, tone = SLAB) => clip(x0, x1, z0, z1, () => {
    g.fillStyle = css(tone);
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
    for (let x = x0; x < x1; x += cell) for (let z = z0; z < z1; z += cell) {
      g.fillStyle = rnd() < 0.5 ? css(0xa6a294, range(0, 0.13)) : css(0x35342f, range(0, 0.1));
      g.fillRect(x, z, cell, cell);
    }
    g.fillStyle = css(0x3a3933, 0.34);
    for (let x = x0; x <= x1; x += cell) g.fillRect(x - 0.14, z0, 0.28, z1 - z0);
    for (let z = z0; z <= z1; z += cell) g.fillRect(x0, z - 0.14, x1 - x0, 0.28);
    // Öl, Wasser, Rost
    for (let i = ((x1 - x0) * (z1 - z0)) / 90; i > 0; i--) blot(range(x0, x1), range(z0, z1), range(0.5, 2.6), css(rnd() < 0.7 ? 0x2a2926 : 0x5f4f3c, range(0.05, 0.2)));
    for (let i = (x1 - x0) / 9; i > 0; i--) crack(range(x0, x1), range(z0, z1), range(0, 6.3), range(5, 18), css(0x24241f, 0.4));
  });
  /** Teerfläche: Bahnen, Flicken, Risse */
  const tar = (x0: number, x1: number, z0: number, z1: number, lane: number) => clip(x0, x1, z0, z1, () => {
    g.fillStyle = css(TAR);
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
    for (let z = z0; z < z1; z += lane) {
      g.fillStyle = css(rnd() < 0.5 ? 0x6a6c6a : 0x222425, range(0.02, 0.2));
      g.fillRect(x0, z, x1 - x0, lane);
      g.fillStyle = css(0x1d1f20, 0.35);
      g.fillRect(x0, z - 0.12, x1 - x0, 0.24);
    }
    for (let x = x0; x < x1; x += range(16, 60)) {
      g.fillStyle = css(rnd() < 0.6 ? 0x2b2d2e : 0x5b5c5a, range(0.15, 0.55));
      g.fillRect(x, z0 + Math.floor(range(0, (z1 - z0) / lane)) * lane, range(5, 26), lane);
      crack(x, range(z0, z1), range(-0.4, 0.4), range(10, 50));
      crack(x, z0, Math.PI / 2 + range(-0.1, 0.1), z1 - z0, css(0x191a1a, 0.45));
    }
  });

  // Feldwege: zwei Fahrspuren in festgefahrener Erde
  for (const way of TRACKS) {
    line(way, 6.4, css(EARTH, 0.35));
    line(way, 4.6, css(EARTH, 0.6));
    line(way, 2.9, css(0x5a4c36, 0.5));
    line(way, 1.6, css(0x7e7657, 0.6));
  }
  // Strassen
  for (const { way, wide } of ROADS) line(way, wide + 1.6, css(0x6d6756, 0.85));
  for (const { way, wide } of ROADS) {
    line(way, wide, css(TAR));
    line(way, wide * 0.8, css(0x4b4d4d, 0.5));
    for (const o of [-1, 1]) {
      const moved = way.map(([x, z], i): Spot2 => {
        const [p, q] = [way[Math.max(0, i - 1)]!, way[Math.min(way.length - 1, i + 1)]!];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [x - ((q[1] - p[1]) / l) * o * wide * 0.24, z + ((q[0] - p[0]) / l) * o * wide * 0.24];
      });
      line(moved, 1.1, css(0x2c2e2f, 0.42));
    }
    for (let i = 1; i < way.length; i++) {
      const [[x0, z0], [x1, z1]] = [way[i - 1]!, way[i]!];
      const long = Math.hypot(x1 - x0, z1 - z0);
      const a = Math.atan2(z1 - z0, x1 - x0);
      for (let s = range(4, 20); s < long; s += range(9, 34)) {
        const [x, z] = [x0 + Math.cos(a) * s, z0 + Math.sin(a) * s];
        g.save();
        g.translate(x, z);
        g.rotate(a);
        g.fillStyle = css(rnd() < 0.7 ? 0x292b2c : 0x5c5d5a, range(0.2, 0.6));
        g.fillRect(0, range(-wide / 2, 0), range(2, 9), range(1.5, wide / 2));
        g.restore();
        crack(x, z + range(-2, 2), a + range(-0.6, 0.6), range(5, 16));
      }
    }
  }
  for (const { way, line: mid } of ROADS) if (mid) line(way, 0.36, css(WHITE, 0.72), [4.5, 6]);

  // Piste mit Rollweg
  tar(-430, 430, RUN - 18, RUN + 18, 4.5);
  // Gummi an den Aufsetzzonen
  for (const e of [-1, 1]) for (let i = 0; i < 150; i++) {
    const x = e * range(210, 385);
    const z = RUN + (rnd() < 0.5 ? -1 : 1) * range(1.4, 5.4);
    g.fillStyle = css(0x141515, range(0.05, 0.2));
    g.fillRect(x, z, range(12, 52), range(0.3, 0.8));
  }
  const worn = (x: number, z: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, z, w, h);
    // abgefahrene Farbe
    g.fillStyle = css(TAR, 0.75);
    for (let i = (w * h) / 2.4; i > 0; i--) g.fillRect(x + rnd() * w, z + rnd() * h, range(0.2, 1.5), range(0.12, 0.5));
  };
  for (let x = -330; x <= 330; x += 44) worn(x - 11, RUN - 0.5, 22, 1, css(WHITE, 0.92));
  for (const e of [-1, 1]) {
    for (let n = -4; n <= 4; n++) if (n) worn(e * 398 - 13, RUN + n * 3.6 - 1, 26, 2, css(WHITE, 0.92));
    for (const n of [-7, 7]) worn(e * 300 - 11, RUN + n - 1.5, 22, 3, css(WHITE, 0.9));
    worn(-420, RUN + e * 16.4 - 0.3, 840, 0.6, css(WHITE, 0.85));
    // Richtungszahlen
    g.save();
    g.translate(e * 366, RUN);
    g.rotate(e > 0 ? -Math.PI / 2 : Math.PI / 2);
    g.fillStyle = css(WHITE, 0.88);
    g.font = "700 15px 'DIN Condensed', 'Arial Narrow', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.scale(1, 1.25);
    g.fillText(e > 0 ? '27' : '09', 0, 0);
    g.restore();
  }
  // Vorfeld
  slab(-196, -34, 95, 150);
  slab(-126, -104, 150, RUN - 17.6);
  g.fillStyle = css(YELLOW, 0.95);
  g.fillRect(-115.3, 104, 0.6, RUN - 104);
  g.fillRect(-176, 125.7, 124, 0.6);
  for (const x of [-166, -140, -88, -64]) {
    g.fillRect(x - 0.25, 108, 0.5, 18);
    g.beginPath();
    g.arc(x, 112, 5.5, 0, 7);
    g.lineWidth = 0.4;
    g.strokeStyle = css(YELLOW, 0.8);
    g.stroke();
  }
  // Reifen und Öl auf dem Vorfeld
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    const [x, z] = [range(-186, -44), range(100, 146)];
    g.arc(x, z, range(8, 30), range(0, 6), range(6, 7.6));
    g.lineWidth = range(0.25, 0.5);
    g.strokeStyle = css(0x1f1f1d, range(0.1, 0.32));
    g.stroke();
  }
  for (let i = 0; i < 9; i++) blot(range(-180, -50), range(104, 130), range(1.5, 3.6), css(0x1a1917, range(0.15, 0.35)));
  // Vor der Halle dunkel vom Rangieren
  const soot = g.createLinearGradient(0, 95, 0, 116);
  soot.addColorStop(0, css(0x1c1b19, 0.5));
  soot.addColorStop(1, css(0x1c1b19, 0));
  g.fillStyle = soot;
  g.fillRect(-138, 95, 46, 22);

  // Stab mit Parkplatz, Labor, Prüfgelände, Fuhrpark
  tar(28, 110, 12, 32, 5);
  slab(28, 110, -14, 12, 4.2, 0x84827a);
  g.fillStyle = css(WHITE, 0.75);
  for (let x = 37.4; x < 70; x += 5.2) g.fillRect(x - 0.1, 20.5, 0.22, 6.4);
  slab(162, 256, -18, 36, 5.2, 0x807f77);
  slab(-314, -244, 70, 124, 5.6, 0x77756c);
  tar(118, 172, 48, 76, 4.6);
  g.fillStyle = css(WHITE, 0.6);
  for (let x = 121.5; x < 172; x += 9) g.fillRect(x - 0.12, 55, 0.24, 14);
  // verbrannter Boden hinter dem Prüfstand
  for (let i = 0; i < 60; i++) blot(range(-312, -272), 82 + range(-6, 6), range(1.5, 6), css(0x141210, range(0.06, 0.24)));

  // Baseballfeld auf der freien Wiese
  g.save();
  g.translate(66, 126);
  g.rotate(-0.42);
  g.fillStyle = css(0x56663a, 0.45);
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, 62, -Math.PI / 2, 0);
  g.fill();
  for (let r = 34; r < 62; r += 8) {
    g.beginPath();
    g.arc(0, 0, r, -Math.PI / 2, 0);
    g.lineWidth = 4;
    g.strokeStyle = css(0x6f7f4c, 0.28);
    g.stroke();
  }
  g.fillStyle = css(0x9a7550, 0.95);
  g.beginPath();
  g.moveTo(0, 3);
  g.arc(0, 0, 31, -Math.PI / 2 - 0.08, 0.08);
  g.fill();
  g.fillStyle = css(0x5a683e, 1);
  g.fillRect(3.2, -21, 17.8, 17.8);
  g.fillStyle = css(0x9a7550, 1);
  g.beginPath();
  g.arc(12, -12, 2.4, 0, 7);
  g.arc(0, 0, 5, 0, 7);
  g.fill();
  g.fillStyle = css(WHITE, 0.95);
  g.fillRect(0, -0.2, 60, 0.4);
  g.fillRect(-0.2, -60, 0.4, 60);
  for (const [x, z] of [[21, 0], [21, -21], [0, -21]] as const) g.fillRect(x - 0.7, z - 0.7, 1.4, 1.4);
  g.restore();

  // Wege zwischen den Baracken
  for (let i = 0; i < 3; i++) line([[150 + i * 40, 86], [150 + i * 40, 132]], 1.7, css(0x8b8879, 0.85));
  line([[128, 105], [262, 105]], 2.4, css(0x8b8879, 0.8));
  line([[61, 12], [61, 32]], 4, css(0x908d80, 1));
  line([[210, 36], [210, 28]], 3, css(0x908d80, 1));

  // --- Maske: R Schatten am Fuss der Gebäude, G festgetretene Erde, B gemähter Rasen
  const mask = document.createElement('canvas');
  [mask.width, mask.height] = [2048, 1024];
  const m = mask.getContext('2d')!;
  m.fillStyle = '#000';
  m.fillRect(0, 0, mask.width, mask.height);
  const s = mask.width / AREA.w;
  m.setTransform(s, 0, 0, s, -AREA.x * s, -AREA.z * s);
  m.globalCompositeOperation = 'lighter';
  const blurred = (r: number, color: string, draw: () => void) => {
    m.filter = `blur(${(r * s).toFixed(1)}px)`;
    m.fillStyle = m.strokeStyle = color;
    draw();
    m.filter = 'none';
  };
  const strokes = (ways: readonly { way: readonly Spot2[]; wide: number }[], extra: number) => {
    m.lineJoin = 'round';
    for (const { way, wide } of ways) {
      m.beginPath();
      way.forEach(([x, z], i) => (i ? m.lineTo(x, z) : m.moveTo(x, z)));
      m.lineWidth = wide + extra;
      m.stroke();
    }
  };
  const plazas: readonly (readonly [number, number, number, number])[] = [[-196, -34, 95, 150], [28, 110, -14, 32], [162, 256, -18, 36], [-314, -244, 70, 124], [118, 172, 48, 76], [-430, 430, RUN - 18, RUN + 18], [-252, -196, -6, 44]];
  blurred(3, 'rgb(0 150 0)', () => {
    strokes(ROADS, 7);
    for (const [x0, x1, z0, z1] of plazas) m.fillRect(x0 - 4, z0 - 4, x1 - x0 + 8, z1 - z0 + 8);
  });
  blurred(9, 'rgb(0 90 0)', () => {
    for (const [x0, x1, z0, z1] of plazas) m.fillRect(x0 - 7, z0 - 6, x1 - x0 + 14, z1 - z0 + 14);
    m.fillRect(98, -70, 66, 36);
    for (const [x, z, r] of [[150, 108, 20], [232, 108, 20], [66, 126, 14], [PAD_X - 4, -112, 18], [-60, 30, 12]] as const) {
      m.beginPath();
      m.arc(x, z, r, 0, 7);
      m.fill();
    }
  });
  blurred(2.6, 'rgb(230 0 0)', () => {
    for (const [x0, x1, z0, z1] of FOOTPRINTS) m.fillRect(x0 - 1, z0 - 1, x1 - x0 + 2, z1 - z0 + 2.6);
  });
  blurred(7, 'rgb(0 0 210)', () => {
    m.fillRect(-440, RUN - 40, 880, 80);
    m.fillRect(24, -20, 100, 62);
    m.fillRect(130, 84, 134, 56);
  });
  return { pave, mask };
}
/** Grundrisse der Gebäude (x0, x1, z0, z1), für den Schatten am Fuss und damit dort nichts wächst */
export const FOOTPRINTS: readonly (readonly [number, number, number, number])[] = [
  [-330, -262, -40, -18], [-250, -182, -40, -18], [-59, 15, -45, -19], [-148, -82, 46, 94], [-182, -150, 56, 72], [36, 86, -8, 8], [92, 100, 8, 16],
  [168, 232, 10, 26], [209, 243, -13, 9], [160, 206, -10, -2], [-257, -251, 76, 88], [-284, -268, 100, 116],
  ...[0, 1, 2].flatMap((i) => [92, 118].map((z) => [137 + i * 40, 163 + i * 40, z - 6, z + 6] as const)),
  [-246, -226, -2, 18], [-222, -202, -2, 18], [-234, -214, 20, 40]
];

/** hier steht je nach Jahr etwas: kein Schatten, aber auch keine Bäume */
const CLEAR: typeof FOOTPRINTS = [[264, 326, 26, 78], [-300, -280, 140, 160], [-36, -16, 146, 158]];

const GROUND_HEAD = /* glsl */ `
uniform sampler2D uPave, uMask, uGrain;
uniform vec4 uArea;
varying vec3 vGround;
varying vec3 vShore;   // im Land, Dichte des Gestrüpps, trocken
float gWet;
float gPave;
vec3 gTilt;`;
/** Farbe je Bildpunkt: Gras in drei Tönen, Erde, Sand, darüber das gemalte Luftbild */
const GROUND_COLOR = /* glsl */ `
{
  vec2 P = vGround.xz;
  vec2 uv = (P - uArea.xy) / uArea.zw;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  vec4 n1 = texture2D(uGrain, P / 11.0);
  vec4 n2 = texture2D(uGrain, vec2(P.y, -P.x) / 63.0 + 0.31);
  vec4 n3 = texture2D(uGrain, P / 410.0 + 0.17);
  vec4 mask = texture2D(uMask, uv) * inside;
  vec4 pave = texture2D(uPave, uv);
  pave.a *= inside;
  float tuft = mix(0.5, n1.r * 0.5 + n1.g * 0.5, 0.62);
  float dry = smoothstep(0.34, 0.70, n3.a * 0.62 + n2.a * 0.30 + vShore.z * 0.18);
  float broad = 0.78 + 0.44 * n2.a;
  vec3 lush = mix(vec3(0.030, 0.048, 0.016), vec3(0.074, 0.096, 0.036), tuft);
  vec3 straw = mix(vec3(0.090, 0.082, 0.038), vec3(0.205, 0.178, 0.088), tuft);
  vec3 grass = mix(lush, straw, dry * (0.60 + 0.25 * n2.r)) * broad;
  // gemäht: gleichmässiger, mit Bahnen
  float lane = 0.5 + 0.5 * sin(P.y * 1.05 + n2.g * 0.8);
  grass = mix(grass, mix(vec3(0.060, 0.080, 0.028), vec3(0.092, 0.106, 0.042), lane) * (0.75 + 0.5 * tuft), mask.b * 0.75);
  // dunkle Büschel und Gestrüpp
  float bush = smoothstep(0.66, 0.84, n2.g * 0.6 + n1.g * 0.4 + vShore.y * 0.30 - mask.b * 0.5);
  grass = mix(grass, vec3(0.022, 0.034, 0.013) * (0.6 + 0.9 * n1.r), bush * 0.8);
  // Erde: an Wegen und wo das Gras dünn ist
  float bare = smoothstep(0.46, 0.72, mask.g * 1.15 + n2.r * 0.42 + n1.g * 0.18 - 0.12) * min(1.0, mask.g * 3.0);
  bare = max(bare, smoothstep(0.78, 0.92, n2.a * 0.7 + n1.g * 0.3) * 0.7);
  vec3 soil = mix(vec3(0.120, 0.090, 0.055), vec3(0.235, 0.190, 0.125), n1.r * 0.7 + n1.b * 0.3);
  vec3 c = mix(grass, soil, bare);
#ifdef ROCKY
  // Klippen: geschichteter Fels, in den Spalten dunkel
  float strata = 0.5 + 0.5 * sin(vGround.y * 2.6 + n2.a * 9.0 + n1.g * 2.0);
  vec3 rock = mix(vec3(0.085, 0.078, 0.066), vec3(0.215, 0.195, 0.165), n1.r * 0.5 + strata * 0.3 + n2.r * 0.2);
  rock *= 1.0 - 0.55 * smoothstep(0.62, 0.86, n1.g);
  c = mix(c, rock, smoothstep(0.30, 0.62, vShore.y + (n2.r - 0.5) * 0.5 + (n1.g - 0.5) * 0.25));
#endif
  // Strand: trockener Sand, dunkler Saum, wo die Wellen hinkommen
  float sandy = smoothstep(21.0, 12.0, vShore.x + (n2.r - 0.5) * 13.0 + (n1.g - 0.5) * 4.0);
  vec3 sand = mix(vec3(0.33, 0.275, 0.190), vec3(0.50, 0.435, 0.325), n1.r * 0.6 + n2.b * 0.4);
  sand *= 1.0 - 0.25 * smoothstep(0.66, 0.8, n1.g) ;
  gWet = smoothstep(11.0, 5.5, vShore.x + (n2.a - 0.5) * 6.0);
  sand *= mix(vec3(1.0), vec3(0.42, 0.40, 0.38), gWet);
  // Tangsaum
  float wrack = smoothstep(1.3, 0.0, abs(vShore.x - 8.6 + (n2.g - 0.5) * 3.0)) * smoothstep(0.42, 0.62, n1.g);
  sand = mix(sand, vec3(0.055, 0.045, 0.030), wrack * 0.7);
  c = mix(c, sand, sandy);
  gPave = pave.a * (1.0 - sandy);
  vec3 road = pave.rgb * (0.80 + 0.40 * n1.b) * (0.86 + 0.28 * n2.r);
  c = mix(c, road, gPave);
  // Gras, das durch Ritzen und über Ränder wächst
  float weed = smoothstep(0.80, 0.93, n1.g * 0.55 + n2.g * 0.45) * smoothstep(0.98, 0.35, pave.a) * step(0.02, pave.a);
  c = mix(c, vec3(0.055, 0.065, 0.026), weed * 0.7);
  c *= 1.0 - 0.62 * mask.r;
  diffuseColor.rgb = c;
  // Relief aus dem gleichen Muster
  float e = 0.35;
  float hx = texture2D(uGrain, (P + vec2(e, 0.0)) / 11.0).r - n1.r;
  float hz = texture2D(uGrain, (P + vec2(0.0, e)) / 11.0).r - n1.r;
  gTilt = vec3(-hx, 0.0, -hz) * mix(1.5, 0.30, max(gPave, sandy * 0.6));
}`;

/** Boden, je Bildpunkt gemischt. rocky = Fels statt Gestrüpp, wo shore.y es sagt */
export function groundMaterial(o: { pave: Texture; mask: Texture; tile: Texture; area: { x: number; z: number; w: number; h: number } }, rocky = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1 });
  const shared = { uPave: { value: o.pave }, uMask: { value: o.mask }, uGrain: { value: o.tile }, uArea: { value: [o.area.x, o.area.z, o.area.w, o.area.h] } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 shore;\nvarying vec3 vGround;\nvarying vec3 vShore;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGround = ${rocky ? 'position' : '(modelMatrix * vec4(position, 1.0)).xyz'};\nvShore = shore;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${rocky ? '#define ROCKY\n' : ''}${GROUND_HEAD}`)
      .replace('#include <color_fragment>', GROUND_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(1.0, 0.82, gPave), 0.34, gWet);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gTilt, 0.0)).xyz);');
  };
  material.customProgramCacheKey = () => (rocky ? 'base-ground-rocky' : 'base-ground');
  return material;
}
/** Flachwasser mit Brandung; Attribut depth = Tiefe in Metern hinter der Küste, ruhig 0…1 */
export function surfMaterial(tile: Texture): { material: ShaderMaterial; uTime: { value: number } } {
  const uTime = { value: 0 };
  const uLight = { value: new Vector3(1, 1, 1) };
  const material = new ShaderMaterial({
    uniforms: { uTime, uGrain: { value: tile }, uLight },
    vertexShader: /* glsl */ `
attribute vec2 depth;
varying vec2 vDepth;
varying vec2 vAt;
void main() {
  vDepth = depth;
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform sampler2D uGrain;
uniform vec3 uLight;
varying vec2 vDepth;
varying vec2 vAt;
void main() {
  vec4 a = texture2D(uGrain, vAt / 38.0 + vec2(0.004, 0.002) * uTime);
  vec4 b = texture2D(uGrain, vec2(vAt.y, -vAt.x) / 131.0 - vec2(0.002, 0.003) * uTime);
  vec4 c = texture2D(uGrain, vAt / 9.0 + vec2(-0.01, 0.006) * uTime);
  float open = 1.0 - vDepth.y;
  float d = vDepth.x + (b.a - 0.5) * 9.0 + (a.a - 0.5) * 2.0;
  // Grund: Sand und dunkles Seegras scheinen durch, je tiefer, desto weniger
  float clearness = exp(-max(d, 0.0) / 24.0) * open;
  vec3 floor_ = mix(vec3(0.125, 0.165, 0.130), vec3(0.030, 0.052, 0.046), smoothstep(0.50, 0.68, b.g * 0.6 + a.r * 0.4));
  vec3 col = floor_ * vec3(0.62, 1.0, 0.94) * uLight;
  float alpha = clearness * 0.80;
  // Brecher: drei Linien, die auf den Strand zulaufen und sich auflösen
  float run = d / 11.0 + uTime * 0.11 + b.a * 1.6;
  float crest = fract(run);
  float power = smoothstep(30.0, 5.0, d) * open;
  float torn = c.r * 0.5 + a.r * 0.5;
  float foam = smoothstep(0.62, 0.98, crest) * (1.0 - smoothstep(0.98, 1.0, crest)) * smoothstep(0.30, 0.75, torn + 0.25 * a.a) * power * 0.75;
  foam = max(foam, smoothstep(0.1, 0.95, crest) * smoothstep(0.55, 0.85, torn) * power * 0.35);
  // Saum: läuft auf und zieht zurück
  float lap = 1.6 + 1.5 * sin(uTime * 0.45 + b.a * 9.0);
  foam = max(foam, smoothstep(3.6, 0.2, abs(d + lap - 1.0)) * smoothstep(0.15, 0.75, torn) * open * 0.8);
  alpha = max(alpha * smoothstep(-6.0, -2.0, d), foam * 0.9);
  col = mix(col, vec3(0.80, 0.82, 0.80) * uLight, clamp(foam * 1.2, 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
}`,
    transparent: true, depthWrite: false, toneMapped: false
  });
  return { material, uTime };
}
/** für Gelände ohne gemaltes Bild */
export function blank(): DataTexture {
  const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
  t.needsUpdate = true;
  return t;
}

/** Gelände als Gitter, in der Mitte feiner. keep = nur diese Tiefe im Land */
function grid(nx: number, nz: number, put: (x: number, z: number) => void, keep?: (x: number, z: number) => boolean): BufferGeometry {
  const at: Spot2[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [s, t] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1];
    const p: Spot2 = [1500 * s * (0.36 + 0.64 * Math.abs(s)), 60 + 900 * t * (0.36 + 0.64 * Math.abs(t))];
    at.push(p);
    put(p[0], p[1]);
  }
  const index: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    if (keep && ![a, a + 1, a + nx + 1, a + nx + 2].some((n) => keep(...at[n]!))) continue;
    index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const g = new BufferGeometry();
  g.setIndex(index);
  return g;
}

export interface Ground {
  land: Mesh;
  /** Rauschkachel, auch für Laub */
  readonly tile: DataTexture;
  /** flaches Wasser und Brandung */
  shallows: Mesh;
  /** frei für Bäume? */
  free(x: number, z: number, room: number): boolean;
  update(time: number): void;
  dispose(): void;
}

export function createGround(): Ground {
  const { pave, mask } = paintGround();
  // vor dem Hochladen lesen: wo schon etwas steht oder befestigt ist, wächst nichts
  const small = document.createElement('canvas');
  [small.width, small.height] = [560, 280];
  const look = small.getContext('2d', { willReadFrequently: true })!;
  look.drawImage(pave, 0, 0, 560, 280);
  const paved = look.getImageData(0, 0, 560, 280).data;

  const texture = (c: HTMLCanvasElement, color: boolean) => {
    const t = new CanvasTexture(c);
    if (color) t.colorSpace = SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    t.minFilter = LinearMipmapLinearFilter;
    return t;
  };
  const [paveMap, maskMap, tile] = [texture(pave, true), texture(mask, false), grain()];

  const pos: number[] = [];
  const info: number[] = [];
  const geometry = grid(230, 190, (x, z) => {
    const { inland } = shore(x, z);
    const wild = Math.max(smooth(440, 700, Math.abs(x)), smooth(236, 420, z));
    const bump = noise(x / 34 + 9, z / 34) * 0.7 + noise(x / 11, z / 11 + 2) * 0.3;
    pos.push(x, heightAt(x, z), z);
    info.push(inland, smooth(0.42, 0.6, bump) * (0.35 + 0.65 * wild), noise(x / 120 + 1, z / 120 + 4));
  });
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('shore', new BufferAttribute(new Float32Array(info), 3));
  geometry.computeVertexNormals();
  const material = groundMaterial({ pave: paveMap, mask: maskMap, tile, area: AREA });
  const land = new Mesh(geometry, material);
  land.receiveShadow = true;
  land.name = 'land';

  // Flachwasser: Grund schimmert durch, Wellen laufen auf den Strand
  const spots: number[] = [];
  const depth: number[] = [];
  const near = (x: number, z: number) => {
    const { inland } = shore(x, z);
    return inland > -110 && inland < 9;
  };
  const water = grid(300, 250, (x, z) => {
    const { inland, quay } = shore(x, z);
    spots.push(x, 0.55, z);
    // am Kai und hinter dem Wellenbrecher ist es tief
    depth.push(-inland, z < -40 && x > QUAY.x0 - 14 && x < QUAY.x1 + 20 ? quay : 0);
  }, near);
  water.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  water.setAttribute('depth', new BufferAttribute(new Float32Array(depth), 2));
  const { material: surf, uTime } = surfMaterial(tile);
  const shallows = new Mesh(water, surf);
  shallows.renderOrder = 950;
  shallows.name = 'shallows';

  return {
    land, shallows, tile,
    free(x, z, room) {
      if (shore(x, z).inland < 17 + room) return false;
      if (Math.abs(z - RUN) < 34 && Math.abs(x) < 640) return false;
      const [u, v] = [Math.round(((x - AREA.x) / AREA.w) * 560), Math.round(((z - AREA.z) / AREA.h) * 280)];
      const r = Math.ceil(room / 2);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const [p, q] = [u + i, v + j];
        if (p >= 0 && q >= 0 && p < 560 && q < 280 && paved[(q * 560 + p) * 4 + 3]! > 24) return false;
      }
      return ![...FOOTPRINTS, ...CLEAR].some(([x0, x1, z0, z1]) => x > x0 - room - 1 && x < x1 + room + 1 && z > z0 - room - 1 && z < z1 + room + 3);
    },
    update(time) {
      uTime.value = time;
    },
    dispose() {
      geometry.dispose();
      water.dispose();
      material.dispose();
      surf.dispose();
      for (const t of [paveMap, maskMap, tile]) t.dispose();
    }
  };
}
