/** Die Zentrale: Einsatzplan, Radar und Funk, Log am Schichtende */
import { hitsFor } from '../core/mission.ts';
import { DUTIES } from '../core/duties.ts';
import { missing, statsOf } from '../core/design.ts';
import {
  ask, away, BASE_LIFE, canAsk, clock, contactById, echo, holdFire, knots, live, newShift, PASS, radioBusy, reachOf, review, stepShift, trend,
  type Contact, type Query, type Review, type Shift
} from '../core/shift.ts';
import { shipById } from '../core/ships.ts';
import { createAboard, type Cue } from '../core/aboard.ts';
import type { Save } from '../core/save.ts';
import { createBoard, type Pen, type Row } from './board.ts';
import { coins, h, icons } from './dom.ts';
import type { DutyBrief } from './panel.ts';
import { ring, script, sketch, tick } from './pencil.ts';
import { createRoom } from './room.ts';
import { createScope } from './scope.ts';
import { createTypist } from './typist.ts';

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
  /** was zu einem Kontakt auf der Tafel steht */
  noted(id: number): string[];
  /** kurz für das Zielfeld der Werkstatt */
  brief(): DutyBrief;
}
interface Hooks {
  save: Save;
  /** Schuss auf einen Kontakt */
  fire(contact: Contact): void;
  build(): void;
  home(): void;
  heard(kind: 'click' | 'ping' | 'radio' | 'alarm' | 'type' | 'bell' | 'pencil'): void;
  /** Geräusch an Bord */
  aboard(cue: Cue): void;
  sound(): void;
  /** Schicht verbuchen */
  booked(level: number, result: Review): void;
}
const QUERIES: readonly Query[] = ['ping', 'call', 'inform', 'warn'];
const QUERY_NAMES: Record<Query, string> = { ping: 'Ping', call: 'Anfragen', inform: 'Informieren', warn: 'Warnen' };
const PAPER_RED = [176, 36, 24] as const;
const PAPER_GREEN = [34, 92, 60] as const;

/** Funkspruch in Stichworten für die Tafel; für alle Seiten gleich, sie verrät nichts */
const brief = (text: string): string => {
  const word = /Losung (\S+?)[.!]/.exec(text)?.[1];
  const who = /^Patrouille (\d+)/.exec(text)?.[1];
  if (word) return `${who ? `P${who}, ` : ''}Losung ${word}`;
  if (/drehen ab/.test(text)) return 'dreht ab';
  if (/schneller/.test(text)) return 'schneller!';
  if (/flieht/.test(text)) return 'flieht';
  if (/^Getroffen/.test(text)) return 'getroffen';
  if (/^Nicht getroffen/.test(text)) return 'verfehlt';
  if (/^Keine Antwort/.test(text)) return 'schweigt';
  return text.replace(', Ziel Hafen.', ', Hafen').replace(', wir fischen hier.', ', fischt').replace('. Wo sind wir?', ', verirrt').replace(/\.$/, '');
};

