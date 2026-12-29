/** Papier im CIC: Befehl des Kommandanten, Feindbilder, Parolenkarte, Seekarte und das Blatt im Fernschreiber */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { ATTACK, clock, OWN_CALL, OWN_SHIP, padView, POINT_DEFENSE, REACH, ZONE, type Watch } from '../core/watch.ts';
import { DUTIES } from '../core/duties.ts';
import { signs } from '../core/signal.ts';
import { planOf } from '../core/damage.ts';
import { frames } from '../game/ship-thumbs.ts';
import { isHigh, passOf, SERVICE, type Sat } from '../core/satellites.ts';
import { airChance, isPlane, PLANES, type PlaneId } from '../core/planes.ts';
import { SHIPS, shipById, type ShipId } from '../core/ships.ts';
import { feet, knots, range, skunk } from '../core/units.ts';
import { ring, script, stroke, tick, trace, wax, type Ink, type Rgb } from '../ui/pencil.ts';
import { LABEL } from './glass.ts';

type Ctx = CanvasRenderingContext2D;
const TYPE = "'Courier New', Courier, 'Liberation Mono', monospace";
const INK = 'rgb(20 18 17)';
const RED: Rgb = [170, 40, 28];
const GREEN: Rgb = [40, 78, 56];
const BLUE: Rgb = [44, 54, 92];

export class Sheet {
  readonly canvas = document.createElement('canvas');
  readonly c: Ctx;
  readonly texture: CanvasTexture;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.c = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
  }
  done(): void {
    this.texture.needsUpdate = true;
  }
  /** Altes Papier: vergilbt, am Rand dunkler, mit Falz */
  paper(tone: string, seed = 1, fold = true): void {
    const { c, w, h } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = tone;
    c.fillRect(0, 0, w, h);
    let a = seed * 7919;
    const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgb(70 52 28 / ${0.012 + 0.03 * rnd()})`;
      c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 26, 1 + rnd() * 2);
    }
    for (let i = 0; i < 5; i++) {
      const [x, y, r] = [rnd() * w, rnd() * h, (0.1 + 0.25 * rnd()) * w];
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgb(96 70 34 / 0.07)');
      g.addColorStop(1, 'rgb(96 70 34 / 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    const edge = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    edge.addColorStop(0, 'rgb(60 42 18 / 0)');
    edge.addColorStop(1, 'rgb(60 42 18 / 0.3)');
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
    if (fold) for (const y of [h / 3, (h * 2) / 3]) {
      c.fillStyle = 'rgb(50 36 18 / 0.12)';
      c.fillRect(0, y, w, 2);
      c.fillStyle = 'rgb(255 250 235 / 0.2)';
      c.fillRect(0, y + 2, w, 2);
    }
  }
  /** Schreibmaschine: jeder Buchstabe sitzt und druckt ein wenig anders */
  type(text: string, x: number, y: number, size: number, color = INK, bold = false): void {
    const { c } = this;
    c.font = `${bold ? 700 : 400} ${size}px ${TYPE}`;
    c.textBaseline = 'alphabetic';
    const step = size * 0.6;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ' ') continue;
      const k = ((text.charCodeAt(i) * 31 + i * 17 + Math.round(y)) % 13) / 13;
      c.globalAlpha = 0.84 + 0.16 * k;
      c.fillStyle = color;
      c.fillText(text[i]!, x + i * step, y + (k - 0.5) * size * 0.07);
      if (k > 0.7) c.fillText(text[i]!, x + i * step + 0.7, y);
    }
    c.globalAlpha = 1;
  }
  /** umbrechen; gibt die nächste Höhe zurück */
  wrap(text: string, x: number, y: number, size: number, width: number, gap = 1.42): number {
    const most = Math.floor(width / (size * 0.6));
    let line = '';
    for (const word of text.split(' ')) {
      if (line && line.length + word.length + 1 > most) {
        this.type(line, x, y, size);
        y += size * gap;
        line = '';
      }
      line += (line ? ' ' : '') + word;
    }
    this.type(line, x, y, size);
    return y + size * gap;
  }
  /** so viele Zeilen macht wrap() daraus */
  rows(text: string, size: number, width: number): number {
    const most = Math.floor(width / (size * 0.6));
    let rows = 1;
    let used = 0;
    for (const word of text.split(' ')) {
      if (used && used + word.length + 1 > most) {
        rows++;
        used = 0;
      }
      used += (used ? 1 : 0) + word.length;
    }
    return rows;
  }
  hand(ink: Ink, x: number, y: number, color: Rgb): void {
    this.c.strokeStyle = wax(this.c, color);
    trace(this.c, ink, x, y);
  }
  stamp(text: string, x: number, y: number, size: number, turn: number): void {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.font = `700 ${size}px ${LABEL}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(text).width + size * 0.9;
    c.globalAlpha = 0.72;
    c.strokeStyle = c.fillStyle = 'rgb(158 34 22)';
    c.lineWidth = size * 0.09;
    c.strokeRect(-w / 2, -size * 0.72, w, size * 1.44);
    c.fillText(text, 0, size * 0.06);
    c.restore();
    c.textAlign = 'left';
  }
}

