/** Hangardeck: Flugzeug wählen, lackieren, Bordnummer und Heckkennung aufspritzen. Das Bild dahinter malt src/models/hangar.ts. */
import { feet, knots, num, pounds } from '../core/units.ts';
import { JETS, type JetDef, type JetTier } from '../core/jets.ts';
import { cleanNumber, cleanTail, LIVERY, lookOf, PAINTS, paintOpen, type JetLook, type PaintId } from '../core/livery.ts';
import { jetsOf } from '../core/research.ts';
import type { Save } from '../core/save.ts';
import { swatch } from '../models/jet-look.ts';
import { jetPaint } from '../models/jets.ts';
import { h, icons } from './dom.ts';
import './hangar.css';

export interface HangarSheet { root: HTMLElement; begin(): void; clear(): void; key(code: string): boolean; free(): { x: number; y: number; width: number; height: number } }
interface Hooks {
  save: Save;
  carrier(): JetDef;
  /** Flugzeug zeigen */
  show(tier: JetTier): void;
  dress(look: JetLook): void;
  /** Spielstand sichern */
  changed(): void;
  lab(tier: JetTier): void;
  leave(): void;
  heard(kind: 'click' | 'type' | 'hatch'): void;
}
const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

export function createHangarSheet(hooks: Hooks): HangarSheet {
  const { save } = hooks;
  let seen: JetTier = 0;
  const list = h('nav.planes', { 'aria-label': 'Aircraft' });
  const facts = h('dl.hangar-facts');
  const coats = h('div.coats', { role: 'group', 'aria-label': 'Paint' });
  const input = (label: string, clean: (text: string) => string, key: 'number' | 'tail') => {
    const field = h('input', {
      type: 'text', 'aria-label': label, autocomplete: 'off', spellcheck: 'false',
      oninput: () => {
        field.value = clean(field.value);
        save.livery = { ...(save.livery ?? LIVERY), [key]: field.value };
        hooks.dress(lookOf(save, seen));
        hooks.changed();
      },
      onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === 'Escape') field.blur(); }
    }) as HTMLInputElement;
    return field;
  };
  const number = input('Side number', cleanNumber, 'number');
  const tail = input('Tail code', cleanTail, 'tail');
  const fly = h('button.go', { type: 'button', 'data-primary': true, onclick: () => take() });
  const name = h('h2');
  const side = h('section.bay', null, name, facts, h('h3', null, 'Paint'), coats,
    h('div.marks', null, h('label', null, h('span', null, 'Side number'), number), h('label', null, h('span', null, 'Tail code'), tail)), fly);
  const root = h('div.hangar', { hidden: true }, h('header.top', null, h('button.round', { type: 'button', 'aria-label': 'Back', onclick: () => hooks.leave() }, icons.left()), h('h1', null, 'Hangar')), list, side);

  const take = () => {
    const mine = jetsOf(save);
    if (!mine.includes(seen)) return hooks.lab(seen);
    if (hooks.carrier().tier !== seen) {
      if (seen === mine.at(-1)) delete save.plane;
      else save.plane = seen;
      hooks.heard('hatch');
      hooks.changed();
    }
    hooks.leave();
  };
  const look = (tier: JetTier) => {
    seen = tier;
    hooks.heard('click');
    hooks.show(tier);
    draw();
  };
  const paint = (id: PaintId) => {
    const all = { ...save.paint };
    if (id === 'factory') delete all[seen];
    else all[seen] = id;
    if (Object.keys(all).length) save.paint = all;
    else delete save.paint;
    hooks.heard('click');
    hooks.dress(lookOf(save, seen));
    hooks.changed();
    draw();
  };
  const draw = () => {
    const mine = jetsOf(save);
    const flying = hooks.carrier().tier;
    const jet = JETS.find((j) => j.tier === seen)!;
    const owned = mine.includes(seen);
    list.replaceChildren(...JETS.map((j) => h('button', { type: 'button', 'data-tier': j.tier, 'aria-pressed': String(j.tier === seen), 'data-dark': !mine.includes(j.tier), onclick: () => look(j.tier) },
      h('b', null, j.name), h('small', null, mine.includes(j.tier) ? (j.tier === flying ? 'On duty' : String(j.year)) : icons.lock(), mine.includes(j.tier) ? null : ` ${j.year}`))));
    name.textContent = jet.name;
    const { mass, length } = jet.carry;
    const rows: [string, string][] = [
      ['Drop speed', `${knots(jet.speed)} kn`],
      ['Racks', String(jet.rails)],
      ['Max load', Number.isFinite(mass) ? `${num(pounds(mass))} lb` : 'Anything'],
      ['Max length', Number.isFinite(length) ? `${feet(length).toFixed(1)} ft` : 'Anything'],
      ...((jet.sneak ?? 0) > 0.4 ? [['Radar', 'Hard to see'] as [string, string]] : [])
    ];
    facts.replaceChildren(...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]));
    const now = save.paint?.[seen] ?? 'factory';
    coats.replaceChildren(...PAINTS.map((p) => {
      const open = owned && paintOpen(p, mine);
      const [top, second, belly] = swatch(p.id, jetPaint(seen)).map(css);
      return h('button', { type: 'button', 'data-paint': p.id, 'aria-pressed': String(now === p.id), disabled: !open, title: open ? p.name : `Comes with aircraft of ${p.year}`, onclick: () => paint(p.id) },
        h('i', { style: `background: linear-gradient(${belly}, ${belly}) 0 100% / 100% 34% no-repeat, linear-gradient(115deg, ${top} 0 34%, ${second} 34% 62%, ${top} 62%)` }), h('span', null, p.name));
    }));
    const text = save.livery ?? LIVERY;
    if (document.activeElement !== number) number.value = text.number;
    if (document.activeElement !== tail) tail.value = text.tail;
    number.disabled = tail.disabled = !owned;
    fly.textContent = !owned ? 'Research' : seen === flying ? 'Done' : 'Fly this one';
  };

  return {
    root,
    begin() {
      root.hidden = false;
      seen = hooks.carrier().tier;
      hooks.show(seen);
      draw();
    },
    clear() { root.hidden = true; },
    key(code) {
      if (code === 'Escape' || code === 'KeyH') hooks.leave();
      else if (code === 'ArrowUp' || code === 'ArrowDown') {
        const next = JETS[JETS.findIndex((j) => j.tier === seen) + (code === 'ArrowUp' ? -1 : 1)];
        if (next) look(next.tier);
      } else return false;
      return true;
    },
    free() {
      const a = list.getBoundingClientRect();
      const b = side.getBoundingClientRect();
      return { x: a.right, y: 56, width: Math.max(1, b.left - a.right), height: innerHeight - 56 };
    }
  };
}
