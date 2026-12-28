/**
 * Der Raum um Radar, Tafel und Papier: Einsatzzentrale tief im Schiff, ohne Fenster.
 * Wand, Rohre und Kabel werden einmal gemalt; nur Lampe, Zeiger und Lautsprecherlicht bewegen sich.
 */
import { seeded } from '../core/shift.ts';
import { h } from './dom.ts';

export interface Dial { x: number; y: number; r: number }
interface Rect { x: number; y: number; w: number; h: number }
export interface View {
  mode: 'plan' | 'radar' | 'log';
  night: boolean;
  /** Radarröhre mit Peilring, Mitte und Aussenrand */
  dial: Dial | null;
  screen: Rect;
  desk: Rect;
  /** Kopfzeile: dort bleibt es dunkel, damit man sie lesen kann */
  head: Rect;
  /** Einsatzbefehl an der Wand */
  note: Rect | null;
  /** am Handy steht dort der Knopf für die Tafel */
  flip: Rect | null;
}
export interface Room {
  root: HTMLElement;
  /** nur nötig, wenn sich Grösse, Ansicht oder Licht ändern */
  paint(view: View): void;
  /** Krängung in Grad und Uhrzeit in Minuten seit Mitternacht */
  lean(roll: number, minutes: number): void;
  /** der Lautsprecher spricht: Licht an für s Sekunden */
  speak(seconds: number): void;
}

type Ctx = CanvasRenderingContext2D;
const LABEL = "'DIN Condensed', 'DIN Alternate', 'Bahnschrift', 'Arial Narrow', sans-serif";
const TAU = Math.PI * 2;
/** Der Neigungsmesser zeigt kleine Winkel gross */
const STRETCH = 3.2;

const shade = (c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, string])[]): CanvasGradient => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
};
const screw = (c: Ctx, x: number, y: number, r: number, turn: number) => {
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
  for (const [at, color] of [[0, '#a3ada6'], [0.55, '#5b655f'], [0.85, '#272d2a'], [1, 'rgb(0 0 0 / 0.5)']] as const) g.addColorStop(at, color);
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgb(12 15 14 / 0.9)';
  c.lineWidth = Math.max(0.8, r * 0.24);
  c.beginPath();
  c.moveTo(x - Math.cos(turn) * r * 0.55, y - Math.sin(turn) * r * 0.55);
  c.lineTo(x + Math.cos(turn) * r * 0.55, y + Math.sin(turn) * r * 0.55);
  c.stroke();
};
/** liegendes Rohr mit Glanz oben und Schatten an der Wand */
const pipe = (c: Ctx, x0: number, x1: number, y: number, r: number, light: string, mid: string, dark: string) => {
  c.fillStyle = shade(c, 0, y + r * 0.4, 0, y + r * 2.6, [[0, 'rgb(0 0 0 / 0.55)'], [1, 'rgb(0 0 0 / 0)']]);
  c.fillRect(x0, y + r * 0.4, x1 - x0, r * 2.2);
  c.fillStyle = shade(c, 0, y - r, 0, y + r, [[0, dark], [0.2, mid], [0.34, light], [0.52, mid], [1, dark]]);
  c.fillRect(x0, y - r, x1 - x0, r * 2);
};
/** Flansch: zwei dicke Scheiben mit Schrauben */
const flange = (c: Ctx, x: number, y: number, r: number) => {
  for (const dx of [-3.2, 0.6]) {
    c.fillStyle = shade(c, 0, y - r * 1.6, 0, y + r * 1.6, [[0, '#191d1b'], [0.3, '#8d978f'], [0.5, '#59635d'], [1, '#141816']]);
    c.fillRect(x + dx, y - r * 1.6, 2.7, r * 3.2);
  }
  c.fillStyle = '#6f7a73';
  for (const dy of [-1.05, 0.95]) c.fillRect(x - 5.4, y + r * dy, 10.8, Math.max(1.4, r * 0.26));
};
const plate = (c: Ctx, x: number, y: number, w: number, hh: number, r: number, tone = 1) => {
  c.save();
  c.shadowColor = 'rgb(0 0 0 / 0.6)';
  c.shadowBlur = 14;
  c.shadowOffsetY = 4;
  const v = (n: number) => Math.round(n * tone);
  c.fillStyle = shade(c, 0, y, 0, y + hh, [[0, `rgb(${v(70)} ${v(80)} ${v(74)})`], [0.12, `rgb(${v(58)} ${v(67)} ${v(62)})`], [1, `rgb(${v(33)} ${v(39)} ${v(36)})`]]);
  c.beginPath();
  c.roundRect(x, y, w, hh, r);
  c.fill();
  c.restore();
  c.strokeStyle = 'rgb(226 238 230 / 0.2)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x + r, y + 0.8);
  c.lineTo(x + w - r, y + 0.8);
  c.stroke();
  c.strokeStyle = 'rgb(4 6 5 / 0.8)';
  c.beginPath();
  c.roundRect(x + 0.5, y + 0.5, w - 1, hh - 1, r);
  c.stroke();
};
const stencil = (c: Ctx, text: string, x: number, y: number, size: number, alpha: number) => {
  c.font = `400 ${size}px ${LABEL}`;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = `rgb(214 222 212 / ${alpha})`;
  c.fillText(text, x, y);
};

