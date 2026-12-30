/** Werkstatt am Computer: links das Regal, rechts Werte und Stufen, unten Werkzeuge, dazwischen die Rakete. */
import type { Stand, Workshop } from '../contracts.ts';
import { cleanName, type Craft, design as planOf, lacking, NAME_MAX, ROCKETS, STOCK, wareName } from '../core/blueprint.ts';
import { wildCraft, wildName } from '../core/contracts.ts';
import { balanceOf, type Design, grounded, type Issue, itemAt, legsOf, lengthOf, partsIn, report, stagesOf, STARTER, statsOf, verdict } from '../core/design.ts';
import { TITLES } from '../core/faults.ts';
import { benchTools, type BenchTools, blooded, GUIDE, guideStep } from '../core/first-day.ts';
import { type JetDef, JETS } from '../core/jets.ts';
import type { PadId } from '../core/pads.ts';
import { type FinId, finOf, isFin, partById, type PartId, type SectionId, sectionOf, SHELF_NAMES, SPACE_NAMES, type Trim } from '../core/parts.ts';
import type { RegionId } from '../core/regions.ts';
import { inTime, jetsOf, techOf } from '../core/research.ts';
import { figuresOf, rocketMissing, rocketReport, SCALE } from '../core/rocket.ts';
import { aimOf, type Bill, keep, type Save } from '../core/save.ts';
import { readShared, shareText } from '../core/share.ts';
import type { ShipDef, TargetId } from '../core/ships.ts';
import { SITES } from '../core/sites.ts';
import { feet, fps, knots, pounds, range } from '../core/units.ts';
import { type Builder, createBuilder, type Desk } from './builder.ts';
import { coins, h, icons, money, typing } from './dom.ts';
import { createFiring } from './firing.ts';
import { createFacts, createGauges } from './panel-facts.ts';
import { createGoal } from './panel-goal.ts';
import { createPick } from './panel-pick.ts';
import { createShelf } from './panel-shelf.ts';
import { createStages } from './panel-stages.ts';
import { createStandHud, type StandHud } from './stand.ts';
import { createTunnelHud, type TunnelHud } from './tunnel.ts';
import { createVolume, type VolumeHooks } from './volume.ts';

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
export interface Hooks {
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
export type Piece = { readonly id: PartId } & Trim;
/** was gerade angesehen wird, und die Bilder dazu */
export interface Seen {
  /** angesehener Startplatz; gestartet wird nur von einem eigenen */
  place: number;
  target: ShipDef;
  thumbs: Partial<Record<PartId, string>>;
  ships: Partial<Record<TargetId, string>>;
}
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
  const seen: Seen = { place: SITES.findIndex((x) => x.id === save.site), target: aimOf(save), thumbs: {}, ships: {} };
  const site = () => SITES[seen.place]!;
  const { tons, gist, sheetOf } = createFacts(site);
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


  // ───────────── Rechts ─────────────
  const stats = h('div.stats');
  const balance = h('button.balance', { type: 'button', onclick: () => toggle('report') });
  const fly = () => {
    if (space) return;
    const lack = unfit(builder.shown);
    if (lack) return note(`${lack}: drag a part over first`);
    hooks.test(builder.shown, seen.target);
  };
  const testButton = h('button.test', { type: 'button', 'data-practice': '', title: 'Fly it at an old hulk. Costs nothing (T)', onclick: fly }, 'Test flight');
  const fireButton = h('button.test', { type: 'button', 'data-hotfire': '', title: 'Clamp it down and run the firing order. Costs nothing (F)', onclick: () => { hooks.heard('click'); stand.toggle(); } }, 'Static fire');
  const stages = h('ol.stages');
  const orderTabs = h('div.order-tabs', { role: 'tablist', hidden: true });
  const firing = createFiring({
    design: () => builder.shown, chosen: () => builder.spot, thumb: (id) => seen.thumbs[id], change: (to) => builder.arrange(to), pick: (spot) => builder.pick(spot)
  });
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
  const { catalog, leaflet, stow, picture, drawCards, reveal } = createShelf({ hooks, save, builder, space, proto, names, kits, seen, tools, gist, sheetOf, note, draw: () => draw() });
  const root = h('div.workshop', null, tags, weight, air, top, catalog, side, dock, pick, sheet, leaflet, tunnel.root, stand.root, keys, spares, steps, toast);
  const { gauges } = createGauges({ space, desk, builder, site });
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

  const hover = (stage: number | null) => { peek = stage; drawStats(); };

  const { drawStages } = createStages({ hooks, builder, space, stages, orderTabs, firing, site, seen, hover, stow, draw: () => draw() });
  const { drawPick } = createPick({ hooks, builder, pick, space, save, sheetOf, stow, draw: () => draw() });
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

  const { settle, drawGoal } = createGoal({ hooks, save, desk, builder, space, proto, sheets, seen, site, unfit, tons, tender, goal, plan, plane, fleet, start, centralButton, draw: () => draw() });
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
      seen.target = aimOf(save);
      seen.place = SITES.findIndex((x) => x.id === save.site);
      draw();
    },
    setThumbs(p, s) {
      seen.thumbs = p;
      seen.ships = s;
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
    reveal
  };
}
