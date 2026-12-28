/**
 * Bauen in der Werkstatt: Teile antippen, ziehen, umstecken, abnehmen.
 * Die Regeln stehen in core/design.ts, das Bild macht models/workshop.ts.
 */
import type { Workshop } from '../contracts.ts';
import { add, idAt, insert, joints, layout, mount, remove, shift, type Design, type Fin, type Section, type Spot } from '../core/design.ts';
import { finPart, isFin, partById, sectionPart, type FinId, type PartId } from '../core/parts.ts';
import { buy, type Save } from '../core/save.ts';

export interface Builder {
  /** was gerade zu sehen ist, auch mit gehaltenem oder nur angesehenem Teil */
  readonly shown: Design;
  /** angesehenes, noch nicht gekauftes Teil */
  readonly preview: PartId | null;
  /** gewähltes Teil an der Rakete */
  readonly chosen: PartId | null;
  /** Teil in der Hand */
  readonly holding: boolean;
  readonly canUndo: boolean;
  tap(id: PartId): void;
  /** Teil aus dem Regal ziehen */
  take(id: PartId, e: PointerEvent): void;
  nudge(way: -1 | 1): void;
  canNudge(way: -1 | 1): boolean;
  drop(): void;
  undo(): void;
  /** Auswahl und Vorschau weg */
  clear(): void;
  frame(): void;
}
interface Hooks {
  save: Save;
  workshop: Workshop;
  canvas: HTMLElement;
  /** Werkstatt ist zu sehen */
  open(): boolean;
  /** Bauplan geändert: speichern */
  changed(): void;
  draw(): void;
  heard(kind: 'mount' | 'coins' | 'click'): void;
  note(text: string): void;
}

/** Was in der Hand ist: Rumpfteil samt seinen Flossen, oder ein Flossenkranz */
type Item = Section | FinId;
interface Hold {
  item: Item;
  /** Rakete ohne das Teil */
  base: Design;
  /** Bauplan vor dem Anfassen */
  before: Design;
  /** Zeiger minus Mitte des Teils, in Metern */
  grip: number;
  pointer: number;
  touch: boolean;
  x: number;
  y: number;
  /** zurückgelegte Pixel */
  way: number;
  /** passt gerade: Bauplan mit dem Teil */
  fit: { design: Design; spot: Spot } | null;
  /** zuletzt gezeigte Lage, damit nur Änderungen gezeichnet werden */
  key: string;
  full: boolean;
}

const START = 7;
/** Am Handy schwebt das Teil über dem Finger */
const LIFT = 54;

