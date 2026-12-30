/** Werkstatt am Computer: links das Regal, rechts Werte und Stufen, unten Werkzeuge, dazwischen die Rakete. */
import type { Stand, Workshop } from '../contracts.ts';
import { MISFIT, misfit } from '../core/boat.ts';
import { cleanName, type Craft, design as planOf, kitName, lacking, wareName, NAME_MAX, ROCKETS, silhouette, STOCK } from '../core/blueprint.ts';
import { regionById, type RegionId } from '../core/regions.ts';
import { readShared, shareText } from '../core/share.ts';
import { balanceOf, grounded, itemAt, legsOf, lengthOf, LINKS, partsIn, piecesIn, report, stagesOf, statsOf, STARTER, verdict, type Design, type Issue, type Leg, type LinkId } from '../core/design.ts';
import { ARMOR, punch } from '../core/damage.ts';
import { hitsFor } from '../core/mission.ts';
import {
  EFFECT_NAMES,
  aimsOf, COLORS, DECALS, DROPS, finOf, FUZES, hasDecal, hasMetal, isFin, LORE, METALS, partById, PARTS, partsOf, ringOf, RINGS, sectionOf, sectionPart, SHELF_NAMES, SHELVES, SPACE_NAMES, spanOf, STAT_KEYS, STAT_MAX,
  STAT_NAMES, STAT_UNITS, WRAPS, type FinId, type Metal, type PartId, type SectionId, type Shelf, type Trim
} from '../core/parts.ts';
import { dropOf, LOW, RUN_IDS, runFor, RUNS, SALVOS, salvoFor } from '../core/attack.ts';
import { JETS, tooMuch, type JetDef } from '../core/jets.ts';
import type { PadId } from '../core/pads.ts';
import { inTime, jetsOf, knows, techOf, techOfMetal } from '../core/research.ts';
import { aimOf, buySite, isUnlocked, keep, newContract, takeAim, type Bill, type Save } from '../core/save.ts';
import { DAILY, parseOrder, reward, RULES, type Order } from '../core/orders.ts';
import { checked, parseContract, specText, wildCraft, wildName } from '../core/contracts.ts';
import { reachOf } from '../core/watch.ts';
import { SITES, siteById, spinOf } from '../core/sites.ts';
import { TITLES } from '../core/faults.ts';
import { benchTools, blooded, FIRST_PART, GUIDE, guideStep, type BenchTools } from '../core/first-day.ts';
import { onBench } from '../core/parts.ts';
import { releaseOf, spreadOf } from '../core/bus.ts';
import { BRACE, isArm, stackOf } from '../core/racks.ts';
import { courseOf, figuresOf, goalOf, needFor, payloadOf, rocketMissing, rocketReport, SCALE, type Burn } from '../core/rocket.ts';
import { circle } from '../core/ascent.ts';
import { kitOf, RADIO, runKit } from '../core/cargo.ts';
import { BONUS, isSat, SERVICE, titleOf, WORK } from '../core/satellites.ts';
import { isLand, LAND, shipById, SHIPS, type ShipDef, type TargetId } from '../core/ships.ts';
import { isManual } from '../core/staging.ts';
import { autoButton, createFiring, hasOrder } from './firing.ts';
import { createStandHud, type StandHud } from './stand.ts';
import { createTunnelHud, type TunnelHud } from './tunnel.ts';
import { createBuilder, degrees, type Builder, type Desk } from './builder.ts';
import { feet, fps, knots, nmi, pounds, range, yards } from '../core/units.ts';
import { coins, h, icons, money, typing } from './dom.ts';
import { createVolume, type VolumeHooks } from './volume.ts';

/** Werte in Anzeige-Einheiten */
const shown = (key: string, v: number): number => (key === 'speed' ? knots(v) : key === 'range' ? yards(v) : v);

export interface Panel {
  root: HTMLElement;
  builder: Builder;
  tunnel: TunnelHud;
  stand: StandHud;
  /** jeden Frame: Teil in der Hand, Zeichen für Schwerpunkt und Druckpunkt */
  frame(): void;
  /** alles neu zeichnen (nach Kauf, Rückkehr aus dem Einsatz …) */
  refresh(): void;
  draw(): void;
  setThumbs(parts: Record<PartId, string>, ships: Partial<Record<TargetId, string>>): void;
  readonly bay: Bay;
  turnTo(bay: Bay): void;
  /** Escape: zurück zum Bauen; false = war schon dort */
  back(): boolean;
  /** Bereich, in dem die Rakete frei zu sehen ist */
  free(): { x: number; y: number; width: number; height: number };
  note(text: string): void;
  /** Fach öffnen und dieses Teil zeigen */
  reveal(id: PartId): void;
}

export type Bench = 'missiles' | 'rockets' | 'protos';
/** Blatt der Werkbank: bauen, oder Ziel wählen und losfliegen */
export type Bay = 'build' | 'line';
/** Was die geplante Schicht verlangt */
export interface DutyBrief { title: string; range: number; hits: number; ship: ShipDef; /** Startort */ pad: PadId }
interface Hooks {
  save: Save;
  desk: Desk;
  /** Kampfraketen, Trägerraketen oder Versuchsbau, in dem alles gratis ist */
  bench: Bench;
  /** zurück zur Basis */
  base(): void;
  /** grosses Bild eines Ziels und Bild eines Flugzeugs für die Flight line */
  portrait(id: TargetId): string | undefined;
  jet(tier: JetDef['tier']): string;
  /** Testflug mit dem, was gerade zu sehen ist, auf dieses alte Schiff */
  test(design: Design, ship: ShipDef): void;
  /** Geräusch vom Prüfstand */
  fired(cue: ReturnType<Stand['take']>[number]): void;
  /** Versuchsbau: was für die echte Rakete noch fehlt, und Bestellung */
  order(): Bill;
  build(): void;
  /** der freie Platz hat sich geändert */
  fitted(): void;
  /** Bauplan von aussen in die Mappe legen und öffnen; false = geht nicht */
  receive(plan: Craft & { space: boolean }): boolean;
  /** Befehle, Personalakte, Erkennungsbuch */
  ready(): void;
  /** Seekarte, wenn gewünscht gleich bei einem Gebiet */
  chart(region?: RegionId): void;
  workshop: Workshop;
  canvas: HTMLElement;
  touch: boolean;
  open(): boolean;
  /** Bauplan, Teile oder Ziel geändert */
  changed(): void;
  start(): void;
  /** Zentrale öffnen */
  central(): void;
  /** Forschungsplan öffnen, wenn gewünscht gleich bei einem Projekt */
  research(id?: string): void;
  /** Filmkapsel fangen */
  film(): void;
  /** Flugzeug, das die Rakete trägt */
  carrier(): JetDef;
  /** Hangar: Flugzeug wählen und lackieren */
  hangar(): void;
  /** Rakete wird gerade für eine Schicht gebaut; null = nicht */
  duty(): DutyBrief | null;
  /** doch keine Schicht */
  leaveDuty(): void;
  steering(): void;
  volume: VolumeHooks;
  heard(kind: 'mount' | 'coins' | 'click' | 'breaker'): void;
}
type Piece = { readonly id: PartId } & Trim;

