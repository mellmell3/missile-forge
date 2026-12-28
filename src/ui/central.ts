/** Die Zentrale: Einsatzplan, Radar und Funk, Log am Schichtende */
import { hitsFor } from '../core/mission.ts';
import { DUTIES } from '../core/duties.ts';
import { missing, statsOf } from '../core/design.ts';
import {
  ask, away, BASE_LIFE, canAsk, clock, contactById, echo, holdFire, knots, live, newShift, PASS, radioBusy, reachOf, review, stepShift, trend,
  type Contact, type Query, type Review, type Shift
} from '../core/shift.ts';
import { shipById } from '../core/ships.ts';
import type { Save } from '../core/save.ts';
import { coins, h, icons } from './dom.ts';
import type { DutyBrief } from './panel.ts';
import { createScope } from './scope.ts';

export interface Central {
  root: HTMLElement;
  /** Einsatzplan zeigen; die geplante Schicht bleibt beim Bauen erhalten */
  plan(): void;
  /** nach dem Flug zurück ans Radar */
  resume(): void;
  update(dt: number): void;
  resize(): void;
  readonly shift: Shift | null;
  readonly mode: 'plan' | 'radar' | 'log';
  /** Taste gedrückt; true = verbraucht */
  key(code: string): boolean;
  hide(): void;
  /** Kontakt wählen, wie angetippt */
  select(id: number): void;
  /** Ort eines Kontakts auf dem Schirm */
  spot(id: number): { x: number; y: number } | null;
  /** kurz für das Zielfeld der Werkstatt */
  brief(): DutyBrief;
}
interface Hooks {
  save: Save;
  /** Schuss auf einen Kontakt */
  fire(contact: Contact): void;
  build(): void;
  home(): void;
  heard(kind: 'click' | 'ping' | 'radio' | 'alarm' | 'coins' | 'win'): void;
  sound(): void;
  /** Schicht verbuchen */
  booked(level: number, result: Review): void;
}
const QUERIES: readonly Query[] = ['ping', 'call', 'inform', 'warn'];
const QUERY_NAMES: Record<Query, string> = { ping: 'Ping', call: 'Anfragen', inform: 'Informieren', warn: 'Warnen' };

