/** Forschungsplan: ein langer Planungsbogen von 1944 bis heute, rechts die Akte des gewählten Projekts. */
import { COLUMNS, placeOf, PLACES, WIDTH, WIRES } from '../core/chart.ts';
import { jetByTier, type JetTier } from '../core/jets.ts';
import { EFFECT_NAMES, finPart, isFin, METALS, partById, sectionPart, type PartId } from '../core/parts.ts';
import { ERA_NEEDS, eraOf, eraOpen, ERAS, knows, LANES, stateOf, study, techById, TECHS, yearOf, type Tech } from '../core/research.ts';
import type { Save } from '../core/save.ts';
import { feet, knots, pounds, range } from '../core/units.ts';
import { coins, h, icons, typing } from './dom.ts';
import { sketch, tick } from './pencil.ts';
import './research.css';

export interface Research {
  root: HTMLElement;
  readonly open: boolean;
  /** id = gleich zu diesem Projekt springen */
  show(id?: string): void;
  hide(): void;
  /** Projekt wählen, wie angeklickt */
  pick(id: string): void;
  key(e: KeyboardEvent): boolean;
}
interface Hooks {
  save: Save;
  /** Bilder der Teile */
  thumb(id: PartId): string | undefined;
  /** Bild eines Flugzeugs, wird erst hier gerechnet */
  jet(tier: JetTier): string;
  /** etwas erforscht */
  changed(): void;
  closed(): void;
  /** Teil im Regal zeigen */
  shelf(id: PartId): void;
  heard(kind: 'click' | 'stamp' | 'type'): void;
}
const CARD = { w: 156, h: 58, gap: 34 };
const PITCH = CARD.w + CARD.gap;
const INK = [44, 48, 50] as const;

/** Zeichen für Ausrüstung ohne Bauteil */
const GEAR: Record<string, string> = {
  b0: '<path d="M12 21V9M7 21l5-12 5 12M8.7 17h6.6"/><path d="M8.200 6.800a4.500 4.500 0 017.600 0M5.600 4.600a8 8 0 0112.800 0"/>',
  c0: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4"/><path d="M12 12L18 6M12 3.500v17M3.500 12h17"/>',
  c1: '<path d="M12 14l-3 7M12 14l3 7M12 14v7"/><path d="M12 11V3M12 11L6 5.500M12 11l6-5.500M12 11l-8-.5M12 11l8-.5" stroke-dasharray="1.500 2"/>',
  c2: '<path d="M3 5.500h16M11 5.500v3M5.500 12c0-2.500 2.200-3.500 5.500-3.500 3.800 0 5.500 1.500 6 3.500l4.500 1v1.500h-6.500c-.8 1.500-2 2-4 2-3.500 0-5.500-1.500-5.500-4.500zM6 19.500h10M9 16.500v3M13 16.500v3"/>',
  c3: '<path d="M5 18a11 11 0 0014-14M5 18l4.500-4.500M10.500 21H4M7 18v3"/><path d="M9.500 13.500L15 8" stroke-width="2.600"/>',
  c4: '<path d="M4 4.500h13a3 3 0 013 3v12H7a3 3 0 01-3-3z"/><path d="M7 12.500c1-4 2-4 3 0s2 4 3 0 2-4 3 0"/>',
  c5: '<path d="M4 20h9l-1.500-6h-6zM6.500 14V9.500h4V14M10.500 10.500l10-5M10.500 12.500l10-5M10.500 11.500l10-5"/>',
  c6: '<rect x="3.500" y="4.500" width="17" height="15"/><circle cx="8" cy="9.500" r="2.200"/><circle cx="16" cy="9.500" r="2.200"/><path d="M6 15h2M10 15h2M14 15h4"/>',
  c7: '<path d="M12 4l5 8-5 3-5-3zM12 4v11M3 18.500c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0"/>',
  c8: '<path d="M4 20h8v-4H4zM8 16v-3l3-2"/><path d="M11 11L21 3" stroke-width="2.600"/><path d="M17.500 9.500l2 .5M14 4.500l.3 2M20.500 6.500h1"/>',
  c9: '<path d="M12 3v7M5.500 7.500L12 5.500l6.500 2M9.500 10.500L12 9.500l2.500 1"/><path d="M11 12.500L6.500 18M13 12.500l4.500 5.500" stroke-dasharray="1.500 2"/><path d="M3 20.500c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0"/>',
  ca: '<path d="M3 14.500h9.500a2.500 2.500 0 000-5H3zM3 14.500l-1 2M3 9.500l-1-2M6 9.500v5"/><path d="M17 9.500a4.500 4.500 0 010 5M19 7.500a8 8 0 010 9"/>',
  cb: '<path d="M12.500 9.500h9l-1.500 3h-6zM15 9.500V7h3.500v2.500"/><path d="M14 12.500c-1 3-3 4.500-6 4.500H2"/><circle cx="9" cy="16.900" r=".9"/><circle cx="6" cy="17" r=".9"/><circle cx="3" cy="17" r=".9"/><path d="M4 13.500a4 4 0 014 0M3 11a7 7 0 016 0"/>'
};
/** Was Ausrüstung bringt, in einer Zeile */
const EFFECT: Record<string, string> = {
  b0: 'Steer by hand', c0: 'Radar watch', c1: 'Chaff fools 72 %', c2: 'Helo 45 % faster', c3: 'Jamming range −30 %', c4: 'Radar named in 3.5 s', c5: 'Guns stop 50 %', c6: 'Hits +12 %', c7: 'Decoys fool 88 %', c8: 'Guns stop 72 %', c9: 'Low jets seen 39 % farther', ca: 'Torpedoes hear 150 yd farther', cb: 'Hears boats 30 % farther'
};

