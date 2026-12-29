/**
 * Horchraum: links brennt der Peilschreiber alle Geräusche auf Papier, rechts steht das Klangbild des gewählten Kontakts
 * und darunter die gedruckte Karte zum Vergleichen. Gezeichnet wird nur, was core/sonar.ts hört.
 */
import type { CanvasTexture } from 'three';
import { exposed, spectrum, TOP_HZ, traces, voice, VOICES, type Voice } from '../core/sonar.ts';
import { domain, live, type Contact, type Watch } from '../core/watch.ts';
import { bearing, letter } from '../core/units.ts';
import { level } from '../core/sonar.ts';
import { LABEL } from './glass.ts';
import { Sheet } from './papers.ts';

/** Bildmass der ganzen Front */
export const FRONT = { w: 1536, h: 1044 } as const;
export interface Patch { x: number; y: number; w: number; h: number }
/** Papierband mit Marken darüber, und das Feld mit dem Klangbild */
export const FALL: Patch = { x: 60, y: 62, w: 690, h: 930 };
export const GRAM: Patch = { x: 800, y: 62, w: 684, h: 372 };
/** so viel des Bandes oben gehört den Marken */
const HEAD = 122;
/** Klangbild im Feld GRAM */
const VIEW: Patch = { x: 170, y: 0, w: 514, h: 330 };
/** so weit links und rechts vom Bug reicht der Schreiber, in Grad */
const SPAN = 90;
const COLS = 345;
const ROWS = 404;
/** s je Zeile */
const STEP = 0.2;
const BANDS = 257;
const LINES = 165;
const TICK = 0.09;
const CARD: readonly (readonly [Voice['kind'], string])[] = [
  ['merchant', 'MERCHANT'], ['small', 'SMALL CRAFT'], ['warship', 'WARSHIP'], ['battery', 'SUB, BATTERY'], ['snorkel', 'SUB, SNORKEL'], ['own', 'SUB, OURS'], ['whale', 'WHALE']
];
const PAPER = [205, 192, 158] as const;
const BURN = [34, 24, 16] as const;

/** Endlosband: neue Zeilen kommen oben dazu, alles andere rutscht nach unten */
class Tape {
  readonly canvas = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private row: ImageData;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.c = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.row = this.c.createImageData(w, 1);
    this.clear();
  }
  clear(): void {
    this.c.fillStyle = `rgb(${PAPER.join(' ')})`;
    this.c.fillRect(0, 0, this.w, this.h);
  }
  /** value 0…1 = so dunkel gebrannt */
  push(value: (i: number) => number, y = 0, scroll = true): void {
    if (scroll) this.c.drawImage(this.canvas, 0, 1);
    const { data } = this.row;
    for (let i = 0; i < this.w; i++) {
      const v = Math.max(0, Math.min(1, value(i)));
      for (let k = 0; k < 3; k++) data[i * 4 + k] = PAPER[k]! + (BURN[k]! - PAPER[k]!) * v;
      data[i * 4 + 3] = 255;
    }
    this.c.putImageData(this.row, 0, y);
  }
}
let dust = 77;
/** eigenes Rauschen: schnell, und der Zufall des Spiels bleibt unberührt */
const rnd = (): number => (dust = (dust * 16807) % 2147483647) / 2147483647;
const grain = () => 0.05 + 0.2 * rnd() ** 2;

export class Listening {
  readonly front = new Sheet(FRONT.w, FRONT.h);
  readonly fall = new Sheet(FALL.w, FALL.h);
  readonly gram = new Sheet(GRAM.w, GRAM.h);
  private band = new Tape(COLS, ROWS);
  private tones = new Tape(BANDS, LINES);
  private line = new Float32Array(BANDS);
  private time = 0;
  private heardAt = 0;
  private drawn = -9;
  private seen: Watch | null = null;
  private chosen: number | null = null;

