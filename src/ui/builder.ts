/**
 * Bauen in der Werkstatt: Teile antippen, ziehen, umstecken, kopieren, abnehmen.
 * Die Regeln stehen in core/design.ts, das Bild macht models/workshop.ts.
 */
import type { Stray, Workshop } from '../contracts.ts';
import {
  addAt, armAt, attach, chunkAt, heir, insertAt, itemAt, layout, lengthOf, mountAt, pipe, remove, rolled, sameSpot, shift, sideSlots, slots, stackAt, stageAt, stagesOf, swung, trimAll, trimAt, turnAt,
  type Design, type Fin, type Loose, type Placed, type Section, type Spot,
  isLink, LINKS, type LinkId
} from '../core/design.ts';
import { autoOrder } from '../core/staging.ts';
import { angleOf, canFlip, cleanTrim, finPart, isFin, METALS, partById, ringOf, RINGS, TURN_FINE, TURN_STEP, type FinId, type Metal, type PartId, type Trim } from '../core/parts.ts';
import { isArm, isAside, rackLength, stackOf } from '../core/racks.ts';
import { knows, techOf } from '../core/research.ts';
import { buy, buyMetal, type Save } from '../core/save.ts';

import { typing } from './dom.ts';

export interface Builder {
  /** was gerade zu sehen ist, auch mit gehaltenem oder nur angesehenem Teil */
  readonly shown: Design;
  /** angesehenes, noch nicht gekauftes Teil */
  readonly preview: PartId | null;
  /** gewähltes Teil an der Rakete */
  readonly chosen: Section | Fin | null;
  readonly spot: Spot | null;
  /** Stufe, an der gebaut wird; null = keine bestimmte */
  readonly stage: number | null;
  /** angesehenes, noch nicht gekauftes Material */
  readonly trial: Metal | null;
  /** Teil in der Hand */
  readonly holding: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Symmetrie für neue Kränze; 0 = wie beim Teil üblich */
  readonly ring: number;
  /** Kränze rasten alle 5 cm ein */
  readonly snap: boolean;
  /** at = Mausklick: Das Teil klebt dann am Zeiger, bis man es an eine Naht klickt. Ohne = gleich anstecken */
  tap(id: PartId, at?: MouseEvent): void;
  /** Teil klebt am Zeiger */
  readonly sticky: boolean;
  /** Teile, die lose neben der Rakete schweben; sie zählen nirgends mit */
  readonly strays: readonly Stray[];
  /** alle losen Teile weg */
  sweep(): void;
  /** Teil aus dem Regal ziehen */
  take(id: PartId, e: PointerEvent): void;
  /** Baugruppe anstecken oder in die Hand nehmen */
  place(chunk: Design): void;
  takeKit(chunk: Design, e: PointerEvent): void;
  /** was als Baugruppe gespeichert würde: das gewählte Teil oder die gewählte Stufe */
  piece(stage?: number): Design | null;
  nudge(way: -1 | 1): void;
  canNudge(way: -1 | 1): boolean;
  drop(): void;
  /** gewähltes Teil nochmals einsetzen */
  copy(): void;
  /** gewähltes Teil (oder alle) anpassen; ein neues Material wird erst angesehen, dann gekauft */
  adjust(change: Trim, all: boolean): void;
  /** ganzen Bauplan umstellen, die Auswahl bleibt; für die Zündfolge */
  arrange(change: (design: Design) => Design): void;
  /** Teil um die Längsachse drehen, in Schritten von 15 Grad, fein von 5; auch in der Hand */
  spin(way: -1 | 1, fine?: boolean): void;
  /** Teil in der Hand kippen */
  tilt(way: -1 | 1, fine?: boolean): void;
  /** Teil umkehren, vorn wird hinten */
  flip(): void;
  /** geht das beim gewählten Teil? */
  readonly flips: boolean;
  /** nächste Symmetrie: für das Teil in der Hand, das gewählte oder alle neuen */
  mirror(): void;
  toggleSnap(): void;
  pick(spot: Spot | null): void;
  /** Stufe wählen (nochmals = abwählen) */
  work(stage: number | null): void;
  /** neue Stufe hinten anhängen */
  extend(): void;
  /** ganzer anderer Bauplan mit seinem Namen */
  load(design: Design, craft: string): void;
  undo(): void;
  redo(): void;
  /** Auswahl und Vorschau weg */
  clear(): void;
  frame(): void;
}
/** Was hier gebaut wird: der Bauplan samt Namen liegt im Spielstand, je nach Werkbank an anderer Stelle */
export interface Desk {
  design: Design;
  craft: string;
  /** Teile, die lose daneben schweben */
  strays?: readonly Stray[];
  /** Teile für eine neue Stufe: Trennring, Tank, Antrieb */
  readonly stage: readonly [PartId, PartId, PartId];
}
interface Hooks {
  save: Save;
  desk: Desk;
  workshop: Workshop;
  canvas: HTMLElement;
  /** frei gebaut wie auf der Werkbank für Kampfraketen: jede Naht geht, nichts wird korrigiert */
  free: boolean;
  /** Werkstatt ist zu sehen */
  open(): boolean;
  /** nur anschauen und drehen, nichts umbauen */
  only(): boolean;
  /** Symmetrie und Raster schon im Angebot */
  extras(): boolean;
  /** Bauplan geändert: speichern */
  changed(): void;
  draw(): void;
  heard(kind: 'mount' | 'coins' | 'click'): void;
  note(text: string): void;
}