/** Schott: gewölbte Ecken, umlaufende Dichtung, acht Vorreiber, Handrad in der Mitte */
const hatch = (c: Ctx, x: number, y: number, w: number, hh: number) => {
  const r = w * 0.24;
  plate(c, x - 17, y - 17, w + 34, hh + 34, r + 14, 0.86);
  c.fillStyle = '#0b0e0d';
  c.beginPath();
  c.roundRect(x - 4, y - 4, w + 8, hh + 8, r + 3);
  c.fill();
  plate(c, x, y, w, hh, r, 1.12);
  c.strokeStyle = 'rgb(0 0 0 / 0.32)';
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(x + 14, y + 14, w - 28, hh - 28, r - 9);
  c.stroke();
  c.strokeStyle = 'rgb(232 242 234 / 0.1)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.roundRect(x + 17.5, y + 17.5, w - 35, hh - 35, r - 12);
  c.stroke();
  const dog = (dx: number, dy: number, dir: number) => {
    c.save();
    c.translate(dx, dy);
    c.scale(dir, 1);
    c.fillStyle = 'rgb(0 0 0 / 0.45)';
    c.fillRect(-13, 3, 38, 8);
    c.fillStyle = shade(c, 0, -5, 0, 5, [[0, '#aab4ac'], [0.4, '#737e77'], [1, '#2d3431']]);
    c.beginPath();
    c.roundRect(-14, -5, 38, 9, 4);
    c.fill();
    c.restore();
    screw(c, dx + dir * -8, dy - 0.5, 6.5, dy);
  };
  for (const k of [0.17, 0.39, 0.61, 0.83]) {
    dog(x, y + hh * k, 1);
    dog(x + w, y + hh * k, -1);
  }
  // Handrad
  const [cx, cy] = [x + w / 2, y + hh * 0.5];
  const R = w * 0.2;
  for (const [off, color, thick] of [[4, 'rgb(0 0 0 / 0.5)', 9], [0, '#6b2a1e', 8], [-1.2, '#b04a33', 3]] as const) {
    c.strokeStyle = color;
    c.lineWidth = thick;
    c.beginPath();
    c.arc(cx, cy + off, R, 0, TAU);
    for (let i = 0; i < 4; i++) {
      const a = 0.35 + (i * TAU) / 4;
      c.moveTo(cx, cy + off);
      c.lineTo(cx + Math.cos(a) * R, cy + off + Math.sin(a) * R);
    }
    c.stroke();
  }
  screw(c, cx, cy, 9, 0.6);
};

