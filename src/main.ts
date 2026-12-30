import './ui/style.css';
import './ui/workshop.css';
import './ui/tunnel.css';
import './ui/launch.css';
import { blooded } from './core/first-day.ts';
import { type Craft, lacking } from './core/blueprint.ts';
import { crownAt, grounded, lengthOf, statsOf, type Design } from './core/design.ts';
import { jetByTier, jetFor, jetNeeded, tooMuch } from './core/jets.ts';
import type { Tape } from './core/recorder.ts';
import { EFFECT_NAMES, partById, type PartId } from './core/parts.ts';
import { affordable, gearOf, jetsOf, knows, newFirsts, sortieScience, techOf, techOfJet, yearOf, type First } from './core/research.ts';
import { rocketMissing, SCALE } from './core/rocket.ts';
import { siteById } from './core/sites.ts';
import { withRefit } from './core/refit.ts';
import { kitOf, ownSat, runKit } from './core/cargo.ts';
import { deploy, deployOwn, isSat, launchScience, markCatch, newSpaceFirsts, withSats, type Launch as Flown } from './core/satellites.ts';
import { aimAfter } from './core/moon.ts';
import { remember } from './core/grudge.ts';
import type { Orbit } from './core/ascent.ts';
import { createMoonshot, type MoonResult } from './game/moonshot.ts';
import { createPhoto } from './game/photo.ts';
import { createSnatch } from './game/snatch.ts';
import { createHomecoming } from './game/homing.ts';
import { aerials, choose, quiz } from './game/aerials.ts';
import { prizeOf, holds } from './core/midair.ts';
import { createSnatchHud } from './ui/snatch.ts';
import { createHomingHud } from './ui/homing.ts';
import { homingOf, landingScience, salvage, type Touch } from './core/landing.ts';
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
import { aimOf, bookShift, capture, type Carried, carryOut, deliver, countKill, freeName, grantFree, honors, postOrders, type Honors, isUnlocked, keep, loadSave, newSave, orderFor, placeOrder, shiftScience, storeSave, takeAim, testbed } from './core/save.ts';
import { award, bonuses, isOver, payout, streakOver, type Mission } from './core/mission.ts';
import { lookOf } from './core/livery.ts';
import { dayOf, meets, meetsSpace, meetsWatch, type Order } from './core/orders.ts';
import { DUTIES, levelOf, type DutyId } from './core/duties.ts';
import { defended } from './core/sam.ts';
import { isLand, LAND, SHIPS, shipById, type ShipDef } from './core/ships.ts';
import { domain, fireAt, padStock, settle, title, type Contact } from './core/watch.ts';
import { createBattle, type Outcome } from './game/battle.ts';
import { createReel } from './game/film.ts';
import type { Escort } from './game/guards.ts';
import { salvoFor } from './core/attack.ts';
import { bank, newPatrol, PATROL, patrolOpen, waveShip, type Patrol } from './core/patrol.ts';
import { flagOpen, regionOf, type RegionId } from './core/regions.ts';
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
import { createCentral } from './ui/central.ts';
import type { Desk } from './ui/builder.ts';
import { coins, h, typing } from './ui/dom.ts';
import { dressOf, hullOf } from './core/dress.ts';
import { createLookout } from './game/lookout.ts';
import { createProjector } from './ui/film.ts';
import { createHangarSheet } from './ui/hangar.ts';
import { createHud, type Shot } from './ui/hud.ts';
import { createLaunchHud } from './ui/launch.ts';
import { moodAt, type Mood } from './world/moods.ts';
import { createPanel, type Bay, type Bench } from './ui/panel.ts';
import { SLOT_NAMES, slotOf, slotStore, unlockAll } from './core/slots.ts';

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

