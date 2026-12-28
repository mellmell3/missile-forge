import type { Workshop } from '../contracts.ts';
import { balanceOf, lengthOf, missing, partsIn, statsOf } from '../core/design.ts';
import { hitsFor } from '../core/mission.ts';
import {
  COLORS, finOf, hasMetal, isFin, METALS, partById, partsOf, sectionOf, sectionPart, SHELF_NAMES, SHELVES, spanOf, STAT_KEYS, STAT_MAX, STAT_NAMES, STAT_UNITS,
  WRAPS, type FinId, type Metal, type PartId, type SectionId, type Shelf, type Trim
} from '../core/parts.ts';
import { isUnlocked, type Save } from '../core/save.ts';
import { reachOf } from '../core/watch.ts';
import { SHIPS, type ShipId } from '../core/ships.ts';
import { createBuilder, type Builder } from './builder.ts';
import { feet, knots, pounds, range, yards } from '../core/units.ts';
import { coins, h, icons, money } from './dom.ts';

/** Werte in Anzeige-Einheiten */
const shown = (key: string, v: number): number => (key === 'speed' ? knots(v) : key === 'range' ? yards(v) : v);

export interface Panel {
  root: HTMLElement;
  builder: Builder;
  /** jeden Frame: Teil in der Hand, Zeichen für Schwerpunkt und Druckpunkt */
  frame(): void;
  /** alles neu zeichnen (nach Kauf, Rückkehr aus dem Einsatz …) */
  refresh(): void;
  draw(): void;
  setThumbs(parts: Record<PartId, string>, ships: Partial<Record<ShipId, string>>): void;
  /** Bereich, in dem die Rakete frei zu sehen ist */
  free(): { x: number; y: number; width: number; height: number };
  note(text: string): void;
}

/** Was die geplante Schicht verlangt */
export interface DutyBrief { title: string; range: number; hp: number; hits: number; toughest: string }
interface Hooks {
  save: Save;
  workshop: Workshop;
  canvas: HTMLElement;
  touch: boolean;
  open(): boolean;
  /** Bauplan, Teile oder Ziel geändert */
  changed(): void;
  start(): void;
  /** Zentrale öffnen */
  central(): void;
  /** Rakete wird gerade für eine Schicht gebaut; null = nicht */
  duty(): DutyBrief | null;
  /** doch keine Schicht */
  leaveDuty(): void;
  steering(): void;
  sound(): void;
  heard(kind: 'mount' | 'coins' | 'click'): void;
}
/** Kurz, was zu tun ist */
const MOODS = {
  wild: ['unstable', 'Move fins aft or weight forward'],
  calm: ['stable', 'Center of mass is ahead of center of pressure: good'],
  stiff: ['sluggish', 'Move fins slightly forward']
} as const;

/** Was sich anpassen lässt */
type Topic = 'color' | 'wrap' | 'metal' | 'size';
const TOPICS: readonly Topic[] = ['color', 'wrap', 'metal', 'size'];
const TOPIC_NAMES = { color: 'Paint', wrap: 'Pattern', metal: 'Material' } as const;