  constructor() {
    this.print();
    this.reset();
  }
  private reset(): void {
    for (let i = 0; i < ROWS; i++) this.band.push(grain, i, false);
    for (let i = 0; i < LINES; i++) this.tones.push(grain, i, false);
    this.time = this.heardAt = 0;
    this.drawn = -9;
  }
  /** Grundplatte und Vergleichskarte, einmal */
  private print(): void {
    const { front: s } = this;
    const { c } = s;
    c.fillStyle = '#49524f';
    c.fillRect(0, 0, s.w, s.h);
    let seed = 9;
    for (let i = 0; i < 30000; i++) {
      seed = (seed * 16807) % 2147483647;
      c.fillStyle = seed % 2 ? 'rgb(255 255 255 / 0.025)' : 'rgb(0 0 0 / 0.045)';
      c.fillRect(seed % s.w, (seed >> 11) % s.h, 2, 2);
    }
    const slot = (p: Patch) => {
      c.fillStyle = '#121615';
      c.fillRect(p.x - 12, p.y - 12, p.w + 24, p.h + 24);
    };
    slot(FALL);
    slot(GRAM);
    c.textBaseline = 'middle';
    c.fillStyle = 'rgb(222 230 222 / 0.9)';
    c.font = `400 32px ${LABEL}`;
    c.fillText('BEARING RECORDER', FALL.x - 4, 27);
    c.fillText('SOUND ANALYZER', GRAM.x - 4, 27);
    // Karte: gleiche Tonleiter wie das Klangbild, darum stehen die Linien genau untereinander
    const card: Patch = { x: GRAM.x - 12, y: 462, w: GRAM.w + 24, h: 542 };
    c.fillStyle = '#d8d2b8';
    c.fillRect(card.x, card.y, card.w, card.h);
    const left = GRAM.x + VIEW.x;
    const hz = (f: number) => left + (f / TOP_HZ) * VIEW.w;
    c.fillStyle = 'rgb(20 18 17)';
    c.textAlign = 'center';
    for (const f of [0, 20, 40, 60, 80, 100, 120]) {
      c.font = `400 26px ${LABEL}`;
      if (f && f < 120) c.fillText(String(f), hz(f), card.y + 24);
    }
    c.textAlign = 'left';
    c.fillText('HZ', card.x + 16, card.y + 24);
    const tall = 58;
    const strip = new Tape(BANDS, 29);
    CARD.forEach(([kind, name], i) => {
      const y = card.y + 46 + i * 70;
      for (let r = 0; r < 29; r++) {
        spectrum(VOICES[kind], (28 - r) * TICK, this.line);
        strip.push((k) => 0.04 + 0.05 * rnd() + this.line[k]! * 0.92, r, false);
      }
      c.drawImage(strip.canvas, left, y, VIEW.w, tall);
      c.strokeStyle = 'rgb(20 18 17 / 0.7)';
      c.lineWidth = 2;
      c.strokeRect(left, y, VIEW.w, tall);
      c.fillStyle = 'rgb(20 18 17)';
      c.font = `400 30px ${LABEL}`;
      const words = name.split(', ');
      words.forEach((w, k) => c.fillText(w, card.x + 16, y + tall / 2 + (k - (words.length - 1) / 2) * 30 + 2, VIEW.x - 12));
    });
    s.done();
  }

