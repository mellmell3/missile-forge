/**
 * Fettstift auf Kunststoff: eigene Strichschrift, damit die Tafel überall gleich aussieht
 * und Strich für Strich beschrieben werden kann.
 * Zeichen auf einem Raster, je Punkt zwei Ziffern (x, y), y = 0 oben bis 8 unten; ~ = rund.
 */
const GLYPHS: Record<string, string> = {
  A: '082048 1535', B: '0008 ~003041433404 ~043445473808', C: '~4130100206183847', D: '0008 ~002042462808', E: '40000848 0434', F: '400008 0434',
  G: '~413010020618384645 4524', H: '0008 4048 0444', I: '0008', J: '~3035371807', K: '0008 4004 1448', L: '000848', M: '0800255058', N: '08004840',
  O: '~2010020618284642302010', P: '0008 ~003041433404', Q: '~2010020618284642302010 2648', R: '0008 ~003041433404 2448', S: '~4130100213344547381807',
  T: '0040 2028', U: '~000618284640', V: '002840', W: '0018325860', X: '0048 4008', Y: '002440 2428', Z: '00400848',
  Ä: '082248 1535 1011 3031', Ö: '~2212040618284644322212 1011 3031', Ü: '~020618284642 1011 3031',
  0: '~2010020618284642302010', 1: '022028', 2: '~02103041433508 0848', 3: '~01103041433414 ~14344547381807', 4: '300545 3338', 5: '400003 ~03334547381807',
  6: '~4020020618384745341405', 7: '004018 1434', 8: '~2010011334464718071532413020', 9: '~433414030110304145 4528',
  '.': '0708', ',': '1709', '-': '0434', '–': '0434', '?': '~01103041432425 2728', '!': '0005 0708', ':': '0203 0607', '/': '4008', "'": '0002'
};

export type Rgb = readonly [number, number, number];
/** Stiftfarben; Rot und Gelb leuchten auf Kunststoff am besten */
export const PENS = { white: [232, 236, 230], yellow: [245, 208, 88], red: [244, 92, 66], blue: [128, 186, 240], green: [142, 220, 158] } as const satisfies Record<string, Rgb>;
export interface Ink {
  /** Linienzüge in Pixeln, abwechselnd x und y */
  lines: number[][];
  length: number;
  width: number;
  /** Strichbreite */
  thick: number;
}

const noise = (seed: number) => {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return ((a ^ (a >>> 13)) >>> 0) / 4294967296;
  };
};
/** runde Linie durch alle Punkte */
const round = (p: number[]): number[] => {
  const out: number[] = [p[0]!, p[1]!];
  const n = p.length / 2;
  const at = (i: number, o: 0 | 1) => p[Math.max(0, Math.min(n - 1, i)) * 2 + o]!;
  for (let i = 0; i < n - 1; i++) for (let s = 1; s <= 5; s++) {
    const t = s / 5;
    for (const o of [0, 1] as const) {
      const [a, b, c, d] = [at(i - 1, o), at(i, o), at(i + 1, o), at(i + 2, o)];
      out.push(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3));
    }
  }
  return out;
};
const measure = (lines: number[][]): number => {
  let sum = 0;
  for (const l of lines) for (let i = 2; i < l.length; i += 2) sum += Math.hypot(l[i]! - l[i - 2]!, l[i + 1]! - l[i - 1]!);
  return sum;
};
const shapes = new Map<string, number[][]>();
const shape = (char: string): number[][] => {
  let s = shapes.get(char);
  if (!s) {
    s = (GLYPHS[char] ?? '').split(' ').filter(Boolean).map((part) => {
      const soft = part[0] === '~';
      const p = [...(soft ? part.slice(1) : part)].map(Number);
      return soft ? round(p) : p;
    });
    shapes.set(char, s);
  }
  return s;
};

