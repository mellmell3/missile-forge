import { SLOTS, SLOT_NAMES, STAT_KEYS, STAT_MAX, STAT_NAMES, STAT_UNITS, partById, partsOf, statsOf, type Loadout, type PartId, type Slot } from '../core/parts.ts';
import { jetFor } from '../core/jets.ts';
import { buy, equip, isUnlocked, type Save } from '../core/save.ts';
import { SHIPS, type ShipId } from '../core/ships.ts';
import { coins, h, icons } from './dom.ts';

export interface Panel {
  root: HTMLElement;
  /** alles neu zeichnen (nach Kauf, Rückkehr aus dem Einsatz …) */
  refresh(): void;
  /** nur neu zeichnen, die Auswahl bleibt */
  draw(): void;
  setThumbs(parts: Record<PartId, string>, ships: Partial<Record<ShipId, string>>): void;
  /** Bereich, in dem die Rakete frei zu sehen ist */
  free(): { x: number; y: number; width: number; height: number };
  note(text: string): void;
}

interface Hooks {
  save: Save;
  touch: boolean;
  changed(): void;
  show(loadout: Loadout): void;
  start(): void;
  steering(): void;
  sound(): void;
  heard(kind: 'mount' | 'coins'): void;
}

export function createPanel(hooks: Hooks): Panel {
  const { save } = hooks;
  let slot: Slot = 'nose';
  /** angesehenes, noch nicht gekauftes Teil */
  let preview: PartId | null = null;
  let previewAt = 0;
  let thumbs: Partial<Record<PartId, string>> = {};
  let ships: Partial<Record<ShipId, string>> = {};
  let target = SHIPS.findIndex((s) => s.id === save.target);

  const purse = h('div.purse', { 'aria-label': 'Coins' });
  const steerButton = h('button.round', { type: 'button', onclick: () => hooks.steering() });
  const soundButton = h('button.round', { type: 'button', onclick: () => hooks.sound() });
  const top = h('header.top', null, purse, h('div.tools', null, hooks.touch && steerButton, soundButton));
  const stats = h('div.stats');
  const tabs = h('div.tabs', { role: 'tablist' });
  const cards = h('div.cards');
  const goal = h('div.goal');
  const start = h('button.go', { type: 'button', onclick: () => hooks.start() }, 'Start');
  const toast = h('p.toast', { role: 'status', hidden: true });
  const side = h('section.side', null, stats, tabs, cards, goal, start);
  const root = h('div.workshop', null, top, toast, side);
  let toastTimer = 0;

  const shown = (): Loadout => {
    const part = preview && partById(preview);
    return part ? { ...save.loadout, [part.slot]: part.id } : { ...save.loadout };
  };

  const drawStats = () => {
    const now = statsOf(save.loadout);
    const next = statsOf(shown());
    stats.replaceChildren(...STAT_KEYS.map((key) => {
      const diff = next[key] - now[key];
      const low = Math.min(now[key], next[key]) / STAT_MAX[key];
      const high = Math.max(now[key], next[key]) / STAT_MAX[key];
      return h('div.stat', null,
        h('span.name', null, STAT_NAMES[key]),
        h('span.value', { 'data-diff': diff > 0 ? 'up' : diff < 0 ? 'down' : undefined },
          `${coins(next[key])}${STAT_UNITS[key] && ` ${STAT_UNITS[key]}`}`),
        h('span.bar', null,
          h('i', { style: `width:${Math.min(100, high * 100)}%`, class: diff > 0 ? 'up' : diff < 0 ? 'down' : '' }),
          h('b', { style: `width:${Math.min(100, low * 100)}%` })));
    }));
  };

  const note = (text: string) => {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 2600);
  };

  const pick = (id: PartId) => {
    if (save.owned.includes(id)) {
      preview = null;
      if (save.loadout[slot] !== id) hooks.heard('mount');
      equip(save, id);
      hooks.changed();
    } else if (preview === id) {
      // Doppeltipp soll nicht aus Versehen kaufen
      if (performance.now() - previewAt < 400) return;
      const before = jetFor(save.owned);
      if (!buy(save, id)) return;
      preview = null;
      hooks.heard('coins');
      hooks.heard('mount');
      hooks.changed();
      const jet = jetFor(save.owned);
      if (jet !== before) note(`Neuer Jet: ${jet.name}`);
    } else {
      preview = id;
      previewAt = performance.now();
    }
    hooks.show(shown());
    draw();
  };

  const drawCards = () => {
    tabs.replaceChildren(...SLOTS.map((s) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(s === slot),
      onclick: () => {
        slot = s;
        if (preview) {
          preview = null;
          hooks.show(shown());
        }
        draw();
      }
    }, SLOT_NAMES[s])));
    cards.replaceChildren(...partsOf(slot).map((part) => {
      const owned = save.owned.includes(part.id);
      const on = owned && !preview && save.loadout[slot] === part.id;
      const viewed = preview === part.id;
      const poor = save.coins < part.price;
      let tag: HTMLElement;
      if (owned) tag = h('span.tag', null, save.loadout[slot] === part.id ? 'Montiert' : 'Montieren');
      else if (viewed) tag = h(poor ? 'span.tag.poor' : 'span.tag.buy', null, poor ? `Noch ${coins(part.price - save.coins)}` : 'Kaufen');
      else tag = h(poor ? 'span.tag.price.dear' : 'span.tag.price', null, icons.coin(), coins(part.price));
      return h('button.card', {
        type: 'button', 'data-part': part.id, 'data-on': on ? '' : undefined, 'data-view': viewed ? '' : undefined,
        'data-off': owned ? undefined : '', onclick: () => pick(part.id)
      }, thumbs[part.id] ? h('img', { src: thumbs[part.id], alt: '' }) : h('span.blank'), h('strong', null, part.name), tag);
    }));
  };

  const drawGoal = () => {
    const ship = SHIPS[target]!;
    const open = isUnlocked(save, ship.id);
    const range = statsOf(shown()).range;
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
      h('button.step', { type: 'button', 'aria-label': 'Kleineres Schiff', disabled: target === 0, onclick: step(-1) }, icons.left()),
      h('div.ship', { 'data-locked': open ? undefined : '' },
        ships[ship.id] ? h('img', { src: ships[ship.id], alt: '' }) : h('span.blank'),
        h('strong', null, ship.name),
        open
          ? h('small', null, `Stärke ${coins(ship.hp)} · `, h('span', { class: range < ship.distance ? 'far' : '' }, `${coins(ship.distance)} m`))
          : h('small', null, icons.lock(), `Zuerst ${SHIPS[target - 1]!.name}`),
        h('span.pips', null, ...SHIPS.map((s, i) => h('i', { 'data-now': i === target ? '' : undefined, 'data-done': save.sunk[s.id] ? '' : undefined })))),
      h('button.step', { type: 'button', 'aria-label': 'Grösseres Schiff', disabled: target === SHIPS.length - 1, onclick: step(1) }, icons.right()));
    start.disabled = !open;
    // angesehenes Teil fliegt nicht mit, solange es nicht gekauft ist
    start.textContent = preview ? `Start ohne ${partById(preview)!.name}` : 'Start';
  };

  const draw = () => {
    purse.replaceChildren(icons.coin(), coins(save.coins));
    const tilt = save.steering === 'tilt';
    steerButton.replaceChildren(tilt ? icons.tilt() : icons.finger(), tilt ? 'Neigen' : 'Finger');
    soundButton.replaceChildren(save.sound ? icons.sound() : icons.mute());
    soundButton.setAttribute('aria-label', save.sound ? 'Ton aus' : 'Ton an');
    steerButton.setAttribute('aria-label', `Steuerung: ${tilt ? 'Neigen' : 'Finger'}`);
    drawStats();
    drawCards();
    drawGoal();
  };
  draw();

  return {
    root,
    draw,
    refresh() {
      preview = null;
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

