/**
 * Die Basis von oben: ein Schild über jedem Gebäude, ein Klick führt hinein.
 * Hat ein Gebäude mehrere Räume, fliegt die Kamera hin und eine kleine Karte nennt sie.
 */
import './base.css';
import { PLACES, type Base, type PlaceId } from '../models/base.ts';
import { coins, h, icons, money } from './dom.ts';
import { nextTask, taskDone, tasksOf, type Campaign } from '../core/campaign.ts';
import { brief, type Order } from '../core/orders.ts';
import { ERAS } from '../core/research.ts';
import { createVolume, type VolumeHooks } from './volume.ts';

export type DoorId = 'bench' | 'line' | 'pad' | 'jet' | 'cic' | 'yard' | 'orders' | 'chart' | 'lab' | 'protos' | 'rockets' | 'bureau';
interface Door { id: DoorId; name: string; about: string }
const SITES: Record<PlaceId, { name: string; doors: readonly Door[] }> = {
  hangar: { name: 'Hangar', doors: [{ id: 'bench', name: 'Workbench', about: 'Build missiles' }, { id: 'line', name: 'Flight line', about: 'Pick a target and launch' }, { id: 'jet', name: 'Aircraft', about: 'Buy, choose and paint' }, { id: 'bureau', name: 'Design Bureau', about: 'Flight lab and design contracts' }] },
  harbor: { name: 'Harbor', doors: [{ id: 'cic', name: 'CIC', about: 'Stand a watch aboard' }, { id: 'yard', name: 'Shipyard', about: 'Refit your ship' }] },
  hq: { name: 'Headquarters', doors: [{ id: 'orders', name: 'Ready room', about: 'Orders and service record' }, { id: 'chart', name: 'Sea chart', about: 'Waters and targets' }] },
  lab: { name: 'Laboratory', doors: [{ id: 'lab', name: 'Research', about: 'New parts, aircraft, space' }] },
  range: { name: 'Test range', doors: [{ id: 'protos', name: 'Prototype shop', about: 'Every part is free, test flights only' }] },
  pad: { name: 'Launch complex', doors: [{ id: 'rockets', name: 'Rocket assembly', about: 'Build rockets and satellites' }, { id: 'pad', name: 'Launch pad', about: 'Pick a site and roll out' }] }
};
export const placeOf = (door: DoorId): PlaceId => PLACES.find((id) => SITES[id].doors.some((d) => d.id === door))!;

interface Hooks {
  base: Base;
  /** Name des Spielstands, leer = der eigene */
  slot: string;
  /** laufender Zeitabschnitt mit seinen Missionen */
  campaign: Campaign;
  /** dorthin, wo die Mission zu erfüllen ist */
  pursue(o: Order): void;
  funds(): { coins: number; science: number; ready: boolean };
  volume: VolumeHooks;
  /** kurzer Hinweis am Schild, etwa «2 orders»; null = keiner */
  badge(id: PlaceId): string | null;
  /** Tür, durch die der erste Tag beginnt; danach null */
  first(): DoorId | null;
  /** verschlossen: warum */
  locked(door: DoorId): string | null;
  enter(door: DoorId): void;
  heard(kind: 'click'): void;
}
export interface BaseSheet {
  root: HTMLElement;
  /** Gebäude, dessen Karte offen ist */
  readonly open: PlaceId | null;
  show(): void;
  hide(): void;
  /** Zeiger über dem Bild */
  hover(x: number, y: number): void;
  leave(): void;
  click(x: number, y: number): void;
  key(code: string): boolean;
  /** Geld und Schilder neu schreiben */
  draw(): void;
  /** Schilder mit der Kamera mitführen */
  frame(width: number, height: number): void;
}