  /** near = Kamera steht davor: jede Zeile zeigen; sonst nur ab und zu */
  update(s: Watch | null, chosen: number | null, near: boolean): void {
    if (s !== this.seen) {
      this.seen = s;
      this.reset();
      if (s) this.time = this.heardAt = s.time;
    }
    const c = s && chosen !== null ? s.contacts.find((e) => e.id === chosen && !e.fate) : undefined;
    if (chosen !== this.chosen) {
      // neuer Kontakt: Das Klangbild baut sich neu auf
      this.chosen = chosen;
      this.heardAt = Math.max(this.heardAt, s?.time ?? 0);
      for (let i = 0; i < LINES; i++) this.tones.push(grain, i, false);
      this.drawn = -9;
    }
    let fresh = this.drawn < 0;
    if (s) {
      if (s.time - this.time > ROWS * STEP) this.time = s.time - ROWS * STEP;
      if (s.time - this.time >= STEP) {
        const list = traces(s).filter((t) => Math.abs(t.at) < SPAN);
        const base = (s.duty.rough ? 0.07 : 0) + (s.noise > s.time ? 0.3 : 0);
        while (s.time - this.time >= STEP) {
          this.time += STEP;
          this.band.push((i) => {
            const at = (i / (COLS - 1)) * 2 * SPAN - SPAN;
            let v = base + grain();
            for (const t of list) {
              const off = (at - t.at) / t.wide;
              if (Math.abs(off) < 3) v += t.strength * Math.exp(-off * off) * (0.62 + 0.6 * rnd());
            }
            return v;
          });
          fresh = true;
        }
      }
      if (s.time - this.heardAt > LINES * TICK) this.heardAt = s.time - LINES * TICK;
      if (s.time - this.heardAt >= TICK) {
        const loud = c ? level(s, c) : 0;
        const v = c ? voice(s, c) : null;
        while (s.time - this.heardAt >= TICK) {
          this.heardAt += TICK;
          if (v) spectrum(v, this.heardAt, this.line);
          const k = loud ? 0.45 + 0.6 * loud : 0;
          this.tones.push((i) => grain() + (k ? this.line[i]! * k * (0.7 + 0.5 * rnd()) : 0));
          fresh = true;
        }
      }
    }
    const now = s?.time ?? 0;
    if (!fresh || (!near && now - this.drawn < 1 && this.drawn >= 0)) return;
    this.drawn = now;
    this.show(s, c);
  }
  private show(s: Watch | null, c: Contact | undefined): void {
    const { c: f } = this.fall;
    const w = FALL.w;
    f.fillStyle = '#1a201f';
    f.fillRect(0, 0, w, HEAD);
    f.drawImage(this.band.canvas, 0, HEAD, w, FALL.h - HEAD);
    const x = (deg: number) => ((deg + SPAN) / (2 * SPAN)) * w;
    f.textBaseline = 'middle';
    f.textAlign = 'center';
    // Gradleiste direkt über dem Papier
    f.fillStyle = 'rgb(222 230 222 / 0.8)';
    f.font = `400 27px ${LABEL}`;
    for (let d = -90; d <= 90; d += 10) {
      f.fillRect(x(d) - 1, HEAD - (d % 30 ? 7 : 13), 2.5, d % 30 ? 7 : 13);
      if (d % 30 === 0 && Math.abs(d) < 90) f.fillText(String((d + 360) % 360).padStart(3, '0'), x(d), HEAD - 27);
    }
    if (s) {
      const heard = live(s).filter((e) => Math.abs(this.side(e)) < SPAN);
      const row = (list: Contact[], y: number, deep: boolean) => {
        let last = -99;
        for (const e of list.sort((a, b) => this.side(a) - this.side(b))) {
          const at = x(this.side(e));
          const px = Math.max(at, last + 30);
          last = px;
          const on = e.id === c?.id;
          f.fillStyle = e.tag === 'hostile' ? '#f08a6a' : on ? '#fff0c4' : deep ? '#e4b659' : 'rgb(222 230 222 / 0.85)';
          f.font = `400 ${on ? 44 : 36}px ${LABEL}`;
          f.fillText(letter(e.id), px, y);
          if (on) {
            // Faden vom Buchstaben auf das Papier
            f.globalAlpha = 0.55;
            f.fillRect(at - 1.5, HEAD, 3, 26);
            f.globalAlpha = 1;
          }
        }
      };
      f.textAlign = 'left';
      f.fillStyle = 'rgb(222 230 222 / 0.5)';
      f.font = `400 23px ${LABEL}`;
      f.fillText('RADAR', 8, 24);
      f.fillText('SONAR', 8, 62);
      f.textAlign = 'center';
      const under = (e: Contact) => domain(e) === 'deep' && !exposed(s, e);
      row(heard.filter((e) => e.mark && domain(e) !== 'air' && !under(e)), 24, false);
      row(heard.filter((e) => under(e) && e.heard), 62, true);
    }
    f.textAlign = 'left';
    this.fall.done();

    const { c: g } = this.gram;
    g.fillStyle = '#1a201f';
    g.fillRect(0, 0, GRAM.w, GRAM.h);
    g.drawImage(this.tones.canvas, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    g.textBaseline = 'middle';
    const say = (t: string, y: number, size: number, color = 'rgb(222 230 222 / 0.92)') => {
      g.font = `400 ${size}px ${LABEL}`;
      g.fillStyle = color;
      g.fillText(t, 10, y, VIEW.x - 20);
    };
    if (s && c) {
      const loud = level(s, c);
      say(letter(c.id), 48, 92, c.tag === 'hostile' ? '#f08a6a' : '#fff0c4');
      say(bearing(c.x, c.z), 124, 44);
      say(loud ? 'SIGNAL' : 'NO SOUND', 178, 28, 'rgb(222 230 222 / 0.6)');
      for (let i = 0; i < 6; i++) {
        g.fillStyle = loud * 6 > i ? '#e4b659' : '#343b39';
        g.fillRect(10 + i * 23, 198, 17, 30);
      }
    } else say('NO CONTACT', 48, 28, 'rgb(222 230 222 / 0.6)');
    // Tonleiter unter dem Klangbild; 50 und 60 sind die Töne, auf die es ankommt
    g.textAlign = 'center';
    for (const hz of [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]) {
      const px = VIEW.x + (hz / TOP_HZ) * VIEW.w;
      const key = hz === 50 || hz === 60;
      g.fillStyle = key ? '#e4b659' : 'rgb(222 230 222 / 0.7)';
      g.fillRect(px - 1.5, VIEW.h, 3, hz % 20 && !key ? 7 : 12);
      g.font = `400 ${key ? 32 : 25}px ${LABEL}`;
      if (key || (hz % 20 === 0 && hz && hz < 120)) g.fillText(String(hz), px, VIEW.h + 28);
    }
    g.textAlign = 'left';
    this.gram.done();
  }
  private side(c: Contact): number {
    return (Math.atan2(c.x, -c.z) * 180) / Math.PI;
  }
  get textures(): readonly CanvasTexture[] {
    return [this.front.texture, this.fall.texture, this.gram.texture];
  }
  /** Kontakt an einem Punkt der Front (0…1, v von oben); null = nichts */
  pick(s: Watch, u: number, v: number): number | null {
    const [px, py] = [u * FRONT.w - FALL.x, v * FRONT.h - FALL.y];
    if (px < -12 || px > FALL.w + 12 || py < -12 || py > FALL.h + 12) return null;
    const at = (px / FALL.w) * 2 * SPAN - SPAN;
    const near = live(s).filter((c) => (domain(c) === 'deep' ? !!c.heard : !!c.mark && level(s, c) > 0)).map((c) => ({ id: c.id, d: Math.abs(this.side(c) - at) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d < 6 ? near.id : null;
  }
  /** Ort des Kontakts oben auf dem Papier, 0…1 */
  spot(c: Contact): { u: number; v: number } {
    return { u: (FALL.x + ((this.side(c) + SPAN) / (2 * SPAN)) * FALL.w) / FRONT.w, v: (FALL.y + HEAD + 12) / FRONT.h };
  }
}