export function createBuilder(hooks: Hooks): Builder {
  const { save, workshop, canvas } = hooks;
  let preview: PartId | null = null;
  let previewAt = 0;
  let spot: Spot | null = null;
  let hold: Hold | null = null;
  const past: Design[] = [];
  /** Finger liegt auf, noch nicht entschieden: drehen, antippen oder abziehen */
  let press: { pointer: number; x: number; y: number; lastX: number; lastY: number; spot: Spot | null; mode: 'wait' | 'turn'; touch: boolean } | null = null;

  const shownDesign = (): Design => (hold ? hold.fit?.design ?? hold.base : (preview && add(save.design, preview)) || save.design);
  const itemId = (item: Item): PartId => (typeof item === 'string' ? item : item.id);

  /** Lage eines Teils nach dem Anstecken wiederfinden */
  const find = (design: Design, id: PartId, before: Design): Spot | null => {
    if (isFin(id)) {
      const old = new Set(layout(before).fins.map((f) => `${f.id}${f.z.toFixed(2)}`));
      const { fins } = layout(design);
      return (fins.find((f) => f.id === id && !old.has(`${f.id}${f.z.toFixed(2)}`)) ?? fins.find((f) => f.id === id))?.spot ?? null;
    }
    // gleiche Teile gibt es mehrfach: das neue ist das, ohne das der alte Bauplan herauskommt
    const old = JSON.stringify(before);
    const i = design.findIndex((s, k) => s.id === id && JSON.stringify(remove(design, { section: k })) === old);
    return { section: i < 0 ? design.findIndex((s) => s.id === id) : i };
  };

  const show = () => {
    const mark = hold ? hold.fit?.spot ?? null : preview ? null : spot;
    workshop.show(shownDesign(), mark, hold && !hold.fit ? hold.item : null);
    hooks.draw();
  };
  const commit = (design: Design, next: Spot | null) => {
    if (JSON.stringify(design) !== JSON.stringify(save.design)) {
      past.push(save.design);
      if (past.length > 40) past.shift();
      save.design = design;
      hooks.changed();
    }
    spot = next;
  };
  const refuse = (id: PartId) => hooks.note(isFin(id) ? 'Kein Platz am Rumpf' : 'Zu lang: zuerst ein Teil abnehmen');

  // ───────────── Teil in der Hand ─────────────

  const grab = (item: Item, base: Design, e: { pointerId: number; clientX: number; clientY: number; pointerType: string }, grip = 0) => {
    press = null;
    preview = null;
    spot = null;
    hold = {
      item, base, before: save.design, grip, pointer: e.pointerId, touch: e.pointerType !== 'mouse',
      x: e.clientX, y: e.clientY, way: 0, fit: null, key: '', full: false
    };
    workshop.hold(base, typeof item === 'string' ? 0 : sectionPart(item.id).length);
    workshop.pull(hold.x, hold.y);
    seek();
    show();
  };

  /** Bester Platz für das Teil unter dem Zeiger */
  const seek = (): boolean => {
    const h = hold!;
    const y = h.y - (h.touch ? Math.min(LIFT, h.way * 0.7) : 0);
    workshop.pull(h.x, y);
    const at = workshop.touch(h.x, y);
    const { scale } = workshop;
    const id = itemId(h.item);
    const wide = isFin(id) ? 0.8 : 0.45;
    // einmal eingerastet, braucht es etwas mehr Zug
    // kurze Raketen füllen das Bild: trotzdem muss man das Teil noch wegziehen können
    const near = at.off < Math.min(wide * scale, isFin(id) ? 130 : 80) + (h.fit ? 62 : 40);
    const z = at.z - h.grip;
    let fit: Hold['fit'] = null;
    let key = '';
    h.full = false;
    if (near && typeof h.item === 'string') {
      const design = mount(h.base, h.item, z);
      if (design) {
        fit = { design, spot: find(design, id, h.base)! };
        key = JSON.stringify(fit.spot) + layout(design).fins.map((f) => f.z.toFixed(2)).join();
      } else h.full = true;
    } else if (near && typeof h.item !== 'string') {
      const { kind, length } = sectionPart(h.item.id);
      // Spitze und Antrieb rasten am Ende ein, Rumpfteile an der nächsten Naht
      const spots = joints(h.base);
      const best = spots.reduce((a, b) => (Math.abs(b.z + length / 2 - z) < Math.abs(a.z + length / 2 - z) ? b : a));
      const design = insert(h.base, h.item, best.index);
      if (design) {
        const section = kind === 'nose' ? 0 : kind === 'engine' ? design.length - 1 : best.index;
        fit = { design, spot: { section } };
        key = String(section);
      } else h.full = true;
    }
    const changed = key !== h.key;
    h.fit = fit;
    h.key = key;
    return changed;
  };

  const letGo = (keep: boolean) => {
    const h = hold!;
    hold = null;
    workshop.hold(null);
    if (!keep) spot = null;
    else if (h.fit) {
      commit(h.fit.design, h.fit.spot);
      hooks.heard('mount');
    } else {
      if (h.full) refuse(itemId(h.item));
      else if (JSON.stringify(h.base) !== JSON.stringify(h.before)) hooks.heard('click');
      commit(h.base, null);
    }
    show();
  };

  // ───────────── Rakete anfassen ─────────────

  const lift = (e: PointerEvent, at: Spot) => {
    const { z } = workshop.touch(press!.x, press!.y);
    const { starts, fins } = layout(save.design);
    if (at.fin !== undefined) {
      const fin: Fin = save.design[at.section]!.fins[at.fin]!;
      const mid = fins.find((f) => f.spot.section === at.section && f.spot.fin === at.fin)!.z;
      const [a, b] = finPart(fin.id).reach;
      grab(fin.id, remove(save.design, at), e, Math.max(-a, Math.min(b, z - mid)));
      return;
    }
    const section = save.design[at.section]!;
    const { length } = sectionPart(section.id);
    grab(section, remove(save.design, at), e, Math.max(-length / 2, Math.min(length / 2, z - starts[at.section]! - length / 2)));
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!hooks.open() || press || hold || e.button > 0) return;
    const at = workshop.touch(e.clientX, e.clientY).spot;
    press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, spot: preview ? null : at, mode: 'wait', touch: e.pointerType !== 'mouse' };
  });
  window.addEventListener('pointermove', (e) => {
    if (hold && e.pointerId === hold.pointer) {
      hold.way += Math.hypot(e.clientX - hold.x, e.clientY - hold.y);
      hold.x = e.clientX;
      hold.y = e.clientY;
      return;
    }
    if (!press || e.pointerId !== press.pointer) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (press.mode === 'wait') {
      if (Math.hypot(dx, dy) < START) return;
      const at = press.spot;
      // Rumpfteile quer herausziehen; längs wischen dreht. Flossen und Gewähltes folgen in jede Richtung.
      const mine = at && spot && at.section === spot.section && at.fin === spot.fin;
      if (at && (mine || at.fin !== undefined || Math.abs(dy) > Math.abs(dx) * 0.8)) return lift(e, at);
      press.mode = 'turn';
    }
    workshop.drag(e.clientX - press.lastX, e.clientY - press.lastY);
    press.lastX = e.clientX;
    press.lastY = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => {
    if (hold && e.pointerId === hold.pointer) {
      hold.x = e.clientX || hold.x;
      hold.y = e.clientY || hold.y;
      if (type === 'pointerup') seek();
      letGo(type === 'pointerup');
      return;
    }
    if (!press || e.pointerId !== press.pointer) return;
    const was = press;
    press = null;
    if (was.mode === 'turn') return workshop.release();
    if (type === 'pointercancel' || !hooks.open()) return;
    // antippen: wählen, nochmals oder daneben: Auswahl weg
    const same = was.spot && spot && was.spot.section === spot.section && was.spot.fin === spot.fin;
    const had = spot ?? preview;
    spot = same ? null : was.spot;
    preview = null;
    if (spot) hooks.heard('click');
    if (spot || had) show();
  });
  window.addEventListener('keydown', (e) => {
    if (!hooks.open() || hold || e.altKey) return;
    if (e.code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
      e.preventDefault();
      return builder.undo();
    }
    if (e.metaKey || e.ctrlKey || !spot) return;
    if (e.code === 'Delete' || e.code === 'Backspace') builder.drop();
    else if (e.code === 'Escape') builder.clear();
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      // Pfeil zeigt im Bild: Spitze kann links oder rechts liegen
      builder.nudge((e.code === 'ArrowRight') === ahead() ? 1 : -1);
      e.preventDefault();
    }
  });
  /** true: Spitze liegt links */
  const ahead = (): boolean => {
    const { x, y } = workshop.marks().weight;
    return workshop.touch(x + 20, y).z > workshop.touch(x - 20, y).z;
  };

  const builder: Builder = {
    get shown() { return shownDesign(); },
    get preview() { return preview; },
    get chosen() { return hold ? null : (spot && idAt(save.design, spot)) ?? null; },
    get holding() { return !!hold; },
    get canUndo() { return past.length > 0; },
    tap(id) {
      if (hold) return;
      const part = partById(id)!;
      if (!save.owned.includes(id)) {
        if (preview !== id) {
          preview = id;
          previewAt = performance.now();
          spot = null;
          return show();
        }
        // Doppeltipp soll nicht aus Versehen kaufen
        if (performance.now() - previewAt < 400) return;
        if (save.coins < part.price || !buy(save, id)) return;
        hooks.heard('coins');
        hooks.changed();
      }
      preview = null;
      const next = add(save.design, id);
      if (!next) {
        refuse(id);
        return show();
      }
      if (JSON.stringify(next) !== JSON.stringify(save.design)) hooks.heard('mount');
      commit(next, find(next, id, save.design));
      show();
    },
    take(id, e) {
      if (hold) return;
      if (!save.owned.includes(id)) {
        if (preview !== id) builder.tap(id);
        return hooks.note('Zuerst kaufen');
      }
      // Spitze und Antrieb gibt es nur einmal: die alte bleibt, bis die neue einrastet
      grab(isFin(id) ? id : { id, fins: [] }, save.design, e);
    },
    canNudge: (way) => !!spot && !!shift(save.design, spot, way),
    nudge(way) {
      const next = spot && shift(save.design, spot, way);
      if (!next) return;
      commit(next.design, next.spot);
      hooks.heard('click');
      show();
    },
    drop() {
      if (!spot) return;
      commit(remove(save.design, spot), null);
      hooks.heard('click');
      show();
    },
    undo() {
      const last = hold ? undefined : past.pop();
      if (!last) return;
      save.design = last;
      spot = null;
      preview = null;
      hooks.changed();
      hooks.heard('click');
      show();
    },
    clear() {
      if (hold) letGo(false);
      press = null;
      spot = null;
      preview = null;
      show();
    },
    frame() {
      // auch ohne Bewegung: die Ansicht dreht sich noch zur Seite
      if (hold && seek()) {
        if (hold.fit) hooks.heard('click');
        show();
      }
    }
  };
  return builder;
}