export function createBaseSheet(hooks: Hooks): BaseSheet {
  const { base } = hooks;
  let open: PlaceId | null = null;
  let hot: PlaceId | null = null;
  const purse = h('div.funds', { 'aria-label': 'Funds' });
  const science = h('div.science', { 'aria-label': 'Research points' });
  const volume = createVolume(hooks.volume);
  const mission = h('button.mission', { type: 'button', onclick: () => { const next = nextTask(hooks.campaign); if (next) { hooks.heard('click'); hooks.pursue(next.order); } } });
  const top = h('header.top', null, h('div.wallet', null, purse, science, hooks.slot && h('div.slot', null, hooks.slot)), mission, h('div.tools', null, volume.root));
  const tags = Object.fromEntries(PLACES.map((id) => [id, h('button.place', {
    type: 'button', 'data-place': id,
    onclick: () => pick(id),
    onpointerenter: () => point(id),
    onpointerleave: () => point(null),
    onfocus: () => point(id),
    onblur: () => point(null)
  })])) as Record<PlaceId, HTMLButtonElement>;
  const map = h('div.places', null, ...PLACES.map((id) => tags[id]));
  const card = h('section.doors', { hidden: true });
  const root = h('div.baseview', { hidden: true }, top, map, card);
  const at = { x: 0, y: 0 };
  /** halbe Breite jedes Schilds; 0 = neu messen */
  const halves = Object.fromEntries(PLACES.map((id) => [id, 0])) as Record<PlaceId, number>;
  const last = Object.fromEntries(PLACES.map((id) => [id, { x: NaN, y: NaN, on: true }])) as Record<PlaceId, { x: number; y: number; on: boolean }>;

  function point(id: PlaceId | null): void {
    if (open) return;
    hot = id;
    base.point(id);
    for (const p of PLACES) tags[p].toggleAttribute('data-hot', p === id);
  }
  function enter(door: Door): void {
    hooks.heard('click');
    hooks.enter(door.id);
  }
  function pick(id: PlaceId): void {
    const { doors } = SITES[id];
    if (doors.length === 1 && !hooks.locked(doors[0]!.id)) return enter(doors[0]!);
    hooks.heard('click');
    open = id;
    hot = null;
    base.point(null);
    base.dive(id);
    root.dataset.open = id;
    draw();
    card.querySelector<HTMLButtonElement>('button.door')?.focus({ preventScroll: true });
  }
  function close(): void {
    if (!open) return;
    const from = open;
    open = null;
    base.dive(null);
    delete root.dataset.open;
    draw();
    tags[from].focus({ preventScroll: true });
    tags[from].blur();
  }
  /** eine Zeile: das Jahr, wie weit, was als Nächstes */
  function drawMission(): void {
    const c = hooks.campaign;
    const next = nextTask(c);
    mission.disabled = !next;
    mission.title = next ? `${next.name}: go there` : '';
    const era = ERAS[c.era];
    mission.replaceChildren(
      h('b', null, era ? `${era.from} · ${era.name}` : 'Campaign complete'),
      ...(next ? [h('span.done-of', { role: 'img', 'aria-label': `${c.missions.length} of ${tasksOf(c).length} missions` }, ...tasksOf(c).map((t) => h('i', { 'data-on': taskDone(c, t) ? '' : undefined }))), h('small', null, brief(next.order))] : [])
    );
  }
  function draw(): void {
    const { coins: c, science: s, ready } = hooks.funds();
    purse.replaceChildren(money(c));
    science.replaceChildren(icons.flask(), coins(s));
    science.toggleAttribute('data-ready', ready);
    volume.draw();
    drawMission();
    for (const id of PLACES) {
      const { name, doors } = SITES[id];
      // erst wenn hinter keiner Tür etwas offen ist, trägt das Haus ein Schloss
      const shut = doors.every((d) => hooks.locked(d.id)) ? hooks.locked(doors[0]!.id) : null;
      const badge = hooks.badge(id);
      tags[id].replaceChildren(
        h('strong', null, shut && icons.lock(), name),
        h('span', null, shut ?? doors.map((d) => d.name).join(' · ')),
        ...(badge ? [h('em', null, badge)] : [])
      );
      tags[id].toggleAttribute('data-shut', !!shut);
      halves[id] = 0;
      last[id].x = NaN;
    }
    card.hidden = !open;
    if (!open) return;
    const { name, doors } = SITES[open];
    card.replaceChildren(
      h('h2', null, name),
      ...doors.map((d) => {
        const shut = hooks.locked(d.id);
        return h('button.door', { type: 'button', 'data-door': d.id, 'data-shut': !!shut, onclick: () => enter(d) }, h('strong', null, shut && icons.lock(), d.name, hooks.first() === d.id && h('em', null, 'Start here')), h('span', null, shut ?? d.about), icons.right());
      }),
      h('button.quiet.base-back', { type: 'button', onclick: () => close() }, icons.left(), 'Base')
    );
  }

  return {
    root,
    get open() { return open; },
    show() {
      open = null;
      hot = null;
      base.point(null);
      base.dive(null);
      delete root.dataset.open;
      root.hidden = false;
      draw();
    },
    hide() {
      root.hidden = true;
      open = null;
      base.point(null);
      base.dive(null);
    },
    hover(x, y) {
      if (open) return;
      const id = base.pick(x, y, innerWidth, innerHeight);
      if (id !== hot) point(id);
    },
    leave() { point(null); },
    click(x, y) {
      if (open) return close();
      const id = base.pick(x, y, innerWidth, innerHeight);
      if (id) pick(id);
    },
    draw,
    key(code) {
      if (code === 'Escape' && open) return close(), true;
      return false;
    },
    frame(width, height) {
      for (const id of PLACES) {
        const on = base.where(id, width, height, at);
        // am Rand bleibt das Schild ganz im Bild
        const half = (halves[id] ||= tags[id].firstElementChild!.getBoundingClientRect().width / 2 + 6);
        at.x = Math.min(width - half, Math.max(half, at.x));
        at.y = Math.max(96, at.y);
        const was = last[id];
        if (on === was.on && Math.abs(at.x - was.x) < 0.2 && Math.abs(at.y - was.y) < 0.2) continue;
        Object.assign(was, { x: at.x, y: at.y, on });
        tags[id].style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
        tags[id].style.visibility = on ? '' : 'hidden';
      }
    }
  };
}
