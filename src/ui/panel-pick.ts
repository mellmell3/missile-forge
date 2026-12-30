/** Werkbank: Leiste am gewählten Teil */
import { type Design, type LinkId, LINKS, piecesIn } from '../core/design.ts';
import {
  aimsOf, COLORS, DECALS, DROPS, type FinId, FUZES, hasDecal, hasMetal, isFin, type Metal, METALS, partById, ringOf, RINGS, type SectionId, sectionOf,
  sectionPart, spanOf, type Trim, WRAPS
} from '../core/parts.ts';
import { knows, techOfMetal } from '../core/research.ts';
import { SCALE } from '../core/rocket.ts';
import { isSat } from '../core/satellites.ts';
import type { Save } from '../core/save.ts';
import { feet, nmi, range } from '../core/units.ts';
import { type Builder, degrees } from './builder.ts';
import { coins, h, icons, money } from './dom.ts';
import type { Hooks, Piece } from './panel.ts';

/** Leiste am gewählten Teil: einstellen und lackieren */
export function createPick({ hooks, builder, pick, space, save, sheetOf, stow, draw }: {
  hooks: Hooks; builder: Builder; pick: HTMLElement; space: boolean; save: Save; sheetOf(item: Piece): [string, string][]; stow(chunk: Design | null): void; draw(): void;
}) {
  /** Lack, Muster und Material für die ganze Rakete */
  let all = false;
  /** offene Seite der Leiste am gewählten Teil */
  let page: 'tune' | 'paint' = 'tune';
  // ───────────── Gewähltes Teil ─────────────
  const drawPick = () => {
    const item = builder.chosen;
    pick.hidden = !item;
    if (!item) return;
    const { id } = item;
    const part = partById(id)!;
    const fixed = !isFin(id) && ['nose', 'engine'].includes(sectionPart(id).kind);
    const set = (change: Trim, whole = false) => () => builder.adjust(change, whole);
    const small = (name: string, icon: HTMLElement, go: () => void, off = false) => h('button.step', { type: 'button', 'aria-label': name, title: name, disabled: off, onclick: go }, icon);
    const line = (name: string, value: string, ...body: HTMLElement[]) => h('div.line', null, h('span.name', null, name), h('span.choice', null, ...body), h('b', null, value));
    /** Reihe kleiner Stufen, gefüllt bis zum gewählten Wert */
    const scale = (name: string, key: string, values: readonly number[], now: number, text: (v: number) => string, change: (v: number) => Trim) => {
      const at = values.indexOf(now);
      return line(name, text(now), ...values.map((v, i) => h('button.notch', {
        type: 'button', 'data-option': `${key}-${v}`, 'data-fill': i <= at ? '' : undefined, 'data-on': i === at ? '' : undefined, 'aria-label': `${name} ${text(v)}`, title: text(v), onclick: set(change(v))
      })));
    };
    const rows: HTMLElement[] = [];
    if (part.steps) {
      const [lo, hi] = part.steps;
      const values = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
      const text = (size: number) => (isFin(id) ? `${Math.round(spanOf(size) * 100)} %` : `${(feet(sectionOf({ ...item, size } as Piece & { id: SectionId }).length) * (space ? SCALE : 1)).toFixed(space ? 0 : 1)} ft`);
      rows.push(scale(isFin(id) ? 'Span' : 'Length', 'size', values, item.size ?? 0, text, (size) => ({ size })));
    }
    if (part.kind === 'tank') rows.push(scale('Fuel', 'fill', [3, 2, 1, 0], item.fill ?? 0, (v) => `${100 - v * 25} %`, (fill) => ({ fill })));
    if (id === 'sat-8') rows.push(line('Orbit', `${coins(nmi(sectionOf(item as Piece & { id: SectionId }).far ?? sectionPart('sat-8').orbit!))} nmi`, ...[0, 1].map((v) => h('button.chip', { type: 'button', 'data-option': `high-${v}`, 'data-on': (item.high ?? 0) === v ? '' : undefined, onclick: set({ high: v }) }, v ? 'High' : 'Low'))));
    else if (isSat(id)) rows.push(scale('Solar', 'cells', [0, 1, 2], item.cells ?? 0, (v) => (v ? `+${v * 2} watches` : 'small'), (cells) => ({ cells })));
    if (part.kind === 'engine') rows.push(scale('Thrust', 'limit', [4, 3, 2, 1, 0], item.limit ?? 0, (v) => `${100 - v * 10} %`, (limit) => ({ limit })));
    /** was man an einen Seitenträger legt: an oder aus */
    const link = (name: string, id: LinkId, on: string) => {
      const key = LINKS[id];
      if (part.kind === 'arm' && save.owned.includes(id)) rows.push(line(name, item[key] ? on : 'none',
        ...[0, 1].map((v) => h('button.chip', { type: 'button', 'data-option': `${key}-${v}`, 'data-on': (item[key] ?? 0) === v ? '' : undefined, onclick: set({ [key]: v }) }, v ? 'On' : 'Off'))));
    };
    link('Fuel line', 'line-1', 'to the core');
    link('Strut', 'strut-1', 'braced');
    if (isFin(id) && id !== 'wing-4') {
      const ring = item as Piece & { id: FinId };
      rows.push(line('Symmetry', `${ringOf(ring)} ×`, ...RINGS.map((n) => h('button.chip', { type: 'button', 'data-option': `count-${n}`, 'data-on': ringOf(ring) === n ? '' : undefined, onclick: set({ count: n, turn: undefined }) }, String(n)))));
      rows.push(line('Angle', `${degrees(ring)}°`, small('Turn left (Q)', icons.minus(), () => builder.spin(-1)), small('Turn right (E)', icons.plus(), () => builder.spin(1))));
    } else if (!isFin(id)) rows.push(line('Angle', `${item.turn ?? 0}°`, small('Turn left (Q)', icons.minus(), () => builder.spin(-1)), small('Turn right (E)', icons.plus(), () => builder.spin(1)),
      ...(builder.flips ? [h('button.chip', { type: 'button', 'data-option': 'flip', 'data-on': item.flip ? '' : undefined, title: 'Front to back (A)', onclick: () => builder.flip() }, 'Flip')] : [])));
    /** wenige Möglichkeiten mit Namen, über die ganze Breite */
    const words = (name: string, key: 'fuze' | 'aim', list: readonly number[], text: readonly string[], about: readonly string[]) => rows.push(h('div.line.words', null, h('span.name', null, name), h('span.choice', null,
      ...list.map((v) => h('button.chip', { type: 'button', 'data-option': `${key}-${v}`, 'data-on': (item[key] ?? 0) === v ? '' : undefined, title: about[v]!, onclick: set({ [key]: v }) }, text[v]!)))));
    if (part.kind === 'bus') rows.push(scale('Lets go', 'drop', [0, 1, 2, 3], item.drop ?? 0, (v) => `${range(DROPS[v + 1]!)} yd`, (drop) => ({ drop })));
    if (part.kind === 'split' && !space) rows.push(scale('Drops', 'drop', [0, 4, 3, 2, 1], item.drop ?? 0, (v) => (v ? `${range(DROPS[v]!)} yd` : 'empty'), (drop) => ({ drop })));
    if (part.kind === 'nose' && !space) words('Fuze', 'fuze', [0, 1, 2], FUZES, ['Goes off on contact', 'Goes off deep inside. Passes through small boats', 'Goes off close by. Less damage, clears the deck']);
    if (aimsOf(id).length) words('Aims at', 'aim', aimsOf(id), ['Center', 'Low', 'Engine', 'Bridge'], ['Middle of the ship', 'Waterline', 'Engine room', 'Bridge']);
    const tuned = rows.splice(0);
    const items: readonly Piece[] = all ? piecesIn(builder.shown) : [item];
    const same = (test: (x: Piece) => boolean) => items.every(test);
    const hex = (color: number) => `#${COLORS[color]!.hex.toString(16).padStart(6, '0')}`;
    const swatch = (key: string, on: boolean, look: Record<string, unknown>, name: string, change: Trim, extra: Record<string, unknown> = {}) =>
      h('button.dab', { type: 'button', 'data-option': key, 'data-on': on ? '' : undefined, 'aria-label': name, title: name, onclick: set(change, all), ...extra }, h('i.swatch', look));
    const named = (list: readonly string[]) => (list.length === 1 ? list[0]! : 'mixed');
    const paint = COLORS.findIndex((_, i) => same((x) => (x.color ?? 0) === i));
    const wrap = WRAPS.findIndex((_, i) => same((x) => (x.wrap ?? 0) === i));
    rows.push(line('Paint', named(paint < 0 ? [] : [COLORS[paint]!.name]), ...COLORS.map((c, i) => swatch(`color-${i}`, i === paint, { 'data-plain': i ? undefined : '', style: i ? `--c:${hex(i)}` : '' }, c.name, { color: i }))));
    rows.push(line('Pattern', named(wrap < 0 ? [] : [WRAPS[wrap]!]), ...WRAPS.map((name, i) => swatch(`wrap-${i}`, i === wrap, { 'data-wrap': i, style: item.color ? `--c:${hex(item.color)}` : '' }, name, { wrap: i }))));
    if (item.wrap) rows.push(line('2nd color', item.tint ? COLORS[item.tint]!.name : 'auto', ...COLORS.map((c, i) => swatch(`tint-${i}`, i === (item.tint ?? 0), { 'data-plain': i ? undefined : '', style: i ? `--c:${hex(i)}` : '' }, i ? c.name : 'Automatic', { tint: i }))));
    if (hasDecal(id)) {
      const n = item.decal ?? 0;
      const serial = item.serial ?? 1;
      const turn = (d: number) => set({ decal: (n + d + DECALS.length) % DECALS.length });
      rows.push(line('Marking', DECALS[n]!, small('Previous marking', icons.left(), turn(-1)), small('Next marking', icons.right(), turn(1)),
        ...(n === 1 ? [small('Lower number', icons.minus(), set({ serial: serial > 1 ? serial - 1 : 99 })), h('b.serial', null, String(serial).padStart(2, '0')), small('Higher number', icons.plus(), set({ serial: (serial % 99) + 1 }))] : [])));
    }
    const metal = items.filter((x) => hasMetal(x.id));
    if (metal.length) {
      const kinds: readonly (Metal | undefined)[] = [undefined, ...(Object.keys(METALS) as Metal[])];
      const nameOf = (m: Metal | undefined) => (m ? METALS[m].name : 'Aluminum');
      const now = kinds.find((m) => metal.every((x) => x.metal === m) && !(builder.trial && m !== builder.trial));
      const view = builder.trial;
      const price = view ? METALS[view].price : 0;
      const value = view ? (save.coins < price ? `Need ${money(price - save.coins)}` : `Buy ${money(price)}`) : metal.every((x) => x.metal === now) ? nameOf(now) : 'mixed';
      const row = line('Material', value, ...kinds.map((m) => {
        const owned = !m || save.metals.includes(m);
        const tech = m && !owned && !knows(save, techOfMetal(m)) ? techOfMetal(m) : null;
        if (tech) return h('button.dab', { type: 'button', 'data-option': m, 'data-off': '', 'data-locked': '', title: `${nameOf(m)}: research first`, 'aria-label': `${nameOf(m)}: research first`, onclick: () => hooks.research(tech.id) }, h('i.swatch', { 'data-metal': m }));
        return swatch(m ?? 'alu', !view && metal.every((x) => x.metal === m), { 'data-metal': m ?? 'alu' }, owned ? nameOf(m) : `${nameOf(m)} ${money(METALS[m].price)}`, { metal: m }, { 'data-view': view === m && m ? '' : undefined, 'data-off': owned ? undefined : '' });
      }));
      if (view) row.dataset.deal = save.coins < price ? 'poor' : 'buy';
      rows.push(row);
    }
    const paints = rows.splice(0);
    const now = tuned.length ? page : 'paint';
    pick.replaceChildren(
      h('header', null,
        ...(fixed ? [] : [small('Move forward', icons.left(), () => builder.nudge(-1), !builder.canNudge(-1))]),
        h('strong', null, part.name),
        ...(fixed ? [] : [small('Move aft', icons.right(), () => builder.nudge(1), !builder.canNudge(1))]),
        ...(fixed ? [] : [small('Copy (D)', icons.copy(), () => builder.copy())]),
        ...(isFin(id) ? [] : [small('Save as assembly', icons.store(), () => stow(builder.piece()))]),
        small('Remove', icons.remove(), () => builder.drop()),
        small('Done', icons.close(), () => builder.pick(null))),
      h('p.gist', null, sheetOf(item).map(([a, b]) => `${a} ${b}`).join(' · ')),
      h('div.pages', { role: 'tablist' }, ...(tuned.length ? (['tune', 'paint'] as const) : (['paint'] as const)).map((x) => h('button', { type: 'button', role: 'tab', 'data-page': x, 'aria-selected': String(x === now), onclick: () => { page = x; draw(); } }, x === 'tune' ? 'Tune' : 'Paint'))),
      ...(now === 'tune' ? tuned : [...paints, h('label.whole', null, h('input', { type: 'checkbox', checked: all, onchange: () => { all = !all; draw(); } }), `Same look for the whole ${space ? 'rocket' : 'missile'}`)]));
  };

  /** Schilder: Rumpfteile oben, Kränze unten, abwechselnd hoch, damit sie sich nicht decken */
  return { drawPick };
}
