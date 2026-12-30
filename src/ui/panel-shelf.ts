/** Werkbank: Regal links mit Reitern, Suche, Karten und Datenblatt */
import { kitName, lacking, silhouette, wareName } from '../core/blueprint.ts';
import { balanceOf, type Design, lengthOf, partsIn } from '../core/design.ts';
import { type BenchTools, FIRST_PART, guideStep } from '../core/first-day.ts';
import { LORE, onBench, partById, type PartId, PARTS, partsOf, type Shelf, SHELVES } from '../core/parts.ts';
import { regionById } from '../core/regions.ts';
import { inTime, knows, techOf } from '../core/research.ts';
import { SCALE } from '../core/rocket.ts';
import { keep, type Save } from '../core/save.ts';
import { feet, pounds } from '../core/units.ts';
import type { Builder } from './builder.ts';
import { coins, h, icons, money } from './dom.ts';
import type { Hooks, Piece, Seen } from './panel.ts';

/** Regal links: Reiter, Suche, Karten und das Datenblatt daneben */
export function createShelf({ hooks, save, builder, space, proto, names, kits, seen, tools, gist, sheetOf, note, draw }: {
  hooks: Hooks; save: Save; builder: Builder; space: boolean; proto: boolean; names: Record<Shelf, string>; kits: 'kits' | 'rocketKits'; seen: Seen; tools(): BenchTools;
  gist(id: PartId): string; sheetOf(item: Piece): [string, string][]; note(text: string): void; draw(): void;
}) {
  let shelf: Shelf | 'kits' = !space && !proto && guideStep(save, 'build') === 'part' ? partById(FIRST_PART)!.shelf : 'nose';
  let wanted = '';
  // ───────────── Regal ─────────────
  const search = h('input.search', { type: 'search', placeholder: 'Search parts', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Search parts' });
  search.oninput = () => { wanted = search.value.trim().toLowerCase(); drawCards(); };
  search.onkeydown = (e) => { if (e.key === 'Escape') { search.value = wanted = ''; search.blur(); drawCards(); } };
  const tabs = h('div.tabs', { role: 'tablist' });
  const cards = h('div.cards');
  const where = h('h1.where', null, space ? 'Rocket assembly' : proto ? 'Prototype shop' : 'Workbench');
  const catalog = h('aside.catalog', null, where, tabs, search, cards);
  const leaflet = h('div.leaflet', { hidden: true });
  /** Karte: antippen steckt an, ziehen nimmt das Teil in die Hand */
  let pull: { what: PartId | Design; pointer: number; x: number; y: number } | null = null;
  /** gezogen: der Klick beim Loslassen zählt nicht */
  let pulled = false;
  window.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.pointer || Math.hypot(e.clientX - pull.x, e.clientY - pull.y) < 8) return;
    pulled = true;
    const { what } = pull;
    pull = null;
    leaflet.hidden = true;
    if (typeof what === 'string') builder.take(what, e);
    else builder.takeKit(what, e);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, () => {
    pull = null;
    // der Klick folgt gleich nach dem Loslassen
    if (pulled) setTimeout(() => { pulled = false; }, 0);
  });
  const press = (what: PartId | Design) => (e: PointerEvent) => {
    if (e.button > 0) return;
    pull = { what, pointer: e.pointerId, x: e.clientX, y: e.clientY };
    // sonst bleibt der Finger an der Karte hängen, auch wenn sie neu gezeichnet wird
    if (e.target instanceof Element && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
  };

  /** Baugruppe in die Schublade legen und dort zeigen */
  const stow = (chunk: Design | null) => {
    if (!chunk?.length) return;
    const name = kitName(chunk, save[kits].map((k) => k.name));
    if (!keep(save, { name, design: chunk }, kits)) return note('Drawer is full');
    shelf = 'kits';
    search.value = wanted = '';
    hooks.heard('mount');
    hooks.changed();
    draw();
    note(`Saved: ${name}`);
    cards.lastElementChild?.scrollIntoView({ block: 'nearest' });
  };

  const table = (rows: readonly [string, string][]) => h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]));
  /** Datenblatt neben der Karte */
  const read = (id: PartId) => (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || pull || builder.holding) return;
    const owned = save.owned.includes(id);
    const tech = techOf(id);
    const { loot } = partById(id)!;
    leaflet.replaceChildren(h('strong', null, partById(id)!.name), h('p', null, LORE[id][1]), table(sheetOf({ id })), ...(owned ? [] : [h('p.price', null, loot ? `Sink ${regionById(loot).boss.name} to capture it` : knows(save, tech) ? money(partById(id)!.price) : `Research ${tech.name}`)]));
    leaflet.hidden = false;
    const card = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const box = catalog.getBoundingClientRect();
    leaflet.style.left = `${box.right + 8}px`;
    leaflet.style.top = `${Math.max(60, Math.min(innerHeight - leaflet.offsetHeight - 12, card.top))}px`;
  };

  const picture = (d: Design, least = 460): HTMLElement => {
    const { body, fins, length } = silhouette(d);
    const box = h('span.outline');
    const long = Math.max(least, length * 100);
    box.innerHTML = `<svg viewBox="-6 -86 ${long + 12} 172" aria-hidden="true"><path d="${fins}" class="f"/><path d="${body}"/></svg>`;
    return box;
  };
  // ───────────── Regal ─────────────
  const drawCards = () => {
    const { basics } = tools();
    tabs.replaceChildren(...SHELVES.filter((s) => basics || s !== 'stage').map((s) => h('button', {
      type: 'button', role: 'tab', 'data-shelf': s, 'aria-selected': String(!wanted && s === shelf),
      onclick: () => {
        shelf = s;
        search.value = wanted = '';
        cards.scrollTop = 0;
        if (builder.preview) builder.clear();
        else draw();
      }
    }, names[s])), !basics ? '' : h('button', {
      type: 'button', role: 'tab', 'data-shelf': 'kits', 'aria-selected': String(!wanted && shelf === 'kits'),
      onclick: () => {
        shelf = 'kits';
        search.value = wanted = '';
        if (builder.preview) builder.clear();
        else draw();
      }
    }, 'Assemblies'));
    const kitCards = save[kits].filter((k) => (wanted ? k.name.toLowerCase().includes(wanted) : shelf === 'kits')).map((k) => h('div.kit', null,
      h('button.part-card', { type: 'button', 'data-kit': k.name, title: k.name, disabled: lacking(k.design, save).length > 0, onpointerdown: press(k.design), onclick: () => { if (!pulled) builder.place(k.design); } },
        picture(k.design, 330), h('strong', null, k.name),
        h('span.tag', null, lacking(k.design, save).length ? `Needs ${lacking(k.design, save).map(wareName).join(', ')}` : `${coins(pounds(balanceOf(k.design).mass))} lb · ${(feet(lengthOf(k.design)) * (space ? SCALE : 1)).toFixed(space ? 0 : 1)} ft`)),
      h('button.step', { type: 'button', 'aria-label': `Delete ${k.name}`, title: 'Delete', onclick: () => {
        save[kits] = save[kits].filter((x) => x !== k);
        hooks.changed();
        draw();
      } }, icons.remove())));
    const used = partsIn(builder.shown);
    const { preview } = builder;
    // was es zu dieser Zeit noch nicht gibt, liegt auch nicht im Regal
    const list = (wanted ? PARTS.filter((p) => onBench(p, space) && `${p.name} ${names[p.shelf]}`.toLowerCase().includes(wanted)) : shelf === 'kits' ? [] : partsOf(shelf, space))
      .filter((p) => save.owned.includes(p.id) || inTime(save, techOf(p.id)));
    cards.toggleAttribute('data-kits', !wanted && shelf === 'kits');
    cards.replaceChildren(...kitCards, ...list.map((part) => {
      const owned = save.owned.includes(part.id);
      const on = owned && used.includes(part.id);
      const viewed = preview === part.id;
      const poor = save.coins < part.price;
      const tech = techOf(part.id);
      const locked = !owned && !knows(save, tech);
      let tag: HTMLElement;
      if (locked && part.loot) tag = h('span.tag', null, icons.anchor(), regionById(part.loot).boss.name);
      else if (locked) tag = h('span.tag', null, icons.lock(), String(tech.year));
      else if (owned) tag = h('span.tag', null, gist(part.id));
      else if (viewed) tag = h(poor ? 'span.tag.poor' : 'span.tag.buy', null, poor ? `Need ${money(part.price - save.coins)}` : 'Buy');
      else tag = h(poor ? 'span.tag.price.dear' : 'span.tag.price', null, money(part.price));
      return h('button.part-card', {
        type: 'button', 'data-part': part.id, 'data-on': on ? '' : undefined, 'data-view': viewed ? '' : undefined,
        'data-off': owned ? undefined : '', 'data-locked': locked ? '' : undefined, onpointerdown: press(part.id), onpointerenter: read(part.id), onpointerleave: () => { leaflet.hidden = true; },
        onclick: (e: MouseEvent) => { if (!pulled) locked ? (part.loot ? hooks.chart(part.loot) : hooks.research(tech.id)) : builder.tap(part.id, e.detail > 0 && (e as PointerEvent).pointerType !== 'touch' ? e : undefined); }
      }, seen.thumbs[part.id] ? h('img', { src: seen.thumbs[part.id], alt: '', draggable: 'false' }) : h('span.blank'), h('strong', null, part.name), tag);
    }), ...(list.length || kitCards.length ? [] : [h('p.none', null, wanted ? 'No such part' : 'Select a part or a stage and save it here')]));
  };

  /** Fach öffnen und dieses Teil zeigen */
  const reveal = (id: PartId) => {
    shelf = partById(id)!.shelf;
    search.value = wanted = '';
    draw();
    const card = cards.querySelector(`[data-part='${id}']`);
    card?.scrollIntoView({ block: 'center' });
    card?.classList.add('found');
  };

  return { catalog, leaflet, stow, picture, drawCards, reveal };
}