/** Kartenschrank: flache Schubladen mit Griffmulde und Schild */
const drawers = (c: Ctx, x: number, y: number, w: number, hh: number) => {
  plate(c, x, y, w, hh + 20, 3, 0.82);
  const n = Math.max(1, Math.floor((hh - 6) / 44));
  for (let i = 0; i < n; i++) {
    const top = y + 9 + i * 44;
    plate(c, x + 10, top, w - 20, 37, 2, 0.98);
    for (const k of [0.27, 0.73]) {
      c.fillStyle = '#0c100e';
      c.beginPath();
      c.roundRect(x + w * k - 26, top + 19, 52, 9, 4);
      c.fill();
      c.fillStyle = shade(c, 0, top + 14, 0, top + 23, [[0, '#d2b06a'], [1, '#6e5526']]);
      c.beginPath();
      c.roundRect(x + w * k - 28, top + 14, 56, 8, [4, 4, 1, 1]);
      c.fill();
    }
    c.fillStyle = '#c9c0a4';
    c.fillRect(x + w / 2 - 34, top + 11, 68, 15);
    c.fillStyle = '#2b2820';
    c.font = "700 9.5px 'Courier New', monospace";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(['KÜSTE 1-4', 'HAFEN', 'NORDSEE', 'TIEFEN'][i % 4]!, x + w / 2, top + 19);
  }
};

