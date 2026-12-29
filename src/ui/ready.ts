/** Ready Room: Befehle, Personalakte und Erkennungsbuch auf einem Tisch. Ein Klick auf einen Befehl führt gleich dorthin, wo man ihn erfüllt. */
import { merit, RANKS, RIBBONS } from '../core/career.ts';
import { planOf, zoneName } from '../core/damage.ts';
import { GUNS } from '../core/flak.ts';
import { taskDone, taskPay, tasksOf } from '../core/campaign.ts';
import { DAILY, parseOrder, reward, RULES, wording, type Order } from '../core/orders.ts';
import { ERAS } from '../core/research.ts';
import { DEEPS, isDeep } from '../core/sonar.ts';
import { isPlane, PLANES } from '../core/planes.ts';
import { REGIONS } from '../core/regions.ts';
import { racked } from '../core/sam.ts';
import { isUnlocked, swapOrder, TROPHIES, type Save, type Trophy } from '../core/save.ts';
import { isLand, LAND, shipById, SHIPS, type TargetId } from '../core/ships.ts';
import { DUTIES } from '../core/duties.ts';
import { feet, knots, mark, num } from '../core/units.ts';
import { planeShape, subShape } from '../cic/papers.ts';
import type { Frame } from '../game/ship-thumbs.ts';
import { h, icons, money } from './dom.ts';
import { ribbonBar, sleeve } from './honors.ts';
import './ready.css';

