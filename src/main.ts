import './ui/style.css';
import './ui/workshop.css';
import './ui/tunnel.css';
import './ui/launch.css';
import { blooded } from './core/first-day.ts';
import { type Craft, lacking } from './core/blueprint.ts';
import { type Design, grounded, statsOf } from './core/design.ts';
import { jetByTier, jetFor, jetNeeded, tooMuch } from './core/jets.ts';
import type { Tape } from './core/recorder.ts';
import { EFFECT_NAMES, partById, type PartId } from './core/parts.ts';
import { affordable, gearOf, jetsOf, knows, techOf, techOfJet, yearOf } from './core/research.ts';
import { siteById } from './core/sites.ts';
import { withRefit } from './core/refit.ts';
import { withSats } from './core/satellites.ts';
import { remember } from './core/grudge.ts';
import { createMoonshot } from './game/moonshot.ts';
import { createPhoto } from './game/photo.ts';
import { createSnatch } from './game/snatch.ts';
import { createHomecoming } from './game/homing.ts';
import { createSnatchHud } from './ui/snatch.ts';
import { createHomingHud } from './ui/homing.ts';
import { createPhotoBar, fileName, print } from './ui/photo.ts';
import { createMoonHud } from './ui/moon.ts';
import { jetThumb } from './game/jet-thumbs.ts';
import { createRefit } from './ui/refit.ts';
import { createChart } from './ui/chart.ts';
import { createReady } from './ui/ready.ts';
import { createRecon } from './ui/recon.ts';
import { createResearch } from './ui/research.ts';
import { carriedText, eraNews, newsLines } from './ui/honors.ts';
import { nextTask } from './core/campaign.ts';
import {
  aimOf, bookShift, type Carried, carryOut, countKill, freeName, grantFree, honors, isUnlocked, keep, loadSave, newSave, orderFor, placeOrder,
  postOrders, shiftScience, storeSave, takeAim, testbed
} from './core/save.ts';
import { isOver, type Mission, payout, streakOver } from './core/mission.ts';
import { lookOf } from './core/livery.ts';
import { dayOf, meetsWatch, type Order } from './core/orders.ts';
import { DUTIES, type DutyId, levelOf } from './core/duties.ts';
import { defended } from './core/sam.ts';
import { isLand, shipById, type ShipDef, SHIPS } from './core/ships.ts';
import { type Contact, domain, fireAt, padStock, settle, title } from './core/watch.ts';
import { createBattle, type Outcome } from './game/battle.ts';
import { createReel } from './game/film.ts';
import type { Escort } from './game/guards.ts';
import { salvoFor } from './core/attack.ts';
import { bank, newPatrol, type Patrol, PATROL, patrolOpen, waveShip } from './core/patrol.ts';
import { flagOpen, type RegionId, regionOf } from './core/regions.ts';
import { allowTilt, createInput } from './game/input.ts';
import { createLauncher } from './game/launch.ts';
import { createPace } from './game/pace.ts';
import { createPost, type Film } from './game/post.ts';
import { createRenderer } from './game/renderer.ts';
import { shipLines } from './game/ship-lines.ts';
import { frames, shipPortrait, shipThumbs } from './game/ship-thumbs.ts';
import { setTally } from './models/decals.ts';
import { createBase, type PlaceId } from './models/base.ts';
import { createBaseSheet, type DoorId } from './ui/base.ts';
import { createHangar, type Hangar } from './models/hangar.ts';
import { createWorkshop } from './models/workshop.ts';
import { createSound } from './sound/sound.ts';
import { createLoudness, type VolumeHooks } from './ui/volume.ts';
import { createRate } from './ui/rate.ts';
import { createCentral } from './ui/central.ts';
import type { Desk } from './ui/builder.ts';
import { coins, h } from './ui/dom.ts';
import { dressOf, hullOf } from './core/dress.ts';
import { createLookout } from './game/lookout.ts';
import { createProjector } from './ui/film.ts';
import { createHangarSheet } from './ui/hangar.ts';
import { createHud, type Shot } from './ui/hud.ts';
import { createLaunchHud } from './ui/launch.ts';
import { type Mood, moodAt } from './world/moods.ts';
import { type Bay, type Bench, createPanel } from './ui/panel.ts';
import { SLOT_NAMES, slotOf, slotStore, unlockAll } from './core/slots.ts';
import { createBooking } from './main-booking.ts';
import { createFlights } from './main-flights.ts';
import { createKeys } from './main-keys.ts';
import type { App, Haul } from './main-types.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const loading = document.querySelector<HTMLElement>('#loading')!;
const touch = matchMedia('(pointer: coarse)').matches;
/** Sind Websitedaten gesperrt, läuft das Spiel ohne Speichern. */
const slot = slotOf(location.search);
const store = (() => {
  try {
    return slotStore(localStorage, slot);
  } catch {
    return null;
  }
})();
/** Noch nie im Baukasten gewesen: ein kurzer Hinweis */
const fresh = !(() => {
  try {
    return store?.getItem('missile-forge')?.includes('"design"');
  } catch {
    return false;
  }
})();
const save = store ? loadSave(store) : newSave();
if (slot === 'test') unlockAll(save);
const renderer = createRenderer(canvas);
const post = createPost(renderer);
const app: App = { screen: 'workshop', paused: false, snap: false };
const haul: Haul = { booked: false, news: '', gain: 0, marks: [], up: { ribbons: [], rank: null }, ahead: null };
/** Rakete wird für eine Schicht gebaut */
let planning = false;
/** Kontakt der Zentrale, auf den gerade geschossen wird */
let contact: Contact | null = null;
/** laufende Verzögerungen des Einsatzes, werden beim Verlassen gelöscht */
let timers: number[] = [];
/** was während des Fotografierens fällig wurde, kommt danach dran */
let waiting: (() => void)[] = [];
const later = (ms: number, go: () => void) => timers.push(window.setTimeout(() => (photo.active ? waiting.push(go) : go()), ms));
const cancel = () => {
  waiting = [];
  timers.forEach(clearTimeout);
  timers = [];
};
const input = createInput(canvas);
input.mode = save.steering;
const workshop = createWorkshop(renderer);
const sound = createSound(save.sound, save.volume);
const loudness = createLoudness();
const rate = createRate();
const volume: VolumeHooks = { state: () => ({ on: save.sound, volume: save.volume }), toggle: () => toggleSound(), set: (v) => setVolume(v) };
/** Strichliste auf dem Rumpf: ein Schiff je versenktes, das grösste zuletzt */
const LAST = SHIPS.at(-1)!.length;
const tally = () => setTally(SHIPS.flatMap((s) => Array<number>(Math.min(10, save.sunk[s.id] ?? 0)).fill((s.length / LAST) ** 0.55)));
tally();
const persist = () => {
  tally();
  if (store) storeSave(store, save);
};
/** Das neueste erforschte Flugzeug trägt die Rakete */
const carrier = () => jetFor(jetsOf(save), save.plane);
let preparing = 0;
/** Zwei Werkbänke teilen sich eine Halle: Raketen fürs Flugzeug und Trägerraketen */
const desks: Record<Bench, Desk> = {
  missiles: {
    get design() { return save.design; }, set design(d) { save.design = d; },
    get craft() { return save.craft; }, set craft(name) { save.craft = name; },
    stage: ['split-1', 'body-1', 'engine-1']
  },
  protos: {
    get design() { return save.proto; }, set design(d) { save.proto = d; },
    get craft() { return save.protoName; }, set craft(name) { save.protoName = name; },
    stage: ['split-1', 'body-1', 'engine-1']
  },
  rockets: {
    get design() { return save.rocket; }, set design(d) { save.rocket = d; },
    get craft() { return save.rocketName; }, set craft(name) { save.rocketName = name; },
    stage: ['ring-1', 'tank-1', 'bell-1']
  }
};
let bench: Bench = 'missiles';
const yard = (own: Bench) => createPanel({
  save: own === 'protos' ? testbed(save) : save, workshop, canvas, touch, bench: own, desk: desks[own],
  base: () => toBase(),
  portrait: (id) => shipPortrait(id),
  jet: (tier) => jetThumb(renderer, battle.envMap, tier),
  test: (design, ship) => void startTest(design, ship),
  fired: (cue) => (cue === 'thud' ? sound.tap('mount') : sound.noise(cue, cue === 'release' ? 12 : 20, 0, 6)),
  hangar: () => toHangar(),
  order: () => orderFor(save, save.proto),
  build: () => {
    const { tech, price, loot } = orderFor(save, save.proto);
    if (loot) return chart.show(loot);
    if (tech) return research.show(tech);
    if (!placeOrder(save, save.proto)) return;
    if (price) sound.tap('coins');
    swapBench('missiles');
    panel.builder.load(save.proto, save.protoName);
    panel.note(price ? `Ordered for ${coins(price)}` : `${save.protoName} is ready`);
  },
  receive: (plan) => receive(plan),
  fitted: () => resize(),
  open: () => app.screen === 'workshop' && bench === own,
  changed: () => {
    persist();
    if (own !== 'missiles') return;
    // gleich bauen, nicht erst beim Start
    clearTimeout(preparing);
    preparing = window.setTimeout(() => battle.prepare(carrier()), 60);
  },
  start: () => void (own === 'rockets' ? startLaunch() : startMission(aimOf(save))),
  central: () => toCentral(),
  research: (id) => research.show(id),
  film: () => toFilm(),
  ready: () => ready.show(),
  chart: (region) => chart.show(region),
  carrier,
  duty: () => (planning && own === 'missiles' ? central.brief() : null),
  leaveDuty: () => {
    planning = false;
    panel.draw();
    resize();
  },
  heard: (kind) => sound.tap(kind),
  volume,
  steering: async () => {
    if (save.steering === 'finger' && !(await allowTilt())) return panel.note('Tilt is not available here');
    save.steering = save.steering === 'finger' ? 'tilt' : 'finger';
    input.mode = save.steering;
    persist();
    panel.draw();
  }
});
const benches = { rockets: yard('rockets'), protos: yard('protos'), missiles: yard('missiles') };
benches.rockets.root.hidden = benches.protos.root.hidden = true;
/** die Werkbank, an der gerade gebaut wird */
const now = () => benches[bench];
const panel = {
  /** beide Werkbänke in einem Rahmen */
  root: h('div.benchwork', null, benches.missiles.root, benches.protos.root, benches.rockets.root),
  get builder() { return now().builder; },
  frame: () => now().frame(),
  refresh: () => now().refresh(),
  draw: () => now().draw(),
  free: () => now().free(),
  turnTo: (bay: Bay) => now().turnTo(bay),
  get bay() { return now().bay; },
  note: (text: string) => now().note(text),
  setThumbs(...all: Parameters<typeof benches.missiles.setThumbs>) {
    for (const b of Object.values(benches)) b.setThumbs(...all);
  },
  reveal(id: PartId) {
    swapBench(partById(id)!.space ? 'rockets' : 'missiles');
    now().reveal(id);
  }
};
panel.root.dataset.bench = bench;
/** Bauplan von aussen: kommt in die Mappe und auf die passende Werkbank. Fehlen Teile, dann in den Versuchsbau. */
function receive({ space, ...plan }: Craft & { space: boolean }): boolean {
  if (space && !knows(save, techOf('sat-1'))) {
    panel.note('A rocket: needs the space program first');
    return false;
  }
  const folder = space ? 'rockets' : 'crafts';
  const craft = { name: freeName(save[folder], plan), design: plan.design };
  if (!keep(save, craft, folder)) {
    panel.note('Folder is full');
    return false;
  }
  persist();
  const lack = lacking(craft.design, save).length;
  if (space && lack) {
    swapBench('rockets');
    panel.note(`Filed: ${craft.name}. ${lack} part${lack > 1 ? 's' : ''} missing`);
    return true;
  }
  swapBench(space ? 'rockets' : lack ? 'protos' : 'missiles');
  panel.builder.load(craft.design, craft.name);
  panel.note(lack ? `${craft.name}: parts missing, so it is a prototype` : `Opened: ${craft.name}`);
  return true;
}
function swapBench(next: Bench): void {
  if (next === bench || (next === 'rockets' && !knows(save, techOf('sat-1')))) return;
  benches[bench].tunnel.toggle(false);
  benches[bench].stand.toggle(false);
  bench = next;
  panel.root.dataset.bench = next;
  for (const [id, b] of Object.entries(benches)) b.root.hidden = id !== next;
  sound.tap('mount');
  panel.refresh();
  resize();
}
function toggleSound(): void {
  save.sound = !save.sound;
  sound.on = save.sound;
  persist();
  panel.draw();
  baseSheet.draw();
}
/** 0 schaltet stumm; die letzte Lautstärke bleibt für das Wiedereinschalten */
function setVolume(volume: number): void {
  if (volume > 0) sound.volume = save.volume = volume;
  if (save.sound !== volume > 0) return toggleSound();
  persist();
  panel.draw();
  baseSheet.draw();
}
/** Teilebilder, sobald sie gerechnet sind */
let thumbs: ReturnType<typeof workshop.thumbnails> | null = null;
const research = createResearch({
  save,
  thumb: (id) => thumbs?.[id],
  jet: (tier) => jetThumb(renderer, battle.envMap, tier),
  changed: () => {
    grantFree(save);
    persist();
    battle.prepare(carrier());
    panel.draw();
  },
  closed: () => {
    panel.draw();
    freshen();
  },
  shelf: (id) => {
    if (app.screen !== 'workshop') toWorkshop();
    panel.reveal(id);
  },
  heard: (kind) => sound.tap(kind)
});
/** Befehle, Personalakte, Erkennungsbuch */
const ready = createReady({
  save,
  picture: (id) => (pictures[id] && frames[id] ? { src: pictures[id], frame: frames[id] } : null),
  changed: persist,
  closed: () => {
    panel.draw();
    freshen();
  },
  pursue: (o) => pursue(o),
  heard: (kind) => sound.tap(kind)
});
/** dorthin, wo der Befehl zu erfüllen ist */
function pursue(o: Order): void {
  ready.hide();
  if (o.kind === 'watch') return toCentral(o.duty);
  if (o.kind === 'space') return knows(save, techOf(o.sat)) ? toBench('rockets') : (toBase(), research.show(techOf(o.sat).id));
  // noch nicht frei: erst das grösste Schiff, das es ist
  const first = takeAim(save, { id: o.ship }) ? null : SHIPS.filter((s) => isUnlocked(save, s.id)).at(-1)!;
  if (first) takeAim(save, first);
  persist();
  toBench('missiles', save.guided ? 'line' : 'build');
  panel.refresh();
  if (first) panel.note(`Sink a ${first.name.toLowerCase()} first`);
}
/** Seekarte: Gebiete, Ziele, Flaggschiffe */
const chart = createChart({
  save,
  picture: (id) => (pictures[id] ? { src: pictures[id] } : null),
  patrol: () => {
    toBench('missiles');
    chart.hide();
    void startPatrol();
  },
  take: (ship) => {
    if (!takeAim(save, ship)) return;
    persist();
    toBench('missiles', 'line');
    chart.hide();
  },
  closed: () => {
    panel.refresh();
    freshen();
  },
  heard: (kind) => sound.tap(kind)
});
/** Werft: Umbauten am eigenen Schiff */
const refit = createRefit({
  save,
  drawing: () => shipLines(renderer, save.refits),
  changed: () => {
    persist();
    panel.draw();
  },
  // Magazin, Rumpf und Mast gelten schon für die Wache auf dem Tisch
  closed: () => (app.screen === 'central' ? central.plan() : freshen()),
  heard: (kind) => sound.tap(kind)
});
/** Seitenbilder der Schiffe, für Zielwahl, Feindbilder und Trefferkarte */
let pictures: ReturnType<typeof shipThumbs> = {};
const hud = createHud({
  camera: () => battle.toggleCamera(), photo: () => togglePhoto(), quit: () => finish(),
  picture: (id) => (pictures[id] && frames[id] ? { src: pictures[id], frame: frames[id] } : null)
});
const central = createCentral({
  save, renderer, canvas,
  open: () => app.screen === 'central',
  pictures: () => pictures,
  fire: (c) => void shootAt(c),
  build: () => {
    planning = true;
    toWorkshop();
  },
  home: () => toBase(),
  film: () => toFilm(),
  heard: (kind) => sound.tap(kind),
  look: (target, sight, dt) => (lookout.show(target, sight, dt) ? { gain: sight ? lookout.gain(sight.mood) : 1 } : null),
  aboard: (cue) => sound.aboard(cue),
  volume,
  gear: () => withRefit(withSats(gearOf(save), save.sats), save.refits),
  carrier: () => ({ name: carrier().name, heavy: !!tooMuch(carrier(), save.design) }),
  changed: persist,
  booked: (level, result) => {
    let points = shiftScience(save, level, result.grade);
    bookShift(save, level, result.grade, result.coins);
    for (const c of central.watch?.contacts ?? []) if (c.fate === 'sunk' && c.side === 'hostile' && c.act !== 'decoy') countKill(save, c.ship);
    if (central.watch) save.grudges = remember(save.grudges, central.watch.contacts, DUTIES[level]!.id, result.grade);
    const carried = carryOut(save, (o) => meetsWatch(o, DUTIES[level]!.id, result.grade));
    for (const c of carried) {
      save.coins += c.coins;
      points += c.science;
    }
    const news = newsLines(eraNews(carried), honors(save));
    persist();
    if (result.coins || carried.length) later(500, () => sound.tap('coins'));
    return { film: save.film, science: points, orders: carried.map((c) => ({ label: carriedText(c), coins: c.coins })), news, next: onward(carried) };
  }
});
/** Bordkamera und Vorführung des besten Treffers */
const reel = createReel();
const projector = createProjector({ closed: () => (last = performance.now()), heard: (kind) => sound.tap(kind) });
const filmed = (): (() => void) | null => {
  const film = reel.take();
  return film && (() => projector.show(film));
};
/** Halle erst bauen, wenn man hingeht */
let hall: Hangar | null = null;
const hangarSheet = createHangarSheet({
  save,
  carrier,
  show: (tier) => {
    const def = jetByTier(tier);
    // nur hinhängen, was das Flugzeug auch tragen kann
    hall?.show(tier, lookOf(save, tier), grounded(save.design) || tooMuch(def, save.design) ? null : save.design);
  },
  dress: (look) => hall?.dress(look),
  changed: () => {
    persist();
    battle.prepare(carrier());
  },
  lab: (tier) => {
    leaveHangar();
    research.show(techOfJet(tier).id);
  },
  leave: () => leaveHangar(),
  heard: (kind) => sound.tap(kind)
});
const battle = createBattle(renderer, input, (tier) => lookOf(save, tier));
/** die Basis von oben: von hier geht es in alle Gebäude */
const base = createBase();
const baseSheet = createBaseSheet({
  base,
  slot: SLOT_NAMES[slot],
  campaign: save,
  pursue: (o) => pursue(o),
  funds: () => ({ coins: save.coins, science: save.science, ready: affordable(save) > 0 }),
  volume,
  badge: (id) => badgeOf(id),
  first: () => (blooded(save) ? null : 'bench'),
  locked: (door) => ((door === 'rockets' || door === 'pad') && !knows(save, techOf('sat-1')) ? 'Needs the Space Program' : null),
  enter: (door) => enterDoor(door),
  heard: (kind) => sound.tap(kind)
});
/** was an einem Gebäude gerade wartet */
function badgeOf(id: PlaceId): string | null {
  if (id === 'hangar') return blooded(save) ? null : 'Start here';
  if (id === 'lab') return affordable(save) > 0 ? 'Project ready' : null;
  if (id === 'pad') return save.film ? 'Film capsule' : null;
  return null;
}
function enterDoor(door: DoorId): void {
  if (door === 'bureau') return void (location.href = './bureau.html' + location.search);
  if (door === 'bench') return toBench('missiles');
  if (door === 'line') return toBench('missiles', 'line');
  if (door === 'protos') return toBench('protos');
  if (door === 'rockets' || door === 'pad') return knows(save, techOf('sat-1')) ? toBench('rockets', door === 'pad' ? 'line' : 'build') : research.show('r0');
  if (door === 'jet') return toHangar();
  if (door === 'cic') return toCentral();
  if (door === 'yard') return refit.show();
  if (door === 'orders') return ready.show();
  if (door === 'chart') return chart.show();
  research.show();
}
/** ein Blatt über der Basis ist zu: Geld, Schilder, Schiff und Flugzeug können anders sein */
function freshen(): void {
  if (app.screen !== 'base') return;
  dressBase();
  baseSheet.draw();
}
const dressBase = () => base.dress({ tier: carrier().tier, look: lookOf(save, carrier().tier), refits: save.refits, space: knows(save, techOf('sat-1')), era: save.era });
const lookout = createLookout(renderer, battle.stage, () => battle.phase === 'idle');
const recon = createRecon(battle, { heard: (kind) => sound.tap(kind), chosen: () => { if (battle.phase === 'fly') hud.begin(battle.mission!, hint()); } });
const launcher = createLauncher(renderer, battle);
const launchHud = createLaunchHud(launcher, { quit: () => launcher.stop(), photo: () => togglePhoto() });
const moonshot = createMoonshot();
const moonHud = createMoonHud(moonshot.readout, { skip: () => moonshot.skip() });
const snatch = createSnatch(battle);
const snatchHud = createSnatchHud(snatch.readout, { skip: () => snatch.skip() });
const homing = createHomecoming(battle);
const homingHud = createHomingHud(homing.readout, { skip: () => homing.skip(), ignite: () => homing.ignite(), auto: () => homing.toggleAuto() });
ui.append(baseSheet.root, panel.root, hangarSheet.root, recon.root, hud.root, launchHud.root, moonHud.root, snatchHud.root, homingHud.root, central.root, research.root, refit.root, ready.root, chart.root, projector.root);
const photo = createPhoto();
const photoBar = createPhotoBar(photo, { shoot: () => (app.snap = true), back: () => togglePhoto() });
ui.append(photoBar.root, loudness.root, rate.root);
let shots = 0;
/** Schärfe des Bildes vor dem Fotografieren */
let sharp = 0;
const staged = () => (app.screen === 'launch' ? launcher : app.screen === 'air' ? snatch : app.screen === 'home' ? homing : battle);
/** Welt anhalten und die Kamera frei bewegen; nochmals = weiterfliegen */
function togglePhoto(): void {
  if (photo.active) {
    photo.end();
    photoBar.clear();
    ui.removeAttribute('data-photo');
    input.letGo();
    ratio = sharp;
    resize();
    const due = waiting;
    waiting = [];
    return due.forEach((go) => go());
  }
  const flying = app.screen === 'air' ? snatch.active : app.screen === 'home' ? homing.active : app.screen === 'launch' ? launcher.readout.phase !== 'idle' : app.screen === 'battle' && battle.phase !== 'idle' && battle.phase !== 'recon' && !projector.open;
  if (!flying || app.paused) return;
  app.snap = false;
  // ein stehendes Bild darf ganz scharf sein
  sharp = ratio;
  ratio = START_RATIO;
  resize();
  photo.begin(staged(), staged().camera);
  ui.setAttribute('data-photo', '');
  photoBar.begin();
  (document.activeElement as HTMLElement | null)?.blur();
}
/** Abzug mit Rand und Beschriftung in den Downloads ablegen */
function savePhoto(): void {
  const name = app.screen === 'air' ? 'Film capsule' : app.screen === 'launch' || app.screen === 'home' ? save.rocketName : [{ name: save.craft, design: save.design }, ...save.crafts].find((c) => JSON.stringify(c.design) === JSON.stringify(flying))?.name || 'Missile';
  const other = app.screen === 'launch' || app.screen === 'air' || app.screen === 'home' ? '' : battle.mission?.ship.name ?? '';
  const paper = print(canvas, [[name, other].filter(Boolean).join('  /  ').toUpperCase(), `${app.screen === 'launch' ? siteById(save.site).name.toUpperCase() : 'USS MARLOWE'}   ${yearOf(save)}`]);
  const file = fileName(name, ++shots);
  photoBar.flash(file);
  paper.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    h('a', { href: url, download: file }).click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}