export function createRoom(): Room {
  const canvas = h('canvas');
  const ctx = canvas.getContext('2d')!;
  const bulb = h('div.bulb', null, h('i.glow'), h('canvas'));
  const clino = h('div.clino', null, h('canvas'), h('i'));
  const watch = h('div.watchface', null, h('canvas'), h('i'), h('i'));
  const box = h('div.squawk', null, h('canvas'), h('i'));
  const root = h('div.room', { 'aria-hidden': 'true' }, canvas, bulb, clino, watch, box);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let speaking = 0;
  let last = performance.now();
  let kept = '';
  let clock = -1;

  /** kleine Fläche in einem beweglichen Teil bereitmachen */
  const small = (part: HTMLElement, x: number, y: number, w: number, hh: number, ratio: number): Ctx => {
    part.hidden = false;
    Object.assign(part.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px` });
    const own = part.querySelector('canvas')!;
    own.width = Math.round(w * ratio);
    own.height = Math.round(hh * ratio);
    const c = own.getContext('2d')!;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    return c;
  };
  const bezel = (c: Ctx, r: number, face: string) => {
    const g = c.createRadialGradient(r * 0.7, r * 0.6, r * 0.2, r, r, r);
    for (const [at, color] of [[0, '#7f8a82'], [0.7, '#59635d'], [0.9, '#8f9a92'], [1, '#232926']] as const) g.addColorStop(at, color);
    c.fillStyle = g;
    c.beginPath();
    c.arc(r, r, r - 0.5, 0, TAU);
    c.fill();
    for (let i = 0; i < 4; i++) screw(c, r + Math.cos(0.785 + (i * TAU) / 4) * r * 0.91, r + Math.sin(0.785 + (i * TAU) / 4) * r * 0.91, Math.max(1.6, r * 0.05), i);
    c.fillStyle = '#090b0a';
    c.beginPath();
    c.arc(r, r, r * 0.83, 0, TAU);
    c.fill();
    c.fillStyle = face;
    c.beginPath();
    c.arc(r, r, r * 0.79, 0, TAU);
    c.fill();
  };

  const wall = (c: Ctx, v: View, w: number, hh: number, band: number, s: number) => {
    const rnd = seeded(19);
    c.fillStyle = shade(c, 0, 0, 0, hh, [[0, '#2f3833'], [0.25, '#424d47'], [0.7, '#333c37'], [1, '#222926']]);
    c.fillRect(0, 0, w, hh);
    // Schweissnähte und Spanten
    const step = Math.max(118, Math.min(190, w / 6.5));
    for (let x = step * 0.42, i = 0; x < w; x += step, i++) {
      c.fillStyle = shade(c, x + 5, 0, x + 34, 0, [[0, 'rgb(0 0 0 / 0.42)'], [1, 'rgb(0 0 0 / 0)']]);
      c.fillRect(x + 5, 0, 29, hh);
      c.fillStyle = shade(c, x - 6, 0, x + 6, 0, [[0, '#1d2320'], [0.14, '#75817a'], [0.3, '#56615b'], [0.82, '#3d4641'], [1, '#151a18']]);
      c.fillRect(x - 6, 0, 12, hh);
      c.fillStyle = 'rgb(0 0 0 / 0.16)';
      for (let y = band; y < hh; y += 5) c.fillRect(x - 9 + rnd(), y, 2.4, 3);
      for (let y = band + 26 * s; y < hh; y += 92) screw(c, x, y, 2.7, rnd() * 3);
      // Laufspuren
      if (i % 2) for (let k = 0; k < 3; k++) {
        const y = band + rnd() * hh * 0.5;
        const long = 40 + 110 * rnd();
        c.fillStyle = shade(c, 0, y, 0, y + long, [[0, 'rgb(74 44 24 / 0.34)'], [1, 'rgb(74 44 24 / 0)']]);
        c.fillRect(x + 12 + rnd() * step * 0.6, y, 1.5 + 2 * rnd(), long);
      }
    }
    for (const y of [hh * 0.46, hh * 0.86]) {
      c.fillStyle = 'rgb(0 0 0 / 0.26)';
      c.fillRect(0, y, w, 1.6);
      c.fillStyle = 'rgb(226 238 230 / 0.09)';
      c.fillRect(0, y + 1.6, w, 1);
    }
  };

  /** Alles unter der Decke: Lüftung, Kabelbahn, Rohre */
  const overhead = (c: Ctx, w: number, band: number, s: number) => {
    const rnd = seeded(31);
    c.fillStyle = shade(c, 0, 0, 0, band * 1.45, [[0, 'rgb(6 8 7 / 0.94)'], [0.62, 'rgb(6 8 7 / 0.72)'], [1, 'rgb(6 8 7 / 0)']]);
    c.fillRect(0, 0, w, band * 1.45);
    // Lüftungskanal aus Blech
    const tall = 27 * s;
    c.fillStyle = shade(c, 0, 0, 0, tall, [[0, '#28302c'], [0.35, '#4f5a54'], [0.8, '#3a433e'], [1, '#171c1a']]);
    c.fillRect(0, 0, w, tall);
    for (let x = 58; x < w; x += 148 * s) {
      c.fillStyle = shade(c, x, 0, x + 9, 0, [[0, '#1b211e'], [0.4, '#7c8880'], [1, '#2a312d']]);
      c.fillRect(x, 0, 9 * s, tall + 2);
      for (let y = 5; y < tall; y += 7 * s) screw(c, x + 4.5 * s, y, 1.5 * s, y);
    }
    for (let x = 108 * s; x < w; x += 296 * s) {
      const [gw, gh] = [62 * s, tall - 9 * s];
      c.fillStyle = '#0a0d0c';
      c.fillRect(x, 4.5 * s, gw, gh);
      for (let i = 0; i < 12; i++) {
        c.fillStyle = shade(c, x + (i * gw) / 12, 0, x + ((i + 1) * gw) / 12, 0, [[0, '#7a867e'], [0.5, '#3a433e'], [0.55, '#0b0e0d'], [1, '#0b0e0d']]);
        c.fillRect(x + (i * gw) / 12, 4.5 * s, gw / 12, gh);
      }
    }
    // Kabelbahn: ein Bündel, alle paar Handbreit eine Schelle
    const y0 = tall + 9 * s;
    const cables = [['#15191a', 3.4], ['#2b302e', 2.6], ['#3d3426', 3], ['#1a1e1f', 3.7], ['#474c48', 2.2], ['#22201c', 3.1]] as const;
    let y = y0;
    const clamp = 104 * s;
    for (const [color, r0] of cables) {
      const r = r0 * s;
      const off = rnd() * 9;
      const sag = (0.7 + rnd()) * s;
      c.beginPath();
      for (let x = -4; x <= w + 8; x += 8) c.lineTo(x, y + r + Math.abs(Math.sin(((x - 40 * s) / clamp) * Math.PI)) * sag + Math.sin((x + off) * 0.03) * 0.35);
      c.lineWidth = r * 2;
      c.strokeStyle = 'rgb(0 0 0 / 0.75)';
      c.stroke();
      c.lineWidth = r * 1.75;
      c.strokeStyle = color;
      c.stroke();
      c.save();
      c.translate(0, -r * 0.42);
      c.lineWidth = r * 0.42;
      c.strokeStyle = 'rgb(216 228 220 / 0.24)';
      c.stroke();
      c.restore();
      y += r * 1.86;
    }
    for (let x = 40 * s; x < w; x += clamp) {
      c.fillStyle = 'rgb(0 0 0 / 0.5)';
      c.fillRect(x + 5 * s, y0 - 2, 4 * s, y - y0 + 5);
      c.fillStyle = shade(c, 0, y0 - 3, 0, y + 3, [[0, '#8f9b92'], [0.3, '#56605a'], [1, '#262d29']]);
      c.fillRect(x - 3 * s, y0 - 3 * s, 8 * s, y - y0 + 6 * s);
      screw(c, x + s, y0 - 0.5 * s, 1.8 * s, 1);
      screw(c, x + s, y + 0.5 * s, 1.8 * s, 2);
    }
    // Leitungen: isoliertes Rohr mit rotem Kennring, darunter eine dünne grüne
    const big = y + 14 * s;
    pipe(c, 0, w, big, 7 * s, '#aab0a4', '#757d74', '#2a2f2b');
    for (let x = 22 * s; x < w; x += 64 * s) {
      c.fillStyle = shade(c, 0, big - 7 * s, 0, big + 7 * s, [[0, '#20251f'], [0.35, '#8d948a'], [1, '#1d211d']]);
      c.fillRect(x, big - 7.4 * s, 3 * s, 14.8 * s);
    }
    for (let x = 178 * s; x < w; x += 372 * s) {
      c.fillStyle = shade(c, 0, big - 7 * s, 0, big + 7 * s, [[0, '#3a0f0a'], [0.32, '#c0452f'], [0.55, '#8d2c1e'], [1, '#30100b']]);
      c.fillRect(x, big - 7.2 * s, 19 * s, 14.4 * s);
    }
    const thin = big + 15 * s;
    pipe(c, 0, w, thin, 3.4 * s, '#86a08f', '#4d6657', '#1c2822');
    for (let x = 262 * s; x < w; x += 330 * s) {
      flange(c, x, thin, 3.4 * s);
      flange(c, x - 82 * s, big, 7 * s);
    }
    return thin + 4 * s;
  };

  const lamp = (x: number, y: number, s: number, ratio: number, night: boolean) => {
    const [bw, bh] = [44 * s, 46 * s];
    const c = small(bulb, x - bw / 2, y, bw, bh, ratio);
    c.scale(s, s);
    c.strokeStyle = '#0d100f';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(22, 0);
    c.lineTo(22, 12);
    c.stroke();
    c.fillStyle = shade(c, 8, 0, 36, 0, [[0, '#1d2320'], [0.35, '#8c978f'], [1, '#222925']]);
    c.beginPath();
    c.roundRect(9, 10, 26, 8, 3);
    c.fill();
    const hot = c.createRadialGradient(22, 25, 1, 22, 26, 14);
    for (const [at, color] of (night ? [[0, '#ffd9c0'], [0.3, '#ff7a50'], [1, '#c32a12']] : [[0, '#fffdf2'], [0.4, '#ffeec6'], [1, '#d3ae6c']]) as [number, string][]) hot.addColorStop(at, color);
    c.fillStyle = hot;
    c.beginPath();
    c.roundRect(11, 17, 22, 24, [2, 2, 11, 11]);
    c.fill();
    // Schutzkorb
    c.strokeStyle = '#2b322e';
    c.lineWidth = 1.7;
    c.beginPath();
    for (const dx of [-5, 0, 5]) {
      c.moveTo(22 + dx * 1.9, 17);
      c.quadraticCurveTo(22 + dx * 2.2, 36, 22 + dx * 0.4, 43);
    }
    c.moveTo(9.5, 25);
    c.lineTo(34.5, 25);
    c.moveTo(11, 33);
    c.lineTo(33, 33);
    c.stroke();
  };
  const incline = (x: number, y: number, r: number, ratio: number) => {
    const c = small(clino, x - r, y - r, r * 2, r * 2, ratio);
    bezel(c, r, '#d9d2b8');
    c.lineCap = 'butt';
    for (const [from, to, color] of [[-1, -0.31, '#a5382a'], [0.31, 1, '#2f7350']] as const) {
      c.beginPath();
      c.arc(r, r * 0.62, r * 0.98, Math.PI / 2 - to * 0.62, Math.PI / 2 - from * 0.62);
      c.lineWidth = r * 0.09;
      c.strokeStyle = color;
      c.stroke();
    }
    c.strokeStyle = c.fillStyle = '#1d1b16';
    for (let d = -10; d <= 10; d++) {
      const a = Math.PI / 2 - (d * STRETCH * Math.PI) / 180;
      const long = d % 5 === 0 ? 0.17 : 0.09;
      c.lineWidth = d % 5 === 0 ? 1.6 : 0.8;
      c.beginPath();
      c.moveTo(r + Math.cos(a) * r * 0.92, r * 0.62 + Math.sin(a) * r * 0.92);
      c.lineTo(r + Math.cos(a) * r * (0.92 - long), r * 0.62 + Math.sin(a) * r * (0.92 - long));
      c.stroke();
    }
    if (r > 34) {
      c.font = `400 ${r * 0.24}px ${LABEL}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const d of [-10, 0, 10]) {
        const a = Math.PI / 2 - (d * STRETCH * Math.PI) / 180;
        c.fillText(String(Math.abs(d)), r + Math.cos(a) * r * 0.62, r * 0.62 + Math.sin(a) * r * 0.62);
      }
    }
  };
  const dialplate = (x: number, y: number, r: number, ratio: number) => {
    const c = small(watch, x - r, y - r, r * 2, r * 2, ratio);
    bezel(c, r, '#12161a');
    // Funkstille: zwei rote Felder von je drei Minuten, wie auf Uhren im Funkraum
    for (const from of [15, 45]) {
      c.fillStyle = '#a5382a';
      c.beginPath();
      c.moveTo(r, r);
      c.arc(r, r, r * 0.77, (from / 60) * TAU - TAU / 4, ((from + 3) / 60) * TAU - TAU / 4);
      c.fill();
    }
    c.fillStyle = '#12161a';
    c.beginPath();
    c.arc(r, r, r * 0.5, 0, TAU);
    c.fill();
    c.strokeStyle = c.fillStyle = '#e6e0c8';
    c.font = `400 ${r * 0.27}px ${LABEL}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      c.lineWidth = i % 5 ? 0.7 : 1.7;
      c.beginPath();
      c.moveTo(r + Math.sin(a) * r * 0.76, r - Math.cos(a) * r * 0.76);
      c.lineTo(r + Math.sin(a) * r * (i % 5 ? 0.71 : 0.67), r - Math.cos(a) * r * (i % 5 ? 0.71 : 0.67));
      c.stroke();
      if (i % 15 === 0) c.fillText(String(i / 5 || 12), r + Math.sin(a) * r * 0.51, r - Math.cos(a) * r * 0.51 + 1);
    }
  };
  /** Bordlautsprecher mit Schlitzen und Lampe */
  const speaker = (x: number, y: number, bw: number, bh: number, ratio: number) => {
    const c = small(box, x, y, bw + 8, bh + 10, ratio);
    plate(c, 2, 1, bw, bh, 5, 1.16);
    const r = bh * 0.34;
    const [cx, cy] = [bh * 0.5 + 2, bh * 0.5 + 1];
    c.fillStyle = '#080a09';
    c.beginPath();
    c.arc(cx, cy, r + 2, 0, TAU);
    c.fill();
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, TAU);
    c.clip();
    for (let dy = -r; dy < r; dy += bh * 0.105) {
      c.fillStyle = shade(c, 0, cy + dy, 0, cy + dy + bh * 0.07, [[0, '#9aa69d'], [1, '#434d47']]);
      c.fillRect(cx - r, cy + dy, r * 2, bh * 0.062);
    }
    c.restore();
    const left = bh + 1;
    if (bw > bh * 1.5) {
      c.font = `400 ${bh * 0.2}px ${LABEL}`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillStyle = 'rgb(232 236 224 / 0.85)';
      c.fillText('BRÜCKE', left, bh * 0.26);
      for (let i = 0; i < 3; i++) {
        const tx = left + 6 + i * bh * 0.27;
        c.fillStyle = '#0d100f';
        c.beginPath();
        c.arc(tx, bh * 0.7, bh * 0.085, 0, TAU);
        c.fill();
        c.fillStyle = shade(c, tx - 2, 0, tx + 3, 0, [[0, '#d4dcd4'], [1, '#6b756e']]);
        c.beginPath();
        c.roundRect(tx - 1.8, bh * (i === 1 ? 0.7 : 0.55), 3.6, bh * 0.16, 1.8);
        c.fill();
      }
    }
    const light = box.lastElementChild as HTMLElement;
    Object.assign(light.style, { left: `${bw - bh * 0.24}px`, top: `${bh * 0.17}px` });
  };

  return {
    root,
    paint(v) {
      const w = root.clientWidth;
      const hh = root.clientHeight;
      if (!w || !hh) return;
      const key = JSON.stringify([w, hh, v]);
      if (key === kept) return;
      kept = key;
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(hh * ratio);
      const c = ctx;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      const wide = w >= 1000 && hh > 500;
      const s = wide ? 1 : 0.74;
      const top = wide ? 0 : Math.max(0, v.head.h - 62);
      const band = top + 100 * s;
      wall(c, v, w, hh, band, s);
      c.save();
      c.translate(0, top);
      if (top) {
        c.fillStyle = '#0a0d0c';
        c.fillRect(0, -top, w, top + 1);
      }
      const under = top + overhead(c, w, 100 * s, s);
      c.restore();

      // was frei bleibt, zeigt, wo wir sind
      const free = v.desk;
      if (v.mode === 'log' && w > 1040) {
        const tall = Math.min(hh - under - 90, 560);
        const dw = Math.min(210, (w - 640) / 2 - 70);
        if (dw > 120) {
          hatch(c, (w - 620) / 4 - dw / 2, under + 44, dw, tall);
          stencil(c, 'DECK 2', w - (w - 620) / 4 - 58, under + 78, 34, 0.42);
          stencil(c, 'SPANT 48', w - (w - 620) / 4 - 58, under + 110, 25, 0.34);
          drawers(c, w - (w - 620) / 2 + 26, hh - 196, (w - 620) / 2 - 52, 180);
        }
      }
      if (v.mode === 'plan' && wide) drawers(c, free.x + 14, hh - 104, free.w - 28, 100);
      if (v.mode === 'radar') {
        // Pult unter Papier und Knöpfen
        plate(c, free.x - 2, free.y - (wide ? 4 : 0), free.w + 4, free.h + 12, 5, 0.6);
        for (const [x, y] of [[free.x + 9, free.y + 9], [free.x + free.w - 9, free.y + 9], [free.x + 9, hh - 10], [free.x + free.w - 9, hh - 10]] as const) screw(c, x, y, 4, x);
      }
      if (v.dial) {
        // rundes Gehäuse der Röhre
        const { x, y, r } = v.dial;
        c.save();
        c.beginPath();
        c.rect(v.screen.x, v.screen.y - 60, v.screen.w, v.screen.h + 60);
        c.clip();
        c.shadowColor = 'rgb(0 0 0 / 0.75)';
        c.shadowBlur = 22;
        c.shadowOffsetY = 5;
        c.fillStyle = shade(c, 0, y - r - 34, 0, y - r * 0.4, [[0, '#6a756e'], [0.04, '#4d5751'], [0.3, '#363f3a'], [1, '#232927']]);
        c.beginPath();
        c.arc(x, y, r + 34, 0, TAU);
        c.fill();
        c.shadowColor = 'transparent';
        c.strokeStyle = 'rgb(228 240 232 / 0.3)';
        c.lineWidth = 1.3;
        c.beginPath();
        c.arc(x, y, r + 33, 0, TAU);
        c.stroke();
        c.restore();
      }
      // Licht: am Tag gedämpft weiss, nachts brennt nur Rot
      if (v.night) {
        c.globalCompositeOperation = 'multiply';
        c.fillStyle = '#d2705a';
        c.fillRect(0, 0, w, hh);
        c.globalCompositeOperation = 'source-over';
      }
      const dark = c.createRadialGradient(w * 0.42, under, 40, w * 0.45, hh * 0.45, Math.max(w, hh) * 0.86);
      for (const [at, a] of [[0, 0], [0.4, 0.3], [1, 0.82]] as const) dark.addColorStop(at, `rgb(5 8 8 / ${a})`);
      c.fillStyle = dark;
      c.fillRect(0, 0, w, hh);
      // hinter der Kopfzeile ruhig und dunkel
      const cover = shade(c, 0, 0, 0, v.head.h + 14, [[0, 'rgb(7 10 9 / 0.72)'], [0.75, 'rgb(7 10 9 / 0.62)'], [1, 'rgb(7 10 9 / 0)']]);
      if (v.mode !== 'log') {
        c.fillStyle = cover;
        c.fillRect(v.head.x, 0, v.head.w, v.head.h + 14);
      }

      // bewegliche Teile: Ecken über der Röhre, sonst an der freien Wand
      for (const part of [bulb, clino, watch, box]) part.hidden = true;
      const d = v.dial;
      const area = v.mode === 'log' ? { x: 0, y: 0, w, h: hh } : v.screen;
      const from = Math.max(area.y, wide ? 0 : top + 62);
      /** grösster Kreis in der Ecke, der die Röhre nicht berührt */
      const corner = (side: 1 | -1, most: number): Dial | null => {
        for (let r = most; r >= 21; r -= 1) {
          const at = { x: side < 0 ? area.x + 10 + r : area.x + area.w - 10 - r, y: from + (wide ? 16 : 6) + r, r };
          if (!d || Math.hypot(at.x - d.x, at.y - d.y) > d.r + 34 + r + 5) return at;
        }
        return null;
      };
      if (v.mode === 'radar' && d) {
        const right = corner(1, wide ? 56 : v.flip ? 27 : 36);
        if (right) incline(right.x, right.y, right.r, ratio);
        const left = v.flip ? null : corner(-1, 56);
        if (left) dialplate(left.x, left.y, left.r, ratio);
        const room = d.y - d.r - 34 - from;
        const [bw, bh] = wide ? [104, 52] : [52, 38];
        if (v.flip && room > 26) speaker(v.flip.x + v.flip.w + 9, v.flip.y + 3, bw, bh, ratio);
        else if (wide && right) {
          // zwischen Lampe und Neigungsmesser; wird es eng, das kleine Gerät
          const gap = right.x - right.r - d.x - 34;
          if (gap > bw + 30) speaker(right.x - right.r - bw - 26, 20, bw, bh, ratio);
          else if (gap > 70) speaker(right.x - right.r - 66, 24, 52, 38, ratio);
        }
        if (room > 34 || wide) lamp(d.x, Math.max(from, d.y - d.r - 34 - 52), wide ? 1.1 : 0.82, ratio, v.night);
      } else if (v.mode === 'log' && w > 1040) {
        const x = w - (w - 620) / 4;
        incline(x + 52, under + 190, 46, ratio);
        dialplate(x - 52, under + 190, 46, ratio);
        speaker(x - 52, under + 262, 104, 52, ratio);
        lamp(w / 2, 30, 1.2, ratio, v.night);
      } else if (v.mode === 'log') lamp(w / 2, under - 10, 1, ratio, v.night);
      else if (wide) {
        const mid = v.desk.x + v.desk.w / 2;
        lamp(mid, 72, 1.1, ratio, v.night);
        // neben der Lampe, wenn der Befehl genug Wand frei lässt
        const r = Math.min(46, ((v.note?.y ?? 0) - 56 - under - 12) / 2);
        if (r > 28) {
          dialplate(mid - 108, under + 12 + r, r, ratio);
          incline(mid + 108, under + 12 + r, r, ratio);
        }
      }
      root.toggleAttribute('data-night', v.night);
    },
    lean(roll, minutes) {
      const now = performance.now();
      if (speaking && now - last > speaking) {
        speaking = 0;
        box.toggleAttribute('data-on', false);
      }
      if (!calm.matches) {
        bulb.style.transform = `rotate(${(-roll * 1.9).toFixed(2)}deg)`;
        (clino.lastElementChild as HTMLElement).style.transform = `rotate(${(-roll * STRETCH).toFixed(2)}deg)`;
      }
      const minute = Math.floor(minutes);
      if (minute === clock) return;
      clock = minute;
      const [big, little] = [watch.children[2] as HTMLElement, watch.children[1] as HTMLElement];
      little.style.transform = `rotate(${(minute / 720) * 360}deg)`;
      big.style.transform = `rotate(${(minute / 60) * 360}deg)`;
    },
    speak(seconds) {
      last = performance.now();
      speaking = seconds * 1000;
      box.toggleAttribute('data-on', true);
    }
  };
}