/** Uhrzeit des Überflugs */
export const passTime = (w: Watch, s: Sat): string => {
  const m = w.duty.start * 60 + passOf(s, w.duty.start);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`;
};
/** wer durchzieht, der Zeit nach (höchstens drei), und wer hoch oben die ganze Wache über der Flotte steht */
export function skies(w: Watch, sats: readonly Sat[]): { pass: Sat[]; stay: Sat[] } {
  const low = sats.filter((x) => !isHigh(x.id) && x.id !== 'sat-1').sort((a, b) => passOf(a, w.duty.start) - passOf(b, w.duty.start));
  const beep = sats.filter((x) => x.id === 'sat-1');
  return { pass: [...low, ...beep].slice(0, 3), stay: sats.filter((x) => isHigh(x.id)) };
}
/** Zeilen dazu: «WEATHER 0812, RECON 0843» und «NAV, RELAY» */
export function skyText(w: Watch, sats: readonly Sat[]): { pass: string; stay: string } {
  const { pass, stay } = skies(w, sats);
  return { pass: pass.map((x) => `${SERVICE[x.id].code} ${passTime(w, x)}`).join(', '), stay: stay.map((x) => SERVICE[x.id].code).join(', ') };
}
export interface Fit { reach: number; /** so weit muss sie vom gewählten Startort aus kommen */ need: number; far: boolean; hits: number; strong: boolean; ready: boolean }

/** Schlachtbefehl, unterschrieben vom Kommandanten */
export function drawOrder(s: Sheet, w: Watch, level: number, fit: Fit, sats: readonly Sat[] = []): void {
  const d = w.duty;
  const sky = skyText(w, sats);
  s.paper('#ddd1b2', 3 + level);
  const x = 78;
  const width = s.w - 2 * x;
  s.stamp('CONFIDENTIAL', s.w - 250, 92, 46, -0.05);
  s.type(OWN_SHIP, x, 92, 38, INK, true);
  s.type('OPERATION ORDER', x, 140, 30);
  s.type(`NO. ${String(level + 1).padStart(2, '0')}-${d.night ? 'N' : 'D'}`, x, 180, 30);
  s.c.fillStyle = INK;
  s.c.fillRect(x, 206, width, 3);
  s.type('FROM: COMMANDING OFFICER', x, 252, 28);
  s.type('TO:   CIC WATCH OFFICER', x, 290, 28);
  const end = String((d.start + 4) % 24).padStart(2, '0');
  s.type(`WATCH: ${String(d.start).padStart(2, '0')}00-${end}00  "${d.name.toUpperCase()}"`, x, 328, 28, INK, true);
  let y = 400;
  const load = `${d.missiles} missiles on the rail, ${w.hangar.left ? `${w.hangar.left} in the hangar, ` : ''}${w.coast.left} on the coast, ${w.boat.left ? `${w.boat.left} on the boat, ` : ''}${d.sams ? `${d.sams} interceptors, ` : ''}${d.torps ? `${d.torps} rocket torpedoes, ` : ''}${d.chaff} ${d.torps ? 'decoys' : 'chaff'}${w.strikes ? `, ${w.strikes} air strike${w.strikes > 1 ? 's' : ''}` : ''}.${sky.pass && ` Overhead: ${sky.pass}.`}${sky.stay && ` On station: ${sky.stay}.`}`;
  // viel Text: kleiner schreiben, damit unten Platz für die Unterschrift bleibt
  const back = w.guest && ` The ${shipById(w.guest.ship).name.toLowerCase()} from “${w.guest.from}” got away. Expect her.`;
  const texts = [d.brief[0]! + (back ?? ''), d.brief[1]!, d.roe + (w.overhead ? ` Soviet satellite overhead at ${clock(w, w.overhead.rise)}. Radar off until it is gone.` : ''), load];
  const tall = (size: number, gap: number) => 400 + texts.reduce((n, t) => n + 46 + s.rows(t, size, width - 34) * size * 1.42 + gap, 0) + 54 + (d.sams ? 3 : 2) * 58;
  const [size, space] = ([[36, 26], [32, 14], [29, 8], [27, 2]] as const).find(([a, b]) => tall(a, b) < s.h - 100) ?? [27, 2];
  const part = (name: string, text: string) => {
    s.type(name, x, y, 31, INK, true);
    y = s.wrap(text, x + 34, y + 46, size, width - 34) + space;
  };
  part('1. SITUATION', texts[0]!);
  part('2. MISSION', texts[1]!);
  part('3. RULES OF ENGAGEMENT', texts[2]!);
  part('4. ORDNANCE', load);
  s.type('5. MISSILE MUST', x, y, 31, INK, true);
  y += 54;
  const check = (ok: boolean, text: string, own: string) => {
    s.c.strokeStyle = INK;
    s.c.lineWidth = 3;
    s.c.strokeRect(x + 36, y - 27, 30, 30);
    s.hand(tick(42, ok), x + 34, y - 44, ok ? GREEN : RED);
    s.type(text, x + 88, y, 32);
    s.hand(script(own, 27, y, 230), s.w - x - 210, y - 25, ok ? GREEN : RED);
    y += 58;
  };
  check(fit.far, `REACH ${range(fit.need)} YD${{ ship: '', hangar: ' (JET)', coast: ' (COAST)', sub: ' (SUB)' }[w.pad]}`, `${range(fit.reach)} YD`);
  if (w.pad === 'sub') check(!w.boat.jam, 'FIT THE BOAT', w.boat.jam ? 'NO' : 'YES');
  const top = shipById(d.toughest).name.toUpperCase();
  check(fit.strong, `SINK A ${top} WITH ${d.hits}`, Number.isFinite(fit.hits) ? `TAKES ${fit.hits}` : 'NO WARHEAD');
  if (d.sams) {
    const p = airChance(w.sam.stats, 'attack', w.gear.aim);
    check(p >= 0.5, 'STOP A JET', `HITS ${Math.round(p * 10)} OF 10`);
  }
  s.hand(script('J. Halloran', 46, 9), s.w - x - 330, s.h - 128, BLUE);
  s.hand(stroke(310, -8, 3, 4), s.w - x - 340, s.h - 66, BLUE);
  s.type('J. R. HALLORAN, CDR, USN', s.w - x - 400, s.h - 30, 26);
  s.done();
}

/** Parolenkarte: was gilt heute, was galt gestern, wer von uns ist draussen */
export function drawCard(s: Sheet, w: Watch): void {
  s.paper('#cfd3c0', 8, false);
  const x = 50;
  s.c.strokeStyle = INK;
  s.c.lineWidth = 4;
  s.c.strokeRect(20, 20, s.w - 40, s.h - 40);
  // mit Konvoi stehen die Zeilen enger
  const convoy = w.waiting.filter((e) => e.act === 'charge');
  const at = (y: number) => (convoy.length ? 86 + (y - 86) * 0.82 : y);
  s.type('AUTHENTICATION', x, 86, 44, INK, true);
  s.type(`CALL SIGN  ${OWN_CALL}`, x, at(146), 32);
  // erster Buchstabe der Antwort für die Morselampe
  s.type('BY LIGHT', x + 502, at(264), 22);
  s.type(`${w.reply[0]} ${signs(w.reply[0]!).replaceAll(' ', '')}`, x + 502, at(300), 30, INK, true);
  s.type('CHALLENGE', x, at(226), 30);
  s.type(w.challenge, x + 250, at(226), 42, INK, true);
  s.type('REPLY', x, at(292), 30);
  s.type(w.reply, x + 250, at(292), 42, INK, true);
  const round = ring(118, 4, 6, 1.04);
  s.hand({ ...round, lines: round.lines.map((l) => l.map((v, i) => (i % 2 ? v * 0.27 : v * (0.32 + w.reply.length * 0.11)))) }, x + 250 + w.reply.length * 12.6, at(292) - 13, RED);
  s.type('YESTERDAY', x, at(372), 30);
  s.type(w.stale, x + 250, at(372), 34);
  s.hand(stroke(w.stale.length * 21, -8, 5, 6), x + 246, at(372) - 8, RED);
  s.type('OWN UNITS OUT', x, at(460), 32, INK, true);
  w.forces.forEach((f, i) => s.type(f, x + 24 + (i % 2) * 330, at(510 + Math.floor(i / 2) * 44), 32));
  if (!w.forces.length) s.type('NONE', x + 24, at(510), 32);
  if (convoy.length) {
    s.type('CONVOY', x, at(622), 32, INK, true);
    convoy.forEach((e, i) => s.type(e.name, x + 24 + (i % 2) * 330, at(672 + Math.floor(i / 2) * 44), 30));
  }
  s.done();
}

/** Feindbilder: unscharfe Schwarzweissfotos aus der Luft mit Werten */
export async function drawIntel(s: Sheet, w: Watch, pictures: Partial<Record<ShipId, string>>, sats: readonly Sat[] = []): Promise<void> {
  const eye = sats.find((x) => x.id === 'sat-2');
  const fly = w.waiting.some((c) => isPlane(c.ship));
  const dive = w.waiting.some((c) => c.ship === 'sub');
  const room = 3 - [eye, fly, dive].filter(Boolean).length;
  const types = room ? SHIPS.filter((d) => w.waiting.some((c) => c.ship === d.id && c.side === 'hostile')).slice(-room) : [];
  const images = await Promise.all(types.map((d) => new Promise<HTMLImageElement | null>((done) => {
    const src = pictures[d.id];
    if (!src) return done(null);
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = src;
  })));
  s.paper('#d8d0ba', 21, false);
  s.type('RECOGNITION', 60, 84, 42, INK, true);
  s.type(fly ? 'ORANGE UNITS, ALL AIRCRAFT' : 'ORANGE SURFACE UNITS', 60, 128, 28);
  s.stamp('SECRET', s.w - 170, 86, 40, 0.06);
  types.forEach((d, i) => {
    const y = 168 + i * 372;
    const [pw, ph] = [s.w - 120, 214];
    s.c.fillStyle = '#efece0';
    s.c.fillRect(52, y - 8, pw + 16, ph + 16);
    const sky = s.c.createLinearGradient(0, y, 0, y + ph);
    sky.addColorStop(0, '#a5a59d');
    sky.addColorStop(0.62, '#c4c3b9');
    sky.addColorStop(0.64, '#6e6f6b');
    sky.addColorStop(1, '#494b49');
    s.c.fillStyle = sky;
    s.c.fillRect(60, y, pw, ph);
    const image = images[i];
    if (image) {
      s.c.save();
      s.c.beginPath();
      s.c.rect(60, y, pw, ph);
      s.c.clip();
      s.c.filter = 'grayscale(1) contrast(1.25) brightness(0.72) blur(1.1px)';
      const iw = pw * 0.86;
      s.c.drawImage(image, 60 + pw * 0.07, y + ph * 0.8 - iw * 0.3, iw, iw * 0.3);
      s.c.restore();
    }
    let seed = 77 + i;
    for (let n = 0; n < 5000; n++) {
      seed = (seed * 16807) % 2147483647;
      s.c.fillStyle = seed % 2 ? 'rgb(255 255 255 / 0.09)' : 'rgb(0 0 0 / 0.13)';
      s.c.fillRect(60 + (seed % pw), y + ((seed >> 9) % ph), 2, 2);
    }
    // Schwachstellen mit Rotstift: Maschinenraum und Munition
    const f = image && frames[d.id];
    if (f) for (const [zone, word] of [['engine', 'ENG'], ['magazine', 'MAG']] as const) {
      const a = planOf(d.id)[zone];
      if (!a) continue;
      const iw = pw * 0.86;
      const u = (v: number) => 60 + pw * 0.07 + ((v - f.x) / f.w) * iw;
      const v = (m: number) => y + ph * 0.8 - iw * 0.3 + (1 - (m - f.y) / f.h) * iw * 0.3;
      const [mx, my] = [u((a.x0 + a.x1) / 2), v(Math.max(0.4, a.y1 * 0.42))];
      s.hand(ring(Math.max(15, Math.min(34, (u(a.x1) - u(a.x0)) * 0.42)), 3, 4 + i, 1.06), mx, my, RED);
      const ink = script(word, 26, 5 + i);
      s.hand(ink, mx - ink.width / 2, y + 14, RED);
      s.c.strokeStyle = 'rgb(160 42 28 / 0.75)';
      s.c.lineWidth = 2.5;
      s.c.beginPath();
      s.c.moveTo(mx, y + 48);
      s.c.lineTo(mx, my - 24);
      s.c.stroke();
    }
    const at = ATTACK[d.id].at;
    s.type(`${d.name.toUpperCase()}  ${Math.round(feet(d.length))} FT  ${knots(d.speed)} KT`, 60, y + ph + 50, 31, INK, true);
    s.type(`GUNS FROM ${range(at)} YD${POINT_DEFENSE[d.id] ? ' - SHOOTS MISSILES DOWN' : ''}`, 60, y + ph + 92, 26);
  });
  if (fly) drawPlanes(s, 60, 168 + types.length * 372, s.w - 120, 262);
  if (dive) drawSubs(s, 60, 168 + (types.length + (fly ? 1 : 0)) * 372, s.w - 120, 262);
  if (eye) {
    const y = 168 + (types.length + (fly ? 1 : 0) + (dive ? 1 : 0)) * 372;
    drawWeather(s, 60, y, s.w - 120, 262, w.duty.start * 31 + eye.apo);
    s.type(`WEATHER FROM ORBIT  ${passTime(w, eye)}`, 60, y + 312, 31, INK, true);
  }
  s.done();
}

/** Umrisse von oben, halbe Breite: [vorn 0…1 hinten, Abstand von der Achse in Längen] */
const OUTLINE: Record<Exclude<PlaneId, 'fighter'>, { color: string; half: readonly (readonly [number, number])[]; pods?: readonly number[] }> = {
  attack: { color: INK, half: [[0, 0.008], [0.12, 0.04], [0.3, 0.055], [0.4, 0.06], [0.64, 0.36], [0.72, 0.36], [0.68, 0.07], [0.82, 0.06], [0.95, 0.2], [1, 0.2], [0.97, 0.03]] },
  bomber: { color: INK, half: [[0, 0.01], [0.06, 0.04], [0.3, 0.045], [0.62, 0.56], [0.69, 0.56], [0.5, 0.045], [0.84, 0.03], [0.96, 0.2], [1, 0.2], [0.97, 0.015]], pods: [0.2, 0.38] },
  airliner: { color: 'rgb(56 74 66)', half: [[0, 0.01], [0.06, 0.05], [0.33, 0.055], [0.56, 0.48], [0.61, 0.48], [0.55, 0.055], [0.84, 0.04], [0.94, 0.19], [0.98, 0.19], [0.97, 0.02]], pods: [0.18, 0.32] },
  prop: { color: 'rgb(56 74 66)', half: [[0, 0.03], [0.16, 0.06], [0.25, 0.065], [0.26, 0.62], [0.45, 0.62], [0.46, 0.05], [0.84, 0.022], [0.85, 0.22], [0.98, 0.2], [1, 0.012]] }
};
/** Umriss von oben als Zeichnung, Nase nach rechts */
export function planeShape(id: PlaneId): HTMLElement {
  const span = document.createElement('span');
  span.className = 'shape';
  const { half, pods = [] } = OUTLINE[id as keyof typeof OUTLINE] ?? OUTLINE.attack;
  const at = ([along, out]: readonly [number, number], side: number) => `${((1 - along) * 100).toFixed(1)} ${(60 + side * out * 100).toFixed(1)}`;
  const line = [...half.map((q) => at(q, 1)), ...[...half].reverse().map((q) => at(q, -1))].join('L');
  span.innerHTML = `<svg viewBox="-4 0 108 120" aria-hidden="true"><path d="M${line}z"/>${pods.flatMap((q) => [-1, 1].map((s) => `<rect x="${((1 - 0.27 - q * 0.5 - 0.13) * 100).toFixed(1)}" y="${(60 + s * q * 100 - 2.5).toFixed(1)}" width="13" height="5"/>`)).join('')}</svg>`;
  return span;
}
/** U-Boot von der Seite, Bug rechts: Einheit 100 × 26, Wasserlinie bei 15 */
const SUB = 'M1 17L6 12.500L18 10L52 9.200L53.500 3.400L57 2.600L58 -1.500L58.700 -1.500L59.200 2.400L66 2.800L68.500 9.200L88 9.800Q97 11 99 14.500Q97 18.500 88 19.800L20 20.600Q8 20 1 17ZM3 8L8.500 8L10 12L4 13.500ZM2.500 19L9 19.500L8 24.500L4 24Z';
export function subShape(): HTMLElement {
  const span = document.createElement('span');
  span.className = 'shape';
  span.innerHTML = `<svg viewBox="-3 -6 106 36" aria-hidden="true"><path d="${SUB}"/></svg>`;
  return span;
}
/** Tafel unter Wasser: Umriss und die zwei Brummtöne */
function drawSubs(s: Sheet, x: number, y: number, w: number, h: number): void {
  const { c } = s;
  c.fillStyle = '#efece0';
  c.fillRect(x - 8, y - 8, w + 16, h + 16);
  c.save();
  c.translate(x + w * 0.09, y + h * 0.2);
  c.scale((w * 0.82) / 100, (w * 0.82) / 100);
  c.fillStyle = INK;
  c.fill(new Path2D(SUB));
  c.restore();
  s.type('SUBMARINE', x, y + h + 50, 31, INK, true);
  s.type('HUMS AT 50 HZ. OUR BOATS AT 60.', x, y + h + 92, 26);
}
/** Erkennungstafel: schwarze Umrisse der Flugzeuge mit Tempo und Höhe, die zivilen heller */
function drawPlanes(s: Sheet, x: number, y: number, w: number, h: number): void {
  const { c } = s;
  c.fillStyle = '#efece0';
  c.fillRect(x - 8, y - 8, w + 16, h + 16);
  const list = Object.keys(OUTLINE) as (keyof typeof OUTLINE)[];
  const wide = w / list.length;
  list.forEach((id, i) => {
    const { color, half, pods } = OUTLINE[id];
    const d = PLANES[id];
    const size = Math.min(200, 118 + d.length * 1.7);
    c.save();
    c.translate(x + wide * (i + 0.5), y + h / 2 - size / 2);
    c.fillStyle = color;
    c.beginPath();
    for (const side of [1, -1]) {
      const points = side > 0 ? half : [...half].reverse();
      for (const [along, out] of points) c.lineTo(side * out * size, along * size);
    }
    c.closePath();
    c.fill();
    for (const p of pods ?? []) for (const side of [-1, 1]) c.fillRect(side * p * size - 5, (0.27 + p * 0.5) * size, 10, size * 0.13);
    c.restore();
    if (i) {
      c.fillStyle = 'rgb(20 18 17 / 0.4)';
      c.fillRect(x + wide * i, y + 14, 2, h - 28);
    }
    s.type(d.name.toUpperCase(), x + wide * i + 4, y + h + 44, 25, INK, true);
    s.type(`${d.kts} KT`, x + wide * i + 4, y + h + 76, 25);
  });
}

/** Fernsehbild eines Wettersatelliten: Wolkenwirbel in Zeilen, Messkreuze */
function drawWeather(s: Sheet, x: number, y: number, w: number, h: number, seed: number): void {
  const { c } = s;
  c.fillStyle = '#efece0';
  c.fillRect(x - 8, y - 8, w + 16, h + 16);
  const [cols, rows] = [226, 66];
  const small = document.createElement('canvas');
  small.width = cols;
  small.height = rows;
  const g = small.getContext('2d')!;
  const px = g.createImageData(cols, rows);
  const lattice = (i: number, j: number) => { const n = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5; return n - Math.floor(n); };
  const noise = (u: number, v: number) => {
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
    return (lattice(i, j) * (1 - a) + lattice(i + 1, j) * a) * (1 - b) + (lattice(i, j + 1) * (1 - a) + lattice(i + 1, j + 1) * a) * b;
  };
  const eye = [cols * (0.42 + 0.24 * lattice(3, 4)), rows * 0.5] as const;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [dx, dy] = [(i - eye[0]) / 34, (j - eye[1]) / 27];
    const r = Math.hypot(dx, dy);
    const swirl = Math.atan2(dy, dx) + Math.log(r + 0.16) * 2.5;
    const arms = Math.max(0, Math.cos(swirl * 2) * 0.5 + 0.5) * Math.exp(-r * 0.75) * 1.25;
    const rag = noise(i / 13, j / 9) * 0.6 + noise(i / 5 + 9, j / 4) * 0.4;
    const cloud = Math.min(1, Math.max(0, (arms + rag * 0.95 - 0.52) * 2.1)) * (r < 0.16 ? 0.25 : 1);
    const edge = 1 - 0.35 * ((i / cols - 0.5) ** 2 + (j / rows - 0.5) ** 2) * 4;
    const tone = (46 + 176 * cloud) * edge * (j % 2 ? 0.93 : 1) + 16 * (lattice(i + 50, j) - 0.5);
    px.data.set([tone, tone, tone * 0.97, 255], (j * cols + i) * 4);
  }
  g.putImageData(px, 0, 0);
  c.drawImage(small, x, y, w, h);
  c.strokeStyle = 'rgb(16 16 16 / 0.85)';
  c.lineWidth = 3;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const [u, v] = [x + (w * (i + 0.5)) / 5, y + (h * (j + 0.5)) / 3];
    c.beginPath();
    c.moveTo(u - 9, v);
    c.lineTo(u + 9, v);
    c.moveTo(u, v - 9);
    c.lineTo(u, v + 9);
    c.stroke();
  }
}

/** Seekarte mit Fahrstrasse, Sperrzone, Hafen und Reichweite */
export function drawChart(s: Sheet, w: Watch, range_: number, sats: readonly Sat[] = []): void {
  const { c } = s;
  s.paper('#cfccb8', 33, false);
  const k = s.w / (REACH * 2.15);
  const [ox, oy] = [s.w / 2, s.h * 0.8];
  const at = (p: { x: number; z: number }) => [ox + p.x * k, oy + p.z * k] as const;
  // Tiefenlinien und Land
  c.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = `rgb(84 104 112 / ${0.42 - i * 0.06})`;
    c.beginPath();
    for (let x = 0; x <= s.w; x += 16) {
      const y = oy + 26 - i * i * 24 - i * 30 + Math.sin(x * 0.008 + i) * (10 + i * 9) + Math.sin(x * 0.021 + i * 2) * 8;
      if (x) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
  }
  c.beginPath();
  c.moveTo(0, s.h);
  for (let x = 0; x <= s.w; x += 12) c.lineTo(x, oy + 62 + Math.sin(x * 0.011) * 12 + Math.sin(x * 0.037) * 6);
  c.lineTo(s.w, s.h);
  c.closePath();
  c.fillStyle = 'rgb(168 150 104 / 0.75)';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.stroke();
  // Gitter
  c.strokeStyle = 'rgb(50 50 46 / 0.22)';
  c.lineWidth = 1.5;
  for (let x = s.w / 10; x < s.w; x += s.w / 5) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, s.h); c.stroke(); }
  for (let y = s.h / 8; y < s.h; y += s.w / 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(s.w, y); c.stroke(); }
  c.fillStyle = 'rgb(50 60 64 / 0.6)';
  c.font = `400 22px ${TYPE}`;
  for (let i = 0; i < 46; i++) c.fillText(String(6 + ((i * 37) % 48)), (i * 211) % s.w, 30 + ((i * 127) % (oy - 60)));
  // Fahrstrasse
  const lane = w.lane.map(at);
  c.setLineDash([26, 16]);
  c.strokeStyle = 'rgb(112 62 92 / 0.9)';
  c.lineWidth = 4;
  for (const off of [-300 * k, 300 * k]) {
    c.beginPath();
    lane.forEach(([x, y], i) => (i ? c.lineTo(x, y + off) : c.moveTo(x, y + off)));
    c.stroke();
  }
  c.setLineDash([]);
  const [lx, ly] = lane[1]!;
  s.type('SHIPPING LANE', lx - 110, ly - 320 * k - 22, 28);
  const [hx, hy] = at(w.harbour);
  s.type('PORT STERLING', Math.min(s.w - 260, Math.max(20, hx - 110)), hy + 92, 28, INK, true);
  // Weg des Konvois mit Pfeil, vom Kommandanten eingezeichnet
  if (w.route) {
    const way = w.route.map(at);
    way.slice(1).forEach(([x, y], i) => {
      const [fx, fy] = way[i]!;
      s.hand(stroke(x - fx, y - fy, 31 + i, 3), fx, fy, BLUE);
    });
    const [tx, ty] = way.at(-1)!;
    const [sx, sy] = way.at(-2)!;
    const a = Math.atan2(ty - sy, tx - sx);
    for (const side of [-0.42, 0.42]) s.hand(stroke(-Math.cos(a + side) * 34, -Math.sin(a + side) * 34, 40, 2), tx, ty, BLUE);
    const [px, py] = way[0]!;
    s.hand(script('CONVOY', 34, 21), px + 34, py + 70, BLUE);
  }
  // Überflüge der Satelliten: Bleistiftstrich quer über die Karte
  skies(w, sats).pass.forEach((x, i) => {
    const [ax, ay, bx, by] = [s.w * (0.1 + 0.16 * i), s.h * 0.72, s.w * (0.62 + 0.13 * i), s.h * 0.06];
    const turn = Math.atan2(by - ay, bx - ax);
    const long = Math.hypot(bx - ax, by - ay);
    c.save();
    c.translate(ax, ay);
    c.rotate(turn);
    s.hand(stroke(long, 0, 5 + i, 4), 0, 0, BLUE);
    for (let t = 1; t < 6; t++) s.hand(stroke(0.1, 20, t, 2), (long * t) / 6, -10, BLUE);
    s.hand(script(`${SERVICE[x.id].code} ${passTime(w, x)}`, 28, 12 + i), long * 0.6, -46, BLUE);
    c.restore();
  });
  // eigene Lage
  s.hand(ring(ZONE * k, 3, 5, 1.02), ox, oy, RED);
  s.type('RESTRICTED', ox - 88, oy - ZONE * k + 40, 26, 'rgb(150 40 28)');
  c.setLineDash([18, 12]);
  // Reichweite vom gewählten Startort aus; das Flugzeug trägt die Rakete überallhin
  const { at: base, reach } = padView(w, range_);
  const [bx, by] = at(base);
  if (w.pad !== 'hangar') {
    s.hand(ring(Math.min(reach, REACH) * k, 6, 4, 1.01), bx, by, BLUE);
    c.setLineDash([]);
    s.hand(script(`${range(reach)} YD`, 30, 5), bx + reach * k * 0.72 + 10, by - reach * k * 0.72 - 20, BLUE);
  }
  c.setLineDash([]);
  if (w.pad !== 'ship') {
    const [px, py] = at({ hangar: w.hangar.base, coast: w.coast.at, sub: w.boat.at }[w.pad]);
    s.hand(ring(17, 3, 4, 1.02), px, py, BLUE);
    s.hand(script({ hangar: 'OUR JETS', coast: 'OUR BATTERY', sub: 'OUR BOAT' }[w.pad], 30, 8), px + 28, py - 14, BLUE);
  }
  c.setLineDash([6, 12]);
  s.hand(ring(w.duty.range * k, 9, 3, 1.01), ox, oy, GREEN);
  c.setLineDash([]);
  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(ox, oy - 26);
  c.quadraticCurveTo(ox + 12, oy, ox + 8, oy + 24);
  c.lineTo(ox - 8, oy + 24);
  c.quadraticCurveTo(ox - 12, oy, ox, oy - 26);
  c.fill();
  s.type(OWN_SHIP, ox - 100, oy + 56, 24, INK, true);
  // Windrose
  c.save();
  c.translate(s.w - 150, 170);
  c.strokeStyle = 'rgb(112 62 92 / 0.8)';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, 92, 0, 7);
  c.stroke();
  for (let i = 0; i < 36; i++) {
    c.rotate(Math.PI / 18);
    c.beginPath();
    c.moveTo(0, -92);
    c.lineTo(0, i % 9 === 8 ? -20 : -78);
    c.stroke();
  }
  c.restore();
  s.type('N', s.w - 160, 60, 32, INK, true);
  s.done();
}

export interface Typed { t: string; who: string; text: string; red: boolean }
const LINE = 40;
/** Zeichen je Zeile auf dem Fernschreiber */
const WIDE = 46;
/** Fernschreiber: schreibt Zeile für Zeile, das Papier rückt hoch */
export class Teletype {
  readonly sheet = new Sheet(1024, 1280);
  private lines: { text: string; red: boolean }[] = [];
  private queue: { text: string; red: boolean }[] = [];
  private at = 0;
  private wait = 0;
  clear(head: string[]): void {
    this.lines = head.map((text) => ({ text, red: false }));
    this.queue = [];
    this.at = 0;
    this.draw();
  }
  add(e: Typed): void {
    const text = `${e.t} ${e.who ? `${e.who}: ` : ''}${e.text}`.toUpperCase();
    let line = '';
    for (const word of text.split(' ')) {
      if (line && line.length + word.length + 1 > WIDE) {
        this.queue.push({ text: line, red: e.red });
        line = '    ';
      }
      line += (line.trim() ? ' ' : '') + word;
    }
    this.queue.push({ text: line, red: e.red });
  }
  private draw(partial = ''): void {
    const { sheet: s } = this;
    const { c } = s;
    s.paper('#d9d3bd', 5, false);
    c.fillStyle = 'rgb(40 30 18 / 0.35)';
    for (let y = 20; y < s.h; y += 44) for (const x of [22, s.w - 22]) { c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); }
    const all = partial ? [...this.lines, { text: partial, red: this.queue[0]?.red ?? false }] : this.lines;
    const room = Math.floor((s.h - 90) / LINE);
    all.slice(-room).forEach((l, i, shown) => s.type(l.text, 62, s.h - 44 - (shown.length - 1 - i) * LINE, 33, l.red ? 'rgb(150 34 22)' : INK, l.red));
    s.done();
  }
  /** 'line' = eine Zeile fängt an, 'bell' = alles getippt */
  update(dt: number): 'line' | 'bell' | null {
    const now = this.queue[0];
    if (!now) return null;
    const began = this.at === 0;
    this.at += dt * (62 + 60 * this.queue.length);
    this.wait -= dt;
    if (this.at >= now.text.length) {
      this.lines.push(now);
      if (this.lines.length > 90) this.lines.splice(0, 40);
      this.queue.shift();
      this.at = 0;
      this.draw();
      this.wait = 0.05;
      return this.queue.length ? (began ? 'line' : null) : 'bell';
    }
    if (this.wait <= 0) {
      this.wait = 0.05;
      this.draw(now.text.slice(0, Math.ceil(this.at)));
    }
    return began ? 'line' : null;
  }
  settle(): void {
    this.lines.push(...this.queue);
    this.queue = [];
    this.at = 0;
    this.draw();
  }
  get text(): string {
    return this.lines.map((l) => l.text).join('\n');
  }
}
export const headline = (w: Watch, level: number): string[] => [
  `${OWN_SHIP} - CIC LOG`, `WATCH ${String(level + 1).padStart(2, '0')} "${w.duty.name.toUpperCase()}" OF ${DUTIES.length}`, `REPLY TODAY: ${w.reply}`, '', `${clock(w, 0)} ON WATCH.`
];
export { skunk };