export interface ReadyRoom { root: HTMLElement; readonly open: boolean; show(): void; hide(): void; key(code: string): boolean }
interface Hooks {
  save: Save;
  /** Seitenbild samt Ausschnitt in Metern */
  picture(id: TargetId): { src: string; frame: Frame } | null;
  changed(): void;
  closed(): void;
  /** dorthin, wo der Befehl zu erfüllen ist */
  pursue(o: Order): void;
  heard(kind: 'click' | 'type'): void;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** Laufnummer: hängt am Befehl, bleibt also gleich */
const serial = (id: string): number => 100 + ([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 900);
const nameOf = (id: Trophy): string => (isPlane(id) ? PLANES[id].name : isDeep(id) ? DEEPS[id].name : shipById(id).name);
const isShip = (id: Trophy): id is TargetId => !isPlane(id) && !isDeep(id);
/** Strichliste: Fünferbündel, höchstens vier */
function tally(n: number): HTMLElement {
  const span = h('span.tally', { role: 'img', 'aria-label': `${n} sunk` });
  const shown = Math.min(20, n);
  const paths: string[] = [];
  for (let i = 0; i < shown; i++) {
    const x = 3 + Math.floor(i / 5) * 25 + (i % 5) * 4.6;
    // etwas zittrig, wie von Hand
    paths.push(i % 5 === 4 ? `M${x - 21} 13.500L${x - 2} 3` : `M${x + ((i * 7) % 3) * 0.4} 2.${(i * 3) % 9}L${x - 0.6} 14`);
  }
  span.innerHTML = `<svg viewBox="0 0 104 16" aria-hidden="true"><path d="${paths.join('')}"/></svg>`;
  if (n > shown) span.append(` ${n}`);
  return span;
}

export function createReady(hooks: Hooks): ReadyRoom {
  const { save } = hooks;
  let shown = false;
  let page: Trophy = 'dinghy';
  const back = h('button.round', { type: 'button', 'aria-label': 'Back', onclick: () => room.hide() }, icons.left());
  const orders = h('div.slips', { 'aria-label': 'Orders' });
  const record = h('article.personnel', { 'aria-label': 'Service record' });
  const book = h('article.manual', { 'aria-label': 'Recognition manual' });
  const root = h('section.ready', { hidden: true, 'aria-label': 'Ready room' }, h('header.top', null, back, h('h1', null, 'Ready room')), h('div.readydesk', null, orders, record, book));

  /** Befehl als Funkspruch */
  const slip = (o: Order, no: string, slot: number | null) => {
    const { task, rule } = wording(o);
    const { coins, science } = reward(o);
    const twice = slot === null ? DAILY : 1;
    const over = slot === null && save.daily.done;
    return h('div.slip', { 'data-daily': slot === null, 'data-done': over },
      h('button.go-to', { type: 'button', disabled: over, title: o.kind === 'ship' ? 'Take this target' : o.kind === 'watch' ? 'Go to the CIC' : 'Go to the rocket bench', onclick: () => { hooks.pursue(o); } },
        h('small', null, h('b', null, slot === null ? 'FLASH' : 'ROUTINE'), h('span', null, no)),
        h('strong', null, task), h('span.rule', null, rule),
        h('em', null, `+${money(coins * twice)}`, h('span', null, `+${science * twice}`, icons.flask()))),
      slot !== null && h('button.another', { type: 'button', 'aria-label': 'Ask for another order', title: 'Ask for another order', onclick: () => {
        swapOrder(save, slot);
        hooks.changed();
        hooks.heard('type');
        drawOrders(slot);
      } }, icons.redo()),
      over && h('i.carried', null, 'Carried out'));
  };
  /** Missionen des Zeitabschnitts: eine Karte über den Befehlen */
  const campaign = (): HTMLElement[] => {
    const era = ERAS[save.era];
    if (!era) return [];
    const { coins, science } = taskPay(save.era);
    return [h('div.missions', { 'aria-label': 'Missions' },
      h('header', null, h('b', null, `${era.from} · ${era.name}`), h('span', null, `+${money(coins)} · +${science}`, icons.flask())),
      ...tasksOf(save).map((t) => {
        const done = taskDone(save, t);
        const { task, rule } = wording(t.order);
        return h('button.task', { type: 'button', disabled: done, 'data-done': done ? '' : undefined, title: `${task} ${rule}`, onclick: () => hooks.pursue(t.order) },
          h('i', null, done && icons.done()), h('strong', null, t.name), h('span', null, `${task.replace(/\.$/, '')}${t.order.kind === 'ship' && t.order.rule !== 'any' ? `: ${RULES[t.order.rule].short(t.order.n)}` : ''}`));
      }))];
  };
  const drawOrders = (fresh = -1) => {
    const [, m = '1', d = '1'] = save.daily.day.split('-');
    const today = parseOrder(save.daily.id);
    const own = campaign();
    orders.replaceChildren(
      ...own,
      ...(today ? [slip(today, `${d} ${MONTHS[Number(m) - 1]} · DAILY`, null)] : []),
      ...save.orders.flatMap((id, slot) => {
        const o = parseOrder(id);
        return o ? [slip(o, `NO. ${serial(id)}`, slot)] : [];
      }));
    if (fresh >= 0) orders.children[fresh + (today ? 1 : 0) + own.length]?.classList.add('fresh');
  };

  const drawRecord = () => {
    const at = RANKS[save.rank]!;
    const next = RANKS[save.rank + 1];
    const now = merit(save);
    const sunk = SHIPS.reduce((n, s) => n + (save.sunk[s.id] ?? 0), 0) + REGIONS.reduce((n, r) => n + (save.flags[r.id] ?? 0), 0);
    const line = (name: string, value: string) => h('li', null, h('span', null, name), h('b', null, value));
    record.replaceChildren(
      h('header', null, sleeve(at), h('div', null, h('small', null, 'Service record'), h('h2', null, at.name),
        h('span.bar', null, h('b', { style: `width:${next ? Math.min(100, ((now - at.at) / (next.at - at.at)) * 100).toFixed(0) : 100}%` })),
        h('small', null, next ? `Next: ${next.name}` : 'Highest rank'))),
      h('div.ribbons', null, ...RIBBONS.map((r) => {
        const has = save.ribbons.includes(r.id);
        return h('figure', { 'data-on': has, title: r.about }, ribbonBar(has ? r : null), h('figcaption', null, r.name));
      })),
      h('ul', null, line('Ships sunk', num(sunk)), line('Sites destroyed', num(LAND.reduce((n, s) => n + (save.sunk[s.id] ?? 0), 0))), line('Watches passed', String(Object.keys(save.marks).length)), line('Contracts delivered', num(save.contracts)), line('Orders carried out', num(save.ordersDone + save.dailies)), line('Hits in a row', `${save.streak} · best ${save.best}`)),
      h('div.watches', { 'aria-label': 'Watch marks' }, ...DUTIES.map((d, i) => h('span', { title: d.name, 'data-on': !!save.marks[d.id] }, String(i + 1), h('b', null, save.marks[d.id] ? mark(save.marks[d.id]!) : '–')))));
  };

  const silhouette = (id: Trophy): HTMLElement | null => {
    if (isPlane(id)) return planeShape(id);
    if (isDeep(id)) return subShape();
    const p = hooks.picture(id);
    return p && h('img', { src: p.src, alt: '', draggable: 'false' });
  };
  /** gesehen haben wir, was wir jagen dürfen, und was wir getroffen haben */
  const known = (id: Trophy): boolean => !!save.kills[id] || (isShip(id) && isUnlocked(save, id));
  const drawBook = () => {
    const kills = save.kills[page] ?? 0;
    const seen = known(page);
    const plan = isShip(page) ? planOf(page) : {};
    const p = isShip(page) ? hooks.picture(page) : null;
    const spots = kills && p ? (['bridge', 'magazine', 'engine'] as const).flatMap((z) => {
      const a = plan[z];
      if (!a) return [];
      const x = (((a.x0 + a.x1) / 2 - p.frame.x) / p.frame.w) * 100;
      const y = (1 - (Math.max(p.frame.h * 0.05, (a.y0 + a.y1) / 2) - p.frame.y) / p.frame.h) * 100;
      return [h('i', { 'data-zone': z, style: `left:${x.toFixed(1)}%;top:${Math.min(94, y).toFixed(1)}%` })];
    }) : [];
    const zones = spots.length ? (['bridge', 'magazine', 'engine'] as const).filter((z) => plan[z]) : [];
    const facts: [string, string][] = !seen ? [] : isPlane(page)
      ? [['Length', `${num(feet(PLANES[page].length))} ft`], ['Speed', `${PLANES[page].kts} kt`]]
      : isLand(page) ? [['Width', `${num(feet(shipById(page).length))} ft`], ['Guns', String(GUNS[page]?.length ?? 0)], ['Missiles', String(racked(page))]]
      : isDeep(page) ? [['Length', `${num(feet(DEEPS[page].length))} ft`], ['Speed', `${knots(DEEPS[page].speed)} kt`], ['Hum', '50 Hz']]
      : [['Length', `${num(feet(shipById(page).length))} ft`], ['Speed', `${knots(shipById(page).speed)} kt`], ['Guns', String(GUNS[page]?.length ?? 0)], ['Missiles', String(racked(page))]];
    book.replaceChildren(
      h('header', null, h('small', null, 'Recognition manual'), h('h2', null, seen ? nameOf(page) : 'No report')),
      h('div.likeness', { 'data-dark': !seen }, silhouette(page), ...spots),
      h('div.data', null, ...facts.map(([a, b]) => h('span', null, a, h('b', null, b))), ...zones.map((z) => h('span', { 'data-zone': z }, zoneName(page as TargetId, z)))),
      h('p.count', null, kills ? tally(kills) : seen ? (isLand(page) ? 'Still standing' : 'Not sunk yet') : ''),
      h('div.gallery', null, ...TROPHIES.map((id) => h('button', { type: 'button', 'aria-pressed': String(id === page), 'aria-label': known(id) ? nameOf(id) : 'No report', title: known(id) ? nameOf(id) : 'No report', 'data-dark': !known(id), 'data-done': !!save.kills[id], onclick: () => {
        page = id;
        hooks.heard('click');
        drawBook();
      } }, silhouette(id)))));
  };

  const room: ReadyRoom = {
    root,
    get open() { return shown; },
    show() {
      shown = true;
      root.hidden = false;
      page = save.target;
      drawOrders();
      drawRecord();
      drawBook();
      hooks.heard('click');
    },
    hide() {
      if (!shown) return;
      shown = false;
      root.hidden = true;
      hooks.closed();
    },
    key(code) {
      if (code === 'Escape' || code === 'KeyO') return room.hide(), true;
      const step = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0;
      if (!step) return false;
      page = TROPHIES[(TROPHIES.indexOf(page) + step + TROPHIES.length) % TROPHIES.length]!;
      hooks.heard('click');
      drawBook();
      return true;
    }
  };
  return room;
}
