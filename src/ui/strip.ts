/** Streifen des Flugschreibers: Höhe und Tempo über der Strecke, mit Tinte auf Millimeterpapier. */
import { summary, type Tape } from '../core/recorder.ts';
import { feet, knots, yards } from '../core/units.ts';
import { coins, h } from './dom.ts';

const W = 640;
const H = 196;
const BOX = { x: 40, y: 34, w: 560, h: 130 };
/** runde Schritte für die Achse, höchstens n Striche */
const stepOf = (max: number, n: number): number => {
  const raw = max / n;
  const ten = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((k) => k * ten).find((s) => s >= raw)!;
};

/** before = voriger Testflug, blass darunter; to = so weit weg lag das Ziel in Metern */
export function strip(tape: Tape, before: Tape | null, to: number): HTMLElement {
  const [now, old] = [summary(tape), before && summary(before)];
  const far = yards(Math.max(now.flown, to, old?.flown ?? 0)) * 1.04;
  const high = feet(Math.max(now.top, old?.top ?? 0)) * 1.12;
  const fast = knots(Math.max(now.speed, old?.speed ?? 0)) * 1.12;
  const x = (m: number) => BOX.x + (yards(m) / far) * BOX.w;
  const y = (part: number) => BOX.y + BOX.h * (1 - part);
  const line = (t: Tape, of: (s: Tape['samples'][number]) => number) => t.samples.map((s, i) => `${i ? 'L' : 'M'}${x(s.along).toFixed(1)} ${y(of(s)).toFixed(1)}`).join('');
  const height = (s: Tape['samples'][number]) => feet(s.y) / high;
  const speed = (s: Tape['samples'][number]) => knots(s.speed) / fast;
  let svg = '';
  // Millimeterpapier
  for (let i = 0; i <= 56; i++) svg += `<path class="${i % 5 ? 'g' : 'gg'}" d="M${BOX.x + i * 10} ${BOX.y}v${BOX.h}"/>`;
  for (let i = 0; i <= 13; i++) svg += `<path class="${i % 5 ? 'g' : 'gg'}" d="M${BOX.x} ${BOX.y + BOX.h - i * 10}h${BOX.w}"/>`;
  const [dx, dy, dv] = [stepOf(far, 5), stepOf(high, 3), stepOf(fast, 3)];
  for (let v = 0; v <= far; v += dx) svg += `<text x="${BOX.x + (v / far) * BOX.w}" y="${BOX.y + BOX.h + 15}" class="m">${coins(v)}</text>`;
  for (let v = dy; v <= high; v += dy) svg += `<text x="${BOX.x - 5}" y="${y(v / high) + 4}" class="e">${coins(v)}</text>`;
  for (let v = dv; v <= fast; v += dv) svg += `<text x="${BOX.x + BOX.w + 5}" y="${y(v / fast) + 4}" class="b">${coins(v)}</text>`;
  svg += `<text x="${BOX.x - 5}" y="${BOX.y + BOX.h + 15}" class="e">ft</text><text x="${BOX.x + BOX.w + 5}" y="${BOX.y + BOX.h + 15}" class="b">kn</text><text x="${BOX.x + BOX.w / 2}" y="${H - 4}" class="m">yards downrange</text>`;
  // wo das Ziel lag
  svg += `<path class="t" d="M${x(to)} ${BOX.y}v${BOX.h}"/>`;
  if (before) svg += `<path class="o" d="${line(before, height)}"/>`;
  svg += `<path class="v" d="${line(tape, speed)}"/><path class="h" d="${line(tape, height)}"/>`;
  // Ereignisse in zwei Zeilen, damit sie sich nicht überdecken
  const ends = [-99, -99];
  for (const n of tape.notes) {
    const at = x(n.along);
    const half = n.text.length * 3.1;
    const tx = Math.min(BOX.x + BOX.w - half, Math.max(BOX.x + half, at));
    const row = tx - half > ends[0]! + 6 ? 0 : tx - half > ends[1]! + 6 ? 1 : -1;
    svg += `<path class="n" d="M${at} ${BOX.y - 3}V${y(feet(n.y) / high)}"/><circle cx="${at}" cy="${y(feet(n.y) / high)}" r="3"/>`;
    if (row < 0) continue;
    ends[row] = tx + half;
    svg += `<text x="${tx}" y="${BOX.y - 7 - row * 13}" class="m k">${n.text}</text>`;
  }
  const paper = h('div.trace', { role: 'img', 'aria-label': 'Flight recorder: altitude and speed' });
  paper.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${svg}</svg>`;
  return paper;
}