let screen: 'base' | 'workshop' | 'battle' | 'central' | 'launch' | 'hangar' | 'moon' | 'air' | 'home' = 'workshop';
/** Rakete wird für eine Schicht gebaut */
let planning = false;
/** Kontakt der Zentrale, auf den gerade geschossen wird */
let contact: Contact | null = null;
let paused = false;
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
  open: () => screen === 'workshop' && bench === own,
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
let newest = jetsOf(save).at(-1);
const research = createResearch({
  save,
  thumb: (id) => thumbs?.[id],
  jet: (tier) => jetThumb(renderer, battle.envMap, tier),
  changed: () => {
    // ein neues Flugzeug fliegt gleich mit
    const best = jetsOf(save).at(-1);
    if (best !== newest) delete save.plane;
    newest = best;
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
    if (screen !== 'workshop') toWorkshop();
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
  closed: () => (screen === 'central' ? central.plan() : freshen()),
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
  open: () => screen === 'central',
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
  if (screen !== 'base') return;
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
const photoBar = createPhotoBar(photo, { shoot: () => (snap = true), back: () => togglePhoto() });
ui.append(photoBar.root, loudness.root);
let snap = false;
let shots = 0;
/** Schärfe des Bildes vor dem Fotografieren */
let sharp = 0;
const staged = () => (screen === 'launch' ? launcher : screen === 'air' ? snatch : screen === 'home' ? homing : battle);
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
  const flying = screen === 'air' ? snatch.active : screen === 'home' ? homing.active : screen === 'launch' ? launcher.readout.phase !== 'idle' : screen === 'battle' && battle.phase !== 'idle' && battle.phase !== 'recon' && !projector.open;
  if (!flying || paused) return;
  snap = false;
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
  const name = screen === 'air' ? 'Film capsule' : screen === 'launch' || screen === 'home' ? save.rocketName : [{ name: save.craft, design: save.design }, ...save.crafts].find((c) => JSON.stringify(c.design) === JSON.stringify(flying))?.name || 'Missile';
  const other = screen === 'launch' || screen === 'air' || screen === 'home' ? '' : battle.mission?.ship.name ?? '';
  const paper = print(canvas, [[name, other].filter(Boolean).join('  /  ').toUpperCase(), `${screen === 'launch' ? siteById(save.site).name.toUpperCase() : 'USS MARLOWE'}   ${yearOf(save)}`]);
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
let ahead: ReturnType<typeof onward> = null;

/** Einsatz schon verbucht? Zeitpunkt der Ergebniskarte (0 = noch keine) */
let booked = false;
let cardAt = 0;
/** Neu frei nach dem ersten Versenken, für die Ergebniskarte */
let news = '';
/** Forschungspunkte dieses Einsatzes und die neuen Bestmarken */
let gain = 0;
let marks: First[] = [];
/** Beförderung und Bänder */
let up: Honors = { ribbons: [], rank: null };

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
  screen = 'battle';
  paused = false;
  booked = false;
  cardAt = 0;
  news = '';
  gain = 0;
  marks = [];
  up = { ribbons: [], rank: null };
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
  gain = 0;
  patrol = newPatrol();
  nextWave();
}
function nextWave(): void {
  if (!patrol) return;
  const def = waveShip(patrol, save.sunk);
  const [points, wave] = [gain, patrol.wave];
  enterBattle();
  gain = points;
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
    gain += PATROL.science;
  }
  persist();
}
function endPatrol(): void {
  bankWave();
  const run = patrol!;
  if (!run.earned && !run.sunk.length) return toWorkshop();
  cancel();
  paused = false;
  battle.endFlight();
  battle.makeRoom();
  cardAt = performance.now();
  const best = save.patrol ?? 0;
  save.patrol = Math.max(best, run.sunk.length);
  persist();
  if (run.earned) later(100, () => sound.tap('coins'));
  hud.patrol(run, best, gain, () => void startPatrol(), toWorkshop, filmed());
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
// ───────────── Raketenstart ─────────────
/** jeder Start zu einer anderen Tageszeit, nie im Dunkeln */
let mornings = 0;
const morning = (n: number) => (['dawn', 'day', 'dusk'] as const)[Math.max(0, n) % 3]!;
function startLaunch(): void {
  const site = siteById(save.site);
  if (rocketMissing(save.rocket, site)) return;
  cancel();
  sound.hush();
  lookout.clear();
  recon.clear();
  battle.leave();
  homing.leave();
  launcher.leave();
  if (!launcher.begin(save.rocket, morning(mornings++), site)) return;
  screen = 'launch';
  leaveBase();
  paused = false;
  panel.root.hidden = true;
  central.hide();
  launchHud.begin(save.rocketName);
  resize();
}
launcher.onCall = (text, big) => {
  launchHud.call(text, big);
  sound.tap('radio');
};
launcher.onNoise = (kind, distance, power) => sound.noise(kind, distance, 0, power);
/** Mondsonde ausgesetzt und die Bahn stimmt: drei Tage später gehen die Kameras an */
const aimOfMoon = (flown: Flown, orbit: Orbit) => (flown.id === 'moon-1' && !flown.end ? aimAfter(orbit.apo, launcher.readout.goal.far, launcher.readout.canAuto, Math.random) : null);
function toMoon(flown: Flown, orbit: Orbit, at: ReturnType<typeof aimOfMoon>): boolean {
  if (!at) return false;
  homing.leave();
  launcher.leave();
  launchHud.clear();
  sound.hush();
  screen = 'moon';
  moonshot.begin(at);
  moonHud.begin(save.rocketName);
  moonshot.onEnd = (moon) => {
    moonshot.leave();
    moonHud.clear();
    landed({ ...flown, moon: Math.round(moon.miss * 10) / 10 }, orbit, moon);
  };
  resize();
  return true;
}
moonshot.onPhoto = (photo) => {
  moonHud.photo(photo);
  sound.tap('type');
};
launcher.onEnd = (flown, orbit) => {
  // noch gar nicht abgehoben: einfach zurück
  if (flown.top <= 0 && !flown.end) return toWorkshop();
  const far = aimOfMoon(flown, orbit);
  const on = (x: Flown) => { if (!toMoon(x, orbit, far)) landed(x, orbit); };
  if (!bringHome(flown, on)) on(flown);
};
homing.onCall = (text, big) => {
  homingHud.call(text, big);
  sound.tap('radio');
};
homing.onNoise = (kind, distance, power) => sound.noise(kind, distance, 0, power);
/** erste Stufe mit Beinen abgeworfen: Sie kommt auf den Platz zurück, bevor abgerechnet wird */
function bringHome(flown: Flown, on: (x: Flown) => void): boolean {
  const back = homingOf(save.rocket);
  const { canAuto, auto } = launcher.readout;
  if (!back || !launcher.dropped) return false;
  launcher.leave();
  launchHud.clear();
  sound.hush();
  screen = 'home';
  homing.begin({ ...back, tall: lengthOf(save.rocket) * SCALE, site: siteById(flown.site), mood: morning(mornings - 1), canAuto, auto });
  homingHud.begin(save.rocketName);
  homing.onEnd = (out: Touch) => {
    // sie bleibt hinter der Abrechnung stehen
    homingHud.clear();
    sound.hush();
    on({ ...flown, back: out });
  };
  resize();
  return true;
}
function landed(raw: Flown, orbit: Orbit, moon?: MoonResult): void {
  // selbst gebaut: Erst hier zeigt sich, ob er dort oben etwas taugt; ein stummer zählt nicht als Satellit
  const kit = raw.orbit && raw.id === 'sat-8' ? kitOf(save.rocket) : null;
  const run = kit && runKit(kit, { apo: orbit.apo / 1000, peri: orbit.peri / 1000 }, raw.site);
  const flown: Flown = run?.why ? { ...raw, orbit: null, why: run.why } : raw;
  const firsts = newSpaceFirsts(save.firsts, flown);
  const prize = flown.back ? salvage(flown.back, homingOf(save.rocket)?.price ?? 0) : 0;
  save.coins += prize;
  const science = launchScience(flown) + (flown.back ? landingScience(flown.back) : 0) + firsts.reduce((n, f) => n + f.science, 0);
  save.science += science;
  const own = run && !run.why ? ownSat(run, orbit, save.rocketName) : null;
  if (own) deployOwn(save.sats, own);
  const sat = own ?? (flown.orbit && isSat(flown.id) && flown.id !== 'sat-8' ? deploy(save.sats, flown.id, orbit, flown.site, save.rocket[crownAt(save.rocket)]?.cells) : null);
  const load = sat?.id ?? (moon ? 'moon-1' : flown.crew?.way === 'home' && flown.crew.from === 'orbit' ? 'cap-2' : null);
  const carried = load ? carryOut(save, (o) => meetsSpace(o, load)) : [];
  for (const c of carried) save.coins += c.coins;
  const news = newsLines(eraNews(carried), honors(save));
  persist();
  sound.tap(sat || moon || flown.crew?.way === 'home' ? 'win' : 'type');
  launchHud.result({ prize, moon, flown, orbit, sat, run, firsts, science: science + carried.reduce((n, c) => n + c.science, 0), orders: carried.map((c) => ({ label: carriedText(c), coins: c.coins })), news, next: onward(carried), again: () => startLaunch(), workshop: toWorkshop, central: () => { closeLaunch(); toCentral(); } });
};

// ───────────── Filmkapsel fangen ─────────────
let sorties = 0;
/** Punkte je richtig benanntem Schiff auf den Luftbildern */
const NAMED = 6;
function toFilm(): void {
  if (!save.film) return;
  closeLaunch();
  lookout.clear();
  recon.clear();
  battle.leave();
  central.hide();
  panel.root.hidden = true;
  screen = 'air';
  paused = false;
  snatchHud.begin();
  snatch.begin((['dawn', 'dusk', 'day'] as const)[sorties++ % 3]!);
  resize();
}
snatch.onCall = (text, big) => {
  snatchHud.call(text, big);
  sound.tap('radio');
};
snatch.onNoise = (kind, distance, power) => sound.noise(kind, distance, 0, power);
snatch.onEnd = (out) => {
  save.film = false;
  const { coins, science } = prizeOf(out);
  const firsts = holds(out) ? markCatch(save.firsts) : [];
  const all = science + firsts.reduce((n, f) => n + f.science, 0);
  save.coins += coins;
  save.science += all;
  const news = newsLines('', honors(save));
  persist();
  sound.tap(holds(out) ? 'win' : 'type');
  const ids = choose(Math.random);
  const prints = quiz(ids, aerials(post, canvas, battle, ids, Math.random), Math.random);
  let sum = all;
  const named = () => {
    save.science += NAMED;
    persist();
    sound.tap('stamp');
    return (sum += NAMED);
  };
  snatchHud.result({ out, prints, coins, science: all, firsts, news, named, workshop: toWorkshop, central: () => { snatch.leave(); snatchHud.clear(); sound.hush(); toCentral(); } });
};
function closeLaunch(): void {
  homing.leave();
  launcher.leave();
  launchHud.clear();
  cancel();
  sound.hush();
}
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
  paused = false;
  screen = 'central';
  central.resume();
}
function toCentral(duty?: DutyId): void {
  cancel();
  postOrders(save, dayOf(new Date()));
  screen = 'central';
  leaveBase();
  planning = false;
  panel.root.hidden = true;
  central.plan(duty && levelOf(duty));
}

/** in den Hangar kommt man von der Basis oder von der Werkbank; dorthin geht es auch zurück */
let hangarFrom: 'base' | 'workshop' = 'base';
const leaveHangar = (): void => (hangarFrom === 'base' ? toBase() : toWorkshop());
function toHangar(): void {
  if (screen !== 'workshop' && screen !== 'base') return;
  hangarFrom = screen;
  leaveBase();
  hall ??= createHangar(renderer);
  screen = 'hangar';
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
  screen = 'base';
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
  if (screen !== 'workshop') toWorkshop();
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
  screen = 'workshop';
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

/** Coins und Fortschritt genau einmal gutschreiben, sobald der Einsatz entschieden ist */
function book(mission: Mission): void {
  if (booked || trial || patrol) return;
  booked = true;
  const { id, flag } = mission.ship;
  for (const e of bonuses(mission, save.streak)) award(mission, e.label, e.coins);
  const row = streakOver(mission.shots, save.streak);
  save.streak = row.now;
  save.best = Math.max(save.best, row.best);
  const carried = carryOut(save, (o) => meets(o, mission));
  ahead = onward(carried);
  for (const c of carried) {
    award(mission, carriedText(c), c.coins, true);
    gain += c.science;
  }
  const built = deliver(save, mission);
  if (built) {
    award(mission, `Contract: Project ${built.word}`, built.coins, true);
    gain += built.science;
  }
  save.coins += payout(mission).total;
  const points = sortieScience(id, (flag ? save.flags[flag] : save.sunk[id]) ?? 0, 1 - mission.hp / mission.ship.hp, mission.issued - mission.left);
  save.science += points;
  gain += points;
  if (mission.hp <= 0 && flag) {
    if (!save.flags[flag]) news = `Area clear: ${regionOf(mission.ship).name}`;
    save.flags[flag] = (save.flags[flag] ?? 0) + 1;
    for (const part of capture(save)) news = [news, `Captured: ${part.name}`].filter(Boolean).join('. ');
    countKill(save, id);
  } else if (mission.hp <= 0) {
    const place = SHIPS.findIndex((s) => s.id === id);
    const next = place < 0 ? undefined : SHIPS[place + 1];
    const fresh = [next, LAND.find((s) => s.opens === id)].flatMap((s) => (s && !isUnlocked(save, s.id) ? [s.name] : []));
    if (fresh.length) news = `New target${fresh.length > 1 ? 's' : ''}: ${fresh.join(', ')}`;
    save.sunk[id] = (save.sunk[id] ?? 0) + 1;
    countKill(save, id);
    if (next && !save.sunk[next.id]) save.target = next.id;
    // letztes Schiff im Gebiet: das Flaggschiff läuft aus
    const area = regionOf(mission.ship);
    if (save.sunk[id] === 1 && !isLand(id) && flagOpen(area.id, save.sunk)) news = [news, `Flagship on the chart: ${area.boss.name}`].filter(Boolean).join('. ');
  }
  news = [eraNews(carried), news].filter(Boolean).join('. ');
  up = honors(save, mission);
  persist();
}

/** Ergebnis zeigen; ist es schon da, zurück in die Werkstatt */
function finish(): void {
  const { mission } = battle;
  if (!mission) return;
  recon.clear();
  if (contact) {
    if (battle.phase !== 'fly') return backToRadar();
    // auch aus der Pause heraus: die Explosion soll man noch sehen
    paused = false;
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
  paused = false;
  book(mission);
  if ((battle.phase === 'fly' || battle.phase === 'recon') && !payout(mission).total) return toWorkshop();
  battle.endFlight();
  battle.makeRoom();
  cardAt = performance.now();
  if (mission.hp <= 0) sound.tap('win');
  if (payout(mission).total) later(mission.hp <= 0 ? 700 : 100, () => sound.tap('coins'));
  hud.result(mission, { science: gain, firsts: marks, news: newsLines(news, up) }, ahead ?? { label: 'Fly again', go: () => void startMission(mission.ship) }, toWorkshop, filmed());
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

/** Bestmarken und Begleitschiffe zählen auch mitten in der Salve */
function tallyShot(outcome: Outcome, guard?: Escort): void {
  if (guard?.sunk) countKill(save, guard.def.id);
  const fresh = outcome === 'abort' ? [] : newFirsts(save.firsts, battle.telemetry);
  for (const f of fresh) {
    save.science += f.science;
    gain += f.science;
  }
  marks.push(...fresh);
  if (fresh.length) persist();
}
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

/** Buchstaben nach der Beschriftung: Auf Schweizer Tastaturen liegen Y und Z anders als der Code sagt */
const codeOf = (e: KeyboardEvent): string => (/^[a-z]$/i.test(e.key) ? `Key${e.key.toUpperCase()}` : e.code);
window.addEventListener('keydown', (e) => {
  // wer einen Namen tippt, bedient nicht das Spiel
  if (typing(e)) return;
  if (['+', '=', '-'].includes(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
    setVolume(Math.min(1, Math.max(0, Math.round(((save.sound ? save.volume : 0) + (e.key === '-' ? -0.1 : 0.1)) * 20) / 20)));
    loudness.show(save.sound, save.volume);
    return e.preventDefault();
  }
  if (research.open) {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && research.key(e)) e.preventDefault();
    return;
  }
  if (projector.open) {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && projector.key(codeOf(e))) e.preventDefault();
    return;
  }
  if (refit.open) {
    if (refit.key(codeOf(e))) e.preventDefault();
    return;
  }
  if (ready.open) {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && ready.key(codeOf(e))) e.preventDefault();
    return;
  }
  if (chart.open) {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && chart.key(codeOf(e))) e.preventDefault();
    return;
  }
  if (screen === 'hangar') {
    if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && hangarSheet.key(codeOf(e))) e.preventDefault();
    return;
  }
  if (screen === 'workshop' && e.key === 'Escape' && !e.repeat && now().back()) return;
  if (screen === 'workshop' && !planning && bench === 'missiles' && e.key.toLowerCase() === 'h' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return toHangar();
  if (screen === 'workshop' && e.key.toLowerCase() === 'n' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return chart.show();
  if (screen === 'workshop' && e.key.toLowerCase() === 'o' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return ready.show();
  if (screen === 'workshop' && e.key.toLowerCase() === 'r' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return research.show();
  if (screen === 'base' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && baseSheet.key(e.code)) return e.preventDefault();
  if (photo.active) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyF')) togglePhoto();
    else if (!e.repeat && (e.code === 'Enter' || (e.code === 'Space' && !(document.activeElement instanceof HTMLButtonElement)))) snap = true;
    else if (/^Digit[1-3]$/.test(e.code)) photoBar.root.querySelectorAll<HTMLButtonElement>('.tints button')[+e.code.slice(5) - 1]!.click();
    else if (!photo.key(e.code, true)) return;
    return e.preventDefault();
  }
  if (e.code === 'KeyF' && (screen === 'battle' || screen === 'launch' || screen === 'air' || screen === 'home') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !recon.open) return togglePhoto();
  if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) toggleSound();
  if (screen === 'central' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && central.key(codeOf(e))) return e.preventDefault();
  if (screen === 'home' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const button = launchHud.root.hidden ? null : launchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
    if (button) {
      if (e.repeat) return;
      if (e.code === 'Enter' || e.code === 'Space') button.click();
      else if (e.code === 'Escape') toWorkshop();
      else return;
    } else if (e.code === 'Escape' && !e.repeat) homing.skip();
    else if (e.repeat || !homing.key(e.code, true)) return;
    e.preventDefault();
    return;
  }
  if (screen === 'air' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const button = snatchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
    if (button && (e.code === 'Enter' || e.code === 'Space')) { if (!e.repeat) button.click(); }
    else if (e.code === 'Escape' && !e.repeat) button ? toWorkshop() : snatch.skip();
    else if (!snatch.key(e.code, true)) return;
    return e.preventDefault();
  }
  if (screen === 'moon' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const button = launchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
    if (!moonshot.active && button && (e.code === 'Enter' || e.code === 'Space')) button.click();
    else if (e.code === 'Escape' && moonshot.active) moonshot.skip();
    else if (!moonshot.key(e.code, true)) return;
    return e.preventDefault();
  }
  if (screen === 'launch' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const button = launchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
    if (button && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (!e.repeat) button.click();
      return;
    }
    if (!e.repeat && launcher.key(e.code, true)) e.preventDefault();
    else if (e.repeat && ['Space', 'Enter'].includes(e.code)) e.preventDefault();
    return;
  }
  if (screen !== 'battle' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!(document.activeElement instanceof HTMLButtonElement && ['Space', 'Enter'].includes(e.code)) && recon.key(e.code)) return e.preventDefault();
  if (recon.open && e.code !== 'Escape') return;
  if (e.code === 'KeyC') battle.toggleCamera();
  if (/^Digit[1-9]$/.test(e.code)) hud.root.querySelectorAll<HTMLButtonElement>('.rack button')[+e.code.slice(5) - 1]?.click();
  // aus der Zentrale nicht: dort würde Esc die Rakete sprengen
  if (e.code === 'Escape' && !contact) return finish();
  if ((e.code === 'Space' || e.code === 'Enter') && !(document.activeElement instanceof HTMLButtonElement)) {
    const button = hud.root.querySelector<HTMLButtonElement>('[data-primary]');
    if (button) button.click();
    else if (!paused) battle.dropNow();
  }
});
window.addEventListener('keyup', (e) => {
  if (photo.active) return void photo.key(e.code, false);
  if (screen === 'moon') moonshot.key(e.code, false);
  if (screen === 'air') snatch.key(e.code, false);
  if (screen === 'home') homing.key(e.code, false);
  if (screen !== 'launch') return;
  launcher.key(e.code, false);
  // sonst drückt die Leertaste zusätzlich den Knopf, der gerade den Fokus hat
  if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('blur', () => { launcher.release(); moonshot.release(); snatch.release(); homing.release(); photo.release(); });
// Beim Start dreht Ziehen die Kamera, im Hangar das Flugzeug; das Mausrad holt heran
let grab: { id: number; x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { if (screen === 'launch' || screen === 'hangar' || photo.active) grab = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
window.addEventListener('pointermove', (e) => {
  if (!grab || e.pointerId !== grab.id) return;
  (photo.active ? photo : screen === 'hangar' ? hall! : launcher).drag(e.clientX - grab.x, e.clientY - grab.y);
  grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, () => (grab = null));
canvas.addEventListener('wheel', (e) => {
  if (screen !== 'launch' && screen !== 'hangar' && !photo.active) return;
  e.preventDefault();
  const by = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.003);
  if (photo.active) photo.zoom(by);
  else if (screen === 'hangar') hall!.zoom(by, e.clientX);
  else launcher.zoom(by);
}, { passive: false });
// Basis: Gebäude unter dem Zeiger leuchtet auf, ein Klick führt hinein
canvas.addEventListener('pointermove', (e) => { if (screen === 'base' && e.pointerType !== 'touch') baseSheet.hover(e.clientX, e.clientY); });
canvas.addEventListener('pointerleave', () => { if (screen === 'base') baseSheet.leave(); });
canvas.addEventListener('click', (e) => { if (screen === 'base') baseSheet.click(e.clientX, e.clientY); });
// Kurz tippen wirft die Rakete sofort ab; Ziehen nicht, damit man schon vorher den Finger auflegen kann.
let tap: { id: number; x: number; y: number; t: number } | null = null;
canvas.addEventListener('pointerdown', (e) => (tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }));
canvas.addEventListener('pointerup', (e) => {
  if (screen !== 'battle' || paused || photo.active || contact || e.pointerId !== tap?.id) return;
  if (e.timeStamp - tap.t < 260 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) battle.phase === 'recon' ? recon.shutter() : battle.dropNow();
});

/** hält den Flug an, bis man «Resume» drückt */
function hold(): void {
  paused = true;
  hud.pause(() => {
    input.reset();
    paused = false;
    // gleich hier: iOS will das Wecken direkt aus dem Tippen
    sound.held = false;
  });
}
// Weg vom Bild: Flug anhalten
document.addEventListener('visibilitychange', () => {
  if (screen === 'launch' || screen === 'moon' || screen === 'air' || screen === 'home') {
    // läuft einfach weiter, sobald man zurück ist
    paused = document.hidden;
    return;
  }
  if (!document.hidden || screen !== 'battle' || (battle.phase !== 'fly' && battle.phase !== 'recon') || paused || photo.active) return;
  hold();
});
// Grafikspeicher weg (Handy war lange im Hintergrund): anhalten, danach sauber neu laden
canvas.addEventListener('webglcontextlost', () => (paused = true));
canvas.addEventListener('webglcontextrestored', () => {
  const { mission } = battle;
  if (mission?.hits && !contact) book(mission);
  location.reload();
});

const START_RATIO = Math.min(devicePixelRatio, 2);
const pace = createPace(START_RATIO);
let ratio = START_RATIO;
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
  if (screen === 'central') central.resize();
  chart.resize();
  if (screen === 'hangar') hall!.resize(w, h, hangarSheet.free());
  base.resize(w, h);
  if (screen === 'workshop') {
    const free = panel.free();
    workshop.resize(w, h, free);
    panel.root.style.setProperty('--deck', `${free.y + free.height}px`);
  }
}
window.addEventListener('resize', resize);

const adapt = (dt: number) => {
  if (!pace.frame(dt)) return;
  ratio = pace.ratio;
  resize();
};

let last = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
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
  if (photo.active && screen !== 'battle' && screen !== 'launch' && screen !== 'air' && screen !== 'home') togglePhoto();
  // der neue Schirm bekommt die Auflösung, die er schon einmal flüssig geschafft hat
  if (screen !== paced && !photo.active) {
    pace.enter((paced = screen));
    if (ratio !== pace.ratio) {
      ratio = pace.ratio;
      resize();
    }
  }
  const still = paused || photo.active;
  if (sound.held !== still) sound.held = still;
  sound.update(screen === 'battle' ? battle.ear() : screen === 'launch' ? launcher.ear() : screen === 'air' && snatch.active ? snatch.ear() : screen === 'home' && homing.active ? homing.ear() : screen === 'central' ? { ...inside, phones: central.phones, storm: central.watch?.duty.storm ? 1 : central.watch?.duty.rough ? 0.45 : 0 } : screen === 'workshop' && workshop.air ? { ...quiet, speed: workshop.air.wind } : screen === 'workshop' && workshop.stand ? { ...quiet, thrust: workshop.stand.thrust } : quiet);
  // wer hinausgeht, stellt den Prüfstand ab
  if (screen !== 'workshop' && benches[bench].stand.on) benches[bench].stand.toggle(false);
  if (screen !== 'base' && base.group.parent) base.group.removeFromParent();
  if (screen === 'base') {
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
  if (screen === 'central') {
    if (!paused) adapt(dt);
    central.update(dt);
    return post.render(central.scene, central.camera, central.film, now / 1000);
  }
  if (screen === 'moon') {
    if (!moonshot.active) return;
    if (!paused) moonshot.update(dt);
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
    if (snap) savePhoto();
    snap = false;
    return;
  }
  if (screen === 'home') {
    if (!homing.active) return;
    if (!paused) adapt(dt), homing.update(dt);
    if (!homing.active) return;
    homingHud.frame();
    return post.render(homing.scene, homing.camera, homing.film(), now / 1000);
  }
  if (screen === 'air') {
    if (!snatch.active) return;
    if (!paused) adapt(dt), snatch.update(dt);
    snatchHud.frame();
    return post.render(snatch.scene, snatch.camera, snatch.film(), now / 1000);
  }
  if (screen === 'launch') {
    if (!paused) {
      adapt(dt);
      launcher.update(dt);
      launchHud.frame();
    }
    return post.render(launcher.scene, launcher.camera, launcher.film(), now / 1000);
  }
  if (screen === 'hangar') {
    adapt(dt);
    hall!.update(dt);
    return post.render(hall!.scene, hall!.camera, SHOP, now / 1000);
  }
  if (screen === 'workshop') {
    adapt(dt);
    workshop.update(now / 1000, dt);
    panel.frame();
    post.render(workshop.scene, workshop.camera, SHOP, now / 1000);
    return;
  }
  // während der Vorführung steht die Welt dahinter still
  if (projector.open) return;
  if (!paused) {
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
  if (!paused && !contact && (view.torn ?? 0) < 0.5) reel.shoot(canvas, now / 1000);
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
  const game = { base, baseSheet, toBase, toBench, enterDoor, get screen() { return screen; }, get bench() { return bench; }, photo, snatch, homing, homingHud, bringHome, toFilm, moonshot, toMoon, reel, projector, get hall() { return hall; }, toHangar, save, research, refit, ready, chart, launcher, launchHud, battle, central, shootAt, toCentral, workshop, panel, hud, input, renderer, sound, startMission, startPatrol, startLaunch, startTest, swapBench, toWorkshop, finish, draw, post };
  Object.assign(window, { game: Object.assign(game, attach(game)) });
}