/** Was in der Hand ist: ein Stück Rakete samt Flossen, oder ein Kranz */
type Item = readonly Section[] | Loose;
/** was Leitung und Strebe brauchen */
const NEEDS: Record<LinkId, string> = { 'line-1': 'Needs a side stack without a line', 'strut-1': 'Needs a side stack without a strut' };
const isChunk = (item: Item): item is readonly Section[] => Array.isArray(item);
interface Hold {
  item: Item;
  /** Rakete ohne das Teil */
  base: Design;
  /** Bauplan vor dem Anfassen */
  before: Design;
  /** Zeiger minus Mitte des Teils, in Metern */
  grip: number;
  /** gekippt, in Grad; an der Rakete sitzt es wieder gerade */
  tilt: number;
  /** was sonst noch lose schwebt */
  rest: readonly Stray[];
  pointer: number;
  touch: boolean;
  x: number;
  y: number;
  /** zurückgelegte Pixel */
  way: number;
  /** passt gerade: Bauplan mit dem Teil */
  fit: Placed | null;
  /** zuletzt gezeigte Lage, damit nur Änderungen gezeichnet werden */
  key: string;
  full: boolean;
  /** eben von der Seite gezogen: bleibt noch sitzen, bis der Zeiger wirklich weg ist, denn die Rakete dreht sich dabei */
  seat?: Placed | null;
  /** kein Platz, und woran es liegt */
  why?: string;
  /** klebt am Zeiger, ohne dass die Taste gedrückt ist: seit wann, und welches Teil aus dem Regal */
  stuck?: { since: number; id: PartId | null; spot: Spot | null };
}

const START = 7;
/** Am Handy schwebt das Teil über dem Finger */
const LIFT = 54;
const FINE = 0.01;
/** so viele Teile dürfen lose schweben */
const STRAYS = 12;
const NONE: readonly Stray[] = [];

