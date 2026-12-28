/**
 * Die Tafel: durchsichtiger Kunststoff, am Rand beleuchtet, mit Fettstift beschrieben.
 * Ein Zeichner führt sie nach, darum erscheint alles Strich für Strich und eine Zelle nach der andern.
 */
import { h } from './dom.ts';
import { createPlotter } from './plotter.ts';
import { PENS, script, stroke, trace, wax, type Ink } from './pencil.ts';

export type Column = 'nr' | 'bearing' | 'km' | 'speed' | 'course' | 'code' | 'answer' | 'reply';
export type Pen = keyof typeof PENS;
export interface Row {
  id: number;
  cells: Partial<Record<Column, readonly [text: string, pen?: Pen]>>;
  /** erledigt: durchgestrichen */
  out: 'sunk' | 'gone' | null;
}
export interface Board {
  root: HTMLElement;
  /** neue Schicht mit so vielen Zeilen */
  clear(lines: number): void;
  resize(): void;
  /** was auf der Tafel stehen soll */
  sync(rows: Row[], chosen: number | null): void;
  /** schreibt weiter; true, wenn gerade ein Wort anfängt */
  update(dt: number, roll?: number): boolean;
  /** alles fertig schreiben */
  settle(): void;
  /** Kontakt in der Zeile unter dem Finger */
  pick(x: number, y: number): number | null;
  /** Handy: ohne eigene Spalte für die Reaktion */
  readonly slim: boolean;
  /** was dasteht, für Prüfungen */
  text(id: number): string[];
}
/** Breite in Anteilen; schmal = Handy, dort steht der Rest auf der Kontaktkarte */
const WIDE: readonly (readonly [Column, string, number])[] = [
  ['nr', 'Nr', 26], ['bearing', 'Peilung', 44], ['km', 'km', 38], ['speed', 'Knoten', 40], ['course', 'Kurs', 62], ['code', 'Kennung', 64], ['answer', 'Antwort', 168], ['reply', 'Reaktion', 92]
];
const SLIM: readonly (readonly [Column, string, number])[] = [['nr', 'Nr', 25], ['km', 'km', 34], ['course', 'Kurs', 56], ['code', 'Kennung', 56], ['answer', 'Antwort', 172]];
/** so oft wird ein laufender Wert höchstens nachgeführt, in s */
const REFRESH = 6;

interface Cell { text: string; pen: Pen; at: number }
interface Job { slot: number; column: Column | 'line'; ink: Ink; x: number; y: number; pen: Pen; done: number }

