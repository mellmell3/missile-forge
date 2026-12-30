/** Die Kommandozentrale: verbindet den Raum mit der Wache, dazu die Leiste mit Kontakt, Funk und Waffen */
import type { Film } from '../game/post.ts';
import { hitsFor } from '../core/mission.ts';
import { punch } from '../core/damage.ts';
import { DUTIES, levelOf } from '../core/duties.ts';
import { parseOrder, reward, wording } from '../core/orders.ts';
import { grounded, overall, statsOf, verdict } from '../core/design.ts';
import {
  ask, away, BASIC_GEAR, callStrike, canAsk, clock, contactById, cpa, designate, domain, EMITTER_NAMES, callBoat, padOpen, padStep, padStock, padView, STEP_NAMES, holdBoat, sendJet, fireAuto, fireBow, fireFish, fireSam, fireShore, headingOf, resetBreaker, seeing, holdBow, holdFire, holdShore, inAir, inbound, HUSH, launchChaff, live, lureFor, menace, newWatch, PASS, reachOf, review,
  setRadar, soundQuarters, speedOf, stepWatch, title, trend, turnShip, ZONE,
  type Contact, type Gear, type Line, type Mode, type Profile, type Query, type Review, type Tag, type Watch
} from '../core/watch.ts';
import { MISFIT, misfit } from '../core/boat.ts';
import { isPad, needFrom, PAD_NAMES, PADS, type PadId } from '../core/pads.ts';
import { bellsAt, reliefOf, strokes } from '../core/bells.ts';
import { due } from '../core/grudge.ts';
import { shipById, type ShipId } from '../core/ships.ts';
import { dressOf, hullOf } from '../core/dress.ts';
import { flash, holdLamp, lit } from '../core/signal.ts';
import type { Sight } from '../game/lookout.ts';
import { moodAt } from '../world/moods.ts';
import { createAboard, type Cue } from '../core/aboard.ts';
import { airChance, DECK } from '../core/planes.ts';
import { COLD, exposed, level as level_, voice, type Voice } from '../core/sonar.ts';
import { fishers, interceptors, loadedFish, loadedSam, markOf, nextUp, openTo, type Save } from '../core/save.ts';
import { bearing, feet, letter, mark as gradeText, range as yd, skunk } from '../core/units.ts';
import { createCicRoom, type Station } from '../cic/room.ts';
import type { Switch } from '../cic/console.ts';
import { SCOPE } from '../cic/furniture.ts';
import { tracked } from '../cic/glass.ts';
import { drawCard, drawChart, drawIntel, drawOrder, headline, skyText } from '../cic/papers.ts';
import { createBridge } from './bridge.ts';
import { h, icons, money } from './dom.ts';
import { createVolume, type VolumeHooks } from './volume.ts';
import type { DutyBrief } from './panel.ts';
import { ring, script, sketch, tick } from './pencil.ts';
import './cic.css';
import type { Camera, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';

export interface Central {
  root: HTMLElement;
  scene: Scene;
  camera: Camera;
  /** Filmstufe für den Raum */
  film: Film;
  /** Befehl zeigen; die geplante Wache bleibt beim Bauen erhalten */
  /** Planung; wanted = gleich zu dieser Wache */
  plan(wanted?: number): void;
  /** nach dem Flug zurück ins CIC */
  resume(): void;
  update(dt: number): void;
  resize(): void;
  readonly watch: Watch | null;
  readonly mode: 'plan' | 'radar' | 'log';
  readonly station: Station;
  /** was im Kopfhörer am Horchgerät zu hören ist */
  readonly phones: { kind: Voice['kind']; beat: number; loud: number } | null;
  go(station: Station, now?: boolean): void;
  /** Taste gedrückt; true = verbraucht */
  key(code: string): boolean;
  hide(): void;
  /** Kontakt wählen, wie angeklickt */
  select(id: number): void;
  /** Ort eines Kontakts auf dem Schirm */
  spot(id: number): { x: number; y: number } | null;
  /** Ort einer Taste am Waffenpult */
  button(id: Switch): { x: number; y: number };
  /** Ort einer Sicherung auf der Schalttafel */
  breaker(i: number): { x: number; y: number };
  /** Ort eines Punkts (0…1) einer Station auf dem Schirm */
  at(station: Station, u: number, v: number): { x: number; y: number };
  /** was zu einem Kontakt auf der Statustafel steht */
  noted(id: number): string[];
  /** kurz für das Zielfeld der Werkstatt */
  brief(): DutyBrief;
}
interface Hooks {
  /** Filmkapsel fangen */
  film(): void;
  save: Save;
  renderer: WebGLRenderer;
  canvas: HTMLCanvasElement;
  /** ist die Zentrale gerade auf dem Schirm? */
  open(): boolean;
  pictures(): Partial<Record<ShipId, string>>;
  gear?(): Gear;
  /** Flugzeug im Hangar; heavy = trägt die geplante Rakete nicht */
  carrier?(): { name: string; heavy: boolean };
  /** Bild der Brückenkamera; null = kein Ziel, false = Kamera besetzt */
  look?(target: WebGLRenderTarget, sight: Sight | null, dt: number): { gain: number } | null;
  /** Rakete von Hand auf einen Kontakt fliegen */
  fire(contact: Contact): void;
  build(): void;
  lab?(): void;
  /** Werft */
  yard?(): void;
  home(): void;
  heard(kind: 'click' | 'ping' | 'radio' | 'alarm' | 'type' | 'bell' | 'pencil' | 'quarters' | 'hatch' | 'sonar' | 'gun' | 'breaker' | 'beeps'): void;
  /** Spielstand sichern */
  changed?(): void;
  /** Geräusch an Bord */
  aboard(cue: Cue): void;
  volume: VolumeHooks;
  /** Wache verbuchen: Forschungspunkte, erfüllte Befehle, Beförderung und Bänder */
  booked(level: number, result: Review): Booked;
}
export interface Booked { /** eine Filmkapsel kommt herunter */ film: boolean; science: number; orders: readonly { label: string; coins: number }[]; news: readonly HTMLElement[]; /** Mission erfüllt: weiter zur nächsten */ next?: { label: string; go: () => void } | null }
/** Unter Wasser heissen die fünf Fragen anders */
const BELOW: Record<Query, string> = { iff: 'Ping', hail: 'Phone', advise: 'Advise', warn: 'Charges', helo: 'Helo' };
const QUERIES: readonly (readonly [Query, string])[] = [['iff', 'IFF'], ['hail', 'Hail'], ['advise', 'Advise'], ['warn', 'Warn'], ['helo', 'Helo']];
const TAGS: readonly (readonly [Tag, string, string])[] = [['friend', 'Friend', 'Y'], ['neutral', 'Neutral', 'N'], ['hostile', 'Hostile', 'H']];
const STATIONS: readonly (readonly [Station, string, string])[] = [['orders', 'Orders', 'O'], ['chart', 'Chart', 'C'], ['scope', 'Radar', 'R'], ['plot', 'Plot', 'P'], ['status', 'Status', 'B'], ['sonar', 'Sonar', 'U'], ['tv', 'Bridge TV', 'V'], ['power', 'Power', 'Z'], ['weapons', 'Weapons', 'W'], ['log', 'Log', 'L']];
const NAMES: Partial<Record<Station, string>> = { ...Object.fromEntries(STATIONS.map(([id, name]) => [id, name])), order: 'Operation order', intel: 'Recognition', card: 'Authentication', door: 'Missile house', safe: 'Research' };
const PAPER_RED = [170, 40, 28] as const;
const PAPER_GREEN = [40, 78, 56] as const;
const BLUE_PEN = [44, 54, 92] as const;

export function createCentral(hooks: Hooks): Central {
  const { save, canvas } = hooks;
  const room = createCicRoom(hooks.renderer);
  const aboard = createAboard();
  /** nächste Schritte beim Alarm, abwechselnd links und rechts */
  let rush = 0.6;
  let flank = 1;
  /** gewählte Wache; frei ist die erste noch nicht bestandene */
  let level = nextUp(save);
  let watch: Watch | null = null;
  let mode: Central['mode'] = 'plan';
  let chosen: number | null = null;
  let heardLines = 0;
  let nextBoard = 0;
  let time = 0;
  let alarm = 0;
  let jolt = 99;
  let leaving = false;
  let drawn = '';
  const battery = { mode: 'manual' as Mode, salvo: 1, pair: 1, profile: 'skim' as Profile };
  const stats = () => statsOf(save.design);
  const reach = () => reachOf(stats().range);
  /** Glasen: noch ausstehende Schläge, gezählt ab jetzt */
  let rung = 0;
  let toll: number[] = [];
  const ringBells = (n: number) => { toll = strokes(n).map((t) => t + 0.2); };

  // ————— Leiste und Kopf —————
  const card = h('div.track');
  const askButtons = new Map(QUERIES.map(([q, name], i) => [q, h('button.key', { type: 'button', 'data-ask': q, onclick: () => send(q) }, h('kbd', null, String(i + 1)), h('span', null, name))]));
  const tagButtons = new Map(TAGS.map(([t, name, key]) => [t, h('button.key', { type: 'button', 'data-tag': t, onclick: () => tag(t) }, h('kbd', null, key), h('span', null, name))]));
  const press = (id: string, key: string, name: string, go: () => void) => h('button.key', { type: 'button', 'data-do': id, onclick: go }, h('kbd', null, key), h('span', null, name), h('small'));
  const guide = press('guide', 'G', 'By hand', () => cycle());
  const strike = press('strike', 'K', 'Air strike', () => pull('strike'));
  const chaff = press('chaff', 'X', 'Chaff', () => pull('chaff'));
  const emcon = press('radar', 'E', 'Radar', () => pull('radar'));
  const beam = press('lamp', 'I', 'Light', () => blink());
  const fire = h('button.go.fire', { type: 'button', onclick: () => shoot() }, 'Fire');
  /** Startort: drei Zeilen mit Vorrat, in der Planung und auf Wache */
  const WHY: Record<PadId, string> = { ship: 'Ready at once, but not over the bow', hangar: 'A jet carries it to the target. Takes time', coast: 'Fires in any direction. Lies behind us, reloads slowly', sub: 'Lies up front. Has to surface first. Short, narrow missiles only' };
  const pads = h('div.pads', { role: 'group', 'aria-label': 'Launch from' }, h('small', null, 'Launch from', h('kbd', null, 'T')),
    ...PADS.map((id) => h('button', { type: 'button', 'data-pad': id, title: WHY[id], onclick: () => choosePad(id) }, h('span', null, PAD_NAMES[id]), h('b'))));
  const drawPads = (s: Watch) => {
    for (const b of pads.querySelectorAll('button')) {
      const id = b.dataset.pad as PadId;
      b.setAttribute('aria-pressed', String(s.pad === id));
      b.disabled = !padOpen(s, id);
      b.children[1]!.textContent = String(padStock(s, id));
    }
  };
  const choosePad = (pad: PadId) => {
    const s = watch;
    if (!s || mode === 'log' || s.pad === pad || !padOpen(s, pad)) return;
    s.pad = pad;
    if (pad === 'ship') delete save.pad;
    else save.pad = pad;
    hooks.changed?.();
    hooks.heard('click');
    if (mode === 'plan') return drawPlan();
    drawHead();
    drawDesk();
  };
  const nextPad = () => {
    const open = PADS.filter((id) => !!watch && padOpen(watch, id));
    if (watch) choosePad(open[(open.indexOf(watch.pad) + 1) % open.length]!);
  };
  const strip = h('section.strip');
  const consoleParts = [
    card,
    h('div.group', { 'aria-label': 'Interrogate' }, ...askButtons.values(), beam),
    h('div.group', { 'aria-label': 'Identify' }, ...tagButtons.values()),
    h('div.group.arms', { 'aria-label': 'Weapons' }, guide, strike, chaff, emcon),
    pads,
    fire
  ];
  const hour = h('strong');
  const word = h('b');
  const lives = h('div.lives');
  const stock = h('span.stock');
  const volume = createVolume(hooks.volume);
  const back = h('button.round', { type: 'button', 'data-back': '', 'aria-label': 'Back', onclick: () => retreat() }, icons.left());
  const sams = h('span.stock');
  /** fremder Satellit: Zeit bis er kommt oder geht */
  const pass = h('span.stock.pass');
  const facts = h('div.facts', null, hour, h('small', null, 'Reply ', word), lives, stock, sams, pass);
  const tabs = new Map(STATIONS.map(([id, name, key]) => [id, h('button', { type: 'button', 'data-station': id, onclick: () => go(id === room.at ? 'room' : id) }, h('kbd', null, key), name)]));
  const head = h('header.top', null, back, facts, h('nav.stations', null, ...tabs.values()), volume.root);
  const captions = h('ol.captions', { 'aria-live': 'polite' });
  const label = h('div.tip', { hidden: true });
  const bridge = createBridge({
    helm: (steps) => steer(steps),
    quarters: () => alert(),
    shore: () => pull('shore')
  });
  const sheet = h('div.report');
  const root = h('div.central', { hidden: true }, head, captions, bridge.root, strip, label, sheet);

  const free = (station: Station = room.at) => {
    const low = strip.offsetHeight || 120;
    const top = head.offsetHeight || 56;
    // links stehen während der Wache die Meldungen; nur der runde Schirm lässt dort von selbst Platz
    const left = mode === 'radar' && !['room', 'scope'].includes(station) ? captions.clientWidth + 26 : 0;
    return { x: left, y: top, w: innerWidth - left, h: Math.max(200, innerHeight - low - top - 8) };
  };
  const go = (station: Station, now = false) => {
    if (station === 'door') return mode === 'plan' ? hooks.build() : void caption({ text: 'Not during the watch.', from: 'cic' });
    if (station === 'safe') return mode === 'plan' ? hooks.lab?.() : void caption({ text: 'Not during the watch.', from: 'cic' });
    room.go(station, now, free(station));
    hot(null);
    root.dataset.station = station;
    for (const [id, b] of tabs) b.toggleAttribute('data-on', id === station || (id === 'orders' && ['order', 'intel', 'card'].includes(station)));
    back.setAttribute('aria-label', station === 'room' ? (mode === 'plan' ? 'Base' : 'End the watch') : 'Back');
  };
  /** eine Ebene zurück */
  const retreat = () => {
    if (['order', 'intel', 'card'].includes(room.at)) go('orders');
    else if (room.at !== 'room') go('room');
    else if (mode === 'plan') hooks.home();
    else if (mode === 'radar') leave();
  };

  // ————— Handeln —————
  const send = (q: Query) => {
    const c = target();
    if (!watch || chosen === null) return;
    // nach der letzten Warnung liegt auf derselben Taste der Schuss vor den Bug
    if (q === 'warn' && c && across(c)) {
      if (fireBow(watch, c)) drawDesk();
      return;
    }
    if (!ask(watch, chosen, q)) return;
    hooks.heard(q !== 'iff' ? 'radio' : c && domain(c) === 'deep' ? 'sonar' : 'ping');
    if (q !== 'iff') aboard.hush(1.1);
    drawDesk();
  };
  const across = (c: Contact) => domain(c) === 'sea' && c.asked.warn !== undefined;
  /** Morselampe: nur an der Kamera, dort sieht man die Antwort */
  const blink = () => {
    const c = target();
    if (!watch || mode !== 'radar' || room.at !== 'tv' || holdLamp(watch, c)) return;
    flash(watch, c!);
    hooks.heard('click');
    drawDesk();
  };
  const tag = (t: Tag) => {
    const c = watch && chosen !== null ? contactById(watch, chosen) : undefined;
    if (!watch || !c || !designate(watch, c.id, c.tag === t ? 'unknown' : t)) return;
    hooks.heard('pencil');
    nextBoard = 0;
    drawDesk();
  };
  /** Ruder und Gefechtsalarm */
  const steer = (steps: number) => {
    if (!watch || mode !== 'radar') return;
    turnShip(watch, steps);
    hooks.heard('click');
    bridge.draw(watch);
  };
  const alert = () => {
    if (!watch || mode !== 'radar' || !soundQuarters(watch)) return;
    bridge.draw(watch);
  };
  const target = () => (watch && chosen !== null ? contactById(watch, chosen) : undefined);
  const cycle = () => {
    const c = target();
    if (c && domain(c) === 'deep') return;
    if (c && inAir(c)) {
      battery.pair = battery.pair === 1 ? 2 : 1;
      return drawDesk();
    }
    // von Hand → eine selbstlenkende → zwei → von Hand
    if (battery.mode === 'manual') Object.assign(battery, { mode: 'auto', salvo: 1 });
    else if (battery.salvo === 1) battery.salvo = 2;
    else Object.assign(battery, { mode: 'manual', salvo: 1 });
    drawDesk();
  };
  const pull = (id: Switch) => {
    const s = watch;
    if (!s || mode !== 'radar') return;
    if (isPad(id)) return choosePad(id);
    const c = chosen !== null ? contactById(s, chosen) : undefined;
    hooks.heard('click');
    const air = !!c && inAir(c);
    const deep = !!c && domain(c) === 'deep';
    if ((air || deep) && (id === 'manual' || id === 'auto' || id === 'profile')) return;
    if (deep && id === 'salvo') return;
    if (air && id === 'salvo') battery.pair = battery.pair === 1 ? 2 : 1;
    else if (id === 'manual') Object.assign(battery, { mode: 'manual', salvo: 1 });
    else if (id === 'auto') battery.mode = 'auto';
    else if (id === 'salvo') Object.assign(battery, { mode: 'auto', salvo: battery.salvo === 1 ? 2 : 1 });
    else if (id === 'profile') Object.assign(battery, { mode: 'auto', profile: battery.mode === 'auto' && battery.profile === 'skim' ? 'dive' : 'skim' });
    else if (id === 'shore' && c) fireShore(s, c);
    else if (id === 'chaff') launchChaff(s);
    else if (id === 'radar') setRadar(s, !s.radiating);
    else if (id === 'strike' && c) callStrike(s, c);
    else if (id === 'fire') return shoot();
    drawDesk();
  };
  const shoot = () => {
    const c = target();
    if (!watch || !c || !c.mark || holdFire(watch, c, reach(), battery.mode, inAir(c) ? battery.pair : battery.salvo)) return;
    if (domain(c) === 'deep') {
      fireFish(watch, c);
      return drawDesk();
    }
    if (inAir(c)) {
      fireSam(watch, c, battery.pair);
      return drawDesk();
    }
    const jet = watch.pad === 'hangar';
    const step = padStep(watch, c);
    if (step === 'launch' || step === 'redirect') {
      sendJet(watch, c, battery.mode === 'auto');
      return drawDesk();
    }
    if (step === 'surface') {
      callBoat(watch, c, battery.mode === 'auto');
      return drawDesk();
    }
    if (battery.mode === 'manual') return hooks.fire(c);
    fireAuto(watch, c, stats(), jet || watch.pad === 'sub' ? 1 : battery.salvo, battery.profile, verdict(save.design));
    drawDesk();
  };

  // ————— Wache einrichten —————
  let seed = 0;
  /** again = dieselbe Wache nochmals aufsetzen, damit neue Ausrüstung und Satelliten gleich zählen */
  const fresh = (again = false) => {
    if (!again) seed = (Math.random() * 2 ** 31) | 0;
    const duty = DUTIES[level]!;
    const guest = due(save.grudges, duty);
    watch = newWatch(duty, seed, hooks.gear?.() ?? BASIC_GEAR, loadedSam(save), loadedFish(save), guest && { ...guest, from: DUTIES[levelOf(guest.from)]!.name });
    if (isPad(save.pad) && padOpen(watch, save.pad)) watch.pad = save.pad;
    watch.reach = reach();
    watch.hangar.heavy = !!hooks.carrier?.().heavy;
    const why = misfit(save.design);
    watch.boat.jam = why ? MISFIT[why] : '';
    rung = 0;
    aboard.sea = duty.storm ? 3 : duty.rough ? 1.6 : 1;
    chosen = null;
    time = heardLines = nextBoard = alarm = 0;
    room.ppi.clear();
    room.plot.clear(watch);
    const sky = skyText(watch, save.sats);
    room.status.clear([sky.pass.replaceAll(', ', '   '), sky.stay && `ON STATION ${sky.stay.replaceAll(', ', ' ')}`].filter(Boolean).join('   '));
    room.teletype.clear(headline(watch, level));
    room.light(watch.duty.night);
    captions.replaceChildren();
    lives.replaceChildren(...Array.from({ length: watch.hull }, () => icons.shield()));
    Object.assign(battery, { mode: 'manual', salvo: 1, pair: 1, profile: 'skim' });
    bridge.draw(watch);
  };
  const goal = (): DutyBrief => {
    const duty = DUTIES[level]!;
    const ship = shipById(duty.toughest);
    const pad = watch?.pad ?? 'ship';
    return { title: duty.name, range: needFrom(pad, duty.range), hits: duty.hits, ship, pad };
  };
  const fit = () => {
    const b = goal();
    const hits = hitsFor(b.ship.hp, punch(stats(), b.ship));
    return { reach: reach(), need: b.range, far: reach() >= b.range, hits, strong: hits <= b.hits, ready: !grounded(save.design) };
  };
  const setMode = (next: Central['mode']) => {
    mode = next;
    root.hidden = false;
    root.dataset.mode = next;
    drawn = '';
    leaving = false;
    sheet.replaceChildren();
  };
  const drawPlan = () => {
    if (!watch) return;
    const duty = watch.duty;
    const f = fit();
    const b = goal();
    const lack = grounded(save.design);
    drawOrder(room.order, watch, level, f, save.sats);
    drawCard(room.card, watch);
    void drawIntel(room.intel, watch, hooks.pictures(), save.sats);
    drawChart(room.chart, watch, f.reach, save.sats);
    drawPads(watch);
    const step = (d: number) => () => {
      level += d;
      fresh();
      drawPlan();
    };
    const grade = markOf(save, level);
    const wish = save.orders.map(parseOrder).find((o) => o?.kind === 'watch' && o.duty === duty.id);
    const check = (ok: boolean, text: string, own: string) => h('li', { 'data-ok': ok }, h('i', { 'aria-hidden': 'true' }), h('span', null, text), h('b', null, own));
    strip.replaceChildren(
      h('div.choose', null,
        h('button.step', { type: 'button', 'data-step': 'back', 'aria-label': 'Previous watch', disabled: level === 0, onclick: step(-1) }, icons.left()),
        h('div', null, h('strong', null, duty.name), h('small', null, `Watch ${level + 1} of ${DUTIES.length} · ${duty.night ? 'night' : 'day'}${grade ? ` · mark ${gradeText(grade)}` : ''}`), wish && h('small.wish', null, `Order: ${wording(wish).rule.replace(/\.$/, '').toLowerCase()}, +${money(reward(wish).coins)}`)),
        h('button.step', { type: 'button', 'data-step': 'next', 'aria-label': 'Next watch', disabled: level >= openTo(save), onclick: step(1) }, icons.right())),
      h('ul.checks', null,
        check(f.far, `Reach ${yd(b.range)} yd`, `${yd(f.reach)} yd`),
        check(f.strong, `${b.ship.name} in ${b.hits}`, Number.isFinite(f.hits) ? `${f.hits} hit${f.hits === 1 ? '' : 's'}` : 'no warhead'),
        watch.pad === 'hangar' && !!hooks.carrier && check(!watch.hangar.heavy, 'Jet can lift it', hooks.carrier().name),
        watch.pad === 'sub' && check(!watch.boat.jam, 'Fits the boat', watch.boat.jam ? { long: 'too long', stacks: 'side stacks', wide: 'too wide' }[misfit(save.design)!] : `${feet(overall(save.design)).toFixed(0)} ft`),
        !!duty.sams && loader(watch), !!duty.torps && tubes(watch)),
      pads,
      h('div.row', null,
        hooks.lab && h('button.quiet', { type: 'button', 'data-lab': '', onclick: hooks.lab }, 'Research'),
        hooks.yard && h('button.quiet', { type: 'button', 'data-yard': '', onclick: hooks.yard }, 'Refit'),
        h('button.quiet', { type: 'button', 'data-build': '', onclick: hooks.build }, 'Build missile'),
        h('button.go', { type: 'button', 'data-primary': '', disabled: !!lack, onclick: begin }, lack ?? 'Take the watch')));
    drawHead();
  };
  /** Rakete gegen Flugzeuge: Navy oder ein eigener Bauplan */
  const loader = (s: Watch) => {
    const list = interceptors(save);
    const p = airChance(s.sam.stats, 'attack', s.gear.aim);
    return h('li', { 'data-ok': p >= 0.5 }, h('i', { 'aria-hidden': 'true' }), h('span', null, `Interceptor hits ${Math.round(p * 100)}%`),
      h('button.swap', {
        type: 'button', 'data-sam': '', title: 'Change interceptor', onclick: () => {
          const next = list[(list.findIndex((x) => x.name === s.sam.name) + 1) % list.length]!;
          save.sam = next === list[0] ? '' : next.name;
          s.sam = next;
          hooks.changed?.();
          drawPlan();
        }
      }, s.sam.name, icons.right()));
  };
  /** Raketentorpedo: Navy oder ein eigener Bauplan mit Torpedospitze */
  const tubes = (s: Watch) => {
    const list = fishers(save);
    return h('li', { 'data-ok': true }, h('i', { 'aria-hidden': 'true' }), h('span', null, `Rocket torpedo ${yd(s.fish.reach)} yd`),
      h('button.swap', {
        type: 'button', 'data-fish': '', title: 'Change rocket torpedo', disabled: list.length < 2, onclick: () => {
          const next = list[(list.findIndex((x) => x.name === s.fish.name) + 1) % list.length]!;
          save.fish = next === list[0] ? '' : next.name;
          s.fish = next;
          hooks.changed?.();
          drawPlan();
        }
      }, s.fish.name, list.length > 1 && icons.right()));
  };
  const begin = () => {
    if (!watch || grounded(save.design)) return;
    setMode('radar');
    strip.replaceChildren(...consoleParts);
    drawHead();
    drawDesk();
    room.resize(innerWidth, innerHeight, free());
    go('scope');
    aboard.sit();
  };
  const drawHead = () => {
    if (!watch) return;
    hour.textContent = clock(watch, watch.time);
    word.textContent = watch.reply;
    const left = padStock(watch);
    const [one, many] = ({ ship: ['missile', 'missiles'], hangar: ['jet', 'jets'], coast: ['ashore', 'ashore'], sub: ['on the boat', 'on the boat'] } as const satisfies Record<PadId, readonly [string, string]>)[watch.pad];
    stock.textContent = `${left} ${left === 1 ? one : many}`;
    sams.textContent = [watch.duty.sams ? `${watch.sams} SAM${watch.sams === 1 ? '' : 's'}` : '', watch.duty.torps ? `${watch.torps} torpedo${watch.torps === 1 ? '' : 'es'}` : ''].filter(Boolean).join(' · ');
    const o = watch.overhead;
    const near = !!o && (o.state === 'near' || o.state === 'over');
    pass.textContent = near ? `${o.state === 'over' ? 'Satellite' : 'Satellite in'} ${Math.max(1, Math.ceil((o.state === 'over' ? o.set : o.rise) - watch.time))} s` : '';
    pass.toggleAttribute('data-hot', near && seeing(watch));
    lives.setAttribute('aria-label', `Ship ${watch.life} of ${watch.hull}`);
    [...lives.children].forEach((icon, i) => icon.toggleAttribute('data-used', i >= watch!.life));
    volume.draw();
  };
  const leave = () => {
    leaving = true;
    sheet.replaceChildren(h('div.box', null, h('h2', null, 'Leave the watch?'), h('div.row', null,
      h('button.quiet', { type: 'button', onclick: () => { watch = null; hooks.home(); } }, 'Leave'),
      h('button.go', { type: 'button', 'data-primary': '', onclick: () => { leaving = false; sheet.replaceChildren(); } }, 'Stay'))));
  };

  // ————— Brückenkamera —————
  let tvRest = 0;
  let tvGain = 1;
  let tvOn = 0;
  /** Bild holen: an der Station jedes zweite Bild, im Raum seltener, sonst gar nicht */
  const film = (s: Watch | null, dt: number) => {
    const c = s && chosen !== null ? contactById(s, chosen) : undefined;
    const sea = !!c && domain(c) === 'sea';
    tvRest += dt;
    const wait = room.at === 'tv' ? 0.03 : room.at === 'room' ? 0.16 : Infinity;
    if (tvRest >= wait && hooks.look) {
      const got = hooks.look(room.tv.target, s && c && sea ? {
        key: `${seed}-${c.id}-${c.hurt?.hits.length ?? 0}`, hits: c.hurt?.hits ?? [], ship: hullOf(c), dress: dressOf(c), x: c.x, z: c.z, heading: c.heading,
        way: c.halt > 0 ? 0 : Math.min(1, (c.speed * (c.hurt?.way ?? 1)) / shipById(c.ship as ShipId).speed), time: 40 + s.time, mood: moodAt(s.duty.start, s.duty.rough), lamp: lit(s, c.id)
      } : null, tvRest);
      tvRest = 0;
      if (got) tvGain = got.gain;
      tvOn = got && sea ? 1 : 0;
    }
    const m = c?.mark;
    room.tv.update(s?.time ?? time, dt, {
      on: tvOn, gain: tvGain,
      text: c && s ? [`BRG ${bearing(c.x, c.z)}`, sea ? (m ? `RNG ${yd(away(m))}` : '') : '', sea ? title(c) : 'SURFACE CONTACTS ONLY'] : ['', '', mode === 'radar' ? 'SELECT A CONTACT' : 'STAND BY']
    });
  };

  // ————— Leiste nachführen —————
  const caption = (l: Pick<Line, 'text' | 'from' | 'tone'>, id = 0) => {
    const who = l.from === 'us' ? 'You' : l.from === 'them' ? (id ? skunk(id) : 'Radio') : 'CIC';
    captions.append(h('li', { 'data-from': l.from, 'data-tone': l.tone }, h('b', null, who), h('span', null, l.text)));
    while (captions.childElementCount > 4) captions.firstElementChild!.remove();
    const li = captions.lastElementChild!;
    setTimeout(() => li.classList.add('old'), 9000);
  };
  const drawDesk = () => {
    if (!watch) return;
    const s = watch;
    const c = chosen === null ? undefined : contactById(s, chosen);
    if (!c) chosen = null;
    const m = c?.mark;
    const waiting = s.pending.filter((p) => p.id === chosen).map((p) => p.query);
    if ((s.helo.state === 'out' && s.helo.id === chosen) || (s.cap.state === 'out' && s.cap.id === chosen)) waiting.push('helo');
    const air = !!c && inAir(c);
    const deep = !!c && domain(c) === 'deep';
    const hold = c ? (m ? holdFire(s, c, reach(), battery.mode, air ? battery.pair : battery.salvo) : deep ? holdFire(s, c, 0) : 'No radar track') : 'x';
    const danger = c ? menace(s, c) : null;
    const lure = lureFor(s);
    const age = deep && m ? Math.floor(s.time - m.at) : 0;
    const step = padStep(s, c);
    const from = padView(s, 0).at;
    const state = [seeing(s), s.power?.open[0], !!s.power, s.pad, step, s.hangar.left, s.coast.left, s.boat.left, s.boat.state, deep && bearing(c.x, c.z), age, lure, s.torps, s.noise > s.time, danger?.ship.id, danger && Math.round(danger.pass / 50), battery.profile, battery.pair, s.sams, s.cap.state, m?.alt, chosen, m?.at, c?.tag, c?.esm, c?.shown, c?.sighted, waiting.join(), hold, s.pending.length, s.helo.state, c && Object.keys(c.asked).length, live(s).length > 0, s.missiles, s.chaff, s.strikes, s.radiating, battery.mode, battery.salvo, s.birds.length, s.cloud > s.time, holdLamp(s, c), !!s.lamp, c && across(c) && holdBow(s, c), s.shell?.id].join('|');
    if (state === drawn) return;
    drawn = state;
    drawPads(s);
    if (!c && s.radiating && !seeing(s)) card.replaceChildren(h('strong', { 'data-tag': 'hostile' }, 'Radar down'), h('small', null, s.power?.open[0] ? 'Reset it on the power panel (Z)' : 'Warming up …'));
    else if (!c) card.replaceChildren(h('strong', null, live(s).some((e) => e.mark || e.heard) ? 'Select a contact' : 'Searching …'));
    else {
      const to = trend(s, c);
      const near = m && cpa(m);
      const rows: [string, string, boolean?][] = deep ? [
        ['Brg', bearing(c.x, c.z)], ['Range', m ? yd(away(m)) : '–'], ['Position', !m ? 'unknown' : age > 1 ? `${age} s old` : 'fresh', !m || age > COLD], ['Knots', m ? String(speedOf(c, m.speed)) : '–'],
        ['Radar', exposed(s, c) ? 'at the surface' : 'submerged']
      ] : [
        ['Brg', bearing((m ?? c).x, (m ?? c).z)], (s.pad === 'coast' || s.pad === 'sub') && !air ? [s.pad === 'sub' ? 'Boat' : 'Coast', m ? yd(Math.hypot(m.x - from.x, m.z - from.z)) : '–'] : ['Range', m ? yd(away(m)) : '–'], ['Course', m ? headingOf(m) : '–'], ['Knots', m ? String(speedOf(c, m.speed)) : '–'],
        air ? ['Altitude', m ? (m.alt < DECK ? 'on deck' : `${(Math.round(m.alt / 500) / 2).toFixed(1)}K ft`) : '–', !!m && m.alt < 9500 && to === 'inbound' && c.shown !== 'civil']
          : danger ? ['Convoy', yd(danger.pass), true] : ['CPA', near ? yd(near.pass) : '–', !!near && near.pass < ZONE && to === 'inbound'], ['Emitter', c.esm ? EMITTER_NAMES[c.esm].toLowerCase() : '–', c.esm === 'jam' || c.esm === 'fire']
      ];
      card.replaceChildren(h('strong', { 'data-tag': c.tag }, title(c)), h('dl', null, ...rows.map(([k, v, hotly]) => h('div', { 'data-hot': !!hotly }, h('dt', null, k), h('dd', null, v)))));
    }
    for (const [q, b] of askButtons) {
      b.disabled = !c || !canAsk(s, c.id, q);
      b.toggleAttribute('data-done', !!c && c.asked[q] !== undefined);
      b.toggleAttribute('data-wait', waiting.includes(q));
    }
    for (const [t, b] of tagButtons) {
      b.disabled = !c;
      b.toggleAttribute('data-on', c?.tag === t);
    }
    for (const [q, name] of QUERIES) askButtons.get(q)!.children[1]!.textContent = deep ? BELOW[q] : q === 'helo' && air ? 'Fighter' : name;
    const warn = askButtons.get('warn')!;
    const bow = c && across(c) ? holdBow(s, c) : null;
    warn.title = bow ?? '';
    if (bow !== null) {
      warn.children[1]!.textContent = 'Bow shot';
      warn.disabled = !!bow;
      warn.toggleAttribute('data-done', !!c!.bow);
      warn.toggleAttribute('data-wait', s.shell?.id === c!.id);
    }
    askButtons.get('helo')!.title = s.duty.storm ? 'Flight deck closed' : '';
    const set = (b: HTMLElement, name: string, small: string, on: boolean, dead = false) => {
      b.children[1]!.textContent = name;
      b.children[2]!.textContent = small;
      b.toggleAttribute('data-on', on);
      (b as HTMLButtonElement).disabled = dead;
    };
    if (deep) set(guide, 'Torpedo', String(s.torps), true);
    else if (air) set(guide, 'SAM', `×${battery.pair}`, true);
    else set(guide, battery.mode === 'manual' ? 'By hand' : 'Beam rider', battery.mode === 'manual' ? '' : `${battery.profile} ×${s.pad === 'hangar' || s.pad === 'sub' ? 1 : battery.salvo}`, battery.mode === 'auto');
    set(strike, 'Air strike', String(s.strikes), false, !s.strikes || air || deep || c?.tag !== 'hostile');
    set(chaff, lure === 'noise' ? 'Noisemaker' : s.duty.torps ? 'Decoys' : 'Chaff', String(s.chaff), s.cloud > s.time || s.noise > s.time, !s.chaff);
    set(emcon, 'Radar', s.radiating && !seeing(s) ? 'no power' : s.radiating ? 'on' : 'off', s.radiating);
    tabs.get('power')!.toggleAttribute('data-alert', !!s.power);
    const dark = holdLamp(s, c);
    set(beam, 'Light', dark === 'No target' ? '' : dark.toLowerCase(), !!s.lamp, !!dark);
    fire.disabled = !c || !!hold;
    fire.textContent = c && hold ? hold : STEP_NAMES[step];
    fire.toggleAttribute('data-long', fire.textContent.length > 6);
  };

  /** neue Meldungen: Lautsprecher, Papier, Ton */
  const listen = (s: Watch, quietly = false) => {
    for (const l of s.lines.slice(heardLines)) {
      const who = l.from === 'us' ? 'OUT' : l.from === 'them' ? `IN ${l.id ? letter(l.id) : ''}`.trim() : l.id ? letter(l.id) : '';
      room.teletype.add({ t: clock(s, l.t), who, text: l.text, red: l.tone === 'bad' });
      nextBoard = 0;
      const c = contactById(s, l.id);
      // Die Kennung ist sicher: der Bediener zeichnet den Freund gleich ein
      if (l.code === 'friend' && c?.tag === 'unknown') designate(s, l.id, 'friend');
      if (quietly) continue;
      if (l.code !== 'none' || l.id === chosen) caption(l, l.id);
      if (l.code === 'convoy') {
        hooks.heard('alarm');
        aboard.hush(2);
        alarm = 1.1;
      } else if (l.code === 'struck' || l.code === 'vampire') {
        hooks.heard('alarm');
        aboard.hush(2.5);
        alarm = l.code === 'struck' ? 1.6 : 1.1;
        if (l.code === 'struck') {
          jolt = 0;
          root.classList.remove('struck');
          void root.offsetWidth;
          root.classList.add('struck');
        }
      } else if (l.code === 'quarters') {
        hooks.heard('quarters');
        aboard.hush(4);
        alarm = 2.4;
      } else if (l.code === 'zebra') hooks.heard('hatch');
      else if (l.code === 'bow') hooks.heard('gun');
      else if (l.code === 'bird') {
        hooks.heard('beeps');
        aboard.hush(2.4);
      }
      else if (l.code === 'new' || l.code === 'sonar' || l.code === 'riser') hooks.heard('ping');
      else if (l.from !== 'us') {
        hooks.heard('radio');
        aboard.hush(1.1);
      }
    }
    heardLines = s.lines.length;
  };

  /** Note mit Rotstift, eingekreist */
  const mark = (grade: number) => {
    const text = gradeText(grade);
    const ink = script(text, 32, 7);
    const circle = ring(33, 5, 3, 1.1);
    for (const l of ink.lines) for (let i = 0; i < l.length; i += 2) { l[i]! += 43 - ink.width / 2; l[i + 1]! += 27; }
    for (const l of circle.lines) for (let i = 0; i < l.length; i += 2) { l[i] = l[i]! * 1.18 + 43; l[i + 1] = l[i + 1]! * 0.98 + 43; }
    return sketch({ ...ink, lines: [...ink.lines, ...circle.lines], thick: 4 }, grade >= PASS ? PAPER_GREEN : PAPER_RED, 86, 86, 0, 0);
  };
  const drawLog = (r: Review, { science, orders, news, film, next }: Booked) => {
    if (!watch) return;
    const s = watch;
    const verdict = r.innocents ? 'Relieved of duty' : r.grade >= 5.5 ? 'Outstanding' : r.grade >= PASS ? 'Well done' : 'Unsatisfactory';
    const on = r.grade >= PASS && level < DUTIES.length - 1;
    strip.replaceChildren();
    sheet.replaceChildren(h('div.box.log', null,
      h('header', null,
        h('div', null, h('small', null, `After action report · Watch ${level + 1} · relieved by ${reliefOf(level)}`), h('h2', { 'data-tone': r.grade >= PASS ? 'good' : 'bad' }, verdict),
          h('p', null, `Hostiles stopped ${r.stopped}/${r.hostiles} · Identified ${r.known}/${r.entries.length} · Hits taken ${r.hits}`)),
        h('b.grade', { 'aria-label': `Mark ${gradeText(r.grade)}` }, mark(r.grade))),
      h('ol', null, ...r.entries.map((e) => h('li', { 'data-tone': e.tone },
        h('time', null, clock(s, e.t)), h('i', null, letter(e.id)),
        h('div', null, h('b', null, e.name), h('span', null, ` ${e.deed}`), (e.tell && e.side === 'hostile') && h('small', null, e.tell), (e.tone === 'awful') && h('small', null, e.side === 'friend' ? 'Our own people' : 'Civilians aboard')),
        h('em', null, e.coins ? money(e.coins) : ''),
        sketch(tick(13, e.tone === 'good'), e.tone === 'good' ? PAPER_GREEN : PAPER_RED, 18, 18, 3, 3)))),
      r.sky && h('p.sky', { 'data-tone': r.sky === 'silent' ? 'good' : 'bad' }, h('span', null, r.sky === 'silent' ? 'The Soviet satellite never heard us' : 'The Soviet satellite heard our radar'), h('em', null, r.sky === 'silent' ? money(HUSH) : '')),
      (orders.length > 0 || news.length > 0) && h('div.honors', null, ...orders.map((o) => h('p', null, icons.done(), h('span', null, o.label), h('b', null, `+${money(o.coins)}`))), ...news),
      h('footer', null, h('span', null, 'Budget granted'), h('b', null, money(r.coins)), science > 0 && h('span', null, 'Research'), science > 0 && h('b', null, `+${science}`), sketch(script('J. Halloran', 17, 9), BLUE_PEN, 150, 26, 2, 4)),
      h('div.row', null,
        h('button.quiet', { type: 'button', onclick: hooks.home }, 'Base'),
        film && h('button.quiet.capsule', { type: 'button', title: 'The recon satellite dropped its film', onclick: hooks.film }, 'Catch the film'),
        next && h('button.quiet', { type: 'button', onclick: () => central.plan() }, 'Next watch'),
        h('button.go', { type: 'button', 'data-primary': '', onclick: next ? next.go : () => central.plan() }, next ? next.label : on ? 'Next watch' : 'Again'))));
    if (on) level++;
  };

  // ————— Maus —————
  const hot = (station: Station | null, x = 0, y = 0) => {
    room.hover(station);
    const name = station && NAMES[station];
    label.hidden = !name;
    if (!name) return;
    const key = STATIONS.find(([id]) => id === station)?.[2];
    label.replaceChildren(...(key ? [h('kbd', null, key)] : []), name);
    label.style.transform = `translate(${Math.min(innerWidth - 170, x + 16)}px, ${y + 18}px)`;
  };
  const pickAt = (x: number, y: number): { station: Station; id?: number | null; switch?: Switch | null; /** Sicherung */ breaker?: number | null } | null => {
    const hit = room.hit(x, y);
    if (!hit) return null;
    const s = watch;
    if (hit.station !== room.at || !s || mode !== 'radar') return { station: hit.station };
    if (hit.station === 'scope') {
      const k = (SCOPE.r + 0.08) / SCOPE.r;
      return { station: 'scope', id: room.ppi.pick(s, (hit.u * 2 - 1) * k, (1 - hit.v * 2) * k, chosen) };
    }
    if (hit.station === 'status') return { station: 'status', id: room.status.pick(hit.v) };
    if (hit.station === 'plot') {
      const near = tracked(s).filter((c) => c.mark).map((c) => ({ id: c.id, d: Math.hypot((c.mark!.x / 6000) * 0.456 - (hit.u - 0.5), (c.mark!.z / 6000) * 0.456 - (hit.v - 0.5)) })).sort((a, b) => a.d - b.d)[0];
      return { station: 'plot', id: near && near.d < 0.04 ? near.id : null };
    }
    if (hit.station === 'sonar') return { station: 'sonar', id: room.sonar.pick(s, hit.u, hit.v) ?? chosen };
    if (hit.station === 'power') return { station: 'power', breaker: room.breakers.pick(hit.u, hit.v) };
    if (hit.station === 'weapons') return { station: 'weapons', switch: room.firing.pick(hit.u, hit.v) };
    return { station: hit.station };
  };
  let down: { x: number; y: number; t: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { down = hooks.open() && !leaving && mode !== 'log' ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !hooks.open() || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
    down = null;
    if (e.button === 2) return retreat();
    const p = pickAt(e.clientX, e.clientY);
    hooks.heard('click');
    if (!p) return retreat();
    if (p.station !== room.at) return p.station === 'orders' && ['order', 'intel', 'card'].includes(room.at) ? go('orders') : go(p.station);
    if (p.switch) return pull(p.switch);
    if (p.breaker !== undefined && watch) {
      if (p.breaker !== null && resetBreaker(watch, p.breaker)) hooks.heard('breaker');
      drawDesk();
      return;
    }
    if (p.id !== undefined) {
      chosen = p.id;
      drawDesk();
    } else if (!['orders', 'weapons'].includes(p.station)) retreat();
  });
  canvas.addEventListener('contextmenu', (e) => { if (hooks.open()) e.preventDefault(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!hooks.open() || mode === 'log') return;
    room.look(e.clientX, e.clientY);
    const p = pickAt(e.clientX, e.clientY);
    const other = p && p.station !== room.at && !(p.station === 'orders' && ['order', 'intel', 'card'].includes(room.at)) ? p.station : null;
    hot(other, e.clientX, e.clientY);
    canvas.style.cursor = other || (p && (p.id || p.switch || (p.breaker != null && watch?.power?.open[p.breaker]))) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', () => hot(null));
  let rolled = 0;
  canvas.addEventListener('wheel', (e) => {
    if (!hooks.open() || mode === 'log' || room.moving || e.timeStamp - rolled < 380 || Math.abs(e.deltaY) < 12) return;
    rolled = e.timeStamp;
    if (e.deltaY > 0) {
      if (room.at !== 'room') retreat();
      return;
    }
    const p = pickAt(e.clientX, e.clientY);
    if (p && p.station !== room.at && p.station !== 'door' && p.station !== 'safe') go(p.station);
  }, { passive: true });
  root.addEventListener('animationend', (e) => { if (e.target === root) root.classList.remove('struck'); });

  const central: Central = {
    root, scene: room.scene, camera: room.camera, film: { exposure: 1, color: 0.9, bloom: 0.2, edge: 0.4, grain: 0.75 }, go,
    get watch() { return watch; },
    get mode() { return mode; },
    get station() { return room.at; },
    get phones() {
      const c = target();
      if (!watch || !c || mode !== 'radar' || room.at !== 'sonar') return null;
      const { kind, beat } = voice(watch, c);
      return { kind, beat, loud: level_(watch, c) };
    },
    brief: goal,
    noted: (id) => room.status.text(id),
    plan(wanted) {
      const kept = !!watch && mode === 'plan' && (wanted === undefined || wanted === level);
      if (wanted !== undefined) level = wanted;
      if (!kept) level = Math.min(level, openTo(save));
      fresh(kept);
      setMode('plan');
      drawPlan();
      room.resize(innerWidth, innerHeight, free());
      go('room', true);
    },
    resume() {
      root.hidden = false;
      root.classList.remove('struck');
      drawn = '';
      drawHead();
      drawDesk();
      // der Flug hat gedauert: Papier und Tafeln sind inzwischen nachgeführt
      if (watch) {
        listen(watch);
        room.plot.sync(watch);
        room.status.sync(watch);
      }
      room.plot.pane.settle();
      room.status.pane.settle();
      room.teletype.settle();
      room.resize(innerWidth, innerHeight, free());
      aboard.sit();
    },
    hide() {
      root.hidden = true;
      hot(null);
      canvas.style.cursor = '';
    },
    resize: () => room.resize(innerWidth, innerHeight, free()),
    select(id) {
      chosen = id;
      drawDesk();
    },
    spot(id) {
      const c = watch && contactById(watch, id);
      const at = c && room.ppi.at(c);
      if (!at) return null;
      const k = SCOPE.r / (SCOPE.r + 0.08) / 2;
      return room.project('scope', 0.5 + at.x * k, 0.5 - at.y * k);
    },
    at: (station, u, v) => room.project(station, u, v),
    button(id) {
      const { u, v } = room.firing.spot(id);
      return room.project('weapons', u, v);
    },
    breaker(i) {
      const { u, v } = room.breakers.at(i);
      return room.project('power', u, v);
    },
    update(dt) {
      const s = watch;
      // Gefechtsalarm: Die Mannschaft rennt auf ihre Posten
      if (s?.quarters.state === 'setting' && mode === 'radar') {
        rush -= dt;
        if (rush <= 0) {
          rush = 0.85 + Math.random() * 0.5;
          flank = -flank;
          hooks.aboard({ clip: 'steps', gain: 1.15, pitch: 1.28 + Math.random() * 0.16, pan: flank * (0.35 + Math.random() * 0.5) });
        }
      }
      const cue = aboard.step(dt);
      if (cue) hooks.aboard(cue);
      if (toll.length) {
        toll = toll.map((t) => t - dt);
        while (toll.length && toll[0]! <= 0) {
          toll.shift();
          hooks.aboard({ clip: 'strike', gain: 1, pitch: 1, pan: -0.3 });
        }
      }
      alarm = Math.max(0, alarm - dt);
      jolt += dt;
      if (s && mode === 'radar' && !leaving) {
        const second = Math.floor(s.time);
        time += dt;
        stepWatch(s, dt);
        if (Math.floor(s.time) !== second) drawHead();
        const bell = bellsAt(s.time / s.duty.length);
        // die achte Glase schlägt erst, wenn wir abgelöst sind
        if (bell > rung && bell < 8) ringBells(bell);
        rung = bell;
        const aimed = target();
        bridge.draw(s, aimed ? holdShore(s, aimed) : 'No target');
        // selbstlenkend: Das Flugzeug wirft ab, sobald es da ist
        const { jet } = s.hangar;
        // solange der Hangar gewählt ist, gilt die Lenkung am Pult auch für das Flugzeug unterwegs
        if (jet && s.pad === 'hangar') jet.auto = battery.mode === 'auto';
        const prey = jet?.auto && jet.armed && jet.state === 'ready' ? contactById(s, jet.id) : undefined;
        if (prey?.tag === 'hostile') fireAuto(s, prey, stats(), 1, battery.profile, verdict(save.design), 'hangar');
        // das Boot genauso, sobald es oben ist, auch wenn inzwischen ein anderer Startort gewählt ist
        const { boat } = s;
        if (s.pad === 'sub') boat.auto = battery.mode === 'auto';
        const mark = boat.auto && boat.state === 'up' ? contactById(s, boat.id) : undefined;
        if (mark?.tag === 'hostile' && !holdBoat(s, mark, reach(), 'auto')) fireAuto(s, mark, stats(), 1, battery.profile, verdict(save.design), 'sub');
        listen(s);
        drawDesk();
        if (time >= nextBoard) {
          nextBoard = time + 0.3;
          room.status.sync(s);
          room.plot.sync(s);
        }
        if (s.over) {
          const r = review(s);
          ringBells(8);
          setMode('log');
          drawLog(r, hooks.booked(level, r));
          go('room');
        }
      }
      film(mode === 'radar' ? s : null, dt);
      const wrote = [room.status.pane.update(dt, 900), room.plot.pane.update(dt, 620)];
      if (wrote.some(Boolean) && mode === 'radar') hooks.heard('pencil');
      const typed = room.teletype.update(dt);
      if (typed && mode === 'radar') hooks.heard(typed === 'line' ? 'type' : 'bell');
      room.firing.draw(mode === 'radar' ? s : null, { ...battery, reach: reach(), stats: stats(), chosen });
      const hhmm = s ? clock(s, s.time) : '1200';
      room.update(dt, {
        watch: mode === 'radar' ? s : null, view: { reach: reach(), chosen }, roll: aboard.roll, minutes: Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2)),
        row: chosen === null ? null : room.status.row(chosen), alarm, jolt,
        battle: mode === 'radar' && !!s && (s.quarters.state === 'setting' || s.quarters.state === 'set')
      });
    },
    key(code) {
      if (mode === 'log') return false;
      if (leaving) {
        if (code !== 'Escape') return false;
        leaving = false;
        sheet.replaceChildren();
        return true;
      }
      if (code === 'Escape') return retreat(), true;
      if (code === 'KeyT') return nextPad(), true;
      const station = STATIONS.find(([, , k]) => code === `Key${k}`)?.[0];
      if (station) return go(station === room.at ? 'room' : station), true;
      if (mode !== 'radar' || !watch) return false;
      const digit = /^Digit([1-5])$/.exec(code)?.[1];
      const tagKey = TAGS.find(([, , k]) => code === `Key${k}`)?.[0];
      if (digit) send(QUERIES[Number(digit) - 1]![0]);
      else if (tagKey) tag(tagKey);
      else if (code === 'KeyF') shoot();
      else if (code === 'KeyG') cycle();
      else if (code === 'KeyK') pull('strike');
      else if (code === 'KeyX') pull('chaff');
      else if (code === 'KeyE') pull('radar');
      else if (code === 'KeyA') steer(-1);
      else if (code === 'KeyD') steer(1);
      else if (code === 'KeyQ') alert();
      else if (code === 'KeyS') pull('shore');
      else if (code === 'KeyJ') pull('profile');
      else if (code === 'KeyI') blink();
      else if (code === 'Tab') {
        const list = tracked(watch);
        if (!list.length) return true;
        chosen = list[(list.findIndex((c) => c.id === chosen) + 1) % list.length]!.id;
        drawDesk();
      } else return false;
      return true;
    }
  };
  void inbound;
  return central;
}
