/** Ärmelstreifen, Ordensbänder und die Zeilen, die davon berichten */
import { ERAS } from '../core/research.ts';
import type { Rank, Ribbon } from '../core/career.ts';
import type { Carried, Honors } from '../core/save.ts';
import { wording } from '../core/orders.ts';
import { h, icons, money } from './dom.ts';

const TONES: Record<Ribbon['bars'][number][0], string> = { navy: '#26344a', gold: '#c39a45', white: '#ddd8c8', red: '#8f2f22', olive: '#5b6243', grey: '#7d8584' };

/** Ordensband: Streifen von aussen zur Mitte, gespiegelt */
export function ribbonBar(r: Ribbon | null, about = ''): HTMLElement {
  if (!r) return h('i.ribbon');
  const total = r.bars.reduce((n, [, w]) => n + w, 0) * 2;
  let at = 0;
  const stops: string[] = [];
  for (const [tone, w] of [...r.bars, ...[...r.bars].reverse()]) {
    stops.push(`${TONES[tone]} ${((at / total) * 100).toFixed(1)}% ${(((at + w) / total) * 100).toFixed(1)}%`);
    at += w;
  }
  return h('i.ribbon', { 'data-on': '', title: about, style: `background-image:linear-gradient(180deg,rgb(255 255 255/.16),transparent 30%,rgb(0 0 0/.22)),linear-gradient(90deg,${stops.join(',')})` });
}

/** Ärmel der blauen Uniform: Stern über den goldenen Streifen */
export function sleeve(rank: Rank): HTMLElement {
  const span = h('span.sleeve', { role: 'img', 'aria-label': rank.name });
  const bands: string[] = [];
  let y = 92;
  for (const size of rank.stripes) {
    const tall = size === 3 ? 21 : size === 2 ? 7.5 : 4;
    y -= tall;
    bands.push(`<path d="M7 ${y}Q50 ${y + 9} 93 ${y}v${tall}Q50 ${y + tall + 9} 7 ${y + tall}z" fill="url(#lace)"/>`);
    y -= 4.5;
  }
  const star = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 4 : 10;
    const a = (i * Math.PI) / 5;
    return `${(50 + Math.sin(a) * r).toFixed(1)} ${(y - 8 - Math.cos(a) * r).toFixed(1)}`;
  }).join('L');
  span.innerHTML = '<svg viewBox="0 0 100 112" aria-hidden="true"><defs><linearGradient id="lace" x1="0" x2="1"><stop offset="0" stop-color="#7d5f25"/><stop offset=".35" stop-color="#e0bd6c"/><stop offset=".6" stop-color="#c39a45"/><stop offset="1" stop-color="#6d5220"/></linearGradient>'
    + '<linearGradient id="cloth" x1="0" x2="1"><stop offset="0" stop-color="#0e141d"/><stop offset=".4" stop-color="#233044"/><stop offset="1" stop-color="#0c1119"/></linearGradient></defs>'
    + `<path d="M10 0Q50 8 90 0L94 100Q50 112 6 100z" fill="url(#cloth)"/><path d="M6.200 97Q50 109 93.800 97" fill="none" stroke="#3a4a61" stroke-width="1" stroke-dasharray="3 2"/>${bands.join('')}<path d="M${star}z" fill="#d9b25f"/></svg>`;
  return span;
}

/** Zeile für einen erfüllten Befehl */
export const carriedText = (c: Carried): string => (c.task ? `Mission: ${c.task.name}` : c.daily ? 'Daily order' : c.order.kind === 'ship' ? `Order: ${wording(c.order).rule.replace(/\.$/, '').toLowerCase()}` : 'Order carried out');

/** Neuigkeiten für die Abrechnung: Ziel frei, Beförderung, Bänder. Höchstens drei Zeilen. */
export function newsLines(target: string, { rank, ribbons }: Honors): HTMLElement[] {
  const [first, ...more] = ribbons;
  return [
    ...(rank ? [h('p.news.up', null, sleeve(rank), h('span', null, h('b', null, 'Promoted'), rank.name), h('em', null, `+${money(rank.pay)}`))] : []),
    ...(first ? [h('p.news.up', null, ribbonBar(first), h('span', null, h('b', null, 'Ribbon awarded'), more.length ? `${first.name} and ${more.length} more` : first.name))] : []),
    ...(target ? [h('p.news', null, target)] : [])
  ];
}
export const carriedRow = (label: string, amount: string): HTMLElement => h('li.order', null, h('span', null, icons.done(), label), h('b', null, amount));

/** Neuigkeit, wenn mit dieser Mission eine neue Zeit beginnt */
export function eraNews(carried: readonly Carried[]): string {
  const { opened } = carried.find((c) => c.opened !== undefined) ?? {};
  return opened === undefined ? '' : ERAS[opened] ? `${ERAS[opened].from}: ${ERAS[opened].name}. New research is open` : 'Campaign complete';
}