/** Text in Blockschrift; size = Höhe der Buchstaben, room = so breit darf es höchstens werden */
export function script(text: string, size: number, seed = 1, room = Infinity): Ink {
  const rnd = noise(seed + text.length * 31);
  const s = size / 8;
  const lines: number[][] = [];
  let x = 0;
  for (const char of text.toUpperCase()) {
    if (char === ' ') { x += 3.4 * s; continue; }
    const parts = shape(char);
    const wide = Math.max(0, ...parts.flatMap((l) => l.filter((_, i) => i % 2 === 0)));
    const [dy, turn, grow] = [(rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.09, 0.95 + rnd() * 0.12];
    for (const l of parts) {
      const out: number[] = [];
      for (let i = 0; i < l.length; i += 2) {
        const px = l[i]! * 1.05 * grow;
        const py = l[i + 1]! * grow;
        // leicht nach rechts geneigt, jeder Buchstabe etwas anders
        out.push(x + (px + (8 - py) * 0.09 - (py - 4) * turn) * s, (py + dy + (px - 2) * turn) * s);
      }
      lines.push(out);
    }
    x += (wide * 1.05 + 2.3) * s;
  }
  const width = Math.max(0, x - 1.6 * s);
  if (width > room) {
    // zu lang: enger schreiben wie von Hand
    const squeeze = room / width;
    for (const l of lines) for (let i = 0; i < l.length; i += 2) l[i]! *= squeeze;
    return { lines, length: measure(lines), width: room, thick: size * 0.135 };
  }
  return { lines, length: measure(lines), width, thick: size * 0.14 };
}
/** Kreis von Hand um 0/0 */
export function ring(r: number, seed = 1, thick = 2, turns = 1.06): Ink {
  const rnd = noise(seed);
  const [a, b, c] = [rnd() * 6, rnd() * 6, rnd() * 6];
  const line: number[] = [];
  const n = Math.max(26, Math.round(r / 1.6));
  for (let i = 0; i <= n * turns; i++) {
    const t = (i / n) * Math.PI * 2 - 1.9;
    const q = r * (1 + 0.035 * Math.sin(t + a) * Math.min(1, 26 / r) + 0.02 * Math.sin(2 * t + b) * Math.min(1, 40 / r)) + (i / n) * Math.min(1.6, r * 0.09) + 0.35 * Math.sin(t * 9 + c);
    line.push(Math.cos(t) * q, Math.sin(t) * q);
  }
  return { lines: [line], length: measure([line]), width: r * 2, thick };
}
/** Strich von 0/0 aus */
export function stroke(dx: number, dy: number, seed = 1, thick = 2): Ink {
  const rnd = noise(seed);
  const length = Math.hypot(dx, dy) || 1;
  const n = Math.max(3, Math.round(length / 26));
  const line: number[] = [];
  for (let i = 0; i <= n; i++) {
    const off = i && i < n ? (rnd() - 0.5) * 1.5 : 0;
    line.push((dx * i) / n - (dy / length) * off, (dy * i) / n + (dx / length) * off);
  }
  return { lines: [line], length: measure([line]), width: Math.abs(dx), thick };
}
export const tick = (size: number, good: boolean): Ink => {
  const lines = good ? [round([0, size * 0.55, size * 0.34, size * 0.95, size * 0.95, 0])] : [[0, 0, size * 0.8, size * 0.9], [size * 0.82, size * 0.04, 0, size * 0.92]];
  return { lines, length: measure(lines), width: size, thick: size * 0.15 };
};

/** kleine Zeichnung als eigenes Bild, z. B. ein Haken auf Papier */
export function sketch(ink: Ink, color: Rgb, width: number, height: number, x: number, y: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d')!;
  c.scale(ratio, ratio);
  c.strokeStyle = wax(c, color, ratio);
  trace(c, ink, x, y);
  return canvas;
}

const waxes = new Map<string, CanvasPattern>();
/** Farbe mit Körnung: der Stift haftet nicht überall */
export function wax(ctx: CanvasRenderingContext2D, color: Rgb, scale = 1): CanvasPattern | string {
  const key = `${color.join()}|${scale}`;
  let p = waxes.get(key);
  if (!p) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 128;
    const c = tile.getContext('2d')!;
    const image = c.createImageData(128, 128);
    const rnd = noise(9);
    const coarse = Float32Array.from({ length: 64 * 64 }, rnd);
    for (let i = 0; i < 128 * 128; i++) {
      const v = 0.6 * coarse[((i >> 8) * 64 + ((i & 127) >> 1)) % 4096]! + 0.4 * rnd();
      image.data.set([color[0], color[1], color[2], v < 0.27 ? 70 : v < 0.36 ? 165 : 245], i * 4);
    }
    c.putImageData(image, 0, 0);
    p = ctx.createPattern(tile, 'repeat') ?? undefined;
    if (!p) return `rgb(${color.join(' ')})`;
    p.setTransform?.(new DOMMatrix([1 / scale, 0, 0, 1 / scale, 0, 0]));
    waxes.set(key, p);
  }
  return p;
}
/** Zieht den Strich vom Weg from bis to nach (Pixel entlang der Linie) */
export function trace(ctx: CanvasRenderingContext2D, ink: Ink, x: number, y: number, from = 0, to = Infinity): void {
  ctx.lineWidth = ink.thick;
  ctx.lineCap = ctx.lineJoin = 'round';
  let way = 0;
  ctx.beginPath();
  for (const l of ink.lines) {
    let open = false;
    for (let i = 2; i < l.length; i += 2) {
      const [ax, ay, bx, by] = [l[i - 2]!, l[i - 1]!, l[i]!, l[i + 1]!];
      const d = Math.hypot(bx - ax, by - ay);
      const a = Math.max(0, (from - way) / (d || 1));
      const b = Math.min(1, (to - way) / (d || 1));
      way += d;
      if (a >= 1 || b <= 0) continue;
      if (!open || a > 0) ctx.moveTo(x + ax + (bx - ax) * a, y + ay + (by - ay) * a);
      ctx.lineTo(x + ax + (bx - ax) * b, y + ay + (by - ay) * b);
      open = true;
    }
    if (way >= to) break;
  }
  ctx.stroke();
}