panel.refresh();
battle.onNoise = (kind, distance, pan, power) => sound.noise(kind, distance, pan, power);
document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('button')) sound.tap('click');
}, true);
/** Der Hinweis auf die Flak kommt einmal pro Besuch */
let warned = false;
let toldLow = false;
const hint = (): string => {
  // Kreuzer und Träger haben Abfangraketen
  if (battle.mission && defended(battle.mission.ship.id) && !battle.tape && !toldLow) {
    warned = toldLow = true;
    return 'Interceptors! Come in low';
  }
  if (battle.readout.armed && !warned) {
    warned = true;
    return 'Flak! Jink!';
  }
  const refused = save.steering === 'tilt' && input.mode !== 'tilt';
  if (Object.keys(save.sunk).length && !refused) return '';
  return !touch ? 'WASD to steer' : input.mode === 'tilt' ? 'Tilt to steer' : 'Drag to steer';
};
/** Mission des Aufstiegs erfüllt: von der Ergebniskarte gleich zur nächsten */
function onward(carried: readonly Carried[]): { label: string; go: () => void } | null {
  const next = nextTask(save);
  if (!next || !carried.some((c) => c.task)) return null;
  return { label: 'Next mission', go: () => { toBase(); pursue(next.order); } };
}
/** Zeitpunkt der Ergebniskarte (0 = noch keine) */
let cardAt = 0;
/** Testflug: kostet nichts, bringt nichts, ändert nichts am Spielstand */
let trial: { design: Design; ship: ShipDef; /** erster Schuss überhaupt: mit Anleitung */ coach: boolean } | null = null;
/** erster Einsatz überhaupt: auch er mit Anleitung */
let maiden = false;
/** Übungsschiessen: ein Handgriff nach dem andern, statt einer Erklärung */
function teach(): void {
  const { target, aim, carried, distance } = battle.readout;
  // im tiefen Anflug gilt der eigene Hinweis: erst ausweichen
  if (carried && battle.readout.run) return;
  const off = target.behind ? 1 : Math.hypot(target.x - aim.x, target.y - aim.y) / innerHeight;
  hud.coach(carried ? (touch ? 'Tap to drop it' : 'Space drops it') : !input.used ? (touch ? 'Drag to steer' : 'W A S D to steer') : off > 0.045 ? 'Circle onto the ship' : distance > 60 ? 'Good. Hold it there' : '');
}
/** Streifen des vorigen Testflugs, zum Vergleichen */
let lastTape: Tape | null = null;
/** Alles bereit machen für den Flug */
function enterBattle(): void {
  cancel();
  trial = null;
  maiden = false;
  sound.hush();
  app.screen = 'battle';
  app.paused = false;
  haul.booked = false;
  cardAt = 0;
  haul.news = '';
  haul.gain = 0;
  haul.marks = [];
  haul.up = { ribbons: [], rank: null };
  panel.root.hidden = true;
  leaveBase();
  recon.clear();
  central.hide();
  // eine Endlosfahrt ist ein einziger Film
  if (!patrol?.wave) reel.begin();
}
/** Übungsziele: jedes bei anderem Wetter */
const FLAG_MOOD: Record<RegionId, Mood> = { home: 'dawn', ocean: 'storm', ice: 'night', reef: 'dusk', ash: 'dusk' };
const moodOf = ({ id, flag }: ShipDef): Mood => (flag ? FLAG_MOOD[flag] : isLand(id) ? ({ station: 'dawn', bunker: 'day', base: 'dusk' } as const)[id] : (['dusk', 'dawn', 'day', 'storm', 'night'] as const)[SHIPS.findIndex((s) => s.id === id) % 5]!);
async function startMission(def: ShipDef): Promise<void> {
  if (!(def.flag ? flagOpen(def.flag, save.sunk) : isUnlocked(save, def.id)) || grounded(save.design) || tooMuch(carrier(), save.design)) return;
  // iOS vergisst die Erlaubnis beim Schliessen, darum bei jedem Start fragen
  input.mode = save.steering === 'tilt' && (await allowTilt()) ? 'tilt' : 'finger';
  enterBattle();
  contact = null;
  lookout.clear();
  flying = save.design;
  if (!save.guided) {
    maiden = save.guided = true;
    persist();
  }
  battle.begin(def, save.design, carrier(), undefined, moodOf(def), false, { run: save.run, salvo: save.salvo, region: regionOf(def).id });
  recon.begin();
  if (battle.phase !== 'recon') return hud.begin(battle.mission!, maiden ? '' : hint());
  hud.begin(battle.mission!, '');
  // noch fliegt keine Rakete: Anzeigen weg
  delete hud.root.dataset.flying;
}
/** Endlosfahrt; null = gewöhnlicher Einsatz */
let patrol: Patrol | null = null;
/** diese Welle ist schon abgerechnet */
let banked: Mission | null = null;
async function startPatrol(): Promise<void> {
  if (!patrolOpen(save.sunk)) return;
  if (grounded(save.design)) return panel.note(grounded(save.design)!);
  if (tooMuch(carrier(), save.design)) return panel.note('This missile does not fit the aircraft');
  input.mode = save.steering === 'tilt' && (await allowTilt()) ? 'tilt' : 'finger';
  flying = save.design;
  haul.gain = 0;
  patrol = newPatrol();
  nextWave();
}
function nextWave(): void {
  if (!patrol) return;
  const def = waveShip(patrol, save.sunk);
  const [points, wave] = [haul.gain, patrol.wave];
  enterBattle();
  haul.gain = points;
  contact = null;
  lookout.clear();
  battle.begin(def, flying, carrier(), undefined, (['day', 'dusk', 'storm', 'night', 'dawn'] as const)[wave % 5]!, false, { run: save.run, salvo: save.salvo, region: regionOf(def).id });
  hud.begin(battle.mission!, wave ? `Resupplied: ${def.missiles} missiles` : `${def.missiles} missiles. Make them count`);
  // zwischen zwei Wellen weggegangen: die nächste wartet
  if (document.hidden) hold();
}
/** Welle verbuchen, genau einmal; Coins sind sofort sicher */
function bankWave(): void {
  const { mission } = battle;
  if (!patrol || !mission || banked === mission) return;
  banked = mission;
  save.coins += bank(patrol, mission);
  if (mission.hp <= 0) {
    countKill(save, mission.ship.id);
    save.science += PATROL.science;
    haul.gain += PATROL.science;
  }
  persist();
}
function endPatrol(): void {
  bankWave();
  const run = patrol!;
  if (!run.earned && !run.sunk.length) return toWorkshop();
  cancel();
  app.paused = false;
  battle.endFlight();
  battle.makeRoom();
  cardAt = performance.now();
  const best = save.patrol ?? 0;
  save.patrol = Math.max(best, run.sunk.length);
  persist();
  if (run.earned) later(100, () => sound.tap('coins'));
  hud.patrol(run, best, haul.gain, () => void startPatrol(), toWorkshop, filmed());
}
async function startTest(design: Design, ship: ShipDef): Promise<void> {
  if (grounded(design)) return;
  input.mode = save.steering === 'tilt' && (await allowTilt()) ? 'tilt' : 'finger';
  if (battle.tape?.samples.length) lastTape = battle.tape;
  enterBattle();
  contact = null;
  trial = { design, ship, coach: !blooded(save) };
  lookout.clear();
  // auf dem Testgelände findet sich immer ein Flugzeug, das sie tragen kann
  const jet = tooMuch(carrier(), design) ? jetNeeded(design) : carrier();
  battle.begin(ship, design, jet, undefined, 'day', true);
  hud.begin(battle.mission!, trial.coach ? '' : hint(), 'range');
}
let shotFrom = { x: 0, z: 0 };
/** Schuss aus der Zentrale: gleicher Flug, aber vom Deck des eigenen Schiffs, aus dem Hangar oder von der Küste. Verbucht wird erst am Schichtende. */
async function shootAt(target: Contact): Promise<void> {
  const { watch } = central;
  // Flugzeuge bekämpft nur die Abwehrrakete, von Hand fliegt man auf Schiffe
  if (!watch || contact || domain(target) !== 'sea') return;
  const def = shipById(hullOf(target));
  contact = target;
  input.mode = save.steering === 'tilt' && (await allowTilt()) ? 'tilt' : 'finger';
  enterBattle();
  const { pad } = watch;
  const from = fireAt(watch, target);
  // Küste und U-Boot liegen woanders als das Schiff; das Flugzeug sagt, wo es gerade ist
  shotFrom = pad === 'coast' || pad === 'sub' ? from : { x: 0, z: 0 };
  const { heading, hp } = target;
  const [x, z] = [target.x - shotFrom.x, target.z - shotFrom.z];
  lookout.clear();
  battle.begin(def, save.design, carrier(), { x, z, heading, hp, speed: target.halt > 0 ? 0 : target.speed, armed: target.side === 'hostile' && target.act !== 'decoy' && !target.muted, dress: dressOf(target), hurt: target.hurt, course: watch.course, refits: save.refits, pad, ...(pad === 'hangar' && { jet: from }) }, moodAt(watch.duty.start, watch.duty.rough));
  hud.begin(battle.mission!, blooded(save) ? '' : hint(), { name: title(target), left: padStock(watch, pad) });
}
const { startLaunch, toMoon, bringHome, toFilm } = createFlights({
  app, save, canvas, post, battle, launcher, launchHud, moonshot, moonHud, homing, homingHud, snatch, snatchHud, central, panel,
  lookout, recon, sound, cancel, leaveBase, resize, persist, toWorkshop, toCentral, onward
});
function backToRadar(): void {
  if (!contact) return;
  const { watch } = central;
  const at = battle.where();
  if (watch && contact && battle.mission && at) settle(watch, contact, battle.mission.hp, { x: at.x + shotFrom.x, z: at.z + shotFrom.z }, battle.mission.damage, battle.mission.shots.at(-1)?.fail?.why);
  contact = null;
  cancel();
  sound.hush();
  lookout.clear();
  battle.leave();
  hud.clear();
  app.paused = false;
  app.screen = 'central';
  central.resume();
}
function toCentral(duty?: DutyId): void {
  cancel();
  postOrders(save, dayOf(new Date()));
  app.screen = 'central';
  leaveBase();
  planning = false;
  panel.root.hidden = true;
  central.plan(duty && levelOf(duty));
}
/** in den Hangar kommt man von der Basis oder von der Werkbank; dorthin geht es auch zurück */
let hangarFrom: 'base' | 'workshop' = 'base';
const leaveHangar = (): void => (hangarFrom === 'base' ? toBase() : toWorkshop());
function toHangar(): void {
  if (app.screen !== 'workshop' && app.screen !== 'base') return;
  hangarFrom = app.screen;
  leaveBase();
  hall ??= createHangar(renderer);
  app.screen = 'hangar';
  panel.root.hidden = true;
  hangarSheet.begin();
  resize();
}
/** alles weglegen, was nach einem Einsatz noch läuft */
function clearStage(): void {
  cancel();
  hall?.leave();
  hangarSheet.clear();
  sound.hush();
  lookout.clear();
  battle.leave();
  launcher.leave();
  launchHud.clear();
  moonshot.leave();
  moonHud.clear();
  snatch.leave();
  snatchHud.clear();
  homing.leave();
  homingHud.clear();
  hud.clear();
  central.hide();
}
function toBase(): void {
  clearStage();
  app.screen = 'base';
  planning = false;
  trial = null;
  patrol = null;
  panel.root.hidden = true;
  postOrders(save, dayOf(new Date()));
  battle.stage.light('clear');
  battle.stage.env.setFine(2.6);
  dressBase();
  battle.scene.add(base.group);
  // beim ersten Mal gleich alles übersetzen, damit das Bild nicht ruckt
  if (!seenBase) renderer.compile(battle.scene, base.camera);
  seenBase = true;
  baseSheet.show();
  resize();
}
let seenBase = false;
function leaveBase(): void {
  baseSheet.hide();
  base.group.removeFromParent();
  battle.stage.env.setFine(1);
}
/** an eine Werkbank: Kampfraketen im Hangar, Versuchsbau auf dem Testgelände, Trägerraketen am Startplatz */
let told = false;
function toBench(next: Bench, bay: Bay = 'build'): void {
  if (app.screen !== 'workshop') toWorkshop();
  if (bench !== next) swapBench(next);
  benches[next].turnTo(bay);
  if (bay !== 'build') return;
  if (fresh && !told && (next !== 'missiles' || save.guided)) panel.note(`Drag parts onto the ${next === 'rockets' ? 'rocket' : 'missile'}`);
  told = true;
}
function toWorkshop(): void {
  cancel();
  hall?.leave();
  hangarSheet.clear();
  sound.hush();
  lookout.clear();
  battle.leave();
  launcher.leave();
  launchHud.clear();
  moonshot.leave();
  moonHud.clear();
  snatch.leave();
  snatchHud.clear();
  homing.leave();
  homingHud.clear();
  hud.clear();
  central.hide();
  leaveBase();
  app.screen = 'workshop';
  panel.root.hidden = false;
  postOrders(save, dayOf(new Date()));
  // nach einem Testflug steht die Werkbank da wie vorher
  const tested = !!trial;
  trial = null;
  patrol = null;
  // ein schneller zweiter Tipp soll nicht den Knopf darunter treffen
  panel.root.inert = true;
  setTimeout(() => (panel.root.inert = false), 350);
  if (tested) panel.draw();
  else panel.refresh();
  resize();
}
const { book, tallyShot } = createBooking({
  save, haul, battle, persist, onward, practice: () => !!(trial || patrol)
});
/** Ergebnis zeigen; ist es schon da, zurück in die Werkstatt */
function finish(): void {
  const { mission } = battle;
  if (!mission) return;
  recon.clear();
  if (contact) {
    if (battle.phase !== 'fly') return backToRadar();
    // auch aus der Pause heraus: die Explosion soll man noch sehen
    app.paused = false;
    input.reset();
    return battle.abort();
  }
  if (cardAt) {
    if (performance.now() - cardAt > 400) toWorkshop();
    return;
  }
  if (patrol) return endPatrol();
  if (trial) {
    const { design, ship } = trial;
    const { tape } = battle;
    if (battle.phase === 'fly' || !tape) return toWorkshop();
    cancel();
    battle.endFlight();
    battle.makeRoom();
    cardAt = performance.now();
    sound.tap('type');
    return hud.report(mission, tape, lastTape, () => void startTest(design, ship), toWorkshop, filmed());
  }
  cancel();
  app.paused = false;
  book(mission);
  if ((battle.phase === 'fly' || battle.phase === 'recon') && !payout(mission).total) return toWorkshop();
  battle.endFlight();
  battle.makeRoom();
  cardAt = performance.now();
  if (mission.hp <= 0) sound.tap('win');
  if (payout(mission).total) later(mission.hp <= 0 ? 700 : 100, () => sound.tap('coins'));
  hud.result(mission, { science: haul.gain, firsts: haul.marks, news: newsLines(haul.news, haul.up) }, haul.ahead ?? { label: 'Fly again', go: () => void startMission(mission.ship) }, toWorkshop, filmed());
}
/** Regal am Flugzeug: was der Jet tragen kann und bezahlt ist, die Rakete dieses Einsatzes zuerst */
const RACK = 5;
let flying: Design = [];
const rack = (): Shot[] => {
  const text = JSON.stringify(flying);
  const list = [{ name: save.craft || 'Missile', design: save.design }, ...save.crafts].filter((c, i, all) =>
    !grounded(c.design) && !tooMuch(carrier(), c.design) && !lacking(c.design, save).length && all.findIndex((o) => JSON.stringify(o.design) === JSON.stringify(c.design)) === i);
  // die eben geflogene fehlt nie, auch wenn mehr gespeichert sind, als Platz haben
  const now = list.findIndex((c) => JSON.stringify(c.design) === text);
  if (now >= RACK) list.splice(1, 0, ...list.splice(now, 1));
  return list.slice(0, RACK).map(({ name, design }) => {
    const { effect, damage } = statsOf(design);
    return { name, design, now: JSON.stringify(design) === text, note: effect === 'torpedo' ? `Torpedo ${damage}` : effect && effect !== 'pierce' ? EFFECT_NAMES[effect] : `${effect ? 'Piercing' : 'Blast'} ${damage}` };
  });
};
/** Treffer für die Bordkamera: versenkt zählt mehr als jeder Schaden */
const onFilm = (outcome: Outcome, damage: number, guard?: Escort): void => {
  if (contact || !['hit', 'sunk', 'guard'].includes(outcome)) return;
  const sunk = outcome === 'sunk' || !!guard?.sunk;
  reel.hit(damage * (guard ? 0.5 : 1) + (sunk ? (guard ? 500 : 1000) : 0), guard?.def.name ?? battle.mission!.ship.name, sunk);
};
battle.onNext = (outcome, damage, zone, guard) => {
  onFilm(outcome, damage, guard);
  hud.next(outcome, damage, battle.mission!, zone, guard);
  tallyShot(outcome, guard);
};
battle.onImpact = (outcome, damage, zone, guard) => {
  const mission = battle.mission!;
  onFilm(outcome, damage, guard);
  // sinkt das Schiff am Wassereinbruch, kommt die Meldung ein zweites Mal
  timers.forEach(clearTimeout);
  timers = [];
  hud.impact(outcome, damage, mission, zone, guard, trial || contact || patrol ? 0 : streakOver(mission.shots, save.streak).now);
  if (trial) return void later(outcome === 'sunk' ? 3800 : 2200, finish);
  tallyShot(outcome, guard);
  if (contact) {
    later(900, () => hud.offerBack(backToRadar, mission));
    return void later(outcome === 'sunk' ? 6500 : 4500, backToRadar);
  }
  if (patrol && isOver(mission)) {
    // sinkt es, kommt die nächste Welle von selbst
    if (mission.hp <= 0) bankWave();
    later(mission.hp <= 0 ? 3400 : 2400, mission.hp <= 0 ? nextWave : endPatrol);
  } else if (isOver(mission)) {
    book(mission);
    later(outcome === 'sunk' ? 3800 : 2200, finish);
  } else {
    const torpedo = statsOf(flying).effect === 'torpedo';
    const offer = (): void => hud.offerNext(mission, rack(), (shot, salvo) => {
      if (shot) flying = shot.design;
      battle.shoot(shot?.design, salvo);
      hud.begin(mission, '');
    }, battle.sites.length > 1 ? () => recon.table((i) => (battle.mark(i), offer())) : undefined, { now: battle.salvo, most: torpedo ? 1 : salvoFor(4, carrier(), mission.left) });
    // Attrappe: gleich nochmals die Bilder
    if (battle.sites[battle.marked]?.gone) later(1900, () => recon.table((i) => (battle.mark(i), offer())));
    else later(1100, offer);
  }
};
createKeys({
  app, save, canvas, battle, launcher, launchHud, moonshot, homing, snatch, snatchHud, central, recon, research, projector,
  refit, ready, chart, hangarSheet, baseSheet, photo, photoBar, loudness, rate, hud, setVolume, toggleSound, togglePhoto, toHangar,
  toWorkshop, finish, room: () => ({ bench, planning, contact, hall }), build: now
});
/** hält den Flug an, bis man «Resume» drückt */
function hold(): void {
  app.paused = true;
  hud.pause(() => {
    input.reset();
    app.paused = false;
    // gleich hier: iOS will das Wecken direkt aus dem Tippen
    sound.held = false;
  });
}
// Weg vom Bild: Flug anhalten
document.addEventListener('visibilitychange', () => {
  if (app.screen === 'launch' || app.screen === 'moon' || app.screen === 'air' || app.screen === 'home') {
    // läuft einfach weiter, sobald man zurück ist
    app.paused = document.hidden;
    return;
  }
  if (!document.hidden || app.screen !== 'battle' || (battle.phase !== 'fly' && battle.phase !== 'recon') || app.paused || photo.active) return;
  hold();
});
// Grafikspeicher weg (Handy war lange im Hintergrund): anhalten, danach sauber neu laden
canvas.addEventListener('webglcontextlost', () => (app.paused = true));
canvas.addEventListener('webglcontextrestored', () => {
  const { mission } = battle;
  if (mission?.hits && !contact) book(mission);
  location.reload();
});
const START_RATIO = Math.min(devicePixelRatio, 2);
const pace = createPace(START_RATIO);
let ratio = START_RATIO;
let lean = 0;
let paced = '';
function resize(): void {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  post.resize();
  battle.resize(w, h);
  launcher.resize(w, h);
  moonshot.resize(w, h);
  photo.resize(w, h);
  snatch.resize(w, h);
  homing.resize(w, h);
  hud.resize();
  if (app.screen === 'central') central.resize();
  chart.resize();
  if (app.screen === 'hangar') hall!.resize(w, h, hangarSheet.free());
  base.resize(w, h);
  if (app.screen === 'workshop') {
    const free = panel.free();
    workshop.resize(w, h, free);
    panel.root.style.setProperty('--deck', `${free.y + free.height}px`);
  }
}
window.addEventListener('resize', resize);
/** Auflösung und Aufwand, die der Schirm gerade verträgt */
const follow = (to: { ratio: number; lean: number } = pace) => {
  if (lean !== to.lean) {
    lean = to.lean;
    post.setLean(lean);
    battle.stage.env.setLean(lean);
  }
  if (ratio === to.ratio) return;
  ratio = to.ratio;
  resize();
};
/** Messungen und Bilder im Prüfbau halten die Stufe selbst fest */
const steady = import.meta.env.DEV && location.search.includes('steady');
const adapt = (dt: number) => {
  if (!steady && pace.frame(dt)) follow();
};
let last = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  rate.frame((now - last) / 1000, canvas.width, canvas.height, lean);
  last = now;
  draw(now, dt);
}
const quiet = { place: 'workshop', jet: Infinity, tier: 0, thrust: 0, speed: 0, nose: 0, tense: false } as const;
const inside = { ...quiet, place: 'central' } as const;
const SHOP: Film = { exposure: 1, color: 0.95, bloom: 0.16, edge: 0.3, grain: 0.1 };
let beat = 0;
const ABOVE: Film = { exposure: 1, color: 0.92, bloom: 0.12, edge: 0.3, grain: 0.12 };
function draw(now: number, dt: number): void {
  // wer den Schirm wechselt, legt die Kamera weg
  if (photo.active && app.screen !== 'battle' && app.screen !== 'launch' && app.screen !== 'air' && app.screen !== 'home') togglePhoto();
  // der neue Schirm bekommt die Auflösung, die er schon einmal flüssig geschafft hat
  if (app.screen !== paced && !photo.active) {
    pace.enter((paced = app.screen));
    if (!steady) follow();
  }
  const still = app.paused || photo.active;
  if (sound.held !== still) sound.held = still;
  sound.update(app.screen === 'battle' ? battle.ear() : app.screen === 'launch' ? launcher.ear() : app.screen === 'air' && snatch.active ? snatch.ear() : app.screen === 'home' && homing.active ? homing.ear() : app.screen === 'central' ? { ...inside, phones: central.phones, storm: central.watch?.duty.storm ? 1 : central.watch?.duty.rough ? 0.45 : 0 } : app.screen === 'workshop' && workshop.air ? { ...quiet, speed: workshop.air.wind } : app.screen === 'workshop' && workshop.stand ? { ...quiet, thrust: workshop.stand.thrust } : quiet);
  // wer hinausgeht, stellt den Prüfstand ab
  if (app.screen !== 'workshop' && benches[bench].stand.on) benches[bench].stand.toggle(false);
  if (app.screen !== 'base' && base.group.parent) base.group.removeFromParent();
  if (app.screen === 'base') {
    const { env } = battle.stage;
    adapt(dt);
    base.update(now / 1000, dt);
    baseSheet.frame(innerWidth, innerHeight);
    env.focusShadow(base.center, base.reach);
    const { x, z, heading, length, beam } = base.tug;
    env.setWake(x, z, heading, length, beam, 0.8);
    env.update(now / 1000, dt, base.camera);
    // die Schatten der ganzen Anlage bewegen sich kaum: nur jedes vierte Bild neu
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = beat++ % 4 === 0;
    post.render(battle.scene, base.camera, { ...ABOVE, exposure: env.weather.exposure }, now / 1000);
    renderer.shadowMap.autoUpdate = true;
    return;
  }
  if (app.screen === 'central') {
    if (!app.paused) adapt(dt);
    central.update(dt);
    return post.render(central.scene, central.camera, central.film, now / 1000);
  }
  if (app.screen === 'moon') {
    if (!moonshot.active) return;
    if (!app.paused) moonshot.update(dt);
    if (!moonshot.active) return;
    moonHud.frame();
    post.render(moonshot.scene, moonshot.camera, moonshot.film(), now / 1000);
    return moonshot.shoot(canvas);
  }
  if (photo.active) {
    const on = staged();
    photo.update(dt);
    on.still(photo.camera);
    post.render(on.scene, photo.camera, photo.film(on.film(photo.camera)), now / 1000);
    if (app.snap) savePhoto();
    app.snap = false;
    return;
  }
  if (app.screen === 'home') {
    if (!homing.active) return;
    if (!app.paused) adapt(dt), homing.update(dt);
    if (!homing.active) return;
    homingHud.frame();
    return post.render(homing.scene, homing.camera, homing.film(), now / 1000);
  }
  if (app.screen === 'air') {
    if (!snatch.active) return;
    if (!app.paused) adapt(dt), snatch.update(dt);
    snatchHud.frame();
    return post.render(snatch.scene, snatch.camera, snatch.film(), now / 1000);
  }
  if (app.screen === 'launch') {
    if (!app.paused) {
      adapt(dt);
      launcher.update(dt);
      launchHud.frame();
    }
    return post.render(launcher.scene, launcher.camera, launcher.film(), now / 1000);
  }
  if (app.screen === 'hangar') {
    adapt(dt);
    hall!.update(dt);
    return post.render(hall!.scene, hall!.camera, SHOP, now / 1000);
  }
  if (app.screen === 'workshop') {
    adapt(dt);
    workshop.update(now / 1000, dt);
    panel.frame();
    post.render(workshop.scene, workshop.camera, SHOP, now / 1000);
    return;
  }
  // während der Vorführung steht die Welt dahinter still
  if (projector.open) return;
  if (!app.paused) {
    adapt(dt);
    battle.update(dt * battle.tempo);
    recon.frame();
    hud.frame(battle.readout, input, battle.phase === 'fly');
    if ((trial?.coach || maiden) && battle.phase === 'fly') teach();
  }
  if (recon.due) {
    // das Foto selbst ist scharf, nicht das Fernsehbild der Drohne
    post.render(battle.scene, battle.camera, { ...battle.film(), tv: 0, edge: 0.15, grain: 0.14 }, now / 1000);
    recon.capture(canvas);
  }
  const view = battle.film();
  post.render(battle.scene, battle.camera, view, now / 1000);
  // reisst das Fernsehbild der Spitze ab, bleibt im Film das letzte klare Bild stehen
  if (!app.paused && !contact && (view.torn ?? 0) < 0.5) reel.shoot(canvas, now / 1000);
}
resize();
postOrders(save, dayOf(new Date()));
pictures = shipThumbs(renderer, () => battle.envMap);
panel.setThumbs((thumbs = workshop.thumbnails(192)), pictures);
battle.prepare(carrier());
await battle.warmUp();
resize();
last = performance.now();
renderer.setAnimationLoop(frame);
// Prüfbau: beginnt an der Werkbank, damit jede Prüfung gleich bauen kann; ?base zeigt auch dort die Basis
if (import.meta.env.VITE_BENCH && !location.search.includes('base')) toBench('missiles');
else toBase();
loading.classList.add('gone');
setTimeout(() => loading.remove(), 700);
if (import.meta.env.DEV) {
  const { attach } = await import('../dev/pilot.ts');
  const game = { follow, adapt, base, baseSheet, toBase, toBench, enterDoor, get screen() { return app.screen; }, get bench() { return bench; }, photo, snatch, homing, homingHud, bringHome, toFilm, moonshot, toMoon, reel, projector, get hall() { return hall; }, toHangar, save, research, refit, ready, chart, launcher, launchHud, battle, central, shootAt, toCentral, workshop, panel, hud, input, renderer, sound, startMission, startPatrol, startLaunch, startTest, swapBench, toWorkshop, finish, draw, post };
  Object.assign(window, { game: Object.assign(game, attach(game)) });
}