export function createCentral(hooks: Hooks): Central {
  const { save } = hooks;
  const scope = createScope();
  const room = createRoom();
  const aboard = createAboard();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const board = createBoard();
  const paper = createTypist();
  /** gewählte Schicht; frei ist die erste noch nicht bestandene */
  let level = Math.min(save.grades.length, DUTIES.length - 1);
  let shift: Shift | null = null;
  let mode: Central['mode'] = 'plan';
  let chosen: number | null = null;
  let time = 0;
  let heardLines = 0;
  let known = 0;
  /** wann die Tafel wieder nachgeführt wird */
  let nextBoard = 0;
  let leaving = false;
  let drawn = '';

  const head = h('header.top');
  const card = h('div.contact');
  const asks = h('div.asks');
  const fire = h('button.go.fire', { type: 'button', onclick: () => shoot() }, 'Feuer');
  const side = h('section.desk');
  const sheet = h('div.report');
  const desk = h('div.console', null, card, asks, fire);
  /** am Handy: Tafel statt Radar */
  const flip = h('button.flip', { type: 'button', onclick: () => turn(root.dataset.view !== 'board') }, 'Tafel');
  const root = h('div.central', { hidden: true }, room.root, h('div.screen', null, scope.canvas), board.root, flip, head, side, sheet);
  const turn = (on: boolean) => {
    root.dataset.view = on ? 'board' : 'radar';
    flip.textContent = on ? 'Radar' : 'Tafel';
    board.resize();
  };
  const range = () => reachOf(statsOf(save.design).range);

  /** Raum neu malen; er richtet sich nach dem, was gerade wo steht */
  const furnish = () => {
    if (root.hidden) return;
    const all = root.getBoundingClientRect();
    const rect = (e: Element) => {
      const r = e.getBoundingClientRect();
      return { x: r.left - all.left, y: r.top - all.top, w: r.width, h: r.height };
    };
    const screen = rect(scope.canvas);
    const tube = scope.dial();
    room.paint({
      mode, night: !!shift?.duty.night, screen, desk: rect(side), head: rect(head),
      dial: mode === 'radar' ? { x: screen.x + tube.x, y: screen.y + tube.y, r: tube.r } : null,
      flip: flip.offsetParent ? rect(flip) : null,
      note: mode === 'plan' && side.firstElementChild ? rect(side.querySelector('.order') ?? side) : null
    });
  };
  /** Funk und Alarm gehen vor: Der Raum schweigt so lange */
  const say = (kind: 'radio' | 'alarm') => {
    hooks.heard(kind);
    aboard.hush(kind === 'alarm' ? 2.5 : 1.1);
    if (kind === 'radio') room.speak(0.9);
  };

  const askButtons = new Map<Query, HTMLButtonElement>(QUERIES.map((q) => [q, h('button.ask', { type: 'button', 'data-ask': q, onclick: () => send(q) }, icons[q](), h('span', null, QUERY_NAMES[q]))]));
  asks.append(...askButtons.values());

  const send = (q: Query) => {
    if (!shift || chosen === null || !ask(shift, chosen, q)) return;
    if (q === 'ping') hooks.heard('ping');
    else say('radio');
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
    nextBoard = 0;
  };
  const setMode = (next: Central['mode']) => {
    mode = next;
    root.hidden = false;
    root.dataset.mode = next;
    root.toggleAttribute('data-night', !!shift?.duty.night);
    turn(false);
    if (next !== 'log') root.classList.remove('struck');
    drawn = '';
    leaving = false;
    sheet.replaceChildren();
  };

  const goal = (): DutyBrief => {
    const duty = DUTIES[level]!;
    const ship = shipById(duty.toughest)!;
    return { title: duty.name, range: duty.range, hp: ship.hp, hits: duty.hits, toughest: ship.name };
  };

  /** Note mit Rotstift, eingekreist */
  const mark = (grade: number) => {
    const ink = script(String(grade), 34, 7);
    const circle = ring(33, 5, 3, 1.1);
    for (const l of ink.lines) for (let i = 0; i < l.length; i += 2) { l[i]! += 39 - ink.width / 2; l[i + 1]! += 22; }
    for (const l of circle.lines) for (let i = 0; i < l.length; i += 2) { l[i] = l[i]! * 1.06 + 39; l[i + 1] = l[i + 1]! * 0.98 + 39; }
    return sketch({ ...ink, lines: [...ink.lines, ...circle.lines], thick: 4 }, grade >= PASS ? PAPER_GREEN : PAPER_RED, 78, 78, 0, 0);
  };
  const drawPlan = () => {
    if (!shift) return;
    const duty = shift.duty;
    const b = goal();
    const lack = missing(save.design);
    const reach = range();
    const hits = hitsFor(b.hp, statsOf(save.design).damage);
    const far = reach >= b.range;
    const strong = hits <= b.hits;
    const step = (d: number) => () => {
      level += d;
      fresh();
      drawPlan();
      scope.resize();
      root.toggleAttribute('data-night', !!shift?.duty.night);
      furnish();
    };
    head.replaceChildren(
      h('button.round', { type: 'button', 'aria-label': 'Zurück', onclick: hooks.home }, icons.left()),
      h('strong.title', null, 'Einsatzplan'),
      h('span.round.flat', null));
    const check = (ok: boolean, name: string, value: string, want: string) => h('li', { 'data-ok': ok ? '' : undefined }, sketch(tick(14, ok), ok ? PAPER_GREEN : PAPER_RED, 20, 20, 3, 3), h('span', null, name), h('b', null, value), h('small', null, want));
    const grade = save.grades[level];
    side.replaceChildren(
      h('div.goal.watch', null,
        h('button.step', { type: 'button', 'aria-label': 'Vorige Schicht', disabled: level === 0, onclick: step(-1) }, icons.left()),
        h('div.ship', null, h('strong', null, duty.name), h('small', null, `${duty.night ? 'Nacht' : 'Tag'} ${level + 1} · ${duty.missiles} Raketen${grade ? ` · Note ${grade}` : ''}`)),
        h('button.step', { type: 'button', 'aria-label': 'Nächste Schicht', disabled: level >= Math.min(save.grades.length, DUTIES.length - 1), onclick: step(1) }, icons.right())),
      h('div.order', null,
        h('strong', null, 'Einsatzbefehl'), h('span.stamp', { 'aria-hidden': 'true' }, 'Geheim'),
        h('div.tactic', null, ...duty.brief.map((t) => h('p', null, t)), h('p.word', null, 'Losung heute: ', h('b', null, shift.word))),
        h('ul.checks', null,
        check(far, 'Reichweite', `${coins(reach)} m`, `ab ${coins(b.range)} m`),
        check(strong, b.toughest, Number.isFinite(hits) ? `${hits} Treffer` : 'keine Ladung', `max. ${b.hits}`))),
      h('div.row', null,
        h('button.quiet', { type: 'button', onclick: hooks.build }, 'Rakete bauen'),
        h('button.go', { type: 'button', 'data-primary': '', disabled: !!lack, onclick: begin }, lack ?? 'Schicht starten')));
  };
  const begin = () => {
    if (!shift || missing(save.design)) return;
    setMode('radar');
    head.replaceChildren(...radarHead);
    drawHead();
    side.replaceChildren(paper.root, desk);
    paper.clear();
    paper.add({ time: clock(shift, 0), id: 0, way: '', text: `Wache beginnt. Losung ${shift.word}.` });
    // eine Zeile je Kontakt; bei wenigen bleibt unten Platz
    board.clear(Math.max(8, shift.waiting.length + shift.contacts.length));
    drawDesk();
    scope.resize();
    board.resize();
    furnish();
    aboard.sit();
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
    paper.pick(chosen);
    const waiting = s.pending.filter((p) => p.id === chosen).map((p) => p.query);
    const hold = c ? holdFire(s, c, range()) : 'x';
    const far = m ? Math.round(Math.hypot(m.x, m.z) / 50) * 50 : 0;
    const state = [chosen, far, t?.to, waiting.join(), hold, radioBusy(s), c?.shown, c && Object.keys(c.asked).length, live(s).length > 0, s.missiles].join('|');
    if (state === drawn) return;
    drawn = state;
    if (!c || !t) {
      card.replaceChildren(h('strong', null, live(s).length ? 'Kontakt antippen' : 'Radar sucht …'));
    } else {
      const to = { Basis: 'Kurs Basis', Hafen: 'Kurs Hafen', vorbei: 'fährt vorbei', steht: 'hält an' }[t.to];
      card.replaceChildren(
        h('strong', null, `Kontakt ${c.id}`),
        h('dl', null,
          ...([['Echo', echo(c)], ['Tempo', `${c.halt > 0 ? 0 : knots(c.speed)} kn`], ['Abstand', `${coins(far)} m`]] as const).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))),
          h('div', { 'data-hot': t.to === 'Basis' ? '' : undefined }, h('dt', null, 'Bahn'), h('dd', null, to))));
    }
    for (const [q, b] of askButtons) {
      b.disabled = !c || !canAsk(s, c.id, q);
      b.toggleAttribute('data-done', !!c && c.asked[q] !== undefined);
      b.toggleAttribute('data-wait', waiting.includes(q));
    }
    fire.disabled = !c || !!hold;
    fire.textContent = c && hold ? hold : 'Feuer';
  };

  /** nur, was die Wache wissen kann: Echo, Kennung und Funk */
  const rows = (s: Shift): Row[] => s.contacts.map((c) => {
    const m = scope.seen(c);
    if (c.fate || !m) return { id: c.id, cells: c.fate === 'sunk' ? { reply: ['versenkt', 'red'] } : {}, out: c.fate ? (c.fate === 'sunk' ? 'sunk' : 'gone') : null };
    const heard = s.lines.filter((l) => l.id === c.id && l.from !== 'base');
    const of = (...q: Query[]) => heard.findLast((l) => l.query && q.includes(l.query));
    const call = of('call');
    const back = heard.findLast((l) => !l.query) ?? of('inform', 'warn');
    const to = trend(s, c).to;
    const code = c.shown && ({ friend: ['Freund', 'blue'], civil: ['Zivil', 'green'], none: ['keine', 'yellow'] } as const)[c.shown];
    const pen = (tone?: string): Pen => (tone === 'bad' ? 'red' : 'yellow');
    return {
      id: c.id, out: null,
      cells: {
        nr: [String(c.id)],
        bearing: [String(Math.round(((Math.atan2(m.x, -m.z) * 180) / Math.PI + 360) % 360)).padStart(3, '0')],
        km: [(Math.hypot(m.x, m.z) / 1000).toFixed(1)],
        speed: [String(c.halt > 0 ? 0 : knots(c.speed))],
        course: [to, to === 'Basis' ? 'red' : 'white'],
        ...(code && { code }),
        ...(call ? { answer: [brief(call.text), 'yellow'] as const } : back && { answer: [board.slim ? brief(back.text) : '', pen(back.tone)] as const }),
        ...(back && { reply: [back.text === 'Basis getroffen!' ? 'schiesst!' : brief(back.text).replace('Losung ', ''), pen(back.tone)] as const })
      }
    };
  });

  /** neue Funksprüche aufs Papier, mit Ton */
  const listen = (s: Shift) => {
    for (const l of s.lines.slice(heardLines)) {
      paper.add({ time: clock(s, l.t), id: l.id, way: l.from === 'base' ? 'an' : l.from === 'ship' ? 'von' : 'zu', text: l.text, red: l.tone === 'bad' });
      nextBoard = 0;
      if (l.text === 'Basis getroffen!') {
        say('alarm');
        root.classList.remove('struck');
        void root.offsetWidth;
        root.classList.add('struck');
      } else if (l.from !== 'base') say('radio');
    }
    heardLines = s.lines.length;
  };

  const drawLog = (r: Review) => {
    if (!shift) return;
    const s = shift;
    const verdict = r.innocents ? 'Schrecklich' : r.grade >= 5.5 ? 'Hervorragend' : r.grade >= PASS ? 'Gut gemacht' : 'Ungenügend';
    const on = r.grade >= PASS && level < DUTIES.length - 1;
    head.replaceChildren();
    side.replaceChildren();
    sheet.replaceChildren(h('div.box.log', null,
      h('header', null,
        h('b.grade', { 'data-tone': r.innocents ? 'awful' : r.grade >= PASS ? 'good' : 'bad' }, h('span', null, String(r.grade)), mark(r.grade)),
        h('div', null, h('small', null, `Log ${s.duty.night ? 'Nacht' : 'Tag'} ${level + 1} · Basis ${s.life}/${BASE_LIFE}`), h('h2', { 'data-tone': r.grade >= PASS ? 'good' : 'bad' }, verdict))),
      h('ol', null, ...r.entries.map((e) => h('li', { 'data-tone': e.tone },
        h('time', null, clock(s, e.t)),
        h('i', { 'data-side': e.side }),
        h('div', null, h('b', null, e.name), h('span', null, ` ${e.deed}`), (e.tell && e.side === 'enemy') && h('small', null, e.tell), (e.tone === 'awful') && h('small', null, e.side === 'friend' ? 'Eigene Leute' : 'Zivile an Bord')),
        h('em', null, e.coins ? `+${coins(e.coins)}` : ''),
        sketch(tick(13, e.tone === 'good'), e.tone === 'good' ? PAPER_GREEN : PAPER_RED, 18, 18, 3, 3)))),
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
  board.root.addEventListener('pointerdown', (e) => {
    if (!shift || mode !== 'radar') return;
    const id = board.pick(e.clientX, e.clientY - board.root.getBoundingClientRect().top - board.root.clientTop);
    if (id === null) return;
    chosen = id;
    hooks.heard('click');
    drawDesk();
  });

  root.addEventListener('animationend', () => root.classList.remove('struck'));

  const central: Central = {
    root,
    get shift() { return shift; },
    get mode() { return mode; },
    brief: goal,
    noted: (id) => board.text(id),
    plan() {
      if (!shift || mode !== 'plan') {
        level = Math.min(level, save.grades.length, DUTIES.length - 1);
        fresh();
      }
      setMode('plan');
      drawPlan();
      scope.resize();
      furnish();
    },
    resume() {
      root.hidden = false;
      root.classList.remove('struck');
      drawn = '';
      drawHead();
      drawDesk();
      scope.resize();
      board.resize();
      // der Flug hat gedauert: Papier und Tafel sind inzwischen nachgeführt
      if (shift) {
        listen(shift);
        board.sync(rows(shift), chosen);
      }
      board.settle();
      paper.settle();
      furnish();
      aboard.sit();
    },
    hide() {
      root.hidden = true;
    },
    resize() {
      scope.resize();
      board.resize();
      furnish();
    },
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
      const cue = aboard.step(dt);
      if (cue) hooks.aboard(cue);
      const [hours, minutes] = clock(shift, shift.time).split(':').map(Number);
      room.lean(aboard.roll, hours! * 60 + minutes!);
      if (mode === 'radar' && !leaving) {
        const second = Math.floor(shift.time);
        time += dt;
        stepShift(shift, dt);
        if (Math.floor(shift.time) !== second) drawHead();
        listen(shift);
        if (shift.contacts.length > known) {
          for (const c of shift.contacts.slice(known)) paper.add({ time: clock(shift, c.born), id: c.id, way: 'zu', text: 'Neuer Kontakt' });
          known = shift.contacts.length;
          hooks.heard('ping');
        }
        drawDesk();
        if (time >= nextBoard) {
          nextBoard = time + 0.25;
          board.sync(rows(shift), chosen);
        }
        if (board.update(dt, calm.matches ? 0 : aboard.roll)) hooks.heard('pencil');
        const typed = paper.update(dt);
        if (typed) hooks.heard(typed === 'line' ? 'type' : 'bell');
        if (shift.over) {
          const r = review(shift);
          setMode('log');
          hooks.booked(level, r);
          drawLog(r);
          furnish();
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