export function createCentral(hooks: Hooks): Central {
  const { save } = hooks;
  const scope = createScope();
  /** gewählte Schicht; frei ist die erste noch nicht bestandene */
  let level = Math.min(save.grades.length, DUTIES.length - 1);
  let shift: Shift | null = null;
  let mode: Central['mode'] = 'plan';
  let chosen: number | null = null;
  let time = 0;
  let heardLines = 0;
  let known = 0;
  let leaving = false;
  let drawn = '';

  const head = h('header.top');
  const card = h('div.contact');
  const asks = h('div.asks');
  const fire = h('button.go.fire', { type: 'button', onclick: () => shoot() }, 'Feuer');
  const side = h('section.desk');
  const sheet = h('div.report');
  const root = h('div.central', { hidden: true }, h('div.screen', null, scope.canvas), head, side, sheet);
  const range = () => reachOf(statsOf(save.design).range);

  const askButtons = new Map<Query, HTMLButtonElement>(QUERIES.map((q) => [q, h('button.ask', { type: 'button', 'data-ask': q, onclick: () => send(q) }, icons[q](), h('span', null, QUERY_NAMES[q]))]));
  asks.append(...askButtons.values());

  const send = (q: Query) => {
    if (!shift || chosen === null || !ask(shift, chosen, q)) return;
    hooks.heard(q === 'ping' ? 'ping' : 'radio');
    drawDesk();
  };
  const shoot = () => {
    const c = shift && chosen !== null ? contactById(shift, chosen) : undefined;
    if (!shift || !c || holdFire(shift, c, range())) return;
    hooks.fire(c);
  };

  const fresh = () => {
    shift = newShift(DUTIES[level]!, (Math.random() * 2 ** 31) | 0);
    scope.clear();
    chosen = null;
    time = 0;
    heardLines = 0;
    known = 0;
  };
  const setMode = (next: Central['mode']) => {
    mode = next;
    root.hidden = false;
    root.dataset.mode = next;
    if (next !== 'log') root.classList.remove('struck');
    drawn = '';
    leaving = false;
    sheet.replaceChildren();
  };

  const brief = (): DutyBrief => {
    const duty = DUTIES[level]!;
    const ship = shipById(duty.toughest)!;
    return { title: duty.name, range: duty.range, hp: ship.hp, missiles: duty.missiles, toughest: ship.name };
  };

  const drawPlan = () => {
    if (!shift) return;
    const duty = shift.duty;
    const b = brief();
    const lack = missing(save.design);
    const reach = range();
    const hits = hitsFor(b.hp, statsOf(save.design).damage);
    const far = reach >= b.range;
    const strong = hits <= 3;
    const step = (d: number) => () => {
      level += d;
      fresh();
      drawPlan();
      scope.resize();
    };
    head.replaceChildren(
      h('button.round', { type: 'button', 'aria-label': 'Zurück', onclick: hooks.home }, icons.left()),
      h('strong.title', null, 'Einsatzplan'),
      h('span.round.flat', null));
    const check = (ok: boolean, name: string, value: string, want: string) => h('li', { 'data-ok': ok ? '' : undefined }, ok ? icons.done() : icons.close(), h('span', null, name), h('b', null, value), h('small', null, want));
    const grade = save.grades[level];
    side.replaceChildren(
      h('div.goal.watch', null,
        h('button.step', { type: 'button', 'aria-label': 'Vorige Schicht', disabled: level === 0, onclick: step(-1) }, icons.left()),
        h('div.ship', null, h('strong', null, duty.name), h('small', null, `${duty.night ? 'Nacht' : 'Tag'} ${level + 1} · ${clock(shift, 0)}–${clock(shift, 9999)}${grade ? ` · Note ${grade}` : ''}`)),
        h('button.step', { type: 'button', 'aria-label': 'Nächste Schicht', disabled: level >= Math.min(save.grades.length, DUTIES.length - 1), onclick: step(1) }, icons.right())),
      h('div.tactic', null, ...duty.brief.map((t) => h('p', null, t)), h('p.word', null, 'Losung heute: ', h('b', null, shift.word))),
      h('ul.checks', null,
        check(far, 'Reichweite', `${coins(reach)} m`, `ab ${coins(b.range)} m`),
        check(strong, b.toughest, Number.isFinite(hits) ? `${hits} Treffer` : 'keine Ladung', `${b.missiles} Raketen`)),
      h('div.row', null,
        h('button.quiet', { type: 'button', onclick: hooks.build }, 'Rakete bauen'),
        h('button.go', { type: 'button', 'data-primary': '', disabled: !!lack, onclick: begin }, lack ?? 'Schicht starten')));
  };
  const begin = () => {
    if (!shift || missing(save.design)) return;
    setMode('radar');
    head.replaceChildren(...radarHead);
    drawHead();
    side.replaceChildren(card, asks, fire);
    drawDesk();
    scope.resize();
  };

  // Kopf am Radar: bleibt stehen, nur die Werte ändern sich (sonst ginge ein Tipp während des Zeichnens verloren)
  const watch = h('strong');
  const word = h('b');
  const lives = h('div.lives', null, ...Array.from({ length: BASE_LIFE }, () => icons.shield()));
  const stock = h('span');
  const stocked = h('div.stock', null, icons.missile(), stock);
  const mute = h('button.round', { type: 'button', onclick: () => { hooks.sound(); drawHead(); } });
  const radarHead = [h('div.watchman', null, watch, h('small', null, 'Losung ', word)), lives, stocked,
    h('div.tools', null, mute, h('button.round', { type: 'button', 'aria-label': 'Schicht abbrechen', onclick: () => leave() }, icons.close()))];
  const drawHead = () => {
    if (!shift) return;
    watch.textContent = clock(shift, shift.time);
    word.textContent = shift.word;
    stock.textContent = String(shift.missiles);
    stocked.setAttribute('aria-label', `${shift.missiles} Raketen`);
    lives.setAttribute('aria-label', `Basis ${shift.life} von ${BASE_LIFE}`);
    [...lives.children].forEach((icon, i) => icon.toggleAttribute('data-used', i >= shift!.life));
    if (mute.dataset.on !== String(save.sound)) {
      mute.dataset.on = String(save.sound);
      mute.setAttribute('aria-label', save.sound ? 'Ton aus' : 'Ton an');
      mute.replaceChildren(save.sound ? icons.sound() : icons.mute());
    }
  };
  const leave = () => {
    leaving = true;
    sheet.replaceChildren(h('div.box', null, h('h2', null, 'Schicht abbrechen?'), h('div.row', null,
      h('button.quiet', { type: 'button', onclick: () => { shift = null; hooks.home(); } }, 'Abbrechen'),
      h('button.go', { type: 'button', 'data-primary': '', onclick: () => { leaving = false; sheet.replaceChildren(); } }, 'Weiter'))));
  };

  /** Kontaktkarte und Knöpfe; nur neu zeichnen, wenn sich etwas geändert hat */
  const drawDesk = () => {
    if (!shift) return;
    const s = shift;
    const c = chosen === null ? undefined : contactById(s, chosen);
    if (!c) chosen = null;
    const m = c && scope.seen(c);
    const t = c && trend(s, c);
    const heard = c ? s.lines.filter((l) => l.id === c.id && l.from !== 'base').slice(-3) : s.lines.filter((l) => l.from !== 'base').slice(-2);
    const waiting = s.pending.find((p) => p.id === chosen);
    const hold = c ? holdFire(s, c, range()) : 'x';
    const far = m ? Math.round(Math.hypot(m.x, m.z) / 50) * 50 : 0;
    const state = [chosen, far, t?.to, heard.length, heard.at(-1)?.t, waiting?.query, hold, radioBusy(s), c?.shown, s.missiles].join('|');
    if (state === drawn) return;
    drawn = state;
    if (!c || !t) {
      card.replaceChildren(h('strong', null, live(s).length ? 'Kontakt antippen' : 'Radar sucht …'), h('ul.heard', null, ...heard.map((l) => h('li', { 'data-tone': l.tone }, `${l.id}: ${l.text}`))));
    } else {
      const to = { Basis: 'Kurs Basis', Hafen: 'Kurs Hafen', vorbei: 'fährt vorbei', steht: 'hält an' }[t.to];
      card.replaceChildren(
        h('strong', null, `Kontakt ${c.id}`),
        h('dl', null,
          ...([['Echo', echo(c)], ['Tempo', `${c.halt > 0 ? 0 : knots(c.speed)} kn`], ['Abstand', `${coins(far)} m`]] as const).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))),
          h('div', { 'data-hot': t.to === 'Basis' ? '' : undefined }, h('dt', null, 'Bahn'), h('dd', null, to))),
        h('ul.heard', null, ...heard.map((l) => h('li', { 'data-tone': l.tone }, l.text)), waiting && h('li.wait', null, waiting.query === 'ping' ? 'Ping …' : 'Funk …')));
    }
    for (const [q, b] of askButtons) {
      b.disabled = !c || !canAsk(s, c.id, q);
      b.toggleAttribute('data-done', !!c && c.asked[q] !== undefined);
    }
    fire.disabled = !c || !!hold;
    fire.textContent = c && hold ? hold : 'Feuer';
  };

  const drawLog = (r: Review) => {
    if (!shift) return;
    const s = shift;
    const verdict = r.innocents ? 'Schrecklich' : r.grade >= 5.5 ? 'Hervorragend' : r.grade >= PASS ? 'Gut gemacht' : 'Ungenügend';
    const on = r.grade >= PASS && level < DUTIES.length - 1;
    head.replaceChildren();
    side.replaceChildren();
    sheet.replaceChildren(h('div.box.log', null,
      h('header', null, h('b.grade', { 'data-tone': r.innocents ? 'awful' : r.grade >= PASS ? 'good' : 'bad' }, String(r.grade)), h('div', null, h('h2', null, verdict), h('small', null, `Log ${s.duty.night ? 'Nacht' : 'Tag'} ${level + 1} · Basis ${s.life}/${BASE_LIFE}`))),
      h('ol', null, ...r.entries.map((e) => h('li', { 'data-tone': e.tone },
        h('time', null, clock(s, e.t)),
        h('i', { 'data-side': e.side }),
        h('div', null, h('b', null, e.name), h('span', null, ` ${e.deed}`), (e.tell && e.side === 'enemy') && h('small', null, e.tell), (e.tone === 'awful') && h('small', null, e.side === 'friend' ? 'Eigene Leute' : 'Zivile an Bord')),
        h('em', null, e.coins ? `+${coins(e.coins)}` : '')))),
      h('p.sum', null, icons.coin(), coins(r.coins)),
      h('div.row', null,
        h('button.quiet', { type: 'button', onclick: hooks.home }, 'Werkstatt'),
        h('button.go', { type: 'button', 'data-primary': '', onclick: () => central.plan() }, on ? 'Nächste Schicht' : 'Nochmal'))));
    if (on) level++;
  };

  scope.canvas.addEventListener('pointerdown', (e) => {
    if (!shift || mode !== 'radar') return;
    const box = scope.canvas.getBoundingClientRect();
    chosen = scope.pick(shift, e.clientX - box.left, e.clientY - box.top, chosen);
    if (chosen !== null) hooks.heard('click');
    drawDesk();
  });

  root.addEventListener('animationend', () => root.classList.remove('struck'));

  const central: Central = {
    root,
    get shift() { return shift; },
    get mode() { return mode; },
    brief,
    plan() {
      if (!shift || mode !== 'plan') {
        level = Math.min(level, save.grades.length, DUTIES.length - 1);
        fresh();
      }
      setMode('plan');
      drawPlan();
      scope.resize();
    },
    resume() {
      root.hidden = false;
      root.classList.remove('struck');
      drawn = '';
      drawHead();
      drawDesk();
      scope.resize();
    },
    hide() {
      root.hidden = true;
    },
    resize: () => scope.resize(),
    select(id) {
      chosen = id;
      drawDesk();
    },
    spot(id) {
      const c = shift && contactById(shift, id);
      return c ? scope.at(c) : null;
    },
    update(dt) {
      if (!shift) return;
      if (mode === 'radar' && !leaving) {
        const second = Math.floor(shift.time);
        time += dt;
        stepShift(shift, dt);
        if (Math.floor(shift.time) !== second) drawHead();
        const lines = shift.lines.length;
        if (lines > heardLines) {
          const l = shift.lines[lines - 1]!;
          if (l.text === 'Basis getroffen!') {
            hooks.heard('alarm');
            root.classList.remove('struck');
            void root.offsetWidth;
            root.classList.add('struck');
          } else if (l.from !== 'base') hooks.heard('radio');
          heardLines = lines;
        }
        if (shift.contacts.length > known) {
          known = shift.contacts.length;
          hooks.heard('ping');
        }
        drawDesk();
        if (shift.over) {
          const r = review(shift);
          setMode('log');
          hooks.booked(level, r);
          drawLog(r);
        }
      }
      if (mode !== 'log') scope.draw(shift, { range: range(), ...(mode === 'plan' && { need: shift.duty.range }), chosen, plan: mode === 'plan', time });
    },
    key(code) {
      if (mode !== 'radar' || !shift || leaving) return false;
      const digit = /^Digit([1-4])$/.exec(code)?.[1];
      if (digit) send(QUERIES[Number(digit) - 1]!);
      else if (code === 'KeyF') shoot();
      else if (code === 'Tab') {
        const list = live(shift).filter((c) => scope.seen(c)).sort((a, b) => away(a) - away(b));
        if (!list.length) return true;
        chosen = list[(list.findIndex((c) => c.id === chosen) + 1) % list.length]!.id;
        drawDesk();
      } else return false;
      return true;
    }
  };
  return central;
}