export function createBuilder(hooks: Hooks): Builder {
  const { save, desk, workshop, canvas, free } = hooks;
  let preview: PartId | null = null;
  let previewAt = 0;
  let spot: Spot | null = null;
  let stage: number | null = null;
  let trial: { metal: Metal; all: boolean; since: number } | null = null;
  let hold: Hold | null = null;
  let ring = 0;
  let snap = true;
  /** Bauplan samt Name, damit Rückgängig nicht den falschen Bauplan überschreibt */
  interface Step { design: Design; craft: string; strays: readonly Stray[] }
  const strays = () => desk.strays ?? NONE;
  const now = (): Step => ({ design: desk.design, craft: desk.craft, strays: strays() });
  const past: Step[] = [];
  const future: Step[] = [];
  /** Finger liegt auf, noch nicht entschieden: drehen, antippen oder abziehen */
  let press: { pointer: number; x: number; y: number; lastX: number; lastY: number; spot: Spot | null; stray: number; mode: 'wait' | 'turn'; touch: boolean } | null = null;

  const fitted = (change: Trim, all: boolean): Design | null => (all ? trimAll(desk.design, change) : spot && trimAt(desk.design, spot, change));
  /** Stufe, in die ein angetipptes Teil gehört */
  const site = () => (spot ? stageAt(desk.design, spot.section) : stage ?? undefined);
  const step = () => (snap ? undefined : FINE);
  const fresh = (id: PartId): Placed | null => {
    const placed = free ? attach(desk.design, id, spot) : addAt(desk.design, id, site());
    // eine Leitung hat keine eigene Symmetrie, sonst würde sie den ganzen Seitenstapel umverteilen
    if (!placed || !isFin(id) || isLink(id) || !ring) return placed;
    const design = trimAt(placed.design, placed.spot, { count: ring });
    return design && { design, spot: placed.spot };
  };
  const shownDesign = (): Design => {
    if (hold) return hold.fit?.design ?? hold.base;
    return (preview ? fresh(preview)?.design : trial && fitted({ metal: trial.metal }, trial.all)) ?? desk.design;
  };

  const show = () => {
    const mark = hold ? hold.fit?.spot ?? null : preview ? null : spot;
    workshop.show(shownDesign(), mark, hold && !hold.fit ? hold.item : null, hold ? hold.rest : hooks.only() ? NONE : strays());
    hooks.draw();
  };
  const same = (a: Design, b: Design) => JSON.stringify(a) === JSON.stringify(b);
  const commit = (design: Design, next: Spot | null, craft = desk.craft, others = strays()) => {
    if (!same(design, desk.design) || craft !== desk.craft || others !== strays()) {
      past.push(now());
      if (past.length > 60) past.shift();
      future.length = 0;
      desk.design = design;
      desk.craft = craft;
      desk.strays = others;
      if (stage !== null && stage >= stagesOf(design).length) stage = null;
      hooks.changed();
    }
    spot = next;
    trial = null;
  };
  /** Teil am Zeiger festkleben */
  const stick = (id: PartId, e: MouseEvent) => {
    const was = spot;
    grab(isFin(id) ? { id, ...(ring && cleanTrim(id, { count: ring })) } : [{ id, ...(free ? {} : heir(desk.design, id)), fins: [] }], desk.design, { pointerId: -1, clientX: e.clientX, clientY: e.clientY, pointerType: 'mouse' });
    hold!.stuck = { since: performance.now(), id, spot: was };
  };
  const refuse = (id: PartId, why?: string) => hooks.note(why ?? (isLink(id) ? NEEDS[id] : isFin(id) ? 'No room on the airframe' : armAt(desk.design, spot) ? (isAside({ id }, itemAt(desk.design, armAt(desk.design, spot)!) as Fin) ? 'No room on the side stack' : 'Only fits the main stack') : 'Too long: take a part off first'));

  // ───────────── Teil in der Hand ─────────────

  /** Naht an einem Seitenträger, wie sie gerade zu sehen ist; sitzt das Teil schon hier, reicht sie von z0 bis z1 */
  interface Port { arm: Spot; index: number; angles: number[]; z0: number; z1: number }
  const ports = (h: Hold, fit: Placed | null): Port[] => {
    const { item, base } = h;
    const around = (angle: number, n: number) => Array.from({ length: n }, (_, i) => angle + (i / n) * 2 * Math.PI);
    if (!isChunk(item)) return !isLink(item.id) ? [] : layout(base).fins.filter((f) => isArm(f.item) && !f.item[LINKS[item.id as LinkId]]).map((f) => ({ arm: f.spot, index: 0, angles: around(angleOf(f.item), ringOf(f.item)), z0: f.z, z1: f.z }));
    const side = fit?.spot.sub === undefined ? null : fit.spot;
    // im Rumpf eingesetzt: Alles dahinter ist weitergerückt
    const from = fit && !side ? fit.spot.section : Infinity;
    const { fins } = layout(fit?.design ?? base);
    return sideSlots(base, item).map(({ arm, index, z, angle, n }) => {
      const port = { arm, index, angles: around(angle, n) };
      const now = fins.find((f) => f.spot.fin === arm.fin && f.spot.section === arm.section + (arm.section >= from ? item.length : 0) && isArm(f.item));
      if (!now) return { ...port, z0: z, z1: z };
      const stack = stackOf(now.item);
      const at = (k: number) => now.z - rackLength(stack) / 2 + rackLength(stack.slice(0, k));
      const step = side && side.section === arm.section && side.fin === arm.fin ? index - side.sub! : -1;
      return step === 0 ? { ...port, z0: at(index), z1: at(index + item.length) } : { ...port, z0: at(index + (step > 0 ? item.length : 0)), z1: at(index + (step > 0 ? item.length : 0)) };
    });
  };
  /** Abstand des Zeigers in Pixeln */
  const apartFrom = (x: number, y: number, { angles, z0, z1 }: Port): number => Math.min(...angles.map((angle) => {
    const [a, b] = [workshop.point({ z: z0, angle }), workshop.point({ z: z1, angle })];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
  }));

  const grab = (item: Item, base: Design, e: { pointerId: number; clientX: number; clientY: number; pointerType: string }, grip = 0, seat: Placed | null = null, lay: { tilt: number; rest: readonly Stray[] } = { tilt: 0, rest: strays() }) => {
    press = null;
    preview = null;
    trial = null;
    spot = null;
    hold = {
      item, base, before: desk.design, grip, ...lay, pointer: e.pointerId, touch: e.pointerType !== 'mouse',
      x: e.clientX, y: e.clientY, way: 0, fit: seat, key: '', full: false, seat
    };
    const arms = [...base.flatMap((s) => s.fins), ...(isChunk(item) ? item.flatMap((s) => s.fins) : [item])].filter(isArm);
    workshop.hold(base, isChunk(item) ? lengthOf(item) : 0, arms.flatMap((f) => Array.from({ length: ringOf(f) }, (_, i) => angleOf(f) + (i / ringOf(f)) * 2 * Math.PI)));
    workshop.pull(hold.x, hold.y, hold.tilt);
    seek();
    show();
  };

  /** Bester Platz für das Teil unter dem Zeiger */
  const seek = (): boolean => {
    const h = hold!;
    const y = h.y - (h.touch ? Math.min(LIFT, h.way * 0.7) : 0);
    workshop.pull(h.x, y, h.tilt);
    if (h.seat && h.way < 55) {
      const fresh = h.key !== 'seat';
      h.fit = h.seat;
      h.key = 'seat';
      return fresh;
    }
    delete h.seat;
    const at = workshop.touch(h.x, y);
    const { scale } = workshop;
    const loose = !isChunk(h.item);
    const wide = loose ? 0.8 : 0.45;
    // einmal eingerastet, braucht es etwas mehr Zug
    // kurze Raketen füllen das Bild: trotzdem muss man das Teil noch wegziehen können
    // über dem Regal losgelassen heisst: zurücklegen
    const back = !!document.elementFromPoint(h.x, h.y)?.closest('.catalog');
    const near = !back && at.off < Math.min(wide * scale, loose ? 130 : 80) + (h.fit ? 62 : 40);
    const z = at.z - h.grip;
    let fit: Placed | null = null;
    let key = '';
    h.full = false;
    delete h.why;
    const list = free && !back ? ports(h, h.fit) : [];
    const side = list.map((port) => ({ port, d: apartFrom(h.x, y, port) })).reduce<{ port: Port; d: number } | null>((a, b) => (a && a.d <= b.d ? a : b), null);
    const held = h.fit?.spot.sub !== undefined || (!isChunk(h.item) && isLink(h.item.id) && !!h.fit);
    const reach = Math.max(46, Math.min(96, 0.4 * scale)) + (held ? 36 : 0);
    /** an die Seite statt in den Rumpf */
    const beside = (other: number): boolean => {
      if (!side || side.d > reach || side.d > other) return false;
      const { arm, index } = side.port;
      fit = isChunk(h.item) ? stackAt(h.base, arm, h.item, index) : pipe(h.base, arm, h.item.id as LinkId);
      if (fit) key = `side ${arm.section}.${arm.fin}.${index}`;
      else {
        h.full = true;
        h.why = isChunk(h.item) && h.item.some((s) => s.fins.length) ? 'Take the fins off first' : 'No room on the side stack';
      }
      return true;
    };
    if (!isChunk(h.item) && isLink(h.item.id)) {
      if (!beside(Infinity) && near) {
        h.full = true;
        h.why = NEEDS[h.item.id];
      }
    } else if (near && !isChunk(h.item)) {
      fit = mountAt(h.base, h.item, z, step());
      if (fit) key = JSON.stringify([fit.spot, h.item, ...layout(fit.design).fins.map((f) => f.z.toFixed(2))]);
      else h.full = true;
    } else if (near && isChunk(h.item)) {
      const half = lengthOf(h.item) / 2;
      const places = slots(h.base, h.item, free);
      if (places.length) {
        // frei gebaut gilt, was man sieht: der nächste Knoten. Sitzt das Teil schon, ist dahinter alles um seine Länge weiter
        const now = free && h.fit && h.fit.spot.sub === undefined ? h.fit.spot.section : -1;
        const shift = now < 0 && (!free || h.base !== h.before) ? half : 0;
        const away = (p: { index: number; z: number }) => (now < 0 || p.index < now ? Math.abs(p.z + shift - z)
          : p.index > now ? Math.abs(p.z + half * 2 - z) : Math.max(p.z - z, z - p.z - half * 2, 0));
        const best = places.reduce((a, b) => (away(b) < away(a) ? b : a));
        if (!beside(Math.hypot(at.off, away(best) * scale))) {
          fit = insertAt(h.base, h.item, best.index, free);
          if (fit) key = String(fit.spot.section);
        }
      } else beside(Infinity);
      if (!fit) h.full = true;
    } else beside(Infinity);
    const open = free ? ports(h, fit) : [];
    if (free && isChunk(h.item)) {
      // Knoten in der gezeigten Rakete: hinter dem eingesetzten Teil rückt alles um dessen Länge weiter
      const inside = fit && fit.spot.sub === undefined;
      const at = inside ? fit!.spot.section : -1;
      const long = inside ? lengthOf(fit!.design) - lengthOf(h.base) : 0;
      const places = slots(h.base, h.item, true);
      const balls = open.flatMap((p) => p.angles.map((angle) => ({ z: p.z0, angle })));
      const mine = fit && !inside ? open.findIndex((p) => p.arm.section === fit!.spot.section && p.arm.fin === fit!.spot.fin && p.index === fit!.spot.sub) : -1;
      workshop.joints([...places.map((p) => ({ z: p.z + (at >= 0 && p.index > at ? long : 0) })), ...balls],
        mine >= 0 ? places.length + open.slice(0, mine).reduce((n, p) => n + p.angles.length, 0) : places.findIndex((p) => p.index === at));
    } else workshop.joints(open.flatMap((p) => p.angles.map((angle) => ({ z: p.z0, angle }))));
    const changed = key !== h.key;
    h.fit = fit;
    h.key = key;
    return changed;
  };

  const letGo = (keep: boolean) => {
    const h = hold!;
    // neben der Rakete losgelassen: Es bleibt dort schweben. Über dem Regal ist es weg
    const away = !!document.elementFromPoint(h.x, h.y)?.closest('.catalog');
    const lie: Stray | null = keep && !h.fit && !away ? { what: h.item, tilt: h.tilt, at: workshop.spare(isChunk(h.item) ? lengthOf(h.item) : 0.5) } : null;
    hold = null;
    workshop.hold(null);
    if (!keep) spot = h.stuck?.spot ?? null;
    else if (h.fit) {
      commit(h.fit.design, h.fit.spot, desk.craft, h.rest);
      hooks.heard('mount');
    } else if (lie && h.rest.length >= STRAYS) hooks.note('Too many loose parts');
    else {
      if (h.full) refuse(isChunk(h.item) ? h.item[0]!.id : h.item.id, h.why);
      else if (lie || !same(h.base, h.before)) hooks.heard('click');
      commit(h.base, null, desk.craft, lie ? [...h.rest, lie] : h.rest);
    }
    show();
  };

  /** Teil in der Hand wegwerfen */
  const toss = () => {
    const h = hold!;
    hold = null;
    workshop.hold(null);
    commit(h.base, null, desk.craft, h.rest);
    hooks.heard('click');
    show();
  };
  /** Teil in der Hand austauschen: gleiches Teil, anders gedreht */
  const swap = (item: Item, tilt = hold!.tilt) => {
    const h = hold!;
    h.item = item;
    h.tilt = tilt > 180 ? tilt - 360 : tilt <= -180 ? tilt + 360 : tilt;
    h.key = '-';
    // eben abgezogen: jetzt gilt der neue Zustand, nicht der alte Platz
    if (h.seat) h.way = 55;
    hooks.heard('click');
  };
  /** nur ein einzelnes Rumpfteil kann man umkehren */
  const turnable = (item: Item): item is readonly [Section] => isChunk(item) && item.length === 1 && canFlip(item[0]!.id);
  const flipped = (s: Section): Section => ({ id: s.id, ...cleanTrim(s.id, { ...s, flip: s.flip ? 0 : 1 }), fins: s.fins });

  // ───────────── Rakete anfassen ─────────────

  const pickUp = (i: number, e: { pointerId: number; clientX: number; clientY: number; pointerType: string }) => {
    const { what, tilt } = strays()[i]!;
    grab(what, desk.design, e, 0, null, { tilt, rest: strays().filter((_, k) => k !== i) });
  };

  const lift = (e: PointerEvent, at: Spot) => {
    const { z } = workshop.touch(press!.x, press!.y);
    const { starts, fins } = layout(desk.design);
    // Alt nimmt eine Kopie, das Teil bleibt dran
    const copy = e.altKey;
    if (at.sub !== undefined) {
      const stack = stackOf(desk.design[at.section]!.fins[at.fin!]!);
      const chunk = e.shiftKey ? stack.slice(at.sub) : [stack[at.sub]!];
      const base = copy ? desk.design : chunk.reduce((d) => remove(d, at, true), desk.design);
      return grab(chunk, base, e, 0, copy ? null : { design: desk.design, spot: at });
    }
    if (at.fin !== undefined) {
      const fin: Fin = desk.design[at.section]!.fins[at.fin]!;
      const mid = fins.find((f) => f.spot.section === at.section && f.spot.fin === at.fin)!.z;
      const [a, b] = finPart(fin.id).reach;
      const { at: _, ...item } = fin;
      return grab(item, copy ? desk.design : remove(desk.design, at, free), e, Math.max(-a, Math.min(b, z - mid)));
    }
    // Umschalt nimmt alles dahinter mit
    const chunk = e.shiftKey ? desk.design.slice(at.section) : chunkAt(desk.design, at.section, free);
    const base = copy ? desk.design : e.shiftKey ? desk.design.slice(0, at.section) : remove(desk.design, at, free);
    const length = lengthOf(chunk);
    grab(chunk, base, e, Math.max(-length / 2, Math.min(length / 2, z - starts[at.section]! - length / 2)));
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (hold?.stuck && hooks.open()) {
      hold.x = e.clientX;
      hold.y = e.clientY;
      seek();
      if (e.button > 0) return letGo(false);
      // kein Platz: Das Teil bleibt in der Hand
      if (!hold.fit && hold.full) return refuse(isChunk(hold.item) ? hold.item[0]!.id : hold.item.id, hold.why);
      const { id } = hold.stuck;
      letGo(true);
      // mit Alt gleich das nächste
      if (e.altKey && id) stick(id, e);
      return;
    }
    if (!hooks.open() || press || hold || e.button > 0) return;
    const { spot: at, stray } = hooks.only() ? { spot: null, stray: -1 } : workshop.touch(e.clientX, e.clientY);
    press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, spot: preview ? null : at, stray, mode: 'wait', touch: e.pointerType !== 'mouse' };
  });
  window.addEventListener('pointermove', (e) => {
    if (hold && (hold.stuck || e.pointerId === hold.pointer)) {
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
      if (press.stray >= 0) return pickUp(press.stray, e);
      const at = press.spot;
      // Rumpfteile quer herausziehen; längs wischen dreht. Flossen und Gewähltes folgen in jede Richtung.
      const mine = sameSpot(at, spot);
      // im Windkanal hält man die Rakete fest, statt sie zu zerlegen
      if (at && !workshop.air && (mine || (at.fin !== undefined && at.sub === undefined) || e.shiftKey || e.altKey || Math.abs(dy) > Math.abs(dx) * 0.8)) return lift(e, at);
      press.mode = 'turn';
    }
    workshop.drag(e.clientX - press.lastX, e.clientY - press.lastY, press.x);
    press.lastX = e.clientX;
    press.lastY = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => {
    if (hold && !hold.stuck && e.pointerId === hold.pointer) {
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
    // loses Teil angetippt: Es klebt am Zeiger, bis man wieder klickt
    if (was.stray >= 0) {
      if (was.touch) return;
      pickUp(was.stray, e);
      hold!.stuck = { since: performance.now(), id: null, spot };
      return hooks.heard('click');
    }
    // antippen: wählen, nochmals oder daneben: Auswahl weg
    const again = sameSpot(was.spot, spot);
    const had = spot ?? preview ?? stage;
    spot = again ? null : was.spot;
    preview = null;
    trial = null;
    if (!was.spot) stage = null;
    if (spot) hooks.heard('click');
    if (spot || had !== null) show();
  });
  canvas.addEventListener('wheel', (e) => {
    if (!hooks.open()) return;
    e.preventDefault();
    workshop.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0035), e.clientX, e.clientY);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => { if (hooks.open()) e.preventDefault(); });
  window.addEventListener('keydown', (e) => {
    if (!hooks.open() || hooks.only() || typing(e)) return;
    if (e.metaKey || e.ctrlKey) {
      // nach dem Buchstaben, nicht nach der Lage: Z und Y sind je nach Tastatur vertauscht
      const key = e.key.toLowerCase();
      if (hold || e.altKey || (key !== 'z' && key !== 'y')) return;
      e.preventDefault();
      return key === 'y' || e.shiftKey ? builder.redo() : builder.undo();
    }
    if (e.altKey) return;
    if (hooks.extras() && e.code === 'KeyX') return builder.mirror();
    if (hooks.extras() && e.code === 'KeyC') return builder.toggleSnap();
    if (e.code === 'KeyQ' || e.code === 'KeyE') return builder.spin(e.code === 'KeyE' ? 1 : -1, e.shiftKey);
    if (hold && (e.code === 'KeyW' || e.code === 'KeyS')) return builder.tilt(e.code === 'KeyW' ? 1 : -1, e.shiftKey);
    if (e.code === 'KeyA' || (hold && e.code === 'KeyD')) return builder.flip();
    if (e.code === 'Escape') return builder.clear();
    if (hold && (e.code === 'Delete' || e.code === 'Backspace')) return toss();
    if (hold || !spot) return;
    if (e.code === 'Delete' || e.code === 'Backspace') builder.drop();
    else if (e.code === 'KeyD') builder.copy();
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
  /** Kranz, um den es gerade geht */
  const ringItem = (): Loose | null => {
    if (hold) return isChunk(hold.item) ? null : hold.item;
    const item = spot && itemAt(desk.design, spot);
    return item && isFin(item.id) ? item as Loose : null;
  };
  const retrim = (change: Trim) => {
    if (hold) {
      const item = hold.item as Loose;
      hold.item = { id: item.id, ...cleanTrim(item.id, { ...item, ...change }), ...(item.stack && { stack: item.stack }) };
      hold.key = '-';
      return;
    }
    const next = fitted(change, false);
    if (!next) return;
    commit(next, spot);
    hooks.heard('click');
    show();
  };
  const travel = (from: Step[], to: Step[]) => {
    const step = hold ? undefined : from.pop();
    if (!step) return;
    to.push(now());
    const next = step.design;
    Object.assign(desk, step);
    // nur angepasst: das Teil bleibt gewählt
    if (spot && !itemAt(next, spot)) spot = null;
    if (stage !== null && stage >= stagesOf(next).length) stage = null;
    preview = null;
    trial = null;
    hooks.changed();
    hooks.heard('click');
    show();
  };

  const builder: Builder = {
    get shown() { return shownDesign(); },
    get preview() { return preview; },
    get chosen() { return hold ? null : (spot && itemAt(desk.design, spot)) ?? null; },
    get spot() { return hold ? null : spot; },
    get stage() { return spot ? stageAt(desk.design, spot.section) : stage; },
    get trial() { return trial?.metal ?? null; },
    get holding() { return !!hold; },
    get sticky() { return !!hold?.stuck; },
    get strays() { return hold ? hold.rest : strays(); },
    get flips() { const item = spot && itemAt(desk.design, spot); return !!item && !isFin(item.id) && canFlip(item.id); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get ring() { return ring; },
    get snap() { return snap; },
    tap(id, at) {
      if (hold) {
        if (!hold.stuck) return;
        // zweimal schnell geklickt: gleich anstecken
        const quick = hold.stuck.id === id && performance.now() - hold.stuck.since < 450;
        letGo(false);
        if (quick) at = undefined;
      }
      const part = partById(id)!;
      if (!save.owned.includes(id)) {
        if (preview !== id) {
          preview = id;
          previewAt = performance.now();
          trial = null;
          return show();
        }
        // Doppeltipp soll nicht aus Versehen kaufen
        if (performance.now() - previewAt < 400) return;
        if (save.coins < part.price || !buy(save, id)) return;
        hooks.heard('coins');
        hooks.changed();
      }
      preview = null;
      if (free && at) return stick(id, at);
      const next = fresh(id);
      if (!next) {
        refuse(id);
        return show();
      }
      if (!same(next.design, desk.design)) hooks.heard('mount');
      commit(next.design, next.spot);
      show();
    },
    take(id, e) {
      if (hold) return;
      if (!save.owned.includes(id)) {
        if (preview !== id && knows(save, techOf(id))) builder.tap(id);
        return hooks.note(partById(id)!.loot ? 'Capture it first' : knows(save, techOf(id)) ? 'Buy it first' : 'Research it first');
      }
      // Spitze und Antrieb gibt es je Stufe nur einmal: das alte Teil bleibt, bis das neue einrastet
      grab(isFin(id) ? { id, ...(ring && cleanTrim(id, { count: ring })) } : [{ id, ...(free ? {} : heir(desk.design, id)), fins: [] }], desk.design, e);
    },
    place(chunk) {
      if (hold) return;
      const at = site();
      const arm = armAt(desk.design, spot);
      const next = arm && !chunk.some((s) => s.fins.length) ? stackAt(desk.design, arm, chunk, (spot!.sub ?? Infinity) + 1) : insertAt(desk.design, chunk, free && spot ? spot.section + 1 : at === undefined ? Infinity : stagesOf(desk.design)[at]!.to + 1, free);
      preview = null;
      if (!next) {
        refuse(chunk[0]!.id);
        return show();
      }
      commit(next.design, next.spot);
      hooks.heard('mount');
      show();
    },
    takeKit(chunk, e) {
      if (!hold) grab(chunk, desk.design, e);
    },
    piece(of) {
      const { design } = desk;
      if (of !== undefined) {
        const s = stagesOf(design)[of];
        // eine Baugruppe weiss nichts von der Zündfolge ringsum
        return s && s.to >= s.from ? autoOrder(design.slice(s.from, s.to + 1)) : null;
      }
      if (spot?.sub !== undefined) return [itemAt(design, spot) as Section];
      return spot && design[spot.section] ? autoOrder(chunkAt(design, spot.section, free)) : null;
    },
    canNudge: (way) => !!spot && !!shift(desk.design, spot, way, free),
    nudge(way) {
      const next = spot && shift(desk.design, spot, way, free);
      if (!next) return;
      commit(next.design, next.spot);
      hooks.heard('click');
      show();
    },
    drop() {
      if (!spot) return;
      commit(remove(desk.design, spot, free), null);
      hooks.heard('click');
      show();
    },
    copy() {
      const item = spot && itemAt(desk.design, spot);
      if (!item || !spot) return;
      // die Kopie reiht sich in der Zündfolge selbst ein
      const { go: _, cut: __, ...fresh } = item;
      let next: Placed | null;
      if (spot.sub !== undefined) next = stackAt(desk.design, spot, [item as Section], spot.sub + 1);
      else if ('at' in item) {
        const { at, ...loose } = fresh as Fin;
        next = mountAt(desk.design, loose, layout(desk.design).starts[spot.section]! + at);
      } else next = insertAt(desk.design, autoOrder(chunkAt(desk.design, spot.section, free)), spot.section + 1, free);
      if (!next) return refuse(item.id);
      commit(next.design, next.spot);
      hooks.heard('mount');
      show();
    },
    adjust(change, all) {
      if (hold) return;
      const { metal } = change;
      if (metal && !save.metals.includes(metal)) {
        if (trial?.metal !== metal || trial.all !== all) {
          trial = { metal, all, since: performance.now() };
          return show();
        }
        // Doppeltipp soll nicht aus Versehen kaufen
        if (performance.now() - trial.since < 400 || save.coins < METALS[metal].price || !buyMetal(save, metal)) return;
        hooks.heard('coins');
        hooks.changed();
      }
      const next = fitted(change, all);
      if (!next) {
        if (spot) hooks.note(armAt(desk.design, spot) ? 'No room next to the other parts' : 'Too long: take a part off first');
        return;
      }
      commit(next, spot);
      hooks.heard('click');
      show();
    },
    arrange(change) {
      if (hold) return;
      commit(change(desk.design), spot);
      hooks.heard('click');
      show();
    },
    spin(way, fine = false) {
      const by = way * (fine ? TURN_FINE : TURN_STEP);
      if (hold) return swap(isChunk(hold.item) ? hold.item.map((s) => rolled(s, by)) : swung(hold.item, by));
      if (!spot) return;
      const next = turnAt(desk.design, spot, by);
      if (!next) return hooks.note('No room next to the other parts');
      commit(next, spot);
      hooks.heard('click');
      show();
    },
    tilt(way, fine = false) {
      if (!hold) return;
      const { item } = hold;
      const to = hold.tilt + way * (fine ? TURN_FINE : TURN_STEP);
      // über die Senkrechte hinaus: vorn ist jetzt hinten
      if (turnable(item) && Math.abs(to) > 90) swap([flipped(item[0])], to - Math.sign(to) * 180);
      else swap(item, to);
    },
    flip() {
      if (hold) return turnable(hold.item) ? swap([flipped(hold.item[0])]) : swap(hold.item, hold.tilt + 180);
      const item = spot && itemAt(desk.design, spot);
      if (!item || !spot) return;
      if (!builder.flips) return hooks.note('Only fits one way round');
      retrim({ flip: item.flip ? 0 : 1 });
    },
    sweep() {
      if (hold || !strays().length) return;
      commit(desk.design, spot, desk.craft, NONE);
      hooks.heard('click');
      show();
    },
    mirror() {
      const item = ringItem();
      const steps = [...RINGS];
      if (!item) {
        ring = [0, ...steps][([0, ...steps].indexOf(ring) + 1) % (steps.length + 1)]!;
        hooks.heard('click');
        return hooks.draw();
      }
      const next = steps[(steps.indexOf(ringOf(item)) + 1) % steps.length]!;
      if (hold) ring = next;
      retrim({ count: next, turn: undefined });
    },
    toggleSnap() {
      snap = !snap;
      hooks.heard('click');
      if (hold) hold.key = '-';
      hooks.draw();
    },
    pick(next) {
      if (hold) return;
      spot = next && itemAt(desk.design, next) ? next : null;
      preview = null;
      trial = null;
      show();
    },
    work(next) {
      if (hold) return;
      const now = spot ? stageAt(desk.design, spot.section) : stage;
      stage = next === null || (now === next && !spot) ? null : next;
      spot = null;
      preview = null;
      show();
    },
    extend() {
      if (hold) return;
      const [ring, ...rest] = desk.stage;
      if (!save.owned.includes(ring)) return builder.tap(ring);
      const last = stagesOf(desk.design).length - 1;
      if (free) {
        const next = insertAt(desk.design, [ring, ...rest].map((id) => ({ id, fins: [] }) as Section), Infinity, true);
        if (!next) return refuse(ring);
        commit(next.design, null);
        stage = stagesOf(next.design).length - 1;
        hooks.heard('mount');
        return show();
      }
      let next = addAt(desk.design, ring, last);
      // gleich mit dem kleinsten Tank und Antrieb, damit sie fliegt
      for (const id of rest) next = next && addAt(next.design, id, last + 1);
      if (!next) return refuse(ring);
      commit(next.design, null);
      stage = last + 1;
      hooks.heard('mount');
      show();
    },
    load(design, craft) {
      if (hold) letGo(false);
      commit(design, null, craft, NONE);
      stage = null;
      preview = null;
      hooks.heard('mount');
      show();
    },
    undo: () => travel(past, future),
    redo: () => travel(future, past),
    clear() {
      if (hold) letGo(false);
      press = null;
      spot = null;
      stage = null;
      preview = null;
      trial = null;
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
/** Winkel eines Kranzes in Grad, für die Anzeige */
export const degrees = (item: { readonly id: FinId } & Trim): number => Math.round((angleOf(item) * 180) / Math.PI) % (360 / ringOf(item));
