/** Plexiglas mit Fettstift: Lagekarte und Statustafel. Ein Mann dahinter schreibt alles Strich für Strich. */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { PENS, ring, script, stroke, trace, wax, type Ink } from '../ui/pencil.ts';
import { clock, cpa, domain, EMITTER_NAMES, away, headingOf, inAir, live, menace, REACH, speedOf, ZONE, type Contact, type Watch } from '../core/watch.ts';
import { angels } from '../core/planes.ts';
import { bearing, letter, range } from '../core/units.ts';

export const LABEL = "'DIN Condensed', 'DIN Alternate', 'Bahnschrift', 'Arial Narrow', sans-serif";
type Pen = keyof typeof PENS;
interface Job { key: string; ink: Ink; x: number; y: number; pen: Pen; done: number }

/** eine beschreibbare Scheibe mit gedrucktem Raster darunter */
class Pane {
  readonly canvas = document.createElement('canvas');
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
  jobs: Job[] = [];
  private wait = 0;
  dirty = true;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
  }
  add(key: string, ink: Ink, x: number, y: number, pen: Pen): void {
    this.jobs.push({ key, ink, x, y, pen, done: 0 });
  }
  drop(key: string): void {
    this.jobs = this.jobs.filter((j) => j.key !== key);
  }
  private paint(j: Job, to: number): void {
    this.ctx.strokeStyle = wax(this.ctx, PENS[j.pen]);
    trace(this.ctx, j.ink, j.x, j.y, j.done, to);
    j.done = to;
    this.dirty = true;
  }
  wipe(x: number, y: number, w: number, h: number): void {
    this.ctx.clearRect(x, y, w, h);
    const g = this.ctx.createLinearGradient(x, 0, x + w, 0);
    for (const [at, a] of [[0, 0], [0.2, 0.045], [0.7, 0.03], [1, 0]] as const) g.addColorStop(at, `rgb(232 236 230 / ${a})`);
    this.ctx.fillStyle = g;
    this.ctx.fillRect(x, y + h * 0.2, w, h * 0.6);
    this.dirty = true;
  }
  /** Ort des Stifts auf der Scheibe, 0…1 */
  pen: { x: number; y: number } | null = null;
  /** schreibt weiter; true, wenn gerade ein Wort anfängt */
  update(dt: number, speed: number): boolean {
    let began = false;
    let left = dt * speed * (1 + 0.35 * this.jobs.length);
    while (this.jobs.length && left > 0) {
      const j = this.jobs[0]!;
      if (!j.done) began = true;
      const to = Math.min(j.ink.length, j.done + left);
      left -= to - j.done;
      this.paint(j, to);
      this.pen = { x: (j.x + (to / Math.max(1, j.ink.length)) * j.ink.width) / this.w, y: j.y / this.h };
      if (to < j.ink.length) break;
      this.jobs.shift();
    }
    if (!this.jobs.length) this.pen = null;
    // das Hochladen ist teuer, 20 Mal in der Sekunde reicht
    this.wait -= dt;
    if (this.dirty && this.wait <= 0) this.flush();
    return began;
  }
  flush(): void {
    this.texture.needsUpdate = true;
    this.dirty = false;
    this.wait = 0.05;
  }
  settle(): void {
    for (const j of this.jobs) this.paint(j, j.ink.length);
    this.jobs = [];
    this.pen = null;
    this.flush();
  }
}
const print = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// ————— Lagekarte —————
const P = 1536;
const PLOT_R = 700;
/** alle so viele Sekunden kommt ein Kreuz dazu */
const STEP = 5;
export class Plot {
  readonly pane = new Pane(P, P);
  readonly grid = print(P, P, (c) => {
    c.translate(P / 2, P / 2);
    c.strokeStyle = 'rgb(206 232 222 / 0.5)';
    c.fillStyle = 'rgb(206 232 222 / 0.75)';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 1; i <= 6; i++) {
      c.lineWidth = i === 6 ? 4 : 1.6;
      c.beginPath();
      c.arc(0, 0, (PLOT_R * i) / 6, 0, 7);
      c.stroke();
    }
    for (let d = 0; d < 360; d += 5) {
      const a = (d * Math.PI) / 180;
      const from = d % 30 === 0 ? PLOT_R / 6 : d % 10 === 0 ? PLOT_R - 22 : PLOT_R - 12;
      c.lineWidth = d % 30 === 0 ? 1.4 : 2;
      c.beginPath();
      c.moveTo(Math.sin(a) * from, -Math.cos(a) * from);
      c.lineTo(Math.sin(a) * PLOT_R, -Math.cos(a) * PLOT_R);
      c.stroke();
      if (d % 30 === 0) {
        c.font = `400 40px ${LABEL}`;
        c.fillText(String(d).padStart(3, '0'), Math.sin(a) * (PLOT_R + 34), -Math.cos(a) * (PLOT_R + 34));
      }
    }
  });
  private last = new Map<number, { x: number; y: number; at: number; marks: number }>();
  private ended = new Set<number>();
  private at(m: { x: number; z: number }) {
    return { x: P / 2 + (m.x / REACH) * PLOT_R, y: P / 2 + (m.z / REACH) * PLOT_R };
  }
  clear(watch: Watch): void {
    this.pane.ctx.clearRect(0, 0, P, P);
    this.pane.jobs = [];
    this.last.clear();
    this.ended.clear();
    const { pane } = this;
    pane.add('zone', ring((ZONE / REACH) * PLOT_R, 5, 4, 1.02), P / 2, P / 2, 'white');
    const lane = watch.lane.map((p) => this.at(p));
    lane.slice(1).forEach((p, i) => {
      const a = lane[i]!;
      pane.add('lane', stroke(p.x - a.x, p.y - a.y, i + 2, 3), a.x, a.y, 'white');
    });
    const mid = lane[1]!;
    pane.add('lane', script('Lane', 30, 3), mid.x - 40, mid.y - 52, 'white');
    // Weg des Konvois gestrichelt daneben
    const route = watch.route?.map((p) => this.at(p)) ?? [];
    route.slice(1).forEach((p, i) => {
      const a = route[i]!;
      for (let k = 0; k < 7; k++) pane.add('lane', stroke(((p.x - a.x) * 0.6) / 7, ((p.y - a.y) * 0.6) / 7, i * 7 + k, 3.5), a.x + ((p.x - a.x) * k) / 7, a.y + ((p.y - a.y) * k) / 7, 'yellow');
    });
    if (route[1]) pane.add('lane', script('Convoy', 28, 5), route[1].x - 60, route[1].y + 18, 'yellow');
    pane.settle();
  }
  sync(watch: Watch): void {
    for (const c of watch.contacts) {
      if (!c.mark) continue;
      const p = this.at(c.mark);
      const before = this.last.get(c.id);
      const pen: Pen = c.tag === 'hostile' ? 'red' : 'yellow';
      const r = Math.hypot(p.x - P / 2, p.y - P / 2);
      if (r > PLOT_R + 8) continue;
      if (c.fate) {
        if (this.ended.has(c.id) || !before) continue;
        this.ended.add(c.id);
        if (c.fate === 'sunk') {
          this.pane.add('end', stroke(44, 44, c.id, 7), before.x - 22, before.y - 22, 'red');
          this.pane.add('end', stroke(-44, 44, c.id, 7), before.x + 22, before.y - 22, 'red');
        }
        continue;
      }
      if (!before) {
        this.last.set(c.id, { ...p, at: watch.time, marks: 0 });
        // Schiffe bekommen einen Kreis, Flugzeuge einen Winkel
        this.pane.add('x', inAir(c) ? { lines: [[-12, 7, 0, -10, 12, 7]], length: 44, width: 24, thick: 4 } : domain(c) === 'deep' ? { lines: [[-12, -7, 0, 10, 12, -7]], length: 44, width: 24, thick: 4 } : ring(9, c.id, 4), p.x, p.y, pen);
        this.pane.add('x', script(letter(c.id), 40, c.id), p.x + 16, p.y - 46, pen);
        continue;
      }
      if (watch.time - before.at < STEP || Math.hypot(p.x - before.x, p.y - before.y) < 12) continue;
      this.pane.add('line', stroke(p.x - before.x, p.y - before.y, c.id, 4), before.x, before.y, pen);
      this.pane.add('line', ring(5, c.id, 4, 1), p.x, p.y, pen);
      const marks = before.marks + 1;
      if (marks % 4 === 0) this.pane.add('time', script(clock(watch, watch.time).slice(2), 22, c.id), p.x + 14, p.y + 6, 'white');
      this.last.set(c.id, { ...p, at: watch.time, marks });
    }
  }
}

