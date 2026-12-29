/** Zündfolge als Liste wie bei Kerbal: unten der erste Schritt, oben der letzte. Jeder Antrieb, Trennring und Seitenstapel lässt sich in einen anderen Schritt ziehen */
import { FALLS, TITLES } from '../core/faults.ts';
import { legsOf, type Design, type Spot } from '../core/design.ts';
import { partById, ringOf, sectionPart, type PartId } from '../core/parts.ts';
import { isArm, stackOf } from '../core/racks.ts';
import { actsOf, autoOrder, isManual, moveAct, stepsOf, type Act } from '../core/staging.ts';
import { knots, range } from '../core/units.ts';
import { h, icons } from './dom.ts';
import './firing.css';

interface Hooks {
  design(): Design;
  chosen(): Spot | null;
  thumb(id: PartId): string | undefined;
  /** neue Folge übernehmen */
  change(to: (d: Design) => Design): void;
  pick(spot: Spot): void;
}
export interface Firing {
  readonly root: HTMLElement;
  draw(): void;
}
/** Lohnt sich eine eigene Folge? */
export const hasOrder = (design: Design): boolean => actsOf(design).length > 1;

export function createFiring(hooks: Hooks): Firing {
  const list = h('ol.firing', { 'aria-label': 'Firing order, first step at the bottom' });
  const never = h('div.unlit', { 'data-never': '' });
  const line = h('i.between', { hidden: true });
  const root = h('div.order-box', null, list, never, line);
  /** Teil in der Hand; to = Schritt ab 0, halbe Werte = neuer Schritt, null = nie, undefined = hier nicht */
  let drag: { act: Act; pointer: number; x: number; y: number; ghost: HTMLElement | null; from: HTMLElement; to: number | null | undefined } | null = null;
  let dragged = false;

  const look = (d: Design, { what, spot: { section, fin } }: Act): { id: PartId; name: string; n?: number } => {
    if (fin === undefined) return { id: d[section]!.id, name: partById(d[section]!.id)!.name + (what === 'cut' ? ' lets go' : ' lights') };
    const arm = d[section]!.fins[fin]!;
    if (!isArm(arm)) return { id: arm.id, n: ringOf(arm), name: `${partById(arm.id)!.name} ×${ringOf(arm)} light` };
    const motor = stackOf(arm).find((s) => sectionPart(s.id).kind === 'engine') ?? arm;
    return { id: motor.id, n: ringOf(arm), name: `Side stacks ×${ringOf(arm)} light` };
  };
  const chip = (d: Design, act: Act, step: number | null, alone: boolean): HTMLElement => {
    const { id, name, n } = look(d, act);
    const src = hooks.thumb(id);
    const spot = hooks.chosen();
    const el = h('button.act', {
      type: 'button', title: `${name}. Drag to another step`, 'aria-label': `${name}${step === null ? ', never' : `, step ${step + 1}`}`,
      'data-act': `${act.what}-${act.spot.section}${act.spot.fin === undefined ? '' : `-${act.spot.fin}`}`, 'data-what': act.spot.fin === undefined ? act.what : 'side',
      'aria-pressed': String(!!spot && spot.section === act.spot.section && spot.fin === act.spot.fin),
      onclick: () => { if (!dragged) hooks.pick(act.spot); }
    }, src ? h('img', { src, alt: '', draggable: 'false' }) : h('span.blank'), n !== undefined && h('small', null, `×${n}`));
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      dragged = false;
      drag = { act, pointer: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, from: el, to: undefined };
    });
    el.addEventListener('keydown', (e) => {
      const way = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      const off = e.key === 'Delete' || e.key === 'Backspace';
      if (!way && !off) return;
      e.preventDefault();
      e.stopPropagation();
      const last = stepsOf(hooks.design()).steps.length;
      // allein in seinem Schritt: zum Nachbarn; sonst zuerst in einen eigenen
      const to = off ? null : step === null ? (way! > 0 ? 0 : last - 0.5) : step + way! * (alone ? 1 : 0.5);
      if (to !== null && (to < -0.5 || to > last - 0.5)) return;
      hooks.change((d2) => moveAct(d2, act, to));
      root.querySelector<HTMLElement>(`[data-act='${el.dataset.act}']`)?.focus();
    });
    return el;
  };
  const aim = (x: number, y: number): void => {
    const rows = [...list.children] as HTMLElement[];
    for (const el of [...rows, never]) el.removeAttribute('data-over');
    line.hidden = true;
    drag!.to = undefined;
    const box = root.getBoundingClientRect();
    if (x < box.left - 60 || x > box.right + 60 || !rows.length) return;
    const tray = never.getBoundingClientRect();
    if (y > tray.top - 2 && y < tray.bottom + 30) {
      drag!.to = null;
      never.setAttribute('data-over', '');
      return;
    }
    // Reihen stehen verkehrt herum: die oberste ist der letzte Schritt
    const step = (i: number) => rows.length - 1 - i;
    const at = rows.findIndex((r) => y < r.getBoundingClientRect().bottom + 2);
    const i = at < 0 ? rows.length - 1 : at;
    const r = rows[i]!.getBoundingClientRect();
    const share = (y - r.top) / r.height;
    const gap = share < 0.24 ? i - 0.5 : share > 0.76 ? i + 0.5 : i;
    drag!.to = step(gap);
    if (gap === i) return rows[i]!.setAttribute('data-over', '');
    line.hidden = false;
    line.style.top = `${(gap < i ? r.top : r.bottom) - box.top + (gap < i ? -3 : 2)}px`;
  };
  const end = (put: boolean): void => {
    if (!drag) return;
    const { act, ghost, from, to } = drag;
    ghost?.remove();
    from.removeAttribute('data-gone');
    root.removeAttribute('data-moving');
    line.hidden = true;
    drag = null;
    // nur angeklickt: nichts neu zeichnen, sonst geht der Klick verloren
    if (!ghost) return;
    if (put && to !== undefined) hooks.change((d) => moveAct(d, act, to));
    else draw();
  };
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      dragged = true;
      drag.ghost = h('div.act-ghost', { 'data-what': drag.from.dataset.what }, ...[...drag.from.childNodes].map((n) => n.cloneNode(true) as HTMLElement));
      document.body.append(drag.ghost);
      drag.from.setAttribute('data-gone', '');
      root.setAttribute('data-moving', '');
    }
    drag.ghost.style.transform = `translate(${e.clientX - 22}px, ${e.clientY - 22}px)`;
    aim(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', (e) => { if (e.pointerId === drag?.pointer) end(true); });
  window.addEventListener('pointercancel', (e) => { if (e.pointerId === drag?.pointer) end(false); });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !drag?.ghost) return;
    e.stopImmediatePropagation();
    end(false);
  }, true);

  function draw(): void {
    if (drag?.ghost) return;
    const d = hooks.design();
    const { steps, idle } = stepsOf(d);
    const manual = isManual(d);
    const legs = legsOf(d);
    const stages = Math.max(0, ...legs.map((l) => l.stage));
    const mine = (i: number) => legs.filter((l) => (l.step ?? stages - l.stage) === i);
    let over = false;
    const rows = steps.map((acts, i) => {
      const own = mine(i);
      const far = own.reduce((n, l) => n + l.range, 0);
      // kein Schub zählt nur, wenn in diesem Schritt gar nichts schiebt
      const fault = own.find((l) => l.fault && (!FALLS.includes(l.fault.cause) || l.fault.cause === 'weak' || !far))?.fault;
      const time = own.reduce((n, l) => n + (l.speed ? l.range / l.speed : 0), 0);
      const row = h('li', { 'data-step': i + 1, 'data-after': over ? '' : undefined, 'data-bad': fault ? '' : undefined },
        h('i.number', null, String(i + 1)),
        h('span.acts', null, ...acts.map((a) => chip(d, a, i, acts.length === 1))),
        over ? false : fault ? h('b.fate', { title: fault.text }, TITLES[fault.cause])
          : h('span.figures', null, ...(far ? [h('b', null, `${knots(far / time)} kn`), h('b', null, `${range(far)} yd`)] : [h('b', null, 'coasts')])));
      over ||= !!fault && !FALLS.includes(fault.cause);
      return row;
    });
    list.replaceChildren(...rows.reverse());
    never.toggleAttribute('data-empty', !idle.length);
    never.replaceChildren(h('i.number', null, '–'), h('span.acts', null, ...idle.map((a) => chip(d, a, null, true))), h('span.label', null, 'Never'));
    root.toggleAttribute('data-manual', manual);
  }
  return { root, draw };
}
/** Knopf zurück zur Folge von selbst */
export const autoButton = (manual: boolean, go: (to: (d: Design) => Design) => void): HTMLElement =>
  h('button.reset', { type: 'button', hidden: !manual, title: 'Back to the automatic order', onclick: () => go(autoOrder) }, icons.undo(), 'Auto');
