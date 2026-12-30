/** Werft: Seitenriss der USS Marlowe auf Papier, ringsum die Umbauten. Ein Klick kauft die nächste Stufe. */
import { nextCost, REFITS, refitById, type RefitId } from '../core/refit.ts';
import { buyRefit, type Save } from '../core/save.ts';
import { FRAME } from '../game/ship-lines.ts';
import { h, icons, money } from './dom.ts';
import './refit.css';

export interface RefitSheet { root: HTMLElement; readonly open: boolean; show(): void; hide(): void; key(code: string): boolean }
interface Hooks { save: Save; drawing(): HTMLCanvasElement; changed(): void; closed(): void; heard(kind: 'click' | 'stamp' | 'hatch'): void }

/** Ort im Schiffsraum, auf den die Linie zeigt, und Platz der Karte: Reihe oben oder unten, von links */
const PLACE: Record<RefitId, { at: readonly [number, number]; row: 0 | 1; col: number }> = {
  rail: { at: [-35.6, 7.1], row: 0, col: 0 }, magazine: { at: [-27.2, 7.6], row: 0, col: 1 }, mast: { at: [17, 27.2], row: 0, col: 2 }, guns: { at: [32.6, 11.4], row: 0, col: 3 },
  rudder: { at: [-55, -3], row: 1, col: 0 }, armor: { at: [-9, 1.6], row: 1, col: 1 }, tubes: { at: [3.6, 10.8], row: 1, col: 2 }, shore: { at: [74, 0.8], row: 1, col: 3 }
};

export function createRefit(hooks: Hooks): RefitSheet {
  const { save } = hooks;
  let shown = false;
  const purse = h('span.points');
  const back = h('button.round', { type: 'button', 'aria-label': 'Back', onclick: () => sheet.hide() }, icons.left());
  const plan = h('div.hullplan');
  const wires = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const rows = [h('div.jobs'), h('div.jobs')] as const;
  const paper = h('div.yard', null, rows[0], plan, rows[1], wires);
  const root = h('section.refit', { hidden: true, 'aria-label': 'Refit' }, h('header.top', null, back, h('h1', null, 'Ship alterations'), h('span.year', null, 'USS Marlowe'), purse), paper);

  const card = (id: RefitId) => {
    const r = refitById(id);
    const level = save.refits[id] ?? 0;
    const cost = nextCost(save.refits, id);
    const poor = cost !== null && cost > save.coins;
    return h('button.job', { type: 'button', 'data-refit': id, 'data-state': cost === null ? 'done' : poor ? 'poor' : 'ready', disabled: cost === null || poor, onclick: () => order(id) },
      h('strong', null, r.name),
      h('span.steps', { 'aria-label': `Stage ${level} of ${r.costs.length}` }, ...r.costs.map((_, i) => h('i', { 'data-done': i < level }))),
      h('small', null, r.gives[Math.min(level, r.gives.length - 1)]!),
      h('em', null, cost === null ? 'Fitted' : money(cost)));
  };
  const order = (id: RefitId) => {
    if (!buyRefit(save, id)) return;
    hooks.heard('hatch');
    hooks.heard('stamp');
    hooks.changed();
    sketch();
    draw();
    root.querySelector(`[data-refit='${id}']`)!.classList.add('refit-fresh');
  };
  /** von der Karte zum Bauteil: erst gerade, dann schräg, am Ende ein Punkt */
  const link = () => {
    const box = paper.getBoundingClientRect();
    const ship = plan.getBoundingClientRect();
    if (!box.width) return;
    wires.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    wires.innerHTML = REFITS.map(({ id }) => {
      const { at: [mx, my], row } = PLACE[id];
      const c = root.querySelector(`[data-refit='${id}']`)!.getBoundingClientRect();
      const x = ship.left - box.left + ((mx - FRAME.left) / (FRAME.right - FRAME.left)) * ship.width;
      const y = ship.top - box.top + ((FRAME.high - my) / (FRAME.high - FRAME.low)) * ship.height;
      const x0 = Math.min(c.right - box.left - 16, Math.max(c.left - box.left + 16, x));
      const y0 = row ? c.top - box.top : c.bottom - box.top;
      const bend = row ? Math.max(y + 8, y0 - 26) : Math.min(y - 8, y0 + 18);
      return `<path d="M${x0} ${y0}V${bend}L${x} ${y}"${save.refits[id] ? ' class="on"' : ''}/><circle cx="${x}" cy="${y}" r="4"${save.refits[id] ? ' class="on"' : ''}/>`;
    }).join('');
  };
  const sketch = () => plan.replaceChildren(hooks.drawing(), coast(save.refits.shore ?? 0));
  const draw = () => {
    purse.replaceChildren(h('b', null, money(save.coins)));
    for (const row of [0, 1] as const) rows[row].replaceChildren(...REFITS.filter((r) => PLACE[r.id].row === row).sort((a, b) => PLACE[a.id].col - PLACE[b.id].col).map((r) => card(r.id)));
    link();
  };
  new ResizeObserver(link).observe(paper);

  const sheet: RefitSheet = {
    root,
    get open() { return shown; },
    show() {
      shown = true;
      root.hidden = false;
      sketch();
      hooks.heard('click');
      draw();
    },
    hide() {
      if (!shown) return;
      shown = false;
      root.hidden = true;
      hooks.closed();
    },
    key(code) {
      if (code !== 'Escape') return false;
      sheet.hide();
      return true;
    }
  };
  return sheet;
}

/** Küste neben dem Schiff: Hügel, darauf die gebaute Batterie in Rot, die nächste Stufe gestrichelt */
function coast(level: number): Element {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 190 120');
  s.setAttribute('class', 'coast');
  const ramp = 'M58 74h16M61 74l7-11M63 65L94 43M67 69l29-21M94 43l5-2-3 7';
  const truck = (x: number, y: number) => `M${x} ${y}v-7h20v7zM${x + 20} ${y}v-9h5l3 5v4zM${x + 1} ${y - 9}l25-9M${x + 1} ${y - 12}l25-9 4 1-4 8M${x + 5} ${y + 2}a2 2 0 10.1 0M${x + 16} ${y + 2}a2 2 0 10.1 0M${x + 24} ${y + 2}a2 2 0 10.1 0`;
  const silo = (x: number, y: number) => `M${x} ${y}h16M${x + 2} ${y}v16h12v-16M${x + 2} ${y - 1}l-7-9M${x + 8} ${y + 13}v-13q0-6 0-9M${x + 5} ${y + 13}v-14l3-8 3 8v14`;
  const stages = [ramp, `${truck(100, 55)}${truck(134, 45)}`, `${silo(20, 88)}${silo(84, 72)}${silo(150, 60)}`];
  s.innerHTML = '<path class="land" d="M0 98C18 92 26 80 44 77S76 66 98 60s40 2 60-8 22-12 32-13v82H0z"/><path d="M0 98C18 92 26 80 44 77S76 66 98 60s40 2 60-8 22-12 32-13M20 97l9 8M44 86l14 15M116 74l22 26M172 60l14 20"/>'
    + stages.map((d, i) => (i < level ? `<path class="built" d="${d}"/>` : i === level ? `<path class="idea" d="${d}"/>` : '')).join('');
  return s;
}