export function createPanel(hooks: Hooks): Panel {
  const { save, desk } = hooks;
  /** bauen oder losfliegen */
  let bay: Bay = 'build';
  const narrow = matchMedia('(max-width: 959px)');
  /** im Versuchsbau, mit einem Auftrag aus der Zentrale und auf kleinen Schirmen ist beides auf einem Blatt */
  const sheets = (): Bay | 'both' => (hooks.bench === 'protos' || hooks.duty() || narrow.matches ? 'both' : bay);
  const space = hooks.bench === 'rockets';
  const proto = hooks.bench === 'protos';
  const folder = space ? 'rockets' : 'crafts';
  const kits = space ? 'rocketKits' : 'kits';
  const names = space ? SPACE_NAMES : SHELF_NAMES;
  /** angesehener Startplatz; gestartet wird nur von einem eigenen */
  let place = SITES.findIndex((x) => x.id === save.site);
  const site = () => SITES[place]!;
  /** Rat des Ingenieurs. Bei Kampfraketen sagt er nur etwas, wenn man ihn fragt */
  const advice = (d: Design): Issue[] => {
    const list = report(d);
    const v = verdict(d);
    return v && !list.some((i) => i.level === 'stop') ? [{ level: 'stop', spot: { section: v.section }, text: TITLES[v.cause] }, ...list] : list;
  };
  const check = space ? (d: Design) => rocketReport(d, site()) : advice;
  /** am ersten Tag liegt nur bereit, was man braucht; Versuchsbau und Trägerraketen zeigen immer alles */
  const tools = (): BenchTools => (space || proto ? { basics: true, tunnel: true, stages: true, hotfire: true } : benchTools(save, desk.design));
  const unfit = space ? (d: Design) => rocketMissing(d, site()) : grounded;
  let shelf: Shelf | 'kits' = !space && !proto && guideStep(save, 'build') === 'part' ? partById(FIRST_PART)!.shelf : 'nose';
  let wanted = '';
  /** Lack, Muster und Material für die ganze Rakete */
  let all = false;
  /** offene Seite der Leiste am gewählten Teil */
  let page: 'tune' | 'paint' = 'tune';
  let thumbs: Partial<Record<PartId, string>> = {};
  let ships: Partial<Record<TargetId, string>> = {};
  let target: ShipDef = aimOf(save);
  /** Stufe unter dem Zeiger */
  let peek: number | null = null;
  let popup: 'report' | 'plans' | null = null;
  let markers = true;

  // ───────────── Kopf ─────────────
  const purse = h('div.purse', { 'aria-label': 'Funds' });
  const homeButton = h('button.home', { type: 'button', title: 'Back to the base', onclick: () => hooks.base() }, icons.left(), 'Base');
  const steerButton = h('button.round', { type: 'button', onclick: () => hooks.steering() });
  const volume = createVolume(hooks.volume);
  const tool = (name: string, icon: HTMLElement, go: () => void, key = '') => h('button.tool', { type: 'button', 'aria-label': name, title: key ? `${name} (${key})` : name, onclick: go }, icon);
  const undoButton = tool('Undo', icons.undo(), () => builder.undo(), '⌘Z');
  const redoButton = tool('Redo', icons.redo(), () => builder.redo(), '⇧⌘Z');
  const title = h('input.craft', { type: 'text', maxlength: NAME_MAX, spellcheck: 'false', autocomplete: 'off', 'aria-label': space ? 'Name of this rocket' : 'Name of this missile' });
  const rename = () => {
    desk.craft = cleanName(title.value) || 'Untitled';
    title.value = desk.craft;
    hooks.changed();
  };
  title.onchange = rename;
  title.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') title.blur(); };
  const storeButton = tool('Save blueprint', icons.store(), () => {
    rename();
    if (!desk.design.length) return note('Nothing to save');
    if (!keep(save, { name: desk.craft, design: desk.design }, folder)) return note('Folder is full');
    hooks.changed();
    note(`Saved: ${desk.craft}`);
    if (popup === 'plans') draw();
  });
  const plansButton = tool('Open blueprint', icons.folder(), () => toggle('plans'));
  plansButton.classList.add('folder');
  const newButton = tool(space ? 'New rocket' : 'New missile', icons.file(), () => builder.load([], 'Untitled'));
  /** Teile auseinandergezogen, jedes mit Schild */
  const apartButton = tool('Exploded view (V)', icons.apart(), () => { hooks.workshop.explode(!hooks.workshop.apart); hooks.heard('mount'); draw(); });
  const tags = h('div.callouts', { hidden: true });
  const wildButton = tool('Surprise me: a random missile from your parts', icons.dice(), () => {
    const design = wildCraft(save.owned.filter((id) => !partById(id)!.space), Math.random, proto ? undefined : hooks.carrier());
    if (!design) return;
    builder.load(design, wildName(Math.random));
  });
  const papers = h('div.desk', null, newButton, !space && wildButton, plansButton, storeButton, title, undoButton, redoButton, apartButton);
  const top = h('header.top', null, homeButton, purse, papers, h('div.tools', null, hooks.touch && steerButton, volume.root));

  // ───────────── Regal ─────────────
  const search = h('input.search', { type: 'search', placeholder: 'Search parts', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Search parts' });
  search.oninput = () => { wanted = search.value.trim().toLowerCase(); drawCards(); };
  search.onkeydown = (e) => { if (e.key === 'Escape') { search.value = wanted = ''; search.blur(); drawCards(); } };
  const tabs = h('div.tabs', { role: 'tablist' });
  const cards = h('div.cards');
  const where = h('h1.where', null, space ? 'Rocket assembly' : proto ? 'Prototype shop' : 'Workbench');
  const catalog = h('aside.catalog', null, where, tabs, search, cards);
  const leaflet = h('div.leaflet', { hidden: true });

  // ───────────── Rechts ─────────────
  const stats = h('div.stats');
  const balance = h('button.balance', { type: 'button', onclick: () => toggle('report') });
  const fly = () => {
    if (space) return;
    const lack = unfit(builder.shown);
    if (lack) return note(`${lack}: drag a part over first`);
    hooks.test(builder.shown, target);
  };
  const testButton = h('button.test', { type: 'button', 'data-practice': '', title: 'Fly it at an old hulk. Costs nothing (T)', onclick: fly }, 'Test flight');
  const fireButton = h('button.test', { type: 'button', 'data-hotfire': '', title: 'Clamp it down and run the firing order. Costs nothing (F)', onclick: () => { hooks.heard('click'); stand.toggle(); } }, 'Static fire');
  const stages = h('ol.stages');
  /** Stufen oder Zündfolge */
  let ordering = false;
  const orderTabs = h('div.order-tabs', { role: 'tablist', hidden: true });
  const firing = createFiring({
    design: () => builder.shown, chosen: () => builder.spot, thumb: (id) => thumbs[id], change: (to) => builder.arrange(to), pick: (spot) => builder.pick(spot)
  });
  /** Bauauftrag des Bureau of Ordnance; Klick faltet ihn zusammen */
  let folded = false;
  const tender = h('article.tender', { hidden: true, 'aria-label': 'Contract' });
  /** in der Flight line das Zielblatt auf der grossen Fläche; bei Trägerraketen die Bahn, rechts in der Leiste */
  const goal = h('div.goal');
  const plan = h('div.raid');
  const plane = h('button.plane', { type: 'button', title: space ? 'Space research' : 'Hangar: aircraft and paint (H)', onclick: () => (proto ? hooks.build() : space ? (save.film ? hooks.film() : hooks.research('r0')) : hooks.hangar()) });
  const start = h('button.go', { type: 'button', onclick: () => (proto ? fly() : hooks.duty() ? hooks.central() : space && !save.sites.includes(site().id) ? settle() : hooks.start()) }, 'Launch');
  const centralButton = h('button.quiet.post', { type: 'button', onclick: () => (proto ? hooks.build() : hooks.duty() ? hooks.leaveDuty() : hooks.central()) });
  const launch = h('div.row.launch', null, centralButton, start);
  const onward = h('button.onward', { type: 'button', onclick: () => turnTo('line') }, space ? 'Launch pad' : 'Flight line', icons.right());
  const lineHead = h('header.line-head', null, h('button.home.back', { type: 'button', title: 'Back to building (Esc)', onclick: () => turnTo('build') }, icons.left(), space ? 'Assembly' : 'Workbench'), h('h1.where', null, space ? 'Launch pad' : 'Flight line'));
  const turnTo = (next: Bay) => {
    if (bay === next) return;
    bay = next;
    toast.hidden = true;
    hooks.heard('click');
    if (next === 'line') {
      tunnel.toggle(false);
      stand.toggle(false);
      hooks.workshop.explode(false);
      popup = null;
    }
    builder.clear();
    draw();
    hooks.fitted();
  };
  /** ältere Flugzeuge wählen: Sie tragen weniger, haben aber vielleicht mehr Aufhängungen */
  const other = (d: number) => () => {
    const mine = JETS.filter((j) => jetsOf(save).includes(j.tier));
    const next = mine[mine.indexOf(hooks.carrier()) + d];
    if (!next) return;
    if (next === mine.at(-1)) delete save.plane;
    else save.plane = next.tier;
    hooks.changed();
    drawGoal();
  };
  const fleet = h('div.fleet', null, h('button', { type: 'button', hidden: true, 'aria-label': 'Older aircraft', onclick: other(-1) }, icons.left()), plane, h('button', { type: 'button', hidden: true, 'aria-label': 'Newer aircraft', onclick: other(1) }, icons.right()));
  const works = h('div.works', null, orderTabs, stages, firing.root);
  const side = h('section.side', null, lineHead, stats, h('div.verdict', null, balance, h('div.shots', null, fireButton, testButton)), works, tender, goal, plan, fleet, launch, onward);
  /** Zielblatt: in der Flight line gross auf der freien Fläche, sonst in der Leiste (Versuchsbau, Auftrag der Zentrale, kleiner Schirm) */
  const hang = () => {
    const big = !space && sheets() === 'line';
    if (goal.classList.toggle('poster', big) === (goal.parentElement === root)) return;
    if (big) top.before(goal);
    else plan.before(goal);
  };

  // ───────────── Unten ─────────────
  const ringButton = h('button.wide', { type: 'button', title: 'Symmetry for new rings (X)', onclick: () => builder.mirror() });
  const snapButton = h('button.wide', { type: 'button', title: 'Snap to 5 cm steps (C)', onclick: () => builder.toggleSnap() });
  const markButton = h('button.wide', { type: 'button', title: 'Center of mass and center of pressure', onclick: () => { markers = !markers; draw(); } });
  const reportButton = h('button.wide', { type: 'button', title: 'Engineer’s report', onclick: () => toggle('report') });
  const tunnel = createTunnelHud({ workshop: hooks.workshop, heard: hooks.heard, note: (text) => note(text), changed: () => { hooks.fitted(); draw(); } });
  let glowing = false;
  const stand = createStandHud({
    workshop: hooks.workshop, design: () => builder.shown, note: (text) => note(text), hear: hooks.fired,
    changed: () => { if (tunnel.on && stand.on) tunnel.toggle(false); hooks.fitted(); draw(); }
  });
  const windButton = h('button.wide', { type: 'button', 'data-wind': '', title: 'Wind tunnel (W)', onclick: () => { hooks.heard('click'); stand.toggle(false); tunnel.toggle(); } });
  const dock = h('div.dock', null, ringButton, snapButton, markButton, windButton, reportButton);
  const weight = h('i.point.weight', { 'aria-hidden': 'true' });
  const air = h('i.point.air', { 'aria-hidden': 'true' });
  const pick = h('section.pick', { hidden: true, 'aria-label': 'Selected part' });
  const sheet = h('section.popup', { hidden: true });
  const toast = h('p.toast', { role: 'status', hidden: true });
  /** Tasten für das Teil in der Hand */
  const keys = h('p.inhand', { hidden: true }, ...([['Q E', 'turn'], ['W S', 'tilt'], ['A', 'flip'], ['Del', 'discard']] as const).map(([key, does]) => h('span', null, h('kbd', null, key), does)));
  /** lose Teile, solange welche herumschweben */
  const spares = h('button.spares', { type: 'button', hidden: true, title: 'Take all loose parts away', onclick: () => builder.sweep() });
  /** drei Handgriffe zum ersten Flug, danach nie wieder */
  const steps = h('aside.first-steps', { role: 'status', hidden: true });
  const drawSteps = () => {
    const step = space || proto || hooks.duty() || builder.holding ? null : guideStep(save, sheets() === 'build' ? 'build' : 'line');
    if (builder.holding && root.dataset.guide) return;
    steps.hidden = !step;
    if (!step) return void delete root.dataset.guide;
    root.dataset.guide = step;
    const { n, text, why } = GUIDE[step];
    steps.replaceChildren(h('span', { 'aria-label': `Step ${n} of 3` }, ...[1, 2, 3].map((i) => h('i', { 'data-on': i <= n ? '' : undefined }))), h('strong', null, text), h('small', null, why));
  };
  const root = h('div.workshop', null, tags, weight, air, top, catalog, side, dock, pick, sheet, leaflet, tunnel.root, stand.root, keys, spares, steps, toast);
  let toastTimer = 0;

  const toggle = (which: 'report' | 'plans') => {
    popup = popup === which ? null : which;
    draw();
  };
  const note = (text: string) => {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 2600);
  };
  const builder = createBuilder({
    save, desk, free: true, extras: () => tools().basics, workshop: hooks.workshop, canvas: hooks.canvas, open: hooks.open, only: () => sheets() === 'line', changed: hooks.changed, heard: hooks.heard, note,
    draw: () => draw()
  });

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

  /** Schub in tausend Pfund, Treibstoff in amerikanischen Tonnen */
  const thrust = (n: number) => `${coins(Math.round(n / 4448.2))}k lbf`;
  const tons = (kg: number) => coins(Math.round(kg / 907.185));
  /** Unterzeile: was das Teil kann */
  const gist = (id: PartId): string => {
    const part = partById(id)!;
    if (part.space) {
      if (id === 'sat-8') return 'your own';
      if (part.kind === 'panel') return `+${(part as { watts?: number }).watts!} kW`;
      if (part.kind === 'dish') return 'high orbits';
      if (part.kind === 'leg') return 'lands a stage';
      if (part.kind === 'cargo') {
        const c = sectionPart(id as SectionId);
        return c.like ? `needs ${c.watts} kW` : c.store ? 'for the night' : `+${c.stay} watches`;
      }
      if (part.thrust) return 'solid' in part ? `${thrust(part.thrust.vac).split(' ')[0]!} · solid` : thrust(part.thrust.vac);
      if (part.fuel) return `${tons(part.fuel)} t fuel`;
      if ('orbit' in part && part.orbit) return `${coins(nmi(part.far ?? part.orbit))} nmi`;
      if (id === 'cap-1') return 'ocean test';
      if (id === 'moon-1') return 'the moon';
      if (part.kind === 'rescue') return { tower: 'for escapes', chute: 'soft landing', shield: 'for re-entry', retro: 'leaves orbit' }[sectionPart(id as SectionId).rescue!];
      if (part.kind === 'frame') return `${coins(Math.round(pounds((part as { hold?: number }).hold! / 90) / 500) * 500)} lb`;
      if (part.kind === 'arm') return id === 'arm-4' ? 'drops a stack' : 'holds a stack';
      return part.kind === 'nose' ? 'empty' : part.kind === 'gyro' ? 'turns' : part.kind === 'brain' ? 'flies itself' : part.kind === 'fin' ? 'steadies' : id === 'ring-2' ? 'lights early' : 'separates';
    }
    if (isFin(id)) return part.kind === 'fin' ? ('rips' in part && part.rips ? `to ${knots(part.rips)} kn` : 'steers') : 'spins' in part ? 'rolls' : part.kind === 'brake' ? 'slows down' : part.kind === 'boost' ? `+${knots((part as { power?: number }).power!)} kn` : part.kind === 'pod' ? `${range((part as { range?: number }).range!)} yd` : id === 'arm-1' ? 'holds a stack' : id === 'arm-2' ? 'drops a stack' : id === 'line-1' ? 'feeds the core' : id === 'strut-1' ? 'stiffens' : part.kind === 'rcs' ? 'turns' : 'lifts';
    const p = sectionPart(id);
    if (p.effect) return p.effect === 'pierce' ? `Piercing ${p.damage}` : p.effect === 'torpedo' ? `Torpedo ${p.damage}` : EFFECT_NAMES[p.effect];
    if (p.rush) return `from ${knots(p.rush)} kn`;
    if (p.range) return `${range(p.range)} yd`;
    if (p.kind === 'split') return 'separates';
    if (p.kind === 'frame') return `holds ${coins(Math.round(pounds(p.hold! / 90) / 50) * 50)} lb`;
    if (p.kind === 'mount') return `${p.count} motors`;
    if (p.kind === 'bus') return `${p.count} warheads`;
    if (p.kind === 'tail') return 'less drag';
    if (p.kind === 'shield') return 'stops exhaust';
    if (p.kind === 'gyro') return p.bends ? 'bends' : 'turns';
    if (p.seek) return `${range(p.lock!)} yd`;
    if (p.jam) return 'jams flak';
    // was die beiden besonderen Antriebe ausmacht
    if (p.turn) return 'gimbals';
    if (p.thrift) return 'long range';
    if (p.power) return `${knots(p.power)} kn`;
    if (p.kind === 'ballast') return `${coins(pounds(p.mass))} lb`;
    if (p.kind === 'nose' && !p.damage) return 'no warhead';
    return p.damage ? `Damage ${p.damage}` : 'steadies';
  };
  /** Datenblatt eines Teils */
  const sheetOf = (item: Piece): [string, string][] => {
    const { id } = item;
    const out: [string, string][] = [];
    if (partById(id)!.space) {
      const p = isFin(id) ? finOf(item as Piece & { id: FinId }) : sectionOf(item as Piece & { id: SectionId });
      out.push(['Empty', `${coins(pounds(p.mass))} lb`]);
      if ('length' in p) out.push(['Length', `${feet(p.length * SCALE).toFixed(0)} ft`]);
      if (p.fuel) out.push(['Propellant', `${tons(p.fuel)} tons`]);
      if (p.thrust) out.push(['Sea level', thrust(p.thrust.sea)], ['Vacuum', thrust(p.thrust.vac)], ['Impulse', `${p.thrust.isp} s`]);
      if (p.thrust?.thin) out.push(['Fuel', 'hydrogen, 40 % weight']);
      if ('solid' in p) out.push(['Fuel', 'built in'], ['Throttle', 'none'], ['Relight', 'no']);
      if ('hold' in p && p.hold) out.push(['Holds', `${coins(Math.round(pounds(p.hold / 90) / 500) * 500)} lb`]);
      if (p.kind === 'arm') {
        const { brace, stack } = item as Piece & { brace?: number; stack?: Design };
        out.push(['Each side', stackOf({ stack }).map((s) => sectionPart(s.id).name).join(' + ') || 'empty']);
        if (brace) out.push(['With strut', `×${BRACE}`]);
      }
      if (p.kind === 'gyro') out.push(['Steering', String(Math.round(p.turn! / 2))]);
      if ('orbit' in p && (p.orbit || p.range)) {
        const from = isSat(id) && id !== 'sat-8' && SERVICE[id].only ? siteById(SERVICE[id].only) : site();
        const aim = goalOf(p, from);
        out.push(aim.range ? ['Range', `${coins(nmi(aim.range * 6371))} nmi`] : ['Orbit', p.far ? `${nmi(p.orbit!)} × ${coins(nmi(p.far))} nmi` : `${nmi(p.orbit!)} nmi`], ['Needs', `${coins(fps(needFor(aim, spinOf(from, courseOf(p, from)))))} ft/s`]);
      }
      if ('watts' in p && isFin(id)) out.push(['Power', `gives ${p.watts} kW`]);
      if (p.kind === 'dish') out.push(['High orbits', 'nobody hears it without']);
      if (p.kind === 'cargo') {
        const c = sectionPart(id as SectionId);
        if (c.like) {
          const s = SERVICE[c.like];
          out.push(['Power', `needs ${c.watts} kW`], ['CIC', s.does], ['Works', sectionPart(c.like).far ? 'in a high orbit' : s.only ? `low, from ${siteById(s.only).name}` : 'in a low orbit']);
        }
        if (c.store) out.push(['Night side', `feeds ${c.store} kW`]);
        if (c.stay) out.push(['In service', `+${c.stay} watches`]);
      }
      if (id === 'sat-8') out.push(['Power', `radio needs ${RADIO} kW`]);
      else if (isSat(id)) {
        const { does, best, only } = SERVICE[id];
        out.push(['CIC', does]);
        if (only ?? best) out.push([only ? 'Only from' : 'Best from', siteById((only ?? best)!).name]);
      }
      return out;
    }
    if (isFin(id)) {
      const p = finOf(item as Piece & { id: FinId });
      out.push(['Weight', `${coins(pounds(p.mass))} lb`]);
      if (p.power) out.push(['Extra speed', `${knots(p.power)} kn`]);
      if (p.range) out.push([p.kind === 'pod' ? 'Extra range' : 'Burns for', `${range(p.range)} yd`]);
      if (p.turn) out.push(['Steering', String(Math.round(p.turn))]);
      if (p.brake) out.push(['Open', `−${Math.round(p.brake * 100)}% speed`]);
      if (p.lift > 5) out.push(['Lift', String(Math.round(p.lift))]);
      if (p.glide) out.push(['Glide', `+${Math.round(p.glide * 100)} %`]);
      if (p.kind === 'arm') out.push(['Each side', stackOf(item as Piece & { stack?: Design }).map((s) => sectionPart(s.id).name).join(' + ') || 'empty']);
      out.push(['Drag', p.drag.toFixed(2)]);
      return out;
    }
    const p = sectionOf(item as Piece & { id: SectionId });
    out.push(['Weight', `${coins(pounds(p.mass + (p.fuel ?? 0)))} lb`], ['Length', `${feet(p.length).toFixed(1)} ft`]);
    if (p.effect) out.push(['Effect', EFFECT_NAMES[p.effect]]);
    if (p.damage) out.push(['Damage', String(p.damage)]);
    if (p.range) out.push(['Range', `${range(p.range)} yd`]);
    if (p.power) out.push(['Speed', `${knots(p.power)} kn`]);
    if (p.thrift) out.push(['Economy', `×${p.thrift.toFixed(2)}`]);
    if (p.turn) out.push(['Steering', String(p.turn)]);
    if (p.seek) out.push(['Homing', `${Math.round(p.seek * 100)} %`], ['Locks at', `${range(p.lock!)} yd`]);
    if (p.kind === 'bus') {
      const bus = { n: p.count!, at: releaseOf(item as Piece & { drop?: number }) };
      out.push(['Warheads', String(p.count)], ['Lets go', `${range(bus.at)} yd out`], ['Lands', `${Math.round(feet(spreadOf(bus)))} ft apart`]);
    } else if (p.count) out.push(['Motors', `${p.count} ×`], ['Fuel use', `${p.count} ×`]);
    if (p.hold) out.push(['Holds', `${coins(Math.round(pounds(p.hold / 90) / 50) * 50)} lb`]);
    if (p.solid) out.push(['Fuel', 'built in']);
    if (p.jam) out.push(['Flak', `−${Math.round(p.jam * 100)} %`]);
    if (p.drag) out.push(['Drag', p.drag.toFixed(2)]);
    return out;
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

  interface Gauge { name: string; now: number; next: number; max: number; text: string; /** Strich auf dem Balken: so viel braucht es */ need?: number }
  const gauges = (): Gauge[] => {
    if (!space) {
      const [now, next] = [statsOf(desk.design), statsOf(builder.shown)];
      return STAT_KEYS.map((key) => ({ name: STAT_NAMES[key], now: now[key], next: next[key], max: STAT_MAX[key], text: key === 'damage' && next.bus ? `${next.bus.n} × ${coins(Math.round(next.damage / next.bus.n))}` : `${coins(shown(key, next[key]))}${STAT_UNITS[key] && ` ${STAT_UNITS[key]}`}` }));
    }
    const [now, next] = [figuresOf(desk.design, site()), figuresOf(builder.shown, site())];
    // höchste Kreisbahn mit dieser Nutzlast, für alle vom gewählten Platz aus
    const base = needFor(circle(200_000), spinOf(site()));
    const high = (f: typeof now) => (f && f.dv > base - 250 ? 200 + (f.dv - base) / 5 : 0);
    return [
      { name: 'Delta-v', now: now?.dv ?? 0, next: next?.dv ?? 0, max: 13_000, text: next ? `${coins(fps(next.dv))} ft/s` : '–', need: next?.need },
      { name: 'Liftoff', now: now?.push ?? 0, next: next?.push ?? 0, max: 2.5, text: next ? `${next.push.toFixed(2)} g` : '–', need: 1.2 },
      { name: 'Payload', now: now?.payload ?? 0, next: next?.payload ?? 0, max: 5000, text: next ? `${coins(pounds(next.payload))} lb` : '–' },
      { name: 'Ceiling', now: high(now), next: high(next), max: 1000, text: high(next) ? `${coins(nmi(high(next)))} nmi` : 'no orbit' }
    ];
  };
  const drawStats = () => {
    stats.replaceChildren(...gauges().map(({ name, now, next, max, text, need }) => {
      const diff = next - now;
      const low = Math.min(now, next) / max;
      const high = Math.max(now, next) / max;
      return h('div.stat', null,
        h('span.name', null, name),
        h('span.value', { 'data-diff': diff > 0 ? 'up' : diff < 0 ? 'down' : undefined }, text),
        h('span.bar', null,
          h('i', { style: `width:${Math.min(100, high * 100)}%`, class: diff > 0 ? 'up' : diff < 0 ? 'down' : '' }),
          h('b', { style: `width:${Math.min(100, low * 100)}%` }),
          need ? h('u', { style: `left:${Math.min(100, (need / max) * 100)}%` }) : null));
    }));
    const empty = !builder.shown.length;
    // nur Regeln des Startplatzes; was sonst nicht passt, muss man selbst merken
    const lock = space && !empty ? unfit(builder.shown) : null;
    const { mood, margin } = balanceOf(builder.shown);
    const f = space ? figuresOf(builder.shown, site()) : null;
    const mass = space ? f?.mass ?? 0 : balanceOf(builder.shown).mass;
    // frei gebaut: nur Zahlen, kein Urteil
    balance.dataset.mood = lock ? 'lack' : 'calm';
    balance.replaceChildren(h('i'), h('span', null, `${coins(pounds(mass))} lb · ${space ? feet(lengthOf(builder.shown) * SCALE).toFixed(0) : feet(lengthOf(builder.shown)).toFixed(0)} ft`),
      h('b', null, lock ?? (empty ? 'empty' : space ? `${stagesOf(builder.shown).length} stage${stagesOf(builder.shown).length > 1 ? 's' : ''}` : `stability ${margin.toFixed(1)}`)));
    testButton.hidden = space || proto || empty;
    fireButton.hidden = space || empty || !tools().hotfire;
    fireButton.setAttribute('aria-pressed', String(stand.on));
    const off = empty || !markers || !tools().basics || space || hooks.workshop.apart || stand.on;
    for (const el of [weight, air]) el.hidden = off;
    const { focus } = { focus: peek ?? (builder.spot ? null : builder.stage) };
    hooks.workshop.focus(focus !== null && stagesOf(builder.shown).length > 1 ? focus : null);
    if (!space) air.dataset.mood = focus === null ? mood : legsOf(builder.shown).filter((l) => l.stage === focus).at(-1)?.balance.mood ?? mood;
  };

  // ───────────── Stufen ─────────────
  const drawStages = () => {
    const design = builder.shown;
    const can = !space && hasOrder(design);
    const order = can && ordering;
    orderTabs.hidden = !can;
    stages.hidden = order;
    firing.root.hidden = !order;
    if (can) orderTabs.replaceChildren(
      ...([[false, 'Stages'], [true, 'Firing order']] as const).map(([on, name]) => h('button', { type: 'button', role: 'tab', 'data-order': String(on), 'aria-selected': String(on === ordering), onclick: () => { ordering = on; hooks.heard('click'); draw(); } }, name)),
      autoButton(isManual(design), (to) => builder.arrange(to)));
    if (order) return firing.draw();
    const list = stagesOf(design);
    const legs = space ? [] : legsOf(design);
    const burns = space ? figuresOf(design, site())?.burns ?? [] : [];
    const numbers = (b: Burn) => h('span.figures', null, h('b', null, `${coins(fps(b.dv))} ft/s`), h('b', null, `${b.push.toFixed(2)} g`), h('b', null, `${b.seconds.toFixed(0)} s`));
    const many = list.length > 1;
    const figures = (l: Leg) => {
      const burn = l.speed ? l.range / l.speed : 0;
      return h('span.figures', null, h('b', null, `${knots(l.speed)} kn`), h('b', null, `${range(l.range)} yd`), h('b', null, `${burn.toFixed(0)} s`));
    };
    const icon = (id: PartId) => (thumbs[id] ? h('img', { src: thumbs[id], alt: '', title: partById(id)!.name, draggable: 'false' }) : h('span.blank'));
    const rows = list.map(({ from, to }, stage) => {
      const mine = design.slice(from, to + 1);
      const own = legs.filter((l) => l.stage === stage);
      const beside = mine.flatMap((s) => s.fins).filter(isArm);
      const engine = mine.find((s) => sectionPart(s.id).kind === 'engine') ?? beside.flatMap(stackOf).find((s) => sectionPart(s.id).kind === 'engine');
      const sides = mine.flatMap((s) => s.fins).filter((f) => ['boost', 'pod'].includes(partById(f.id)!.kind));
      const extra = own.filter((l) => l.side).map((l) => {
        const part = sides.find((f) => partById(f.id)!.kind === l.side)!;
        return h('span.leg', null, icon(part.id), h('em', null, `${partById(part.id)!.name} ×${ringOf(part)}`), figures(l));
      });
      const flown = own.filter((l) => !l.side);
      // von Hand abgeworfen, bevor sie zündet: Dann hat die Stufe keinen eigenen Abschnitt
      const main = flown.filter((l) => l.range).at(-1) ?? flown.at(-1);
      // solange Seitenstapel mitbrennen, ist es ein eigener Abschnitt
      for (const l of flown.filter((x) => x !== main && x.racks)) {
        const spot = l.racks!.lit[0] ?? l.racks!.gone[0];
        const arm = spot ? design[spot.section]?.fins[spot.fin ?? -1] : isManual(design) ? undefined : beside[0];
        if (!arm) {
          if (l.range && engine) extra.push(h('span.leg', null, icon(engine.id), h('em', null, partById(engine.id)!.name), figures(l)));
          continue;
        }
        const burner = stackOf(arm).find((s) => sectionPart(s.id).kind === 'engine') ?? arm;
        extra.push(h('span.leg', null, icon(burner.id), h('em', null, `Side stacks ×${ringOf(arm)}`), figures(l)));
      }
      const burn = burns.find((b) => b.stage === stage);
      if (space) extra.push(...beside.filter((f) => stackOf(f).length).map((f) => {
        const burner = stackOf(f).find((s) => ['engine', 'tank'].includes(sectionPart(s.id).kind)) ?? f;
        return h('span.leg', null, icon((stackOf(f).find((s) => sectionPart(s.id).kind === 'engine') ?? burner).id), h('em', null, `Side stacks ×${ringOf(f)}`));
      }), ...sides.map((f) => h('span.leg', null, icon(f.id), h('em', null, `${partById(f.id)!.name} ×${ringOf(f)}`))));
      const lbs = space ? pounds(burn?.mass ?? 0) : own[0] ? pounds(own[0].balance.mass) : 0;
      return h('li', { 'data-on': builder.stage === stage && many ? '' : undefined },
        h('button.stage', {
          type: 'button', 'data-stage': stage, 'aria-pressed': String(builder.stage === stage && many),
          onclick: () => builder.work(stage),
          onpointerenter: () => { peek = stage; drawStats(); }, onpointerleave: () => { peek = null; drawStats(); }
        },
        h('i.number', null, String(list.length - stage)),
        h('span.leg', null, engine ? icon(engine.id) : h('span.blank'), h('em', null, engine ? partById(engine.id)!.name : space ? 'No engine' : 'No motor'), engine && (space ? burn && numbers(burn) : main && figures(main))),
        ...extra.reverse(),
        h('small', null, `${coins(lbs)} lb at ignition${space || !main ? '' : ` · ${main.agility} °/s`}`)),
        builder.stage === stage && h('button.step.stow', { type: 'button', 'aria-label': 'Save stage as assembly', title: 'Save stage as assembly', onclick: () => stow(builder.piece(stage)) }, icons.store()));
    });
    stages.replaceChildren(...rows, h('li.add', null, h('button', { type: 'button', 'data-extend': '', onclick: () => builder.extend() }, icons.plus(), 'Add stage')));
  };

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
  const drawTags = () => {
    const { apart } = hooks.workshop;
    apartButton.setAttribute('aria-pressed', String(apart));
    tags.hidden = !apart;
    if (!apart) return tags.replaceChildren();
    tags.replaceChildren(...hooks.workshop.parts().map(({ spot }) => {
      const item = itemAt(builder.shown, spot);
      if (!item) return h('span');
      const p = isFin(item.id) ? finOf(item as Piece & { id: FinId }) : sectionOf(item as Piece & { id: SectionId });
      return h('button.callout', { type: 'button', 'data-low': isFin(item.id) ? '' : undefined, onclick: () => builder.pick(spot) }, h('b', null, p.name), h('small', null, `${coins(pounds(p.mass + (p.fuel ?? 0)))} lb`));
    }));
  };
  const placeTags = () => {
    const spots = hooks.workshop.parts();
    const sorted = spots.map((s, i) => ({ ...s, i })).sort((a, b) => a.at.x - b.at.x);
    const reach = Math.max(70, hooks.workshop.scale * 0.42);
    // je Reihe das Ende des letzten Schilds
    const ends: Record<string, number[]> = { up: [], low: [] };
    for (const { at, i } of sorted) {
      const el = tags.children[i] as HTMLElement | undefined;
      if (!el) continue;
      const low = el.hasAttribute('data-low');
      const half = el.offsetWidth / 2;
      const rows = ends[low ? 'low' : 'up']!;
      let row = 0;
      while ((rows[row] ?? -Infinity) > at.x - half - 6) row++;
      rows[row] = at.x + half;
      const y = reach + row * 40;
      el.style.setProperty('--stem', `${(y - 24).toFixed(0)}px`);
      el.style.transform = `translate(${(at.x - half).toFixed(1)}px, ${(at.y + (low ? y - 18 : -y - 20)).toFixed(1)}px)`;
    }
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
      h('button.card', { type: 'button', 'data-kit': k.name, title: k.name, disabled: lacking(k.design, save).length > 0, onpointerdown: press(k.design), onclick: () => { if (!pulled) builder.place(k.design); } },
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
      return h('button.card', {
        type: 'button', 'data-part': part.id, 'data-on': on ? '' : undefined, 'data-view': viewed ? '' : undefined,
        'data-off': owned ? undefined : '', 'data-locked': locked ? '' : undefined, onpointerdown: press(part.id), onpointerenter: read(part.id), onpointerleave: () => { leaflet.hidden = true; },
        onclick: (e: MouseEvent) => { if (!pulled) locked ? (part.loot ? hooks.chart(part.loot) : hooks.research(tech.id)) : builder.tap(part.id, e.detail > 0 && (e as PointerEvent).pointerType !== 'touch' ? e : undefined); }
      }, thumbs[part.id] ? h('img', { src: thumbs[part.id], alt: '', draggable: 'false' }) : h('span.blank'), h('strong', null, part.name), tag);
    }), ...(list.length || kitCards.length ? [] : [h('p.none', null, wanted ? 'No such part' : 'Select a part or a stage and save it here')]));
  };

  // ───────────── Bericht und Baupläne ─────────────
  const drawPopup = () => {
    sheet.hidden = !popup;
    sheet.dataset.kind = popup ?? '';
    if (!popup) return;
    const head = (text: string) => h('header', null, h('h2', null, text), h('button.step', { type: 'button', 'aria-label': 'Close', onclick: () => toggle(popup!) }, icons.close()));
    if (popup === 'report') {
      const issues = check(builder.shown);
      return sheet.replaceChildren(head('Engineer’s report'), h('ul.issues', null, ...(issues.length ? issues.map((i) => h('li', { 'data-level': i.level },
        i.spot || i.stage !== undefined ? h('button', { type: 'button', onclick: () => (i.spot ? builder.pick(i.spot) : builder.work(i.stage!)) }, i.text) : h('span', null, i.text))) : [h('li', { 'data-level': 'good' }, h('span', null, space ? 'Go for launch' : 'Cleared for launch'))])));
    }
    const plan = (name: string, d: Design, noteText: string, own: boolean) => {
      const lack = lacking(d, save);
      const s = space || !d.length ? null : statsOf(d);
      const f = space ? figuresOf(d) : null;
      return h('li', { 'data-off': lack.length ? '' : undefined },
        h('button.plan', {
          type: 'button', 'data-plan': name, disabled: lack.length > 0,
          onclick: () => {
            popup = null;
            builder.load(d, name);
          }
        }, picture(d), h('strong', null, name),
        h('small', null, lack.length ? `Needs ${lack.slice(0, 3).map(wareName).join(', ')}${lack.length > 3 ? ` +${lack.length - 3}` : ''}` : s ? `${knots(s.speed)} kn · ${range(s.range)} yd · Damage ${s.damage}` : f ? `${coins(fps(f.dv))} ft/s · ${f.push.toFixed(2)} g · ${coins(pounds(f.payload))} lb` : 'Unfinished'),
        noteText ? h('em', null, noteText) : null),
        own && h('button.step.give', { type: 'button', 'aria-label': `Copy code of ${name}`, title: 'Copy code', onclick: () => void give({ name, design: d }) }, icons.copy()),
        own && h('button.step', { type: 'button', 'aria-label': `Delete ${name}`, title: 'Delete', onclick: () => {
          save[folder] = save[folder].filter((c) => c.name !== name);
          hooks.changed();
          draw();
        } }, icons.remove()));
    };
    /** Code dieses Entwurfs, und ein Feld für fremde */
    const code = h('input.code', { type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: 'Paste a friend’s blueprint code', 'aria-label': 'Blueprint code' });
    const give = async (craft: Craft) => {
      const text = shareText(craft, space);
      try {
        await navigator.clipboard.writeText(text);
        note('Code copied');
      } catch {
        // dann eben von Hand
        note('Copy the marked code');
      }
      code.value = text;
      code.select();
    };
    code.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') take(code.value);
      if (e.key === 'Escape') code.blur();
    };
    code.oninput = () => code.removeAttribute('data-bad');
    const take = (text: string) => {
      const got = readShared(text);
      code.toggleAttribute('data-bad', !got);
      if (!got) return note(text.trim() ? 'That is not a blueprint code' : 'Paste a code first');
      if (!hooks.receive(got)) return;
      popup = null;
      draw();
    };
    sheet.replaceChildren(head('Blueprints'),
      h('div.trade', null, code, h('button', { type: 'button', 'data-open': '', onclick: () => take(code.value) }, 'Open'),
        h('button', { type: 'button', 'data-copy': '', title: 'Copies this design as one line of text', disabled: !desk.design.length, onclick: () => void give({ name: desk.craft, design: desk.design }) }, icons.copy(), 'Copy mine')),
      ...(save[folder].length ? [h('h3', null, space ? 'My rockets' : 'My missiles'), h('ul.plans', null, ...save[folder].map((c) => plan(c.name, c.design, '', true)))] : []),
      h('h3', null, space ? 'From the launch team' : 'From the Navy yard'), h('ul.plans', null, ...(space ? ROCKETS : STOCK).filter((c) => c.text === '1111' || partsIn(planOf(c.text)).every((id) => inTime(save, techOf(id)))).map((c) => plan(c.name, c.text === '1111' ? STARTER : planOf(c.text), c.note, false))));
  };

  const drawDock = () => {
    const { basics, tunnel: wind } = tools();
    dock.hidden = !basics;
    markButton.hidden = space;
    ringButton.replaceChildren(icons.ring(), h('span', null, 'Symmetry'), h('b', null, builder.ring ? `${builder.ring} ×` : 'auto'));
    snapButton.replaceChildren(icons.snap(), h('span', null, 'Snap'), h('b', null, builder.snap ? 'on' : 'off'));
    markButton.replaceChildren(icons.radar(), h('span', null, 'Balance'), h('b', null, markers ? 'on' : 'off'));
    windButton.hidden = space || !wind;
    windButton.setAttribute('aria-pressed', String(tunnel.on));
    windButton.replaceChildren(icons.wind(), h('span', null, 'Wind tunnel'), h('b', null, tunnel.on ? 'on' : 'off'));
    reportButton.replaceChildren(icons.check(), h('span', null, 'Advice'), h('b', null, 'ask'));
  };

  /** Flugzeug und was es tragen kann */
  const REASON = { heavy: 'Too heavy', long: 'Too long', wide: 'Warhead too big' } as const;
  const jets = new Map<string | number, string>();
  const drawPlane = () => {
    if (proto) {
      const { parts, metals, price, tech, loot } = hooks.order();
      const n = parts.length + metals.length;
      plane.title = loot ? `One part has to be captured from ${regionById(loot).boss.name}` : tech ? 'Some of it has to be researched first' : 'Buy what is missing and move the design to the Missiles bench';
      plane.toggleAttribute('data-over', false);
      return plane.replaceChildren(h('b', null, n ? `${n} part${n > 1 ? 's' : ''} missing` : 'All parts in stock'), h('span', null, n ? money(price) : ''));
    }
    const jet = hooks.carrier();
    /** auf Wache zählt das Flugzeug nur, wenn es die Rakete auch trägt */
    const grounds = () => (hooks.duty()?.pad ?? 'hangar') !== 'hangar';
    const mine = jetsOf(save);
    [fleet.firstElementChild, fleet.lastElementChild].forEach((b, i) => {
      (b as HTMLButtonElement).hidden = mine.length < 2 || grounds();
      (b as HTMLButtonElement).disabled = (i ? mine.at(-1) : mine[0]) === jet.tier;
    });
    const over = desk.design.length ? tooMuch(jet, builder.shown) : null;
    const { mass, length } = jet.carry;
    plane.hidden = grounds();
    plane.toggleAttribute('data-over', !!over);
    if (sheets() === 'line' && !jets.has(jet.tier)) jets.set(jet.tier, hooks.jet(jet.tier));
    plane.replaceChildren(jets.has(jet.tier) ? h('img', { src: jets.get(jet.tier), alt: '' }) : '', h('b', null, jet.name), h('span', null, over === 'wide' ? 'warhead too big' : Number.isFinite(mass) ? `${jet.rails > 1 ? `${jet.rails} × ` : ''}${coins(pounds(mass))} lb, ${feet(length).toFixed(1)} ft` : `${jet.rails} × any size`));
  };
  /** Bahn, Nutzen des Satelliten und was schon oben ist */
  /** Zettel unter dem Ziel: der Befehl dafür, sonst wie viele am Brett hängen */
  const memo = (mine: (o: Order) => string | null): HTMLElement => {
    const all = [save.daily.done ? null : save.daily.id, ...save.orders].map((id, i) => ({ o: parseOrder(id), times: i ? 1 : DAILY }));
    const open = all.flatMap(({ o, times }) => (o ? [{ o, times }] : []));
    const hit = open.map(({ o, times }) => ({ text: mine(o), coins: reward(o).coins * times })).filter((x) => x.text);
    const [first] = hit;
    return h('button.memo', { type: 'button', title: `${hit.map((x) => x.text).join('\n')}${hit.length ? '\n' : ''}Ready room (O)`, 'data-on': !!first, onclick: () => hooks.ready() },
      ...(first ? [h('b', null, hit.length > 1 ? `${hit.length} orders` : 'Order'), hit.length > 1 ? null : h('span', null, first.text!), h('em', null, `+${money(hit.reduce((n, x) => n + x.coins, 0))}`)] : [h('span', null, open.length ? `${open.length} orders posted` : 'Ready room')]));
  };
  const drawOrbit = () => {
    const load = payloadOf(builder.shown);
    const f = figuresOf(builder.shown, site());
    const here = site();
    const owned = save.sites.includes(here.id);
    centralButton.hidden = true;
    plane.hidden = !save.sats.length && !save.film;
    plane.replaceChildren(h('b', null, 'In orbit'), h('span', null, save.sats.map((s) => `${titleOf(s)} ${s.left}`).join(' · ')));
    const { film } = save;
    plane.toggleAttribute('data-film', film);
    if (film) plane.replaceChildren(h('b', null, 'Film capsule ready'), h('span', null, 'Catch it'));
    plane.title = film ? 'Fly out and catch it in the air' : 'Satellites and the watches they have left';
    const step = (d: number) => () => {
      place = Math.min(SITES.length - 1, Math.max(0, place + d));
      if (save.sites.includes(site().id)) {
        save.site = site().id;
        hooks.changed();
      }
      draw();
    };
    const aim = load && goalOf(load, here);
    const needs = f && f.dv < f.need;
    const wish = load && isSat(load.id) && load.id !== 'sat-8' ? SERVICE[load.id] : null;
    const kit = load && kitOf(builder.shown);
    const run = kit && runKit(kit, { peri: goalOf(load, here).low / 1000, apo: goalOf(load, here).far / 1000 }, here.id);
    const lost = wish?.only && wish.only !== here.id;
    goal.replaceChildren(
      h('button.step', { type: 'button', 'aria-label': 'Previous launch site', disabled: place === 0, onclick: step(-1) }, icons.left()),
      h('div.ship.site', { 'data-locked': owned ? undefined : '', 'data-site': here.id },
        h('strong', null, here.name),
        h('small', null, here.note),
        h('small', null, h('span', { class: f && f.mass > here.most ? 'far' : '' }, here.most < 2e6 ? `up to ${tons(here.most)} tons` : 'any weight')),
        aim && h('small', { 'data-kit': '' }, aim.range ? `${here.test.name} ${coins(nmi(aim.range * 6371))} nmi` : `${coins(nmi(aim.low / 1000))}${aim.far > 3e8 ? ' nmi, then the moon' : aim.far > aim.low ? ` × ${coins(nmi(aim.far / 1000))} nmi` : ' nmi'}`, ' · ',
          h('span', { class: needs ? 'far' : '' }, `${coins(fps(needFor(aim, spinOf(here, courseOf(load, here)))))} ft/s`)),
        run && h('small', { 'data-kit': '' }, h('span', { class: kit.give < kit.need ? 'far' : '' }, `Power ${kit.give} of ${kit.need} kW`)),
        run && h('small', { 'data-kit': '' }, run.why ? h('span.far', null, run.why.replace(/\.$/, '').split('. ')[0]!) : `${run.does.map((x) => WORK[x]).join(' + ')} · ${run.left} watch${run.left > 1 ? 'es' : ''}${run.naps ? ', dark at night' : ''}`),
        wish && h('small', null, lost ? h('span.far', null, `Only from ${siteById(wish.only!).name}`) : wish.best === here.id ? `Best site, +${BONUS} watches` : wish.does),
        h('span.pips', null, ...SITES.map((x, i) => h('i', { 'data-now': i === place ? '' : undefined, 'data-done': save.sites.includes(x.id) ? '' : undefined })))),
      h('button.step', { type: 'button', 'aria-label': 'Next launch site', disabled: place === SITES.length - 1, onclick: step(1) }, icons.right()),
      memo((o) => (o.kind === 'space' ? (o.sat === 'moon-1' ? 'hit the moon' : o.sat === 'cap-2' ? 'orbit a man and bring him home' : `orbit a ${partById(o.sat)!.name}`) : null)));
    if (!owned) {
      start.disabled = save.coins < here.price;
      start.replaceChildren(...(start.disabled ? [`Site costs ${money(here.price)}`] : [`Buy site ${money(here.price)}`]));
      return;
    }
    const lack = unfit(desk.design);
    start.disabled = !!lack;
    const extra = builder.preview ? partById(builder.preview)!.name : builder.trial && METALS[builder.trial].name;
    start.textContent = lack ?? (extra ? `Roll out without ${extra}` : 'Roll out');
  };
  const settle = () => {
    if (!buySite(save, site().id)) return;
    save.site = site().id;
    hooks.heard('coins');
    hooks.changed();
    draw();
  };
  const drawTender = () => {
    const c = hooks.bench === 'missiles' && !hooks.duty() ? parseContract(save.contract) : null;
    tender.hidden = !c;
    if (!c) return;
    const done = checked(c, builder.shown);
    const all = done.every(Boolean);
    const shut = folded || stagesOf(builder.shown).length > 2;
    tender.toggleAttribute('data-shut', shut);
    tender.replaceChildren(
      h('button.head', { type: 'button', title: shut ? 'Unfold' : 'Fold', 'aria-expanded': String(!shut), onclick: () => { folded = !folded; drawTender(); } },
        h('small', null, 'Bureau of Ordnance'), h('strong', null, `Project ${c.word}`), h('em', null, `+${money(c.coins)}`, h('span', null, `+${c.science}`, icons.flask()))),
      h('ul', null, ...c.specs.map((s, i) => h('li', { 'data-ok': done[i] ? '' : undefined }, h('i', { 'aria-label': done[i] ? 'met' : 'not met' }), specText(s)))),
      h('p', null, all ? 'Now prove it with a hit' : 'Build it, then hit something',
        h('button.another', { type: 'button', 'aria-label': 'Ask for another contract', title: 'Ask for another contract', onclick: () => {
          newContract(save);
          hooks.heard('click');
          hooks.changed();
          drawTender();
        } }, icons.redo())),
      ...(all ? [h('b.stamp', null, 'Meets spec')] : []));
  };
  const drawGoal = () => {
    drawTender();
    if (space) return drawOrbit();
    drawPlane();
    const duty = hooks.duty();
    const lack = grounded(desk.design);
    if (proto) {
      const { price, tech, loot } = hooks.order();
      centralButton.replaceChildren(loot ? 'Capture' : tech ? 'Research' : price ? 'Order' : 'Build');
      centralButton.title = loot ? 'Show the flagship that carries the missing part' : tech ? 'Research what is missing' : 'Buy what is missing and move the design to the Missiles bench';
      centralButton.disabled = !!lack || (!tech && !loot && save.coins < price);
    } else {
      centralButton.hidden = !duty;
      centralButton.replaceChildren('Strike missions');
    }
    plan.replaceChildren();
    if (duty) {
      const s = statsOf(builder.shown);
      const reach = reachOf(s.range);
      const hits = hitsFor(duty.ship.hp, punch(s, duty.ship));
      goal.replaceChildren(h('span'), h('div.ship.need', null,
        h('strong', null, duty.title),
        h('small', null, h('span', { class: reach < duty.range ? 'far' : '' }, `${range(reach)} of ${range(duty.range)} yd`)),
        h('small', null, h('span', { class: hits > duty.hits ? 'far' : '' }, Number.isFinite(hits) ? `${duty.ship.name}: ${hits} hit${hits === 1 ? '' : 's'}, max ${duty.hits}`  : 'No warhead')),
        duty.pad === 'sub' && !!misfit(builder.shown) && h('small', null, h('span.far', null, MISFIT[misfit(builder.shown)!])),
        duty.pad === 'hangar' && !!tooMuch(hooks.carrier(), builder.shown) && h('small', null, h('span.far', null, `Too much for the ${hooks.carrier().name}`))), h('span'));
      start.disabled = !!lack;
      start.textContent = lack ?? 'Back to CIC';
      return;
    }
    const ship = target;
    const land = isLand(ship.id);
    const list: readonly ShipDef[] = land ? LAND : SHIPS;
    const at = list.findIndex((s) => s.id === ship.id);
    const open = proto || !!ship.flag || isUnlocked(save, ship.id);
    const { range: far, ...force } = statsOf(builder.shown);
    const hits = hitsFor(ship.hp, punch(force, ship));
    const enough = hits <= ship.missiles;
    // Land und See sind zwei Reihen; beim Wechsel zum schwersten Ziel, das schon offen ist
    const last = (of: readonly ShipDef[]) => of.filter((s) => proto || isUnlocked(save, s.id)).at(-1) ?? of[0]!;
    const realm = h('span.realm', { role: 'group', 'aria-label': 'Targets' }, ...([['At sea', SHIPS, false], ['Ashore', LAND, true]] as const).map(([label, of, on]) =>
      h('button', { type: 'button', 'aria-pressed': String(on === land), onclick: on === land && !ship.flag ? () => {} : () => take(last(of))() }, label)),
      !proto && h('button.tochart', { type: 'button', title: 'Sea chart (N)', onclick: () => hooks.chart() }, 'Chart'));
    const picture = (sheets() === 'line' && hooks.portrait(ship.id)) || ships[ship.id];
    const take = (next: ShipDef) => () => {
      target = next;
      if (!proto && takeAim(save, next)) hooks.changed();
      drawGoal();
    };
    // Angriffsplan: Anflug und Salve
    const run = runFor(ship.id, save.run);
    const drop = run === 'low' ? LOW.from : dropOf(run, ship).distance;
    const { rails } = hooks.carrier();
    const torpedo = force.effect === 'torpedo';
    const salvo = torpedo ? 1 : salvoFor(save.salvo, hooks.carrier(), ship.missiles);
    const set = (change: Partial<Pick<Save, 'run' | 'salvo'>>) => () => {
      Object.assign(save, change);
      hooks.changed();
      drawGoal();
    };
    const attack = !proto && open && h('div.attack', null,
      h('span', { role: 'group', 'aria-label': 'Approach' }, ...RUN_IDS.map((r) => h('button', { type: 'button', 'aria-pressed': String(r === run), disabled: runFor(ship.id, r) !== r, title: runFor(ship.id, r) === r ? RUNS[r].note : 'Only pays against armed targets', onclick: set({ run: r }) }, profile(RUNS[r].level), h('strong', null, RUNS[r].name), h('small', null, RUNS[r].brief)))),
      h('span', { role: 'group', 'aria-label': 'Salvo' }, ...SALVOS.map((n) => h('button', { type: 'button', 'aria-pressed': String(n === salvo), 'aria-label': `Salvo of ${n}`, disabled: n > 1 && (torpedo || n > rails || n > ship.missiles), title: n === 1 ? 'One at a time' : torpedo ? 'Torpedoes drop one by one' : n > rails ? `Needs an aircraft with ${n} racks` : `${n} missiles, one behind the other. When one is gone, you fly the next`, onclick: set({ salvo: n }) }, h('strong', null, `×${n}`), h('small', { 'aria-hidden': 'true' }, ...Array.from({ length: n }, () => icons.missile()))))));
    goal.replaceChildren(
      realm,
      h('button.step', { type: 'button', 'aria-label': land ? 'Previous target' : 'Smaller ship', disabled: at === 0, onclick: take(list[at - 1] ?? ship) }, icons.left()),
      h('div.ship', { 'data-locked': open ? undefined : '' },
        h('figure', null, picture ? h('img', { src: picture, alt: '' }) : h('span.blank'), land ? null : h('figcaption', null, `${coins(Math.round(feet(ship.length)))} ft`)),
        h('strong', null, ship.name, ship.flag ? h('em', { title: 'Flagship: more armor, more escorts' }, 'flagship') : ARMOR[ship.id] ? h('em', { title: land ? 'Thick concrete: pierce it or dive at the roof' : 'Pierce the belt or dive at the deck' }, 'armored') : null),
        open
          ? h('small', null, h('span', { class: enough && !(land && force.effect === 'torpedo') ? '' : 'far' }, land && force.effect === 'torpedo' ? 'Torpedoes stop at the beach' : !Number.isFinite(hits) ? 'No explosives' : enough ? `${hits} hit${hits > 1 ? 's' : ''} to ${land ? 'destroy' : 'sink'}` : `${hits} hits, only ${ship.missiles} missiles`),
            ' · ', h('span', { class: far < drop ? 'far' : '' }, `${range(drop)} yd`))
          : h('small', null, icons.lock(), `First: ${ship.opens ? shipById(ship.opens).name : SHIPS[at - 1]!.name}`),
        h('span.pips', null, ...list.map((s) => h('i', { 'data-now': s === ship && !ship.flag ? '' : undefined, 'data-done': save.sunk[s.id] ? '' : undefined })))),
      h('button.step', { type: 'button', 'aria-label': land ? 'Next target' : 'Larger ship', disabled: at === list.length - 1, onclick: take(list[at + 1] ?? ship) }, icons.right()),
      ...(proto || !blooded(save) ? [] : [memo((o) => (o.kind === 'ship' && o.ship === ship.id ? RULES[o.rule].short(o.n) : null))]));
    if (attack) plan.append(attack);
    if (proto) {
      start.disabled = !!lack;
      start.textContent = lack ?? 'Test flight';
      return;
    }
    const over = lack ? null : tooMuch(hooks.carrier(), desk.design);
    start.disabled = !open || !!lack || !!over;
    // angesehenes Teil fliegt nicht mit, solange es nicht gekauft ist
    const extra = builder.preview ? partById(builder.preview)!.name : builder.trial && METALS[builder.trial].name;
    start.textContent = open && lack ? lack : open && over ? REASON[over] : extra ? `Launch without ${extra}` : 'Launch';
  };

  /** Anflug als kleines Bild: Höhe, Abwurf, Ziel auf dem Wasser */
  const profile = (level: number): HTMLElement => {
    const y = 34 - level * 27;
    const box = h('span.profile');
    box.innerHTML = `<svg viewBox="0 0 100 42" aria-hidden="true"><path d="M0 37H100" opacity="0.4"/><path d="M6 ${y}H${62 - level * 34}L88 36"/><path d="M80 37l2 3h12l3-5h-5v-4h-5v4z" fill="currentColor" stroke="none"/><circle cx="${62 - level * 34}" cy="${y}" r="2.6" fill="currentColor" stroke="none"/></svg>`;
    return box;
  };
  const draw = () => {
    // wer noch nie geschossen hat, übt zuerst
    testButton.textContent = blooded(save) ? 'Test flight' : 'Practice shot';
    purse.replaceChildren(money(save.coins));
    const tilt = save.steering === 'tilt';
    steerButton.replaceChildren(tilt ? icons.tilt() : icons.finger(), tilt ? 'Tilt' : 'Touch');
    volume.draw();
    steerButton.setAttribute('aria-label', `Steering: ${tilt ? 'Tilt' : 'Touch'}`);
    root.dataset.bay = sheets();
    hang();
    if (document.activeElement !== title) title.value = desk.craft;
    undoButton.disabled = !builder.canUndo;
    redoButton.disabled = !builder.canRedo;
    plansButton.setAttribute('aria-pressed', String(popup === 'plans'));
    works.hidden = !tools().stages;
    drawStats();
    drawStages();
    drawPick();
    drawTags();
    drawDock();
    drawPopup();
    root.toggleAttribute('data-holding', builder.holding);
    keys.hidden = !builder.holding;
    const { length: loose } = builder.strays;
    spares.hidden = builder.holding || !loose || hooks.workshop.apart || tunnel.on || stand.on;
    spares.replaceChildren(h('b', null, String(loose)), loose > 1 ? ' loose parts' : ' loose part', h('em', null, 'Clear'));
    // beim Umstecken bleibt das Regal stehen, sonst verliert der Finger seine Karte
    if (!builder.holding) drawCards();
    drawGoal();
    drawSteps();
  };
  window.addEventListener('keydown', (e) => {
    if (hooks.open() && sheets() === 'line') return;
    if (e.key.toLowerCase() === 'v' && hooks.open() && !builder.holding && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e)) apartButton.click();
    if (e.key.toLowerCase() === 't' && hooks.open() && !builder.holding && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e)) fly();
    if (!space && hooks.open() && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e)) {
      if (e.key.toLowerCase() === 'w' && !builder.holding && !windButton.hidden) windButton.click();
      if (e.key.toLowerCase() === 'g') tunnel.nudge();
      if (e.key.toLowerCase() === 'f' && !builder.holding && !fireButton.hidden) fireButton.click();
    }
  });
  draw();

  return {
    root,
    builder,
    tunnel,
    stand,
    draw,
    frame() {
      builder.frame();
      tunnel.frame();
      stand.frame();
      // was gerade brennt, leuchtet in der Liste
      if (stand.on || glowing) {
        const { live } = stand;
        glowing = !!live;
        for (const el of side.querySelectorAll<HTMLElement>('[data-step], [data-stage]')) el.toggleAttribute('data-live', !!live && (el.dataset.step ? Number(el.dataset.step) - 1 === live.step : Number(el.dataset.stage) === live.stage));
      }
      const { weight: w, air: a } = hooks.workshop.marks();
      // beim Umstecken rückt alles von selbst zusammen
      if (hooks.workshop.apart === tags.hidden) draw();
      if (!tags.hidden) placeTags();
      weight.style.transform = `translate(${w.x.toFixed(1)}px, ${w.y.toFixed(1)}px)`;
      air.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
    },
    refresh() {
      popup = null;
      builder.clear();
      target = aimOf(save);
      place = SITES.findIndex((x) => x.id === save.site);
      draw();
    },
    setThumbs(p, s) {
      thumbs = p;
      ships = s;
      draw();
    },
    get bay() { return bay; },
    turnTo,
    back() {
      if (sheets() !== 'line') return false;
      if (popup) toggle(popup);
      else turnTo('build');
      return true;
    },
    free() {
      if (sheets() === 'line') {
        const y = (space ? top : goal).getBoundingClientRect().bottom;
        return { x: 0, y, width: Math.max(80, side.getBoundingClientRect().left), height: Math.max(80, innerHeight - y - 24) };
      }
      const left = catalog.getBoundingClientRect().right;
      const right = side.getBoundingClientRect().left;
      const y = top.getBoundingClientRect().bottom;
      return { x: left, y, width: Math.max(80, right - left), height: Math.max(80, (tunnel.on ? tunnel.root.getBoundingClientRect().top : stand.on ? stand.root.getBoundingClientRect().top : dock.hidden ? innerHeight - 60 : dock.getBoundingClientRect().top) - y) };
    },
    note,
    reveal(id) {
      shelf = partById(id)!.shelf;
      search.value = wanted = '';
      draw();
      const card = cards.querySelector(`[data-part='${id}']`);
      card?.scrollIntoView({ block: 'center' });
      card?.classList.add('found');
    }
  };
}