export function createResearch(hooks: Hooks): Research {
  const { save } = hooks;
  let chosen = 'w1';
  let shown = false;
  let row = 90;
  const jets = new Map<JetTier, string>();

  const points = h('span.points');
  const year = h('b');
  const back = h('button.round', { type: 'button', 'aria-label': 'Back', onclick: () => api.hide() }, icons.left());
  const head = h('header.top', null, back, h('h1', null, 'Research program'), h('span.year', null, 'Program year ', year), points);
  const lanes = h('div.lanes');
  const eras = h('div.eras');
  const wires = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const cards = h('div.projects');
  const sheet = h('div.sheet-long', null, eras, cards);
  cards.append(wires);
  const roll = h('div.roll', { tabindex: '-1' }, sheet);
  const file = h('aside.dossier');
  const root = h('section.research', { hidden: true, 'aria-label': 'Research program' }, head, h('div.table', null, lanes, roll), file);

  /** Bild eines Projekts */
  const image = (tech: Tech, wide = false): HTMLElement => {
    const part = tech.parts?.[0];
    if (tech.jet !== undefined) {
      const box = h('span.photo');
      const url = jets.get(tech.jet);
      if (url) box.append(h('img', { src: url, alt: '', draggable: 'false' }));
      box.dataset.jet = String(tech.jet);
      return box;
    }
    const url = part && hooks.thumb(part);
    if (url) return h('span.photo', null, h('img', { src: url, alt: '', draggable: 'false' }));
    if (tech.metals) return h('span.photo.metal', null, h('i.swatch', { 'data-metal': tech.metals[0] }));
    const box = h('span.photo.sign');
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${wide ? 1 : 1.4}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GEAR[tech.id] ?? ''}</svg>`;
    return box;
  };
  /** Flugzeugbilder eins nach dem anderen, damit nichts stockt */
  const develop = () => {
    const next = TECHS.find((t) => t.jet !== undefined && !jets.has(t.jet));
    if (!next || !shown) return;
    const url = hooks.jet(next.jet!);
    jets.set(next.jet!, url);
    for (const box of root.querySelectorAll(`[data-jet='${next.jet}']`)) box.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' }));
    setTimeout(develop, 60);
  };

  const at = (id: string) => { const p = placeOf(id); return { x: 18 + p.col * PITCH, y: p.row * row + (row - CARD.h) / 2 }; };
  const drawWires = () => {
    const w = 18 + WIDTH * PITCH;
    const tall = LANES.length * row;
    wires.setAttribute('width', String(w));
    wires.setAttribute('height', String(tall));
    // gewählte Verbindungen zuoberst
    const lit = (w: { from: string; to: string }) => Number(w.from === chosen || w.to === chosen);
    wires.innerHTML = [...WIRES].sort((a, b) => lit(a) - lit(b)).map(({ from, to, detour }) => {
      const a = at(from);
      const b = at(to);
      const [x1, y1, x2, y2] = [a.x + CARD.w, a.y + CARD.h / 2, b.x, b.y + CARD.h / 2];
      const turn = x2 - CARD.gap / 2 + ((placeOf(from).row * 5) % 13) - 6;
      const lane = y1 + row / 2;
      const d = detour ? `M${x1} ${y1}h9V${lane}H${turn}V${y2}H${x2}` : y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${turn}V${y2}H${x2}`;
      const [f, t] = [techById(from)!, techById(to)!];
      const look = knows(save, t) ? 'done' : knows(save, f) ? 'next' : 'far';
      return `<path d="${d}" class="${look}${to === chosen || from === chosen ? ' on' : ''}"/>`;
    }).join('');
  };
  const drawChart = () => {
    sheet.style.width = `${18 + WIDTH * PITCH}px`;
    cards.style.height = `${LANES.length * row}px`;
    lanes.replaceChildren(h('span'), ...LANES.map((l) => h('b', { style: `height:${row}px` }, l.name)));
    eras.replaceChildren(...ERAS.map((e, i) => {
      const { from, count } = COLUMNS[i]!;
      const open = eraOpen(save, i);
      const before = TECHS.filter((t) => t.cost && eraOf(t.year) === i - 1);
      const got = before.filter((t) => knows(save, t)).length;
      return h('div.era', { 'data-open': open ? '' : undefined, style: `left:${from * PITCH}px;width:${count * PITCH}px` },
        h('b', null, String(e.from)), h('span', null, e.name),
        open ? null : h('small', null, icons.lock(), eraOpen(save, i - 1) ? `${got} of ${Math.min(ERA_NEEDS, before.length)} projects from ${ERAS[i - 1]!.name}` : ''));
    }));
    cards.replaceChildren(wires, ...ERAS.map((_, i) => h('i.band', { 'data-open': eraOpen(save, i) ? '' : undefined, style: `left:${COLUMNS[i]!.from * PITCH}px;width:${COLUMNS[i]!.count * PITCH}px` })), ...PLACES.map(({ tech }) => {
      const { x, y } = at(tech.id);
      const state = stateOf(save, tech);
      return h('button.project', {
        type: 'button', 'data-tech': tech.id, 'data-state': state, 'data-on': tech.id === chosen ? '' : undefined, 'aria-label': `${tech.name}, ${tech.year}`,
        style: `left:${x}px;top:${y}px`, onclick: () => { if (!dragged) api.pick(tech.id); }
      }, image(tech), h('strong', null, tech.name), h('small', null, String(tech.year)),
      state === 'done' ? (tech.cost ? h('em', null, sketch(tick(12, true), INK, 17, 16, 3, 2)) : h('em')) : h('em', null, String(tech.cost), icons.flask()));
    }));
    drawWires();
  };
  const drawHead = () => {
    points.replaceChildren(icons.flask(), h('b', null, coins(save.science)), 'points');
    year.textContent = String(yearOf(save));
  };

  const figures = (id: PartId): string => {
    if (isFin(id)) {
      const p = finPart(id);
      if (p.watts) return `Gives ${p.watts} kW`;
      if (p.kind === 'dish') return 'For high orbits';
      return p.power ? `+${knots(p.power)} kn` : p.range ? `+${range(p.range)} yd` : p.turn ? `Steering ${p.turn}` : p.kind === 'brake' ? `−${Math.round((p.brake ?? 0) * 100)}% speed` : p.kind === 'strut' ? 'Braces a side stack' : `Lift ${p.lift}`;
    }
    const p = sectionPart(id);
    if (id === 'sat-8') return 'Build your own';
    if (p.kind === 'cargo') return p.like ? `Needs ${p.watts} kW` : p.store ? `Feeds ${p.store} kW at night` : `+${p.stay} watches`;
    return p.effect && p.effect !== 'pierce' ? EFFECT_NAMES[p.effect] : p.damage ? `Damage ${p.damage}` : p.range ? `${range(p.range)} yd` : p.power ? `${knots(p.power)} kn` : p.seek ? `Lock at ${range(p.lock!)} yd` : p.jam ? `Flak −${Math.round(p.jam * 100)} %` : p.count ? `${p.count} motors` : p.turn ? `Steering ${p.turn}` : `${coins(pounds(p.mass))} lb`;
  };
  const drawFile = () => {
    const tech = techById(chosen)!;
    const state = stateOf(save, tech);
    const era = eraOf(tech.year);
    const gives: HTMLElement[] = [];
    for (const id of tech.parts ?? []) {
      const url = hooks.thumb(id);
      gives.push(h('li', null, h('button', { type: 'button', title: 'Show on the shelf', disabled: state !== 'done', onclick: () => { api.hide(); hooks.shelf(id); } }, url ? h('img', { src: url, alt: '' }) : null, h('b', null, partById(id)!.name), h('span', null, figures(id)))));
    }
    for (const m of tech.metals ?? []) {
      const { mass, soft, sneak } = METALS[m];
      gives.push(h('li', null, h('b', null, METALS[m].name), h('span', null, sneak ? 'Seen 35 % later' : `Weight ×${mass} · Damage ×${soft}`)));
    }
    if (tech.jet !== undefined) {
      const { carry, speed } = jetByTier(tech.jet);
      gives.push(h('li', null, h('b', null, 'Carries'), h('span', null, Number.isFinite(carry.mass) ? `${coins(pounds(carry.mass))} lb · ${feet(carry.length).toFixed(1)} ft` : 'Anything')), h('li', null, h('b', null, 'Speed'), h('span', null, `${knots(speed)} kn`)));
    }
    if (EFFECT[tech.id]) gives.push(h('li', null, h('b', null, EFFECT[tech.id]!)));
    const needs = tech.needs.map((id) => techById(id)!);
    const early = !eraOpen(save, era);
    const next = TECHS.filter((t) => t.needs.includes(tech.id));
    const go = h('button.go', { type: 'button', 'data-primary': '', disabled: state !== 'ready', onclick: () => approve(tech) },
      state === 'poor' ? `Need ${tech.cost - save.science} more` : state === 'locked' ? 'Not yet possible' : `Approve · ${tech.cost}`, state === 'locked' ? null : icons.flask());
    file.dataset.state = state;
    file.replaceChildren(
      h('small.ref', null, `Project ${String(tech.year).slice(2)}-${tech.id.toUpperCase()} · ${LANES.find((l) => l.id === tech.lane)!.name}`),
      h('h2', null, tech.name),
      h('div.plate', null, image(tech, true), h('time', null, String(tech.year))),
      h('p', null, tech.about),
      h('ul.gives', null, ...gives),
      ...(state !== 'done' && needs.some((n) => n.cost) ? [h('h3', null, 'Requires'), h('ul.needs', null, ...needs.filter((n) => n.cost).map((n) => h('li', { 'data-ok': knows(save, n) ? '' : undefined }, h('button', { type: 'button', onclick: () => api.pick(n.id) }, `${n.name}, ${n.year}`))))] : []),
      ...(next.length ? [h('h3', null, 'Leads to'), h('ul.needs.next', null, ...next.map((n) => h('li', { 'data-ok': knows(save, n) ? '' : undefined }, h('button', { type: 'button', onclick: () => api.pick(n.id) }, `${n.name}, ${n.year}`))))] : []),
      ...(early && state !== 'done' ? [h('p.early', null, `${ERAS[era]!.name} opens after ${ERA_NEEDS} projects from ${ERAS[era - 1]!.name}.`)] : []),
      state === 'done' ? h('div.stamp', null, tech.cost ? 'Approved' : 'In service') : go);
  };
  const approve = (tech: Tech) => {
    const before = ERAS.map((_, i) => eraOpen(save, i));
    if (!study(save, tech.id)) return;
    hooks.heard('stamp');
    hooks.changed();
    draw();
    file.classList.remove('fresh');
    void file.offsetWidth;
    file.classList.add('fresh');
    const opened = ERAS.findIndex((_, i) => !before[i] && eraOpen(save, i));
    if (opened > 0) eras.children[opened]!.classList.add('fresh');
  };
  const draw = () => {
    drawHead();
    drawChart();
    drawFile();
  };
  const measure = () => {
    const tall = innerHeight - 56 - 46 - 14;
    row = Math.max(CARD.h + 9, Math.floor(tall / LANES.length));
  };
  const reveal = (id: string, smooth: boolean) => {
    const { x, y } = at(id);
    roll.scrollTo({ left: x - roll.clientWidth / 2 + CARD.w / 2, behavior: smooth ? 'smooth' : 'instant' });
    if (y + 46 < roll.scrollTop || y + CARD.h + 46 > roll.scrollTop + roll.clientHeight) roll.scrollTop = y - roll.clientHeight / 2;
  };

  // Bogen ziehen wie Papier; das Mausrad rollt zur Seite
  let drag: { x: number; y: number; left: number; top: number } | null = null;
  let dragged = false;
  roll.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button) return;
    drag = { x: e.clientX, y: e.clientY, left: roll.scrollLeft, top: roll.scrollTop };
    dragged = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) dragged = true;
    if (dragged) roll.scrollTo({ left: drag.left - e.clientX + drag.x, top: drag.top - e.clientY + drag.y });
  });
  window.addEventListener('pointerup', () => {
    drag = null;
    if (dragged) setTimeout(() => { dragged = false; }, 0);
  });
  roll.addEventListener('scroll', () => { lanes.scrollTop = roll.scrollTop; });
  roll.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || roll.scrollHeight > roll.clientHeight + 4) return;
    e.preventDefault();
    roll.scrollLeft += e.deltaY;
  }, { passive: false });
  window.addEventListener('resize', () => {
    if (!shown) return;
    measure();
    draw();
  });

  /** Beginn: das günstigste, was gerade geht */
  const suggestion = (): string => {
    const list = TECHS.filter((t) => ['ready', 'poor'].includes(stateOf(save, t))).sort((a, b) => a.cost - b.cost);
    return (list[0] ?? TECHS.at(-1)!).id;
  };
  const api: Research = {
    root,
    get open() { return shown; },
    show(id) {
      shown = true;
      root.hidden = false;
      chosen = id ?? suggestion();
      measure();
      draw();
      reveal(chosen, false);
      roll.focus({ preventScroll: true });
      setTimeout(develop, 120);
    },
    hide() {
      if (!shown) return;
      shown = false;
      root.hidden = true;
      hooks.closed();
    },
    pick(id) {
      chosen = id;
      hooks.heard('type');
      for (const b of cards.querySelectorAll<HTMLElement>('.project')) b.toggleAttribute('data-on', b.dataset.tech === id);
      drawWires();
      drawFile();
      reveal(id, true);
    },
    key(e) {
      if (!shown || typing(e)) return false;
      if (e.key === 'Escape') { api.hide(); return true; }
      if (e.key === 'Enter') {
        // auf einem Knopf macht die Taste schon das Richtige
        if (document.activeElement instanceof HTMLButtonElement) return false;
        file.querySelector<HTMLButtonElement>('[data-primary]')?.click();
        return true;
      }
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!way) return false;
      const me = placeOf(chosen);
      const near = PLACES.filter((p) => (way[0] ? p.row === me.row && Math.sign(p.col - me.col) === way[0] : Math.sign(p.row - me.row) === way[1]))
        .sort((a, b) => (way[0] ? Math.abs(a.col - me.col) - Math.abs(b.col - me.col) : Math.abs(a.row - me.row) - Math.abs(b.row - me.row) || Math.abs(a.col - me.col) - Math.abs(b.col - me.col)))[0];
      if (near) api.pick(near.tech.id);
      return true;
    }
  };
  return api;
}