export function createBoard(): Board {
  const glass = h('canvas');
  const sheet = h('canvas');
  const plotter = createPlotter();
  const mark = h('div.lit', { hidden: true });
  const root = h('div.wall', { 'aria-label': 'Tafel' }, plotter.canvas, mark, glass, sheet);
  const under = glass.getContext('2d')!;
  const ctx = sheet.getContext('2d')!;
  let w = 0;
  let hh = 0;
  let ratio = 1;
  let head = 22;
  let line = 28;
  let slots: (number | null)[] = [];
  let cells = new Map<string, Cell>();
  let struck = new Map<number, 'sunk' | 'gone'>();
  let jobs: Job[] = [];
  let time = 0;
  let columns = WIDE;
  let marked: number | null = null;

  const PAD = 10;
  const spot = (column: Column): { x: number; w: number } | null => {
    const sum = columns.reduce((a, c) => a + c[2], 0);
    let x = PAD;
    for (const [key, , share] of columns) {
      const width = (share / sum) * (w - 2 * PAD);
      if (key === column) return { x, w: width };
      x += width;
    }
    return null;
  };
  const size = () => Math.min(15, line * 0.5);
  const job = (slot: number, column: Column, cell: Cell): Job | null => {
    const at = spot(column);
    if (!at) return null;
    const ink = script(cell.text, size(), slot * 17 + column.length, at.w - 9);
    return { slot, column, ink, x: at.x + 4, y: head + line * slot + (line - size()) / 2, pen: cell.pen, done: 0 };
  };
  // bei «versenkt» hört der Strich vor dem Ergebnis auf, damit es lesbar bleibt
  const strike = (slot: number, how: 'sunk' | 'gone'): Job => ({
    slot, column: 'line', ink: stroke(((how === 'sunk' && spot('reply')?.x) || w - PAD) - PAD - 8, (slot % 2 ? 1 : -1) * 2, slot + 3, how === 'sunk' ? 2.6 : 1.8), x: PAD + 4, y: head + line * (slot + 0.5), pen: how === 'sunk' ? 'red' : 'white', done: 0
  });
  const paint = (j: Job, to: number) => {
    ctx.strokeStyle = wax(ctx, PENS[j.pen], ratio);
    trace(ctx, j.ink, j.x, j.y, j.done, to);
    j.done = to;
  };
  /** abwischen: es bleibt ein Hauch zurück */
  const wipe = (x: number, y: number, width: number, height: number, smear: boolean) => {
    ctx.clearRect(x, y, width, height);
    if (!smear) return;
    const g = ctx.createLinearGradient(x, 0, x + width, 0);
    for (const [at, a] of [[0, 0], [0.2, 0.05], [0.7, 0.035], [1, 0]] as const) g.addColorStop(at, `rgb(232 236 230 / ${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y + height * 0.2, width, height * 0.6);
  };
  const put = (slot: number, column: Column, text: string, pen: Pen) => {
    const key = `${slot}|${column}`;
    const old = cells.get(key);
    if (old?.text === text && old.pen === pen) return;
    if (old && (column === 'km' || column === 'bearing' || column === 'speed') && time - old.at < REFRESH) return;
    const cell = { text, pen, at: time };
    cells.set(key, cell);
    jobs = jobs.filter((j) => j.slot !== slot || j.column !== column);
    const at = spot(column);
    if (at && old) wipe(at.x + 1, head + line * slot + 1.5, at.w - 2, line - 3, true);
    const next = job(slot, column, cell);
    if (next && text) jobs.push(next);
  };
  const free = (): number => {
    const empty = slots.indexOf(null);
    if (empty >= 0) return empty;
    // volle Tafel: die älteste erledigte Zeile wird abgewischt
    const old = slots.findIndex((id) => id !== null && struck.has(id));
    if (old < 0) return -1;
    struck.delete(slots[old]!);
    jobs = jobs.filter((j) => j.slot !== old);
    for (const [key] of WIDE) cells.delete(`${old}|${key}`);
    wipe(0, head + line * old + 1, w, line - 2, true);
    return old;
  };
  const showMark = () => {
    const slot = marked === null ? -1 : slots.indexOf(marked);
    mark.hidden = slot < 0;
    if (slot >= 0) Object.assign(mark.style, { transform: `translateY(${head + line * slot}px)`, height: `${line}px` });
  };
  const print = () => {
    under.setTransform(ratio, 0, 0, ratio, 0, 0);
    under.clearRect(0, 0, w, hh);
    under.font = `400 ${head > 20 ? 13 : 12}px 'DIN Condensed', 'DIN Alternate', 'Bahnschrift', 'Arial Narrow', sans-serif`;
    under.textBaseline = 'middle';
    under.fillStyle = 'rgb(206 232 222 / 0.72)';
    under.strokeStyle = 'rgb(190 230 216 / 0.2)';
    under.lineWidth = 1;
    under.beginPath();
    for (const [key, name] of columns) {
      const at = spot(key)!;
      under.fillText(name.toUpperCase(), at.x + 4, head / 2 + 2);
      if (key !== 'nr') {
        under.moveTo(Math.round(at.x) + 0.5, 5);
        under.lineTo(Math.round(at.x) + 0.5, head + line * slots.length);
      }
    }
    for (let i = 0; i <= slots.length; i++) {
      under.moveTo(PAD, Math.round(head + line * i) + 0.5);
      under.lineTo(w - PAD, Math.round(head + line * i) + 0.5);
    }
    under.stroke();
  };
  const settle = () => {
    for (const j of jobs) paint(j, j.ink.length);
    jobs = [];
  };

  return {
    root,
    clear(lines) {
      slots = Array.from({ length: lines }, () => null);
      cells = new Map();
      struck = new Map();
      jobs = [];
      time = 0;
      marked = null;
      ctx.clearRect(0, 0, w, hh);
      showMark();
    },
    resize() {
      const box = root.getBoundingClientRect();
      if (!box.width || !box.height || !slots.length) return;
      ratio = Math.min(devicePixelRatio, 2);
      w = root.clientWidth;
      hh = root.clientHeight;
      for (const c of [glass, sheet]) {
        c.width = Math.round(w * ratio);
        c.height = Math.round(hh * ratio);
      }
      columns = w < 470 ? SLIM : WIDE;
      head = hh > 260 ? 24 : 19;
      line = Math.min(40, (hh - head - 6) / slots.length);
      plotter.resize(w, hh);
      print();
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      jobs = [];
      for (const [key, cell] of cells) {
        const [slot, column] = key.split('|') as [string, Column];
        const j = cell.text ? job(Number(slot), column, cell) : null;
        if (j) paint(j, j.ink.length);
      }
      slots.forEach((id, i) => {
        const how = id === null ? undefined : struck.get(id);
        if (!how) return;
        const j = strike(i, how);
        paint(j, j.ink.length);
      });
      showMark();
    },
    sync(rows, chosen) {
      for (const row of rows) {
        let slot = slots.indexOf(row.id);
        if (slot < 0) {
          // Erledigtes, das schon abgewischt ist, kommt nicht wieder
          if (row.out || (slot = free()) < 0) continue;
          slots[slot] = row.id;
        }
        if (struck.has(row.id)) continue;
        if (row.out) {
          // was dasteht, bleibt lesbar; nur das Ergebnis kommt dazu
          const [result, pen] = row.cells.reply ?? [];
          if (result) put(slot, 'reply', result, pen ?? 'white');
          struck.set(row.id, row.out);
          jobs.push(strike(slot, row.out));
          continue;
        }
        for (const [key] of WIDE) {
          const [text, pen] = row.cells[key] ?? ['', undefined];
          if (text || cells.has(`${slot}|${key}`)) put(slot, key, text, pen ?? 'white');
        }
      }
      if (chosen !== marked) {
        marked = chosen;
        showMark();
      } else if (marked !== null && mark.hidden) showMark();
    },
    update(dt, roll = 0) {
      time += dt;
      let began = false;
      const now = jobs[0];
      // die Hand hinter dem Glas ist dort, wo gerade geschrieben wird
      plotter.draw(dt, now ? { x: now.x + (now.done / Math.max(1, now.ink.length)) * now.ink.width, y: now.y + size() / 2 } : null, roll);
      // etwa zehn Zeichen in der Sekunde, bei viel Arbeit schneller
      let left = dt * (330 + 130 * jobs.length);
      while (jobs.length && left > 0) {
        const j = jobs[0]!;
        if (!j.done) began = true;
        const to = Math.min(j.ink.length, j.done + left);
        left -= to - j.done;
        paint(j, to);
        // Weg für dieses Bild verbraucht (nie auf den Rest prüfen: der kann winzig bleiben)
        if (to < j.ink.length) break;
        jobs.shift();
      }
      return began;
    },
    settle,
    get slim() { return columns === SLIM; },
    pick(_x, y) {
      const id = slots[Math.floor((y - head) / line)];
      return id !== undefined && id !== null && !struck.has(id) ? id : null;
    },
    text(id) {
      const slot = slots.indexOf(id);
      return slot < 0 ? [] : WIDE.map(([key]) => cells.get(`${slot}|${key}`)?.text ?? '');
    }
  };
}