// ————— Statustafel —————
const W = 2048;
const H = 1400;
const HEAD = 76;
const PAD = 26;
const COLUMNS = [['track', 'Track', 92], ['bearing', 'Brg', 100], ['range', 'Range', 130], ['course', 'Cse', 92], ['speed', 'Kt', 76], ['cpa', 'CPA', 124], ['iff', 'IFF', 118], ['esm', 'Emitter', 216], ['remarks', 'Remarks', 460]] as const;
type Column = (typeof COLUMNS)[number][0];
/** so oft wird ein laufender Wert höchstens nachgeführt, in s */
const REFRESH = 7;
const SLOW: ReadonlySet<Column> = new Set(['bearing', 'range', 'course', 'speed', 'cpa']);

/** was die Wache bis jetzt weiss, in Stichworten */
export const remark = (s: Watch, c: Contact): string => {
  const said = s.lines.filter((l) => l.id === c.id);
  const last = said.findLast((l) => l.code !== 'esm' && l.code !== 'new' && l.code !== 'friend' && l.code !== 'civil' && l.code !== 'none' && l.from !== 'us');
  const air = inAir(c);
  if (c.fate === 'sunk') return air ? 'SPLASHED' : 'SUNK';
  if (c.act === 'charge') return c.fate === 'lost' ? 'LOST' : c.wounds ? 'CONVOY, DAMAGED' : 'CONVOY';
  if (c.prey && c.attacked) return 'HIT THE CONVOY';
  if (!last && menace(s, c)) return 'CLOSING CONVOY';
  if (last) {
    if (last.code === 'vampire') return domain(c) === 'deep' ? 'FIRED TORPEDO' : 'FIRED MISSILE';
    if (last.code === 'riser') return 'WAS AT THE SURFACE';
    if (last.code === 'echo') return c.sighted ? c.sighted.split('.')[0]!.toUpperCase() : 'ECHO';
    if (last.code === 'auth') return c.claim;
    if (last.code === 'struck') return air ? 'BOMBED US' : 'FIRED ON US';
    if (last.code === 'hit') return 'HIT, AFLOAT';
    if (last.code === 'intercept') return 'SHOOTS BIRDS DOWN';
    if (last.code === 'miss') return 'MISSED';
    if (last.code === 'sighted') return c.sighted.split(/[,.]/)[0]!.toUpperCase();
    if (last.code === 'turning' || last.code === 'flees') return 'TURNING AWAY';
    if (last.code === 'faster') return 'SPEEDING UP!';
    if (last.code === 'quiet') return 'NO ANSWER';
  }
  if (domain(c) === 'deep') return 'SUBMERGED';
  return said.some((l) => l.from === 'them' && l.query === 'hail') ? c.claim : air && c.mark ? angels(c.mark.alt) : '';
};
export class Status {
  readonly pane = new Pane(W, H);
  private rows = 14;
  private line = (H - HEAD - 24) / 14;
  private slots: (number | null)[] = [];
  private cells = new Map<string, { text: string; pen: Pen; at: number }>();
  private struck = new Set<number>();
  readonly grid = print(W, H, (c) => {
    c.font = `400 44px ${LABEL}`;
    c.textBaseline = 'middle';
    c.fillStyle = 'rgb(206 232 222 / 0.8)';
    c.strokeStyle = 'rgb(206 232 222 / 0.36)';
    c.lineWidth = 2;
    for (const [key, name] of COLUMNS) {
      const at = this.spot(key);
      c.fillText(name.toUpperCase(), at.x + 10, HEAD / 2 + 4);
      c.beginPath();
      c.moveTo(at.x, 12);
      c.lineTo(at.x, H - 24);
      if (key !== 'track') c.stroke();
    }
    for (let i = 0; i <= this.rows; i++) {
      c.beginPath();
      c.moveTo(PAD, HEAD + this.line * i);
      c.lineTo(W - PAD, HEAD + this.line * i);
      c.stroke();
    }
  });
  private spot(column: Column): { x: number; w: number } {
    const sum = COLUMNS.reduce((a, c) => a + c[2], 0);
    let x = PAD;
    for (const [key, , share] of COLUMNS) {
      const w = (share / sum) * (W - 2 * PAD);
      if (key === column) return { x, w };
      x += w;
    }
    return { x: 0, w: 0 };
  }
  /** oberste Zeile gehört den Satelliten, wenn welche da sind */
  clear(overhead = ''): void {
    this.pane.ctx.clearRect(0, 0, W, H);
    this.pane.jobs = [];
    this.slots = Array.from({ length: this.rows }, (_, i) => (overhead && !i ? -1 : null));
    this.cells.clear();
    this.struck.clear();
    if (overhead) this.pane.add('overhead', script(overhead, 40, 3, W - 2 * PAD - 60), PAD + 14, HEAD + (this.line - 40) / 2, 'white');
    this.pane.flush();
  }
  private put(slot: number, column: Column, text: string, pen: Pen, time: number): void {
    const key = `${slot}|${column}`;
    const old = this.cells.get(key);
    if ((old?.text ?? '') === text && (!old || old.pen === pen)) return;
    if (old && old.pen === pen && SLOW.has(column) && time - old.at < REFRESH) return;
    this.cells.set(key, { text, pen, at: time });
    this.pane.drop(key);
    const at = this.spot(column);
    const y = HEAD + this.line * slot;
    if (old) this.pane.wipe(at.x + 3, y + 3, at.w - 6, this.line - 6);
    if (text) this.pane.add(key, script(text, 40, slot * 17 + column.length, at.w - 22), at.x + 11, y + (this.line - 40) / 2, pen);
  }
  private free(): number {
    const empty = this.slots.indexOf(null);
    if (empty >= 0) return empty;
    const old = this.slots.findIndex((id) => id !== null && this.struck.has(id));
    if (old < 0) return -1;
    this.struck.delete(this.slots[old]!);
    for (const [key] of COLUMNS) {
      this.cells.delete(`${old}|${key}`);
      this.pane.drop(`${old}|${key}`);
    }
    this.pane.wipe(PAD, HEAD + this.line * old + 3, W - 2 * PAD, this.line - 6);
    return old;
  }
  sync(s: Watch): void {
    for (const c of s.contacts) {
      if (!c.mark && !c.esm && !c.heard) continue;
      let slot = this.slots.indexOf(c.id);
      if (slot < 0) {
        if (c.fate || (slot = this.free()) < 0) continue;
        this.slots[slot] = c.id;
      }
      if (this.struck.has(c.id)) continue;
      if (c.fate) {
        this.struck.add(c.id);
        if (c.fate === 'sunk' || c.fate === 'lost') this.put(slot, 'remarks', remark(s, c), 'red', s.time);
        this.pane.add('strike', stroke(this.spot('remarks').x - PAD - 30, slot % 2 ? 3 : -3, slot, c.fate === 'sunk' ? 7 : 4), PAD + 10, HEAD + this.line * (slot + 0.5), c.fate === 'sunk' ? 'red' : 'white');
        continue;
      }
      const pen: Pen = c.tag === 'hostile' ? 'red' : 'yellow';
      const m = c.mark;
      this.put(slot, 'track', letter(c.id), pen, s.time);
      if (m) {
        const near = cpa(m);
        this.put(slot, 'range', range(away(m)), 'yellow', s.time);
        this.put(slot, 'course', headingOf(m), 'yellow', s.time);
        this.put(slot, 'speed', String(speedOf(c, m.speed)), 'yellow', s.time);
        this.put(slot, 'cpa', range(near.pass), near.pass < ZONE && c.shown !== 'civil' ? 'red' : 'yellow', s.time);
      }
      const from = m && domain(c) !== 'deep' ? m : c;
      this.put(slot, 'bearing', bearing(from.x, from.z), 'yellow', s.time);
      this.put(slot, 'iff', c.shown === 'friend' ? 'FRIEND' : c.shown === 'civil' ? 'CIVIL' : c.shown ? 'NONE' : '', 'yellow', s.time);
      if (domain(c) === 'deep') this.put(slot, 'esm', 'SONAR', 'yellow', s.time);
      if (c.esm) this.put(slot, 'esm', EMITTER_NAMES[c.esm], c.esm === 'jam' || c.esm === 'fire' ? 'red' : 'yellow', s.time);
      const note = remark(s, c);
      if (note) this.put(slot, 'remarks', note, /!|FIRED|HIT/.test(note) ? 'red' : 'yellow', s.time);
    }
  }
  /** Kontakt in der Zeile an Höhe v (0 = oben) */
  pick(v: number): number | null {
    const id = this.slots[Math.floor((v * H - HEAD) / this.line)];
    return id !== undefined && id !== null && id >= 0 && !this.struck.has(id) ? id : null;
  }
  /** Höhe der Zeile 0…1 */
  row(id: number): { v: number; h: number } | null {
    const slot = this.slots.indexOf(id);
    return slot < 0 || this.struck.has(id) ? null : { v: (HEAD + this.line * slot) / H, h: this.line / H };
  }
  text(id: number): string[] {
    const slot = this.slots.indexOf(id);
    return slot < 0 ? [] : COLUMNS.map(([key]) => this.cells.get(`${slot}|${key}`)?.text ?? '');
  }
}
export const tracked = (s: Watch): Contact[] => live(s).filter((c) => c.mark || c.heard).sort((a, b) => away(a.mark ?? a) - away(b.mark ?? b));