export function createPanel(hooks: Hooks): Panel {
  const { save } = hooks;
  let shelf: Shelf = 'nose';
  /** Teile anpassen statt aussuchen; all = ganze Rakete */
  let topic: Topic | null = null;
  let all = false;
  let thumbs: Partial<Record<PartId, string>> = {};
  let ships: Partial<Record<ShipId, string>> = {};
  let target = SHIPS.findIndex((s) => s.id === save.target);

  const purse = h('div.purse', { 'aria-label': 'Funds' });
  const steerButton = h('button.round', { type: 'button', onclick: () => hooks.steering() });
  const soundButton = h('button.round', { type: 'button', onclick: () => hooks.sound() });
  const undoButton = h('button.round', { type: 'button', 'aria-label': 'Undo', onclick: () => builder.undo() }, icons.undo());
  const top = h('header.top', null, purse, h('div.tools', null, undoButton, hooks.touch && steerButton, soundButton));
  // Zeichen an der Rakete: Schwerpunkt und Druckpunkt der Luft
  const weight = h('i.point.weight', { 'aria-hidden': 'true' });
  const air = h('i.point.air', { 'aria-hidden': 'true' });
  // Leiste für das gewählte Teil
  const label = h('strong');
  const before = h('button.step', { type: 'button', 'aria-label': 'Move forward', onclick: () => builder.nudge(-1) }, icons.left());
  const after = h('button.step', { type: 'button', 'aria-label': 'Move aft', onclick: () => builder.nudge(1) }, icons.right());
  const tune = (next: Topic | null) => {
    topic = next;
    all = false;
    draw();
    reveal();
  };
  /** Reihe so blättern, dass das Gewählte zu sehen ist */
  const reveal = () => {
    cards.scrollLeft = 0;
    const on = cards.querySelector<HTMLElement>('[data-on]');
    if (on) cards.scrollLeft = on.getBoundingClientRect().right - cards.getBoundingClientRect().right + on.clientWidth * 0.6;
  };
  const one = h('button', { type: 'button', onclick: () => { all = false; draw(); } });
  const every = h('button', { type: 'button', onclick: () => { all = true; draw(); } }, 'Whole missile');
  const scope = h('div.scope', null, one, every);
  const tuneButton = h('button.step', { type: 'button', 'aria-label': 'Tune', onclick: () => tune('color') }, icons.tune());
  const doneButton = h('button.step', { type: 'button', 'aria-label': 'Done', onclick: () => tune(null) }, icons.done());
  const removeButton = h('button.step', { type: 'button', 'aria-label': 'Remove', onclick: () => builder.drop() }, icons.remove());
  const bar = h('div.pick', { hidden: true }, before, label, after, tuneButton, removeButton, scope, doneButton);
  const balance = h('button.balance', { type: 'button', onclick: () => note(tip) });
  let tip = '';
  const stats = h('div.stats');
  const tabs = h('div.tabs', { role: 'tablist' });
  const cards = h('div.cards');
  const goal = h('div.goal');
  const start = h('button.go', { type: 'button', onclick: () => (hooks.duty() ? hooks.central() : hooks.start()) }, 'Launch');
  const centralButton = h('button.quiet.post', { type: 'button', onclick: () => (hooks.duty() ? hooks.leaveDuty() : hooks.central()) });
  const launch = h('div.row.launch', null, centralButton, start);
  const toast = h('p.toast', { role: 'status', hidden: true });
  const side = h('section.side', null, stats, balance, tabs, cards, goal, launch);
  const root = h('div.workshop', null, weight, air, top, bar, toast, side);
  let toastTimer = 0;

  const drawStats = () => {
    const now = statsOf(save.design);
    const next = statsOf(builder.shown);
    stats.replaceChildren(...STAT_KEYS.map((key) => {
      const diff = next[key] - now[key];
      const low = Math.min(now[key], next[key]) / STAT_MAX[key];
      const high = Math.max(now[key], next[key]) / STAT_MAX[key];
      return h('div.stat', null,
        h('span.name', null, STAT_NAMES[key]),
        h('span.value', { 'data-diff': diff > 0 ? 'up' : diff < 0 ? 'down' : undefined },
          `${coins(shown(key, next[key]))}${STAT_UNITS[key] && ` ${STAT_UNITS[key]}`}`),
        h('span.bar', null,
          h('i', { style: `width:${Math.min(100, high * 100)}%`, class: diff > 0 ? 'up' : diff < 0 ? 'down' : '' }),
          h('b', { style: `width:${Math.min(100, low * 100)}%` })));
    }));
    const { mass, mood } = balanceOf(builder.shown);
    const lack = missing(builder.shown);
    const [word, help] = MOODS[mood];
    tip = lack ?? help;
    balance.dataset.mood = lack ? 'lack' : mood;
    balance.replaceChildren(h('i'), h('span', null, `${coins(pounds(mass))} lb · ${feet(lengthOf(builder.shown)).toFixed(1)} ft`), h('b', null, lack ?? word));
    for (const el of [weight, air]) el.hidden = !!lack;
    air.dataset.mood = mood;
  };

  const note = (text: string) => {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 2600);
  };

  const builder = createBuilder({
    save, workshop: hooks.workshop, canvas: hooks.canvas, open: hooks.open, changed: hooks.changed, heard: hooks.heard, note,
    draw: () => draw()
  });

  /** Karte: antippen steckt an, ziehen nimmt das Teil in die Hand */
  let pull: { id: PartId; pointer: number; x: number; y: number; mouse: boolean; scroll: number; turning: boolean } | null = null;
  /** gezogen: der Klick beim Loslassen zählt nicht */
  let pulled = false;
  window.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.pointer) return;
    const dx = e.clientX - pull.x;
    const dy = e.clientY - pull.y;
    if (Math.hypot(dx, dy) < 8 && !pull.turning) return;
    pulled = true;
    // am Handy blättert die Reihe seitwärts; quer dazu oder aus der Reihe heraus löst sich das Teil
    const row = cards.getBoundingClientRect();
    const long = cards.scrollWidth > cards.clientWidth + 2;
    const out = e.clientY < row.top - 6 || e.clientX < row.left - 2;
    if (!pull.mouse && long && !out && (pull.turning || Math.abs(dx) > Math.abs(dy))) {
      pull.turning = true;
      cards.scrollLeft = pull.scroll - dx;
      return;
    }
    const { id } = pull;
    pull = null;
    builder.take(id, e);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, () => {
    pull = null;
    // der Klick folgt gleich nach dem Loslassen
    if (pulled) setTimeout(() => { pulled = false; }, 0);
  });
  const press = (id: PartId) => (e: PointerEvent) => {
    if (e.button > 0) return;
    pull = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse', scroll: cards.scrollLeft, turning: false };
    // sonst bleibt der Finger an der Karte hängen, auch wenn sie neu gezeichnet wird
    if (e.target instanceof Element && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
  };
  // Mausrad blättert die Reihe
  cards.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) cards.scrollLeft += e.deltaY;
  }, { passive: true });
  const tapped = (id: PartId) => () => {
    if (!pulled) builder.tap(id);
  };

  /** Unterzeile: was das Teil kann */
  const gist = (id: PartId): string => {
    if (isFin(id)) return partById(id)!.kind === 'fin' ? 'steers' : 'lifts';
    const p = sectionPart(id);
    if (p.range) return `${range(p.range)} yd`;
    // was die beiden besonderen Antriebe ausmacht
    if (p.turn) return 'gimbals';
    if (p.thrift) return 'long range';
    if (p.power) return `${knots(p.power)} kn`;
    if (p.kind === 'ballast') return `${coins(pounds(p.mass))} lb`;
    return p.damage ? `Damage ${p.damage}` : 'steadies';
  };

  /** Karte zum Anpassen: Bild, Name, Unterzeile */
  const option = (key: string, on: boolean, picture: HTMLElement, name: string, tag: HTMLElement, change: Trim, viewed = false) => h('button.card', {
    type: 'button', 'data-option': key, 'data-on': on ? '' : undefined, 'data-view': viewed ? '' : undefined, 'aria-pressed': String(on),
    onclick: () => builder.adjust(change, all && !('size' in change))
  }, picture, h('strong', null, name), tag);
  const hex = (color: number) => `#${COLORS[color]!.hex.toString(16).padStart(6, '0')}`;
  const drawOptions = (item: { readonly id: PartId } & Trim) => {
    const { id } = item;
    const { steps } = partById(id)!;
    const can = (t: Topic) => (t === 'size' ? !!steps && !all : t !== 'metal' || all || hasMetal(id));
    if (!can(topic!)) topic = 'color';
    tabs.replaceChildren(...TOPICS.map((t) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(t === topic), disabled: !can(t),
      onclick: () => {
        topic = t;
        if (builder.trial) builder.adjust({}, all);
        draw();
        reveal();
      }
    }, t === 'size' ? (isFin(id) ? 'Span' : 'Length') : TOPIC_NAMES[t])));
    const items = all ? builder.shown.flatMap((s): ({ readonly id: PartId } & Trim)[] => [s, ...s.fins]) : [item];
    const same = (test: (x: { readonly id: PartId } & Trim) => boolean) => items.every(test);
    const list: HTMLElement[] = [];
    const blank = () => h('span.tag', null, '');
    if (topic === 'color') COLORS.forEach((c, i) => list.push(option(`color-${i}`, same((x) => (x.color ?? 0) === i),
      h('i.swatch', { 'data-plain': i ? undefined : '', style: i ? `--c:${hex(i)}` : '' }), c.name, blank(), { color: i })));
    if (topic === 'wrap') WRAPS.forEach((name, i) => list.push(option(`wrap-${i}`, same((x) => (x.wrap ?? 0) === i),
      h('i.swatch', { 'data-wrap': i, style: item.color ? `--c:${hex(item.color)}` : '' }), name, blank(), { wrap: i })));
    if (topic === 'metal') {
      const fits = items.filter((x) => hasMetal(x.id));
      const card = (metal: Metal | undefined, name: string, does: string) => {
        const viewed = !!metal && builder.trial === metal;
        const owned = !metal || save.metals.includes(metal);
        const price = metal ? METALS[metal].price : 0;
        const poor = save.coins < price;
        const tag = owned ? h('span.tag', null, does)
          : viewed ? h(poor ? 'span.tag.poor' : 'span.tag.buy', null, poor ? `Need ${money(price - save.coins)}` : 'Buy')
          : h(poor ? 'span.tag.price.dear' : 'span.tag.price', null, money(price));
        list.push(option(metal ?? 'alu', !viewed && fits.every((x) => x.metal === metal), h('i.swatch', { 'data-metal': metal ?? 'alu' }), name, tag, { metal }, viewed));
      };
      card(undefined, 'Aluminum', 'standard');
      card('steel', METALS.steel.name, 'heavy, tough');
      card('carbon', METALS.carbon.name, 'light, fragile');
    }
    if (topic === 'size' && steps) {
      const [lo, hi] = steps;
      for (let size = lo; size <= hi; size++) {
        const next = { ...item, size };
        const on = (item.size ?? 0) === size;
        if (isFin(id)) {
          const p = finOf(next as { id: FinId });
          const part = Math.round(spanOf(size) * 100);
          list.push(option(`size-${size}`, on, h('i.span', { style: `--s:${spanOf(size) / spanOf(hi)}` }), `${part} %`, h('span.tag', null, `${coins(pounds(p.mass))} lb`), { size }));
        } else {
          const p = sectionOf(next as { id: SectionId });
          const what = p.range ? `${range(p.range)} yd` : `Damage ${p.damage}`;
          const top = sectionOf({ ...next, size: hi } as { id: SectionId }).length;
          list.push(option(`size-${size}`, on, h('i.long', { style: `--s:${p.length / top}` }), `${feet(p.length).toFixed(1)} ft`, h('span.tag', null, what), { size }));
        }
      }
    }
    cards.replaceChildren(...list);
  };

  const drawCards = () => {
    const { chosen } = builder;
    if (topic && !chosen) topic = null;
    cards.toggleAttribute('data-tune', !!topic);
    if (topic && chosen) return drawOptions(chosen);
    tabs.replaceChildren(...SHELVES.map((s) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(s === shelf),
      onclick: () => {
        shelf = s;
        cards.scrollLeft = 0;
        if (builder.preview) builder.clear();
        else draw();
      }
    }, SHELF_NAMES[s])));
    const used = partsIn(builder.shown);
    const { preview } = builder;
    const list = partsOf(shelf);
    cards.replaceChildren(...list.map((part) => {
      const owned = save.owned.includes(part.id);
      const on = owned && used.includes(part.id);
      const viewed = preview === part.id;
      const poor = save.coins < part.price;
      let tag: HTMLElement;
      if (owned) tag = h('span.tag', null, gist(part.id));
      else if (viewed) tag = h(poor ? 'span.tag.poor' : 'span.tag.buy', null, poor ? `Need ${money(part.price - save.coins)}` : 'Buy');
      else tag = h(poor ? 'span.tag.price.dear' : 'span.tag.price', null, money(part.price));
      return h('button.card', {
        type: 'button', 'data-part': part.id, 'data-on': on ? '' : undefined, 'data-view': viewed ? '' : undefined,
        'data-off': owned ? undefined : '', onpointerdown: press(part.id), onclick: tapped(part.id)
      }, thumbs[part.id] ? h('img', { src: thumbs[part.id], alt: '', draggable: 'false' }) : h('span.blank'), h('strong', null, part.name), tag);
    }));
  };

  const drawGoal = () => {
    const duty = hooks.duty();
    const lacking = missing(save.design);
    centralButton.replaceChildren(...(duty ? ['Strike missions'] : [icons.radar(), 'CIC']));
    if (duty) {
      const stats = statsOf(builder.shown);
      const reach = reachOf(stats.range);
      const hits = hitsFor(duty.hp, stats.damage);
      goal.replaceChildren(h('span'), h('div.ship.need', null,
        h('strong', null, duty.title),
        h('small', null, h('span', { class: reach < duty.range ? 'far' : '' }, `${range(reach)} of ${range(duty.range)} yd`)),
        h('small', null, h('span', { class: hits > duty.hits ? 'far' : '' }, Number.isFinite(hits) ? `${duty.toughest}: ${hits} hits, max ${duty.hits}` : 'No warhead'))), h('span'));
      start.disabled = !!lacking;
      start.textContent = lacking ?? 'Back to CIC';
      return;
    }
    const ship = SHIPS[target]!;
    const open = isUnlocked(save, ship.id);
    const { range: far, damage } = statsOf(builder.shown);
    const hits = hitsFor(ship.hp, damage);
    const enough = hits <= ship.missiles;
    const step = (d: number) => () => {
      target = Math.min(SHIPS.length - 1, Math.max(0, target + d));
      const id = SHIPS[target]!.id;
      if (isUnlocked(save, id)) {
        save.target = id;
        hooks.changed();
      }
      drawGoal();
    };
    goal.replaceChildren(
      h('button.step', { type: 'button', 'aria-label': 'Smaller ship', disabled: target === 0, onclick: step(-1) }, icons.left()),
      h('div.ship', { 'data-locked': open ? undefined : '' },
        ships[ship.id] ? h('img', { src: ships[ship.id], alt: '' }) : h('span.blank'),
        h('strong', null, ship.name),
        open
          ? h('small', null, h('span', { class: enough ? '' : 'far' }, !Number.isFinite(hits) ? 'No warhead' : enough ? `${hits} hit${hits > 1 ? 's' : ''} to sink` : `${hits} hits, only ${ship.missiles} missiles`),
            ' · ', h('span', { class: far < ship.distance ? 'far' : '' }, `${range(ship.distance)} yd`))
          : h('small', null, icons.lock(), `First: ${SHIPS[target - 1]!.name}`),
        h('span.pips', null, ...SHIPS.map((s, i) => h('i', { 'data-now': i === target ? '' : undefined, 'data-done': save.sunk[s.id] ? '' : undefined })))),
      h('button.step', { type: 'button', 'aria-label': 'Larger ship', disabled: target === SHIPS.length - 1, onclick: step(1) }, icons.right()));
    const lack = missing(save.design);
    start.disabled = !open || !!lack;
    // angesehenes Teil fliegt nicht mit, solange es nicht gekauft ist
    const extra = builder.preview ? partById(builder.preview)!.name : builder.trial && METALS[builder.trial].name;
    start.textContent = open && lack ? lack : extra ? `Launch without ${extra}` : 'Launch';
  };

  const drawBar = () => {
    const { chosen } = builder;
    bar.hidden = !chosen;
    undoButton.disabled = !builder.canUndo;
    if (!chosen) return;
    const { id } = chosen;
    const { name } = partById(id)!;
    const fixed = !isFin(id) && ['nose', 'engine'].includes(sectionPart(id).kind);
    label.textContent = name;
    one.textContent = name;
    one.setAttribute('aria-pressed', String(!all));
    every.setAttribute('aria-pressed', String(all));
    for (const el of [label, tuneButton, removeButton]) el.hidden = !!topic;
    for (const el of [scope, doneButton]) el.hidden = !topic;
    for (const [button, way] of [[before, -1], [after, 1]] as const) {
      button.hidden = fixed || !!topic;
      button.disabled = !builder.canNudge(way);
    }
  };

  const draw = () => {
    purse.replaceChildren(money(save.coins));
    const tilt = save.steering === 'tilt';
    steerButton.replaceChildren(tilt ? icons.tilt() : icons.finger(), tilt ? 'Tilt' : 'Touch');
    soundButton.replaceChildren(save.sound ? icons.sound() : icons.mute());
    soundButton.setAttribute('aria-label', save.sound ? 'Sound off' : 'Sound on');
    steerButton.setAttribute('aria-label', `Steering: ${tilt ? 'Tilt' : 'Touch'}`);
    if (topic && !builder.chosen && !builder.holding) topic = null;
    drawStats();
    drawBar();
    root.toggleAttribute('data-holding', builder.holding);
    // beim Umstecken bleibt das Regal stehen, sonst verliert der Finger seine Karte
    if (!builder.holding) drawCards();
    drawGoal();
  };
  draw();

  return {
    root,
    builder,
    draw,
    frame() {
      builder.frame();
      const { weight: w, air: a } = hooks.workshop.marks();
      weight.style.transform = `translate(${w.x.toFixed(1)}px, ${w.y.toFixed(1)}px)`;
      air.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
    },
    refresh() {
      topic = null;
      builder.clear();
      target = SHIPS.findIndex((s) => s.id === save.target);
      draw();
    },
    setThumbs(p, s) {
      thumbs = p;
      ships = s;
      draw();
    },
    free() {
      const s = side.getBoundingClientRect();
      const t = purse.getBoundingClientRect();
      const wide = s.left > innerWidth * 0.3;
      return wide
        ? { x: 0, y: t.bottom, width: s.left, height: innerHeight - t.bottom - 12 }
        : { x: 0, y: t.bottom, width: innerWidth, height: Math.max(80, s.top - t.bottom) };
    },
    note
  };
}

