import { CircleGeometry, Color, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, Vector3, type WebGLRenderer } from 'three';
import type { Emitter, Environment, Fx, Missile, Ship } from '../contracts.ts';
import { BOOST_TIME, DROP_TIME, RAMP, STEP, direction, hitMargin, isFree, launch, launchFromRamp, snapToBoxes, easeOff, stepFlight, sweepBoxes, toShip, type Flight, flipOf } from '../core/flight.ts';
import { FALLS, TITLES, type Fault } from '../core/faults.ts';
import { JETS, type JetDef, type JetTier } from '../core/jets.ts';
import type { JetLook } from '../core/livery.ts';
import { HULL, hiddenAt, newFlak, resetFlak, stepFlak, type Flak, type FlakEvents } from '../core/flak.ts';
import { FLAGSHIP } from '../core/dress.ts';
import { guardPay, GUARDS } from '../core/escort.ts';
import { regionById, type Region, type RegionId } from '../core/regions.ts';
import { newBattery, refill, stepBattery, type Battery, type Sam } from '../core/sam.ts';
import { newEmcon, radarOf, stepEmcon, type Emcon } from '../core/emcon.ts';
import { newSmoke, SMOKE, stepSmoke, veiled, type Float, type Smoke } from '../core/smoke.ts';
import { applyHit, award, fire, newMission, seep, SKIM, skimPay, type Mission, type Shot } from '../core/mission.ts';
import { dropOf, LOW, PAY, runFor, runIn, salvoFor, TRAIL, weave, type RunId, type Salvo } from '../core/attack.ts';
import { aimPoint, BURST_GAP, copyDamage, lowOf, record, stepDamage, zoneName, type Blow, type Damage, type Zone } from '../core/damage.ts';
import { closeTape, mark, newTape, newTrace, tapeStep, traceStep, wideOf, type Tape } from '../core/recorder.ts';
import { EAGER, headings, headStats } from '../core/bus.ts';
import { balanceOf, legsOf, sameSpot, statsOf, STARTER, type Design, type Leg, type Spot } from '../core/design.ts';
import type { Telemetry } from '../core/research.ts';
import { fooledBy, newLures, stepLures, type Lure, type Lures } from '../core/lures.ts';
import { homing } from '../core/seeker.ts';
import { PROXIMITY, type PartId, type Stats } from '../core/parts.ts';
import { gapTo, isLand, type LandId, type ShipDef } from '../core/ships.ts';
import { groundAt, levelOf, SHORES } from '../core/shore.ts';
import type { Dress } from '../core/dress.ts';
import { startTrack, stepTrack, type Track } from '../core/track.ts';
import { waveHeight } from '../core/waves.ts';
import { stepSwim, SWIM, type Swim } from '../core/swim.ts';
import { createBooster, type Booster } from '../models/booster.ts';
import { createMissile, jutOf, seatsOf } from '../models/missiles.ts';
import type { Refits } from '../core/refit.ts';
import { createOwnBoat } from '../models/own-boat.ts';
import { createOwnShip, type OwnShip } from '../models/own-ship.ts';
import { createShoreBattery } from '../models/shore-battery.ts';
import { dropFrom, type PadId } from '../core/pads.ts';
import { reachOf } from '../core/watch.ts';
import { createFort, type Fort } from '../models/land.ts';
import { createShip } from '../models/ships.ts';
import { thermal } from '../models/ship-material.ts';
import { createCoast, type Coast } from '../models/shore.ts';
import { createEnvironment } from '../world/environment.ts';
import type { Mood } from '../world/moods.ts';
import { createScenery, type Scenery } from '../world/scenery.ts';
import type { Film } from './post.ts';
import type { Subject } from './photo.ts';
import { createFx, type LitFx } from '../world/fx.ts';
import { createCarrier } from './carrier.ts';
import { createDrone, DRONE } from './drone.ts';
import { createFalling } from './falling.ts';
import { createFlightDeck } from './flight-deck.ts';
import { createGuards, type Escort } from './guards.ts';
import { createBroadside } from './broadside.ts';
import { createInterceptors } from './interceptors.ts';
import { createRafts } from './rafts.ts';
import type { Scene as Ear } from '../sound/mix.ts';
import type { Input } from './input.ts';

/** recon = die Drohne fliegt, oder ihre Bilder liegen auf dem Tisch */
export type Phase = 'idle' | 'recon' | 'fly' | 'impact';
/** guard = ein Begleitschiff getroffen statt das Ziel, mock = eine Attrappe an Land */
export type Outcome = 'hit' | 'sunk' | 'miss' | 'shot' | 'abort' | 'guard' | 'mock' | 'jet' | 'fail';
/** Platz an Land, auf dem etwas steht */
export interface Site { x: number; z: number; real: boolean; gone: boolean }
/** Angriffsplan; region = Seegebiet mit seinem Wetter, seinen Inseln und Regeln (fehlt: offene See wie bisher) */
export interface Plan { run: RunId; salvo: Salvo; region?: RegionId }
/** Schuss vom eigenen Schiff auf einen Kontakt der Zentrale; es liegt vor der Basis bei 0/0 */
export interface Post {
  x: number; z: number; heading: number; speed: number;
  hp: number;
  /** nur Gegner schiessen zurück */
  armed: boolean;
  /** Flagge, Geschütz, Netze */
  dress?: Dress;
  /** Schäden aus früheren Schüssen */
  hurt?: Damage | null;
  /** Kurs des eigenen Schiffs, 0 = Norden, im Uhrzeigersinn */
  course: number;
  /** Umbauten aus der Werft, am Schiff zu sehen */
  refits?: Refits;
  /** Startort; x und z zählen von dort aus. Beim Flugzeug steht hier, wo es gerade ist */
  pad?: PadId;
  jet?: { x: number; z: number };
}
/** Was man hört. at = Ort in der Welt, power je nach Art (Grösse in m oder Schaden) */
export type Noise = 'release' | 'ignite' | 'gun' | 'pointGun' | 'burst' | 'pointBurst' | 'hurt' | 'blast' | 'splash' | 'sink' | 'lock' | 'lure' | 'horn' | 'inbound' | 'flaps';

/** Was die Anzeige jeden Frame braucht */
export interface Readout {
  /** Ziel im Bild, in CSS-Pixeln; behind = hinter der Kamera */
  target: { x: number; y: number; behind: boolean; size: number };
  aim: { x: number; y: number };
  distance: number;
  /** Rest der Reichweite 0…1 */
  fuel: number;
  empty: boolean;
  nose: boolean;
  /** hängt noch am Flugzeug */
  carried: boolean;
  /** Flugzeug im tiefen Anflug, unter Feuer; wing = Raketen der Salve, die noch folgen */
  run: boolean;
  wing: number;
  /** Zustand der Rakete 0…1; armed = das Schiff kann schiessen */
  hull: number;
  armed: boolean;
  /** wie nah ein Träger oder Gitterstück am Abreissen ist, 0…1 */
  strain: number;
  /** Suchkopf hat das Ziel */
  lock: boolean;
  /** er folgt einem Täuschkörper statt dem Schiff */
  fooled: boolean;
  /** Rauch vor dem Suchkopf */
  smoke: boolean;
  /** Anti-Radar-Rakete: das Schiff schweigt gerade; Wassersäulen voraus */
  silent: boolean;
  wall: boolean;
  /** Torpedo läuft im Wasser */
  swim: boolean;
  /** Köpfe, die der Mehrfachträger losgelassen hat; 0 = noch keine */
  heads: number;
  /** Flosse abgerissen: zieht nach links (-1) oder rechts (1), 0 = heil */
  torn: number;
  /** Bremsklappen: 0…1 offen, null = keine an diesem Abschnitt */
  brake: number | null;
  /** Höhe über Wasser in m; hidden 0…1 = so gut versteckt sie sich vor dem Radar */
  height: number;
  hidden: number;
  /** nächste Abfangrakete, die sie noch verfolgt */
  sam: { x: number; y: number; behind: boolean; distance: number } | null;
}

export interface Battle {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Meer, Himmel und Rauch, auch für den Startplatz; light stellt Tageszeit und Wetter ein */
  readonly stage: { scene: Scene; env: Environment; fx: LitFx; light(mood: Mood, region?: RegionId): void };
  readonly phase: Phase;
  readonly mission: Mission | null;
  readonly readout: Readout;
  /** Trägerflugzeug bereitstellen, am besten schon in der Werkstatt */
  prepare(jet: JetDef): void;
  /** range = Testgelände: ein altes Schiff, das stillliegt und sich nicht wehrt; der Flugschreiber läuft */
  begin(def: ShipDef, design: Design, jet: JetDef, post?: Post, mood?: Mood, range?: boolean, attack?: Plan): void;
  /** Flugschreiber des Testflugs, sonst null */
  readonly tape: Tape | null;
  /** Einstellungen der Filmstufe für dieses Bild */
  film(through?: PerspectiveCamera): Film;
  /** Fotomodus: was in der Mitte steht, der Boden darunter, und die Welt für diese Kamera, ohne dass Zeit vergeht */
  subject(): Subject;
  floor(x: number, z: number): number;
  still(through: PerspectiveCamera): void;
  /** Rakete in der Luft sprengen */
  abort(): void;
  /** Wo das Schiff jetzt ist */
  where(): { x: number; z: number } | null;
  /** nächste Rakete oder Salve abwerfen, false, wenn keine übrig ist; other = ein anderer Bauplan als beim letzten Schuss */
  shoot(other?: Design, salvo?: Salvo): boolean;
  /** Raketen der Salve, die hinter dieser noch kommen */
  readonly wing: number;
  /** zuletzt gewünschte Salve */
  readonly salvo: Salvo;
  /** Plätze an Land, von links nach rechts; leer bei Schiffen */
  readonly sites: readonly Site[];
  /** diesen Platz anfliegen; aus der Aufklärung heraus geht es gleich los */
  mark(site: number): void;
  readonly marked: number;
  /** Drohne: Bilder auf dem Film, fertig geflogen, auslösen, früher aufhören */
  readonly drone: { readonly at: Vector3; readonly frames: number; readonly done: boolean; snap(): { site: number | null; off: number } | null; finish(): void };
  /** Noch am Flugzeug: sofort abwerfen. Danach ohne Wirkung. */
  dropNow(): void;
  toggleCamera(): void;
  /** Platz für die Ergebniskarte machen (nur im flachen Querformat nötig) */
  makeRoom(): void;
  /** zone = wo es getroffen hat; null = daneben oder Wassereinbruch */
  onImpact: (outcome: Outcome, damage: number, zone: Zone | null, guard?: Escort) => void;
  /** dasselbe, aber die nächste Rakete der Salve ist schon im Anflug und wird jetzt gelenkt */
  onNext: (outcome: Outcome, damage: number, zone: Zone | null, guard?: Escort) => void;
  /** So schnell läuft die Zeit im Bild: kurz vor dem Einschlag langsamer */
  readonly tempo: number;
  /** distance = Meter bis zur Kamera, pan = -1 links … 1 rechts */
  onNoise: (kind: Noise, distance: number, pan: number, power: number) => void;
  /** Dauergeräusche für das Mischpult */
  ear(): Ear;
  /** Flak ausschalten, für Prüfungen */
  peace: boolean;
  update(dt: number): void;
  resize(width: number, height: number): void;
  /** Schattierer vorab übersetzen, damit der erste Flug nicht ruckelt */
  warmUp(): Promise<void>;
  /** Flug abbrechen, Bild auf das Schiff */
  endFlight(): void;
  leave(): void;
  /** was der letzte Flug geschafft hat */
  readonly telemetry: Telemetry;
  /** laufender Flug, für Prüfungen */
  state(): { flight: Flight; track: Track; stats: Stats; def: ShipDef; guards: readonly Escort[]; /** Ort, der angeflogen wird */ marked: { x: number; y: number; z: number }; flak: Flak | null } | null;
  envMap: Environment['envMap'];
  /** Sekunden bis zum Abwurf, für Prüfungen */
  readonly carry: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const UP = new Vector3(0, 1, 0);
/** Leuchtspur der einzelnen Köpfe eines Mehrfachträgers; für alle dieselbe */
const TRACER = new CircleGeometry(0.15, 20);
const GLOW = new MeshBasicMaterial({ color: new Color(1, 0.6, 0.26).multiplyScalar(3), toneMapped: false });
/** Sekunden am Flugzeug: bei der ersten Rakete zum Schauen, danach kürzer */
const CARRY = 2.8;
const CARRY_NEXT = 1.2;
/** Rampe laden: Rakete fährt auf die Schiene, Hupe, Warnlicht */
const LOAD = 2.5;
/** so weit wirkt ein Einschlag im Boden noch auf ein Gebäude, in m */
const NEAR = 13;
/** so weit rückt sie dabei vor: lange Raketen kaum, sonst steckt das Heck im Deck */
const slideOf = (tail: number): number => Math.min(1.7, Math.max(0.25, 4 - tail));

export function createBattle(renderer: WebGLRenderer, input: Input, livery?: (tier: JetTier) => JetLook): Battle {
  const scene = new Scene();
  const camera = new PerspectiveCamera(58, 1, 0.3, 14000);
  const env: Environment = createEnvironment(renderer, scene);
  const fx = createFx(scene);
  let mood = '';
  const carrier = createCarrier(scene);
  const falling = createFalling(scene);
  const guards = createGuards(scene);
  const interceptors = createInterceptors(scene, fx);
  const deck = createFlightDeck(scene, fx);
  const rafts = createRafts(scene);

  const film = { exposure: 1, color: 1, bloom: 0.22, edge: 0.42, grain: 0.16, sun: new Vector3(), rain: 0, tv: 0, torn: 0, eye: 0, gain: 3, heat: 0, flakes: 0 };

  let width = 1;
  let height = 1;
  let time = 20;
  let rest = 0;
  /** Torpedo ist aus der Rakete ins Wasser gefallen und läuft allein */
  let swim: Swim | null = null;
  let wake: Emitter | null = null;
  let phase: Phase = 'idle';
  let def: ShipDef | null = null;
  let design: Design | null = null;
  /** Abschnitte des Flugs; stats gehört zum laufenden */
  let legs: Leg[] = [];
  let stats: Stats = { speed: 0, range: 1, damage: 0, agility: 1, wobble: 0, soft: 1 };
  let reach = 1;
  /** Drallraketen: Winkel, um den sie sich schon gedreht hat, und wie schnell, in rad */
  let whirl = 0;
  let twist = 0;
  let mission: Mission | null = null;
  let ship: Ship | null = null;
  let track: Track | null = null;
  /** worauf gezielt wird: das Schiff oder der Platz an Land, den man gewählt hat; dort muss nicht das echte Ziel stehen */
  const marked = { x: 0, y: 0, z: 0, heading: 0, site: 0 };
  let land: LandId | null = null;
  let coast: Coast | null = null;
  /** Seegebiet und was dort am Horizont liegt */
  let region: Region | null = null;
  let scenery: Scenery | null = null;
  /** schon gebaute Gebiete */
  const views = new Map<RegionId, Scenery | null>();
  let fort: Fort | null = null;
  let sites: (Site & { fort: Fort })[] = [];
  const drone = createDrone();
  let missile: Missile | null = null;
  /** So weit stehen ihre Seitenstapel oben und unten heraus */
  let jut = { over: 0, under: 0 };
  let flight: Flight | null = null;
  let trail: Emitter | null = null;
  let jetDef: JetDef = JETS[0]!;
  /** Sekunden bis zum Abwurf; 0 = Rakete ist frei */
  let carry = 0;
  /** Angriffsplan */
  let run: RunId = 'level';
  let salvo: Salvo = 1;
  /** tiefer Anflug: Winkel neben dem Kurs auf das Ziel */
  let aside = 0;
  /** Salve: Die erste wird gelenkt, die anderen fliegen ihr auf derselben Bahn hinterher. path = diese Bahn, ein Eintrag je Schritt */
  let wing = 0;
  let path: Flight[] = [];
  let spares: Missile[] = [];
  /** Mehrfachträger: Köpfe neben dem, dem die Kamera folgt. whole = Abschnitte vor dem Loslassen, struck = was die anderen getroffen haben */
  let heads: { f: Flight; body: Missile }[] = [];
  let whole: Leg[] | null = null;
  const struck = { n: 0, damage: 0, zone: null as Zone | null, guard: null as (ReturnType<typeof hurtGuard> & { e: Escort }) | null };
  let arrived = 0;
  let fanned = 0;
  /** Sekunden, in denen die Feuerleitung nach einem Wechsel noch sucht */
  let hush = 0;
  /** Nachzügler, die in das sinkende Schiff einschlagen */
  let late: { left: number; at: Vector3 }[] = [];
  /** Abstand zum Ziel beim Abwurf */
  let dropped = 0;
  /** Ort des Abwurfs: von hier stimmt die Entfernung zum Schiff */
  const releaseAt = new Vector3();
  let flak: Flak | null = null;
  let lures: Lures | null = null;
  let battery: Battery | null = null;
  let smoke: Smoke | null = null;
  let emcon: Emcon = newEmcon();
  /** letzter bekannter Ort der Antenne */
  const beam = new Vector3();
  /** brennende Rauchbojen */
  let floats: { float: Float; veil: Emitter }[] = [];
  /** Meter dicht über den Wellen auf dem Weg zum Schiff */
  let skim = 0;
  /** brennende Leuchtfackeln */
  let torches: { lure: Lure; fire: Emitter; at: Vector3 }[] = [];
  let sinking = false;
  let tape: Tape | null = null;
  /** Spur dieser Rakete, für jeden Flug */
  let trace = newTrace();
  const follows = (f: Flight): void => {
    if (track && def) traceStep(trace, f, { x: track.x, y: marked.y + def.length * 0.03 + 1.5, z: track.z }, track.heading);
  };
  let tempo = 1;
  /** Rakete mit abgerissener Flosse zieht zur Seite */
  const torn = { x: 0, y: 0 };
  /** letzter Treffer unter Wasser: hier bricht sie, wenn sie vollläuft */
  const leak = new Vector3();
  let bearing = 0;
  /** Start vom eigenen Schiff statt vom Flugzeug */
  let post: Post | null = null;
  /** eigenes Schiff oder Küstenbatterie: was gerade steht, und das andere bleibt fertig liegen */
  let own: OwnShip | null = null;
  const bases = new Map<'ship' | 'coast' | 'sub', { site: OwnShip; key: string }>();
  /** Die Rakete startet von einer Schiene, nicht vom Flugzeug */
  let rail = false;
  let booster: Booster | null = null;

  // Kamera
  let view: 'auto' | 'nose' | 'chase' = 'auto';
  let blend = 0;
  let shake = 0;
  let creaked = false;
  /** Kamera steigt über die Blasenspur, 0…1 */
  let dip = 0;
  /** 1 = Blick auf Flugzeug und Rakete, 0 = dicht hinter der Rakete */
  let wide = 0;
  /** Schwenk von der Seite hinter das Flugzeug, in rad */
  let swing = { from: 0, time: 1, hold: 0.25 };
  /** Grösse der letzten Explosion und ob die Ergebniskarte Platz braucht */
  let blast = 0;
  let card = false;
  const look = new Quaternion();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const watch = { at: new Vector3(), angle: 0, radius: 60, lift: 18, ship: false };

  const pos = new Vector3();
  const dir = new Vector3();
  const quat = new Quaternion();
  const roll = new Quaternion();
  const turned = new Quaternion();
  const m4 = new Matrix4();
  const v = new Vector3();
  const w = new Vector3();
  const from = new Vector3();
  const readout: Readout = {
    target: { x: 0, y: 0, behind: false, size: 0 }, aim: { x: 0, y: 0 },
    distance: 0, fuel: 1, empty: false, nose: false, carried: false, run: false, wing: 0, heads: 0, hull: 1, strain: 0, armed: false, lock: false, fooled: false, smoke: false, silent: false, wall: false, swim: false, torn: 0, brake: null, height: 0, hidden: 0, sam: null
  };
  /** Messwerte des laufenden oder letzten Flugs */
  const telemetry: Telemetry = { speed: 0, flown: 0, stages: 0, boosts: 0, hit: false, damage: 0, sunk: false, homing: false };

  /** was dort oben liegt: Wellen oder Boden */
  /** Boden der Küste oder einer Insel am Horizont; −Infinity = offenes Meer */
  const ground = (x: number, z: number): number => (land ? groundAt(land, x, z) : scenery ? scenery.height(x, z) : -Infinity);
  const surface = (x: number, z: number): number => Math.max(waveHeight(x, z, time), ground(x, z));
  const dry = (x: number, z: number): boolean => ground(x, z) > waveHeight(x, z, time) + 0.1;
  /** an Land steht die Kamera immer auf der Seeseite, sonst schaut sie in den Hang */
  const seaward = (angle: number): number => (land ? Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(angle), Math.cos(angle)))) : angle);
  const heard = new Vector3();
  const noise = (kind: Noise, at: Vector3, power = 1) => {
    const distance = camera.position.distanceTo(at);
    battle.onNoise(kind, distance, heard.copy(at).applyMatrix4(camera.matrixWorldInverse).x / Math.max(1, distance), power);
  };
  /** Folgeexplosionen löst das Schiff selbst aus */
  const shipFx: Fx = {
    ...fx,
    explosion(at, size, opts) {
      fx.explosion(at, size, opts);
      noise('blast', at, size * 0.8);
    }
  };

  const dropMissile = () => {
    trail?.stop();
    trail = null;
    wake?.stop();
    wake = null;
    swim = null;
    booster?.dispose();
    booster = null;
    if (missile) {
      scene.remove(missile.group);
      missile.dispose();
    }
    missile = null;
    flight = null;
    dropHeads();
    legs = whole ?? legs;
    whole = null;
    fanned = 0;
  };
  const dropHeads = () => {
    for (const h of heads) dropHead(h.body);
    heads = [];
    arrived = 0;
    Object.assign(struck, { n: 0, damage: 0, zone: null, guard: null });
  };
  const dropHead = (body: Missile) => {
    scene.remove(body.group);
    body.dispose();
  };
  /** auch die Raketen dahinter */
  const dropWing = () => {
    for (const m of spares) {
      scene.remove(m.group);
      m.dispose();
    }
    spares = [];
    path = [];
    wing = 0;
  };

  /** Lage der Rakete in pos, quat (ohne Rollen) und dir */
  const readPose = (f: Flight, ahead: number) => {
    const d = direction(f);
    dir.set(d.x, d.y, d.z);
    pos.set(f.pos.x, f.pos.y - f.fall * ahead, f.pos.z).addScaledVector(dir, f.speed * ahead);
    m4.lookAt(v.set(0, 0, 0), dir, UP);
    quat.setFromRotationMatrix(m4);
  };

  /** Rakete ins Bild setzen; ausser Kontrolle überschlägt sie sich um die Querachse */
  const poseMissile = (f: Flight, ahead: number) => {
    readPose(f, ahead);
    if (!missile) return;
    missile.group.position.copy(pos);
    missile.group.quaternion.copy(quat).multiply(roll.setFromAxisAngle(v.set(0, 0, 1), f.roll + whirl));
    if (f.loose) missile.group.quaternion.multiply(roll.setFromAxisAngle(f.loose.fault.cause === 'spin' ? v.set(0.35, 0.94, 0) : v.set(0.96, 0.28, 0), flipOf(f)));
  };

  /** Abstand, bei dem das ganze Schiff ins Bild passt, auch im Hochformat */
  const halfWidth = () => Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
  const watchRadius = (type: ShipDef, size: number, heading: number) => {
    const half = type.length * (0.44 * Math.abs(Math.cos(heading - watch.angle)) + 0.1) + 3;
    const depth = type.length * 0.55 * Math.abs(Math.sin(heading - watch.angle));
    return Math.max(size * 3.6, half / Math.min(0.62, halfWidth()) + type.length * 0.12 + depth);
  };

  // im Hochformat mehr Höhe, damit die Breite nicht zu eng wird
  const lens = () => (camera.aspect < 1 ? 74 : 56);
  /** nach der Drohne wieder das normale Objektiv */
  const useLens = () => {
    if (camera.fov === lens()) return;
    camera.fov = lens();
    camera.updateProjectionMatrix();
  };
  /** Abstand und Bildmitte passend zum Format; auch beim Drehen des Handys */
  const frameWatch = () => {
    if (phase === 'impact' && watch.ship && def && track) {
      watch.radius = watchRadius(def, blast, track.heading);
      watch.lift = marked.y + watch.radius * 0.24 + 3;
    }
    if (card && height <= 480 && camera.aspect > 1) camera.setViewOffset(width, height, width * 0.213, 0, width, height);
    // der Streifen ist breit und deckt die untere Hälfte zu: alles nach oben rücken
    else if (card && tape) camera.setViewOffset(width, height, 0, height * 0.24, width, height);
    else if (camera.view?.enabled) camera.clearViewOffset();
  };

  const impact = (outcome: Outcome, damage: number, zone: Zone | null = null, guard?: Escort) => {
    const turned = whole && (outcome !== 'abort' || struck.n) ? gather(outcome, damage, zone, guard) : null;
    if (turned) ({ outcome, damage, zone, guard } = turned);
    if (follow(outcome, damage, zone, guard)) return;
    phase = 'impact';
    dropMissile();
    dropWing();
    // Nach der letzten Rakete läuft das Schiff noch voll, bevor abgerechnet wird
    if (!post && mission && mission.left === 0 && !sinking && seep(mission, mission.damage.flood)) {
      goDown(leak);
      outcome = 'sunk';
    }
    if (tape && def) {
      mark(tape, zone ? zoneName(def.id, zone) : land ? 'Impact' : 'Splash');
      closeTape(tape, outcome === 'hit' || outcome === 'sunk', def.length / 2);
    }
    battle.onImpact(outcome, damage, zone, guard);
    if (turned?.late) frameWatch();
  };
  /** Die anderen Köpfe kommen fast gleichzeitig an: zu Ende fliegen und alles zu einem Ergebnis zusammenzählen. late = nur sie haben getroffen */
  const gather = (outcome: Outcome, damage: number, zone: Zone | null, guard?: Escort) => {
    if (!mission || !track) return null;
    const of = heads.length + arrived + 1;
    // selbst zerstört: auch die anderen
    if (outcome !== 'abort') for (let t = 0; heads.length && t < 12; t += STEP) flyHeads({ x: 0, y: 0 });
    const own = outcome === 'hit' || outcome === 'sunk';
    const shot = mission.shots.at(-1);
    const hit = struck.n + (own ? 1 : 0);
    const late = !own && struck.n > 0;
    if (struck.n) {
      outcome = sinking ? 'sunk' : 'hit';
      damage += struck.damage;
      if (!zone || zone === 'hull') zone = struck.zone ?? zone;
      if (late) guard = undefined;
    }
    // nur ein Begleiter hat etwas abbekommen
    const side = !hit && !guard ? struck.guard : null;
    if (side) {
      [outcome, damage, zone, guard] = ['guard', side.hit.damage, side.hit.zone, side.e];
      watchGuard(side.e, side.world, side.size);
    }
    if (shot) Object.assign(shot, { heads: { hit, of }, ...((struck.n || side) && { outcome, zone }), ...(side?.out && { silenced: true }) });
    if (late) {
      watch.ship = true;
      watch.at.set(marked.x, marked.y + 2, marked.z);
      watch.angle = seaward(bearing);
      blast = 6;
    }
    dropHeads();
    return { outcome, damage, zone, guard, late };
  };
  /** Salve: Die nächste Rakete übernimmt, mit heiler Hülle; Täuschkörper und Abfangraketen sind schon verbraucht */
  const follow = (outcome: Outcome, damage: number, zone: Zone | null, guard?: Escort): boolean => {
    // gleiche Bauart, gleiche Panne: Die anderen der Salve erwischt es auch
    if (!wing || outcome === 'abort' || outcome === 'jet' || outcome === 'fail' || !design) return false;
    if (sinking) {
      // zu viele losgeschickt: Der Rest schlägt noch in das Wrack ein
      late = Array.from({ length: wing }, (_, i) => ({ left: TRAIL * (i + 1), at: leak.clone().add(v.set((Math.random() - 0.5) * (def?.length ?? 0) * 0.3, 2, 0)) }));
      return false;
    }
    const at = Math.max(0, path.length - Math.round(TRAIL / STEP));
    const next = path[at];
    const body = spares.shift();
    if (!next || !body) return false;
    dropMissile();
    path.length = at;
    wing--;
    flight = { ...next, pos: { ...next.pos } };
    missile = body;
    body.group.visible = true;
    body.unfold(1);
    for (let i = 0; i < (flight.leg ?? 0); i++) {
      const piece = body.shed();
      piece?.group.removeFromParent();
      piece?.dispose();
    }
    stats = legs[flight.leg ?? 0]!;
    if (flak) flak.hull = HULL;
    hush = 0.6;
    torn.x = torn.y = readout.torn = 0;
    readout.lock = readout.fooled = readout.smoke = readout.silent = false;
    closest = Infinity;
    trace = newTrace();
    view = 'auto';
    blend = wide = dip = 0;
    readPose(flight, 0);
    look.copy(quat);
    shake = 0.35;
    tempo = 1;
    useLens();
    battle.onNext(outcome, damage, zone, guard);
    return true;
  };
  /** Auseinanderbrechen und sinken */
  const goDown = (at: Vector3) => {
    if (!ship || !def || sinking) return;
    sinking = true;
    const world = ship.group.localToWorld(at.clone());
    ship.sink(at, fx);
    if (land) return noise('blast', world, 16);
    noise('sink', world, def.length);
    env.addFoam(world.x, world.z, 4 + def.length * 0.16);
    if (track) rafts.open(track, def.length, def.beam, Math.atan2(-env.sunDirection.x, -env.sunDirection.z));
  };
  /** Wassereinbruch und Löschtrupps; sinkt das Schiff daran, ist eine fliegende Rakete überflüssig */
  const bleed = () => {
    if (!mission || !def || !ship || sinking || card || !seep(mission, stepDamage(mission.damage, def.id, STEP))) return;
    const f = flight;
    if (phase === 'fly' && f && isFree(f) && carry <= 0) {
      fx.explosion(v.set(f.pos.x, f.pos.y, f.pos.z), 4, { brief: true });
      noise('blast', v, 4);
    } else if (phase === 'fly') carry = 0;
    // nicht verbrauchte Raketen zurück aufs Konto
    if (phase === 'fly') mission.left += (struck.n ? 0 : 1) + wing;
    // haben Köpfe schon getroffen, ist diese Rakete verbraucht
    const used = struck.n > 0;
    if (used) log('miss');
    else if (whole) dropMissile();
    dropWing();
    goDown(leak);
    carrier.hide();
    watch.ship = true;
    watch.at.set(track!.x, marked.y + 2, track!.z);
    if (phase === 'fly') watch.angle = seaward(bearing);
    blast = 6;
    // der gelenkte Kopf ist nicht mehr angekommen, die anderen schon
    impact(used ? 'miss' : 'sunk', 0);
    frameWatch();
  };

  /** womit und wie steil die Rakete einschlägt */
  const blow = (f = flight): Blow => ({ effect: stats.effect, dive: f ? Math.asin(Math.max(-1, Math.min(1, -direction(f).y))) : 0 });
  /** wie nah die Rakete der Bordwand kam */
  let closest = Infinity;
  const log = (outcome: Shot['outcome'], zone: Zone | null = null, silenced = false, fail?: Shot['fail']) => {
    const wide = outcome === 'miss' && def && !struck.n ? wideOf(trace, closest, def.length / 2, !swim && !!stats.speed && flight?.phase === 'empty') : null;
    mission?.shots.push({ outcome, zone, ...(fail && { fail }), ...(wide && { wide }), near: closest, mass: design ? balanceOf(design).mass : 0, seeker: !!stats.seek, low: skim >= SKIM.meters, silenced, ...(!post && !tape && { run, from: dropped }), ...(design && { design }) });
  };
  /** Treffer eintragen und zeigen; share = Anteil der Wirkung, wenn es daneben im Boden einschlägt */
  const hurt = (local: { x: number; y: number; z: number }, share = 1, f = flight) => {
    if (!ship || !def || !mission || !track) return null;
    const at = new Vector3(local.x, local.y, local.z);
    const world = ship.group.localToWorld(at.clone());
    const hit = record(mission.damage, def.id, local, stats.damage * share, stats.fuze, share < 1 ? {} : blow(f)); // eine Druckwelle durchschlägt nichts
    const damage = Math.min(hit.damage, mission.hp);
    const down = applyHit(mission, hit.damage);
    if (local.y < lowOf(def.length) || !leak.lengthSq()) leak.copy(at);
    for (const i of mission.damage.dead) if (flak?.guns[i]) flak.guns[i].dead = true;
    Object.assign(telemetry, { hit: true, damage: stats.damage, sunk: down, homing: readout.lock && !readout.fooled });
    ship.hit(at, damage / def.hp, fx);
    // Beim letzten Treffer eher klein, damit man das Auseinanderbrechen sieht; den Rest macht das Schiff selbst
    const size = down ? Math.min(17, 2.6 + def.length * 0.1) : Math.min(15, 4 + stats.damage / 34);
    if (local.y < 0 && !land) {
      // Wassersäule an der Bordwand
      fx.splash(world, 22 + def.length * 0.16);
      env.addFoam(world.x, world.z, 9 + def.length * 0.06);
    }
    fx.explosion(world, size, { water: local.y < 1.5 && !land, brief: true });
    noise('blast', world, size);
    // Munition geht hoch: zweite, grössere Explosion
    if (hit.zone === 'magazine') {
      const up = world.clone();
      up.y += def.length * 0.05;
      fx.explosion(up, size * 1.45, { brief: true });
      fx.debris(up, 26, 0.9, 30);
      fx.sparks(up, 60, 34);
      noise('blast', up, size * 1.6);
    }
    if (down) goDown(at);
    return { world, size, damage, down, zone: hit.zone };
  };
  const strike = (local: { x: number; y: number; z: number }, share = 1) => {
    if (!ship || !def || !mission || !track) return;
    if (dud()) return bounce(ship.group.localToWorld(new Vector3(local.x, local.y, local.z)));
    const { world, size, damage, down, zone } = hurt(local, share)!;
    if (!post && !tape && skim >= SKIM.meters) award(mission, 'Sea skimming', skimPay(def));
    shake = 1;
    watch.ship = true;
    watch.at.copy(world);
    // Abendlicht seitlich im Bild: zeigt Form und Rauch
    // die Seite wählen, von der man das Schiff mehr quer sieht
    const sun = Math.atan2(-env.sunDirection.x, -env.sunDirection.z);
    const across = (a: number) => Math.abs(Math.cos(track!.heading - a));
    const wider = across(sun + 0.6) > across(sun - 0.6);
    watch.angle = seaward(sun + (wider ? 0.6 : -0.6));
    blast = size;
    // grosse Anlage: nahe an das getroffene Gebäude, erst am Ende das Ganze
    if (land && !down && def.length > 100) {
      watch.ship = false;
      watch.radius = 92;
      watch.lift = marked.y + 26;
    }
    log(down ? 'sunk' : 'hit', zone);
    impact(down ? 'sunk' : 'hit', damage, zone);
    frameWatch();
  };

  /** Attrappe getroffen: Bretter und Leinwand fliegen, sonst nichts */
  const strikeMock = (site: Site & { fort: Fort }, local: { x: number; y: number; z: number }) => {
    if (!def) return;
    const at = new Vector3(local.x, local.y, local.z);
    const world = site.fort.group.localToWorld(at.clone());
    if (dud()) return bounce(world);
    const size = Math.min(13, 4 + stats.damage / 34);
    fx.explosion(world, size, { brief: true });
    noise('blast', world, size);
    site.fort.hit(at, 0.3, fx);
    site.fort.sink(at, fx);
    site.gone = true;
    shake = 1;
    watch.ship = false;
    watch.at.copy(world);
    watch.angle = seaward(Math.atan2(-env.sunDirection.x, -env.sunDirection.z) + 0.5);
    watch.radius = watchRadius(def, size, 0);
    watch.lift = marked.y + watch.radius * 0.24 + 3;
    log('mock');
    impact('mock', 0);
  };

  /** Ein Begleitschiff getroffen: kein Schaden am Ziel, aber es schiesst vielleicht nicht mehr */
  const hurtGuard = (e: Escort, local: { x: number; y: number; z: number }, f = flight) => {
    const world = e.ship.group.localToWorld(new Vector3(local.x, local.y, local.z));
    const { hit, silenced, sunk } = guards.strike(e, local, stats.damage, stats.fuze, fx, blow(f));
    const size = Math.min(15, 4 + stats.damage / 34);
    if (local.y < 0) {
      fx.splash(world, 22 + e.def.length * 0.16);
      env.addFoam(world.x, world.z, 9 + e.def.length * 0.06);
    }
    fx.explosion(world, size, { water: local.y < 1.5, brief: true });
    noise('blast', world, size);
    if (sunk) {
      noise('sink', world, e.def.length);
      env.addFoam(world.x, world.z, 4 + e.def.length * 0.16);
      rafts.open(e.at, e.def.length, e.def.beam, Math.atan2(-env.sunDirection.x, -env.sunDirection.z));
    }
    if (mission && (silenced || sunk)) award(mission, sunk ? 'Escort sunk' : 'Escort silenced', guardPay(e.def.reward, sunk));
    return { world, size, hit, out: silenced || sunk };
  };
  const strikeGuard = (e: Escort, local: { x: number; y: number; z: number }) => {
    if (!mission) return;
    if (dud()) return bounce(e.ship.group.localToWorld(new Vector3(local.x, local.y, local.z)));
    const { world, size, hit, out } = hurtGuard(e, local);
    shake = 1;
    watchGuard(e, world, size);
    log('guard', hit.zone, out);
    impact('guard', hit.damage, hit.zone, e);
  };
  const watchGuard = (e: Escort, world: Vector3, size: number) => {
    watch.ship = false;
    watch.at.copy(world);
    // so stehen, dass hinter dem Begleiter das Ziel zu sehen ist
    watch.angle = track ? Math.atan2(world.x - track.x, world.z - track.z) + 0.5 : 0;
    watch.radius = watchRadius(e.def, size, e.at.heading);
    watch.lift = watch.radius * 0.24 + 3;
  };

  /** Ins Wasser: Die Hülle bleibt zurück, der Torpedo läuft weiter */
  const plunge = (f: Flight) => {
    swim = { x: f.pos.x, z: f.pos.z, yaw: f.yaw, left: SWIM.reach };
    trail?.stop();
    trail = null;
    wake = fx.emitter('steam', 0.7);
    wake.strength = 0.7;
    v.set(f.pos.x, waveHeight(f.pos.x, f.pos.z, time), f.pos.z);
    wake.position.copy(v);
    noise('splash', v, 5);
    fx.splash(v, 13);
    fx.debris(v, 6, 0.3, 9);
    env.addFoam(v.x, v.z, 5);
    shake = 0.35;
    if (tape) mark(tape, 'In the water');
    readout.lock = readout.fooled = readout.smoke = readout.silent = false;
  };
  /** ein Schritt unter Wasser: Flugabwehr und Panzer helfen dem Schiff hier nicht */
  const swimOn = (f: Flight, w: Swim) => {
    if (!track || !def || !ship) return;
    const [c, s] = [Math.cos(track.heading) * track.speed, -Math.sin(track.heading) * track.speed];
    const before = { x: w.x, y: 0.9, z: w.z };
    stepSwim(w, { x: track.x, z: track.z, vx: c, vz: s }, input.read(STEP).x, STEP);
    const now = { x: w.x, y: 0.9, z: w.z };
    f.time += STEP;
    Object.assign(f, { yaw: w.yaw, pitch: 0, roll: 0, fall: 0, speed: SWIM.speed });
    Object.assign(f.pos, { x: w.x, y: 0.6, z: w.z });
    wake?.position.set(w.x, waveHeight(w.x, w.z, time) + 0.15, w.z);
    // Blasenspur: alle paar Meter ein heller Fleck
    if (Math.floor(w.left / 2.4) !== Math.floor((w.left + SWIM.speed * STEP) / 2.4)) env.addFoam(w.x + Math.random() * 0.9 - 0.45, w.z + Math.random() * 0.9 - 0.45, 0.9 + Math.random() * 1.1);
    closest = Math.min(closest, gapTo(track, def, f.pos));
    follows(f);
    const pose = { x: track.x, y: ship.group.position.y, z: track.z, heading: track.heading };
    const hit = sweepBoxes(toShip(before, pose), toShip(now, pose), ship.boxes, hitMargin(def.length));
    if (hit) return strike({ ...snapToBoxes(hit, ship.boxes), y: SWIM.depth });
    const other = guards.sweep(before, now, 0);
    if (other) return strikeGuard(other.escort, { ...other.local, y: SWIM.depth });
    // am Strand ist Schluss
    if (w.left <= 0 || (land && groundAt(land, w.x, w.z) > -1.5)) splashDown(f);
  };
  const splashDown = (f: Flight) => {
    const ashore = dry(f.pos.x, f.pos.z);
    if (stats.effect === 'torpedo' && !swim && !ashore) return plunge(f);
    v.set(f.pos.x, surface(f.pos.x, f.pos.z), f.pos.z);
    const size = Math.min(16, 4 + stats.damage / 32);
    if (ashore) {
      // Erde und Steine
      noise('blast', v, size * 0.8);
      fx.explosion(v, size * 0.8, { brief: true });
      fx.debris(v, 34, 0.45, 15 + size);
    } else {
      noise('splash', v, size);
      fx.splash(v, 10 + size * 1.4);
      fx.explosion(v, size * 0.45, { water: true });
      env.addFoam(v.x, v.z, 5 + size);
    }
    shake = 0.5;
    watch.ship = false;
    watch.at.copy(v);
    watch.radius = 52 + size;
    watch.lift = v.y + 15;
    // vom Einschlag zum Schiff schauen, damit man sieht, wie weit daneben es war
    // etwas seitlich, sonst steht das Schiff genau hinter der Wassersäule
    watch.angle = f.yaw;
    if (track) {
      const t = 0.55 * Math.min(0.7, halfWidth());
      const gap = Math.max(1, Math.hypot(v.x - marked.x, v.z - marked.z));
      watch.angle = seaward(Math.atan2(v.x - marked.x, v.z - marked.z) + Math.atan(t) + Math.asin(Math.min(1, (t * watch.radius) / (gap * Math.hypot(1, t)))));
    }
    // fiel sie, weil nichts geschoben hat? Dann war es der Bau, nicht der Pilot
    const fault = legs.slice(0, (f.leg ?? 0) + 1).map((l) => l.fault).find((x) => x && FALLS.includes(x.cause));
    const outcome = fault && !swim ? 'fail' : 'miss';
    log(outcome, null, false, outcome === 'fail' ? { title: TITLES[fault!.cause], why: fault!.text } : undefined);
    impact(outcome, 0);
  };

  /** ohne Sprengkopf prallt sie nur ab */
  const dud = () => !stats.damage && !stats.effect;
  /** was nach diesem Abschnitt passiert ist */
  const partingOf = ({ side, racks, cut }: Leg): string => {
    if (side) return side === 'pod' ? 'Tanks off' : 'Boosters off';
    if (cut || (cut !== null && (!racks || racks.last))) return 'Staging';
    return racks!.gone.length ? 'Side stacks off' : racks!.last ? 'Next motor' : 'Side stacks dry';
  };
  const bounce = (at: Vector3) => {
    fx.sparks(at, 26, 18);
    fx.debris(at, 10, 0.4, 14);
    if (at.y < 2 && !land) fx.splash(at, 9);
    noise('blast', at, 1.6);
    shake = 0.3;
    watch.ship = false;
    watch.at.copy(at);
    watch.radius = 46;
    watch.lift = at.y + 9;
    watch.angle = seaward(bearing);
    log('fail', null, false, { title: 'Dud', why: 'No warhead. It bounced off.' });
    impact('fail', 0);
  };
  /** Die Rakete zerlegt sich wegen ihrer Bauart: Knall, und die Teile fliegen einzeln weg */
  const comeApart = (f: Flight, fault: Fault) => {
    if (!missile) return;
    poseMissile(f, 0);
    missile.group.updateMatrixWorld(true);
    const at = missile.group.getWorldPosition(new Vector3());
    const bang = fault.cause === 'burn';
    // je mehr Treibstoff und Sprengstoff noch an Bord ist, desto grösser
    const size = bang ? Math.min(15, 6 + stats.damage / 45) : 5;
    const vel = w.copy(dir).multiplyScalar(f.speed).setY(dir.y * f.speed - f.fall).clone();
    const back = dir.clone().negate();
    for (const piece of missile.burst()) falling.add(piece, vel, back, bang ? 26 : 9);
    for (const m of spares) {
      if (m.group.visible) fx.explosion(m.group.getWorldPosition(new Vector3()), size * 0.7, { brief: true });
      m.group.visible = false;
    }
    fx.explosion(at, size, { brief: true });
    fx.debris(at, bang ? 30 : 12, 0.6, bang ? 34 : 14);
    fx.sparks(at, bang ? 36 : 16, bang ? 30 : 12);
    noise('blast', at, bang ? size * 1.4 : 5);
    shake = bang ? 1 : 0.5;
    watch.ship = false;
    watch.at.copy(at);
    watch.radius = 34 + size * 1.8;
    watch.lift = at.y + watch.radius * 0.16;
    watch.angle = f.yaw + 0.9;
    if (tape) mark(tape, TITLES[fault.cause]);
    log('fail', null, false, { title: TITLES[fault.cause], why: fault.text });
    impact('fail', 0);
  };

  /** Abgeschossen: Explosion in der Luft, dahinter das Schiff */
  const shotDown = (f: Flight, how: 'shot' | 'abort' = 'shot') => {
    if (!track) return;
    const at = new Vector3(f.pos.x, f.pos.y, f.pos.z);
    const size = Math.min(9, 4 + stats.damage / 70);
    fx.explosion(at, size, { brief: true });
    fx.debris(at, 14, 0.5, 22);
    noise('blast', at, size);
    shake = 0.9;
    if (how === 'shot' && takeOver()) return;
    watch.ship = false;
    watch.at.copy(at);
    watch.radius = 44 + size * 2;
    watch.lift = at.y + watch.radius * 0.2;
    watch.angle = Math.atan2(at.x - marked.x, at.z - marked.z) + 0.22 * Math.min(1, halfWidth() * 1.5);
    log(how);
    impact(how, 0);
  };
  /** Im tiefen Anflug getroffen: Flugzeug und alles, was daran hängt, ist weg; wer darin sass, steigt aus */
  const jetDown = (f: Flight) => {
    if (!mission || !def) return;
    const at = carrier.jet?.group.position.clone() ?? new Vector3(f.pos.x, f.pos.y, f.pos.z);
    carry = 0;
    fx.explosion(at, 9, { brief: true });
    fx.debris(at, 34, 0.9, 30);
    fx.sparks(at, 40, 34);
    noise('blast', at, 14);
    carrier.hide();
    award(mission, 'Aircraft lost', -Math.round((def.reward * PAY.lost) / 10) * 10);
    shake = 1;
    watch.ship = false;
    watch.at.copy(at);
    watch.radius = 74;
    watch.lift = at.y + 12;
    watch.angle = Math.atan2(at.x - marked.x, at.z - marked.z) + 0.22 * Math.min(1, halfWidth() * 1.5);
    dropped = Math.hypot(f.pos.x - marked.x, f.pos.z - marked.z);
    log('jet');
    impact('jet', 0);
  };
  /** Granaten eines Schiffs zeigen; jedes hat seine eigenen Geschütze */
  const shooting = (from: Ship, own: Flak): FlakEvents => ({
    shot(gun, shell) {
      const heavy = shell.kind === 'main';
      const mouth = from.muzzle(own.guns.indexOf(gun), new Vector3());
      const speed = Math.hypot(shell.vel.x, shell.vel.y, shell.vel.z);
      // von der Mündung zum Zerlegepunkt, in der gleichen Zeit
      const way = v.set(shell.pos.x + shell.vel.x * shell.fuse, shell.pos.y + shell.vel.y * shell.fuse, shell.pos.z + shell.vel.z * shell.fuse).sub(mouth);
      fx.tracer(mouth, way.divideScalar(shell.fuse), shell.fuse, heavy);
      fx.muzzle(mouth, way.divideScalar(speed), heavy);
      noise(heavy ? 'gun' : 'pointGun', mouth);
    },
    burst(shell, damage) {
      const heavy = shell.kind === 'main';
      v.set(shell.pos.x, shell.pos.y, shell.pos.z);
      // am Ende der Bahn kurz über dem Wasser: einfach nass
      if (v.y < 2) return;
      fx.flak(v, heavy);
      noise(heavy ? 'burst' : 'pointBurst', v);
      if (damage && flight) wound(flight, damage);
    }
  });
  const wound = (f: Flight, damage: number) => {
    shake = Math.min(1, shake + 0.25 + damage / 60);
    fx.sparks(v.set(f.pos.x, f.pos.y, f.pos.z), 10, 22);
    noise('hurt', v, damage);
    if (carry > 0) return;
    // schwere Treffer reissen eine Flosse ab
    if (!flak || flak.hull >= 62 || torn.x || torn.y || damage <= 6) return;
    const a = Math.random() * Math.PI * 2;
    torn.x = Math.cos(a) * 0.2;
    torn.y = Math.sin(a) * 0.14;
    readout.torn = Math.sign(torn.x) || 1;
    fx.debris(v.set(f.pos.x, f.pos.y, f.pos.z), 5, 0.3, 14);
  };
  /** schwere Türme: Wassersäulen gegen Tiefflieger */
  const broadside = createBroadside(fx, (what, at) => noise(what === 'big' ? 'blast' : 'splash', at, what === 'big' ? 9 : 16), (damage) => {
    if (!flak || !flight) return;
    flak.hull = Math.max(0, flak.hull - damage);
    wound(flight, damage);
  });
  /** Abfangraketen: steil aus dem Deck, dann auf die Rakete zu */
  const samEvents = {
    launch(sam: Sam) {
      v.set(sam.pos.x, sam.pos.y, sam.pos.z);
      fx.muzzle(v, w.set(0, 1, 0), true);
      noise('ignite', v);
      interceptors.launch(sam);
      if (flight) noise('inbound', v.set(flight.pos.x, flight.pos.y, flight.pos.z));
    },
    end(sam: Sam, damage: number) {
      interceptors.end(sam);
      v.set(sam.pos.x, sam.pos.y, sam.pos.z);
      if (v.y < 2) return fx.splash(v, 14);
      if (!damage) {
        fx.flak(v, true);
        return noise('burst', v);
      }
      fx.explosion(v, 3.4, { brief: true });
      noise('blast', v, 4);
      if (!flak || !flight) return;
      flak.hull = Math.max(0, flak.hull - damage);
      wound(flight, damage);
    }
  };
  const seen = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, soft: 1, jam: 0, sneak: 0, low: 0, hidden: 0 };
  const defend = () => {
    if (!flak || !track || !ship || !flak.guns.length) return;
    let target: typeof seen | null = null;
    const hurt = mission?.damage;
    hush = Math.max(0, hush - STEP);
    const jet = run === 'low' && phase === 'fly' && !post && carry > 0 && !!flight && !sinking && !battle.peace;
    const chased = phase === 'fly' && !swim && !!flight && carry <= 0 && isFree(flight) && !!stats.hunts && !sinking && !battle.peace && !hurt?.dark;
    if (stepEmcon(emcon, Math.hypot((flight?.pos.x ?? 0) - track.x, (flight?.pos.z ?? 0) - track.z), chased, STEP, Math.random)) noise('lure', v.set(track.x, 20, track.z));
    const dark = !!hurt?.dark || emcon.off > 0;
    if (jet || (phase === 'fly' && !swim && flight && carry <= 0 && isFree(flight) && !sinking && !battle.peace && !hush)) {
      const d = direction(flight!);
      target = seen;
      seen.soft = jet ? jetDef.soft : stats.soft;
      // ohne Brücke oder Radar fehlt die Feuerleitung
      seen.jam = Math.max((!jet && stats.jam) || 0, mission?.damage.blind || dark ? 0.8 : 0, region?.blur ?? 0);
      seen.sneak = (jet ? jetDef.sneak : stats.sneak) ?? 0;
      const f = flight!;
      seen.low = seen.hidden = hiddenAt(f.pos.y - marked.y);
      Object.assign(seen.pos, f.pos);
      seen.vel.x = d.x * f.speed;
      seen.vel.y = d.y * f.speed - f.fall;
      seen.vel.z = d.z * f.speed;
    }
    const awake = hurt?.stun ? null : target;
    stepFlak(flak, track, awake, STEP, Math.random, shooting(ship, flak));
    guards.step(track, target, STEP, shooting);
    // ohne Radar kein Start, und was fliegt, verliert das Ziel
    if (battery) stepBattery(battery, track, dark ? null : awake, STEP, Math.random, samEvents);
    broadside.step(track, ship, awake, STEP, (hurt?.blind || dark ? 0.6 : 1) * (mission && def && mission.hp < def.hp * 0.35 ? 0.7 : 1));
    readout.wall = !!target && broadside.ahead(target.pos, target.vel);
    if (target && flight && flak.hull <= 0) jet ? jetDown(flight) : shotDown(flight);
  };

  /** Rauchbojen setzen und abdrehen */
  const cloud = () => {
    if (!smoke || !track || !def) return;
    if (mission && mission.hp > def.hp * (SMOKE[def.id]?.below ?? 1)) return;
    const threat = phase === 'fly' && !swim && flight && carry <= 0 && isFree(flight) && !sinking && !battle.peace && !mission?.damage.blind;
    const gap = threat ? Math.hypot(flight!.pos.x - track.x, flight!.pos.z - track.z) : Infinity;
    track.course += stepSmoke(smoke, def.id, { ...track, length: def.length }, gap, STEP, (float) => floats.push({ float, veil: fx.emitter('fog', 22) }));
    floats = floats.filter(({ float, veil }) => {
      veil.position.set(float.x, 1, float.z);
      veil.strength = Math.min(1, float.left / 3);
      if (float.left > 0) return true;
      veil.stop();
      return false;
    });
  };

  /** Täuschkörper werfen und sinken lassen */
  const decoy = () => {
    if (!lures || !track || !def) return;
    const threat = phase === 'fly' && !swim && flight && carry <= 0 && isFree(flight) && !sinking && !battle.peace ? flight.pos : null;
    stepLures(lures, { ...track, length: def.length }, threat, STEP, (lure) => {
      const from = v.set(track!.x, def!.length * 0.06 + 3, track!.z);
      w.set(lure.x, lure.y, lure.z).sub(from).normalize();
      fx.muzzle(from, w, false);
      noise('lure', from);
      const at = new Vector3(lure.x, lure.y, lure.z);
      if (lure.kind === 'chaff') return fx.chaff(at);
      for (let i = -1; i < 2; i++) {
        const fire = fx.emitter('flare', 2.4);
        // ungleich verteilt, sonst verschmelzen sie zu einem Lichtbalken
        const spread = 1 + def!.length / 90;
        const spot = new Vector3((i * 7 + Math.random() * 3) * spread, (i ? 2.5 + i : -2) * spread, (i * -6 + Math.random() * 4) * spread);
        torches.push({ lure, fire, at: spot });
        fx.sparks(w.copy(at).add(spot), 14, 12);
      }
    });
    torches = torches.filter(({ lure, fire, at }) => {
      fire.position.set(lure.x + at.x, Math.max(0.5, lure.y + at.y), lure.z + at.z);
      if (lure.left > 0) return true;
      fire.stop();
      return false;
    });
  };
  const release = () => {
    if (!flight || carry <= 0) return;
    carry = 0;
    if (run === 'low' && !post) {
      // abgeworfen wird, wo das Flugzeug gerade ist; was ihm folgte, verliert die Spur
      if (flak) flak.hull = HULL;
      battery?.out.forEach((s) => (s.lost = true));
    } else Object.assign(flight.pos, { x: releaseAt.x, y: releaseAt.y, z: releaseAt.z });
    dropped = Math.hypot(flight.pos.x - marked.x, flight.pos.z - marked.z);
    input.reset();
    if (rail) {
      readPose(flight, 0);
      own?.ignite();
      own?.warn(false);
      fx.muzzle(v.copy(pos).addScaledVector(dir, -4), w.copy(dir).negate(), true);
      noise('ignite', pos);
      shake = 0.55;
      return;
    }
    hangJet(0);
    carrier.release();
    noise('release', pos);
  };
  /** Flugzeug über die Rakete setzen */
  const hangJet = (ahead: number) => {
    if (!flight) return;
    readPose(flight, ahead);
    turned.copy(quat).multiply(roll.setFromAxisAngle(v.set(0, 0, 1), flight.roll));
    carrier.hold({ pos, yaw: flight.yaw, pitch: flight.pitch, roll: flight.roll }, turned, flight.speed, jut.over);
  };
  /** tief über das Wasser auf das Ziel zu; A und D lassen das Flugzeug schlängeln */
  const runOn = (f: Flight) => {
    const steer = input.read(STEP).x;
    const was = aside;
    aside = weave(aside, steer, STEP);
    const [dx, dz] = [marked.x - f.pos.x, marked.z - f.pos.z];
    const gap = Math.hypot(dx, dz);
    f.yaw = Math.atan2(-dx, -dz) + aside;
    f.roll += (Math.max(-1, Math.min(1, ((aside - was) / STEP / LOW.turn) * 0.9)) - f.roll) * (1 - Math.exp(-STEP / 0.18));
    const d = direction(f);
    f.pos.x += d.x * f.speed * STEP;
    f.pos.z += d.z * f.speed * STEP;
    carry = Math.max(STEP, (gap - LOW.near) / f.speed);
    if (gap <= LOW.near) release();
  };
  const carryOn = (f: Flight) => {
    if (run === 'low' && !post) return runOn(f);
    carry -= STEP;
    if (carry <= STEP / 2) {
      carry = STEP;
      return release();
    }
    if (rail) {
      if (carry < LOAD * 0.52 && carry + STEP >= LOAD * 0.52) noise('horn', v.set(0, 5, 0));
      return;
    }
    const d = direction(f);
    f.pos.x = releaseAt.x - d.x * f.speed * carry;
    f.pos.y = releaseAt.y - d.y * f.speed * carry;
    f.pos.z = releaseAt.z - d.z * f.speed * carry;
    // alte Maschinen liegen unruhiger in der Luft
    f.roll = Math.sin(time * 1.7) * (0.05 / Math.max(1, jetDef.tier)) * Math.min(1, carry * 1.5);
  };

  const step = () => {
    time += STEP;
    const { damage: hurt } = mission ?? {};
    if (track && def) stepTrack(track, def, STEP, sinking, hurt?.way, !hurt?.blind);
    if (track && !land) Object.assign(marked, { x: track.x, z: track.z, heading: track.heading });
    if (phase === 'recon') drone.step(input.read(STEP).x, STEP);
    if (hurt?.dark) fort?.stop();
    bleed();
    late = late.filter((x) => {
      x.left -= STEP;
      if (x.left > 0 || !ship) return x.left > 0;
      const at = ship.group.localToWorld(x.at);
      at.y = Math.max(at.y, surface(at.x, at.z) + 1);
      fx.explosion(at, 8, { water: !land, brief: true });
      noise('blast', at, 9);
      return false;
    });
    carrier.step();
    advance();
    defend();
    decoy();
    cloud();
  };
  const advance = () => {
    if (phase !== 'fly' || !flight || !ship || !def || !track) return;
    const f = flight;
    if (carry > 0) return carryOn(f);
    if (swim) return swimOn(f, swim);
    let steer = input.read(STEP);
    const hand = steer;
    const radar = stats.hunts ? radarOf(def.id) : null;
    if (stats.hunts) {
      const [c, s] = [Math.cos(track.heading), Math.sin(track.heading)];
      const on = !!radar && !mission?.damage.dark && (!post || post.armed);
      const quiet = emcon.off > 0;
      if (radar && !quiet) beam.set(track.x + c * radar.x + s * radar.z, radar.y, track.z - s * radar.x + c * radar.z);
      const led = on ? homing(f, stats, { x: beam.x, y: beam.y, z: beam.z, vx: quiet ? 0 : c * track.speed, vz: quiet ? 0 : -s * track.speed }, steer) : { ...steer, lock: false };
      steer = led;
      if (led.lock && !readout.lock) noise('lock', v.set(f.pos.x, f.pos.y, f.pos.z));
      readout.lock = led.lock;
      readout.silent = quiet || !on;
    } else if (stats.seek) {
      const [cos, sin] = [Math.cos(marked.heading), Math.sin(marked.heading)];
      const lure = lures && fooledBy(lures, stats.bait);
      const spot = aimPoint(def.id, stats.aim);
      const blind = !!smoke && veiled(smoke, stats.bait, Math.hypot(marked.x - f.pos.x, marked.z - f.pos.z));
      const led = blind ? { ...steer, lock: false } : homing(f, stats, lure ?? { x: marked.x + cos * spot.x + sin * spot.z, y: spot.y, z: marked.z - sin * spot.x + cos * spot.z, vx: cos * track.speed, vz: -sin * track.speed }, steer);
      steer = led;
      if (led.lock && !readout.lock) noise('lock', v.set(f.pos.x, f.pos.y, f.pos.z));
      readout.lock = led.lock;
      readout.fooled = led.lock && !!lure;
      readout.smoke = blind;
    }
    // der Suchkopf zieht nie härter, als die Rakete aushält; der Spieler darf
    steer = easeOff(steer, hand, f, legs[f.leg ?? 0]!);
    const level = steer;
    if (torn.x || torn.y) steer = { x: Math.max(-1, Math.min(1, steer.x + torn.x)), y: Math.max(-1, Math.min(1, steer.y + torn.y)) };
    const ax = f.pos.x;
    const ay = f.pos.y;
    const az = f.pos.z;
    const hanging = !isFree(f);
    // die Taste, die sie abwirft, bremst nicht gleich
    if (hanging) input.letGo();
    const fuelled = f.phase === 'burn';
    const was = f.leg ?? 0;
    const steady = !f.loose;
    const quiet = f.coast ?? 0;
    const shut = !(f.brake ?? 0);
    stepFlight(f, legs, { ...steer, brake: input.brake }, STEP, Math.hypot(marked.x - f.pos.x, marked.z - f.pos.z));
    // fallen die Drallraketen mit ihrer Stufe ab, dreht sie langsam aus
    if (isFree(f) && !f.loose && (twist > 0.01 || legs[f.leg ?? 0]!.rolls)) whirl += (twist += ((legs[f.leg ?? 0]!.rolls ? 9 : 0) - twist) * (1 - Math.exp(-STEP / 0.5))) * STEP;
    if (f.fail) return comeApart(f, f.fail);
    flyHeads(level);
    if (f.loose && steady) {
      noise('flaps', v.set(f.pos.x, f.pos.y, f.pos.z));
      shake = Math.min(1, shake + 0.4);
      if (f.loose.fault.cause === 'snap') tearOff(f, legs[f.leg ?? 0]!.snap!.spot);
      else if (f.loose.fault.fins) tearOff(f, f.loose.fault.fins);
    }
    // kurz bevor etwas nachgibt, zittert und knarrt sie
    if ((f.strain ?? 0) > 0.3) {
      shake = Math.max(shake, 0.16 + 0.3 * f.strain!);
      if (!creaked) noise('flaps', v.set(f.pos.x, f.pos.y, f.pos.z), 0.6);
      creaked = true;
    } else if (!f.strain) creaked = false;
    if (shut && f.brake) noise('flaps', v.set(f.pos.x, f.pos.y, f.pos.z));
    if (tape) {
      const { samples } = tape;
      const lit = isFree(f) && hanging;
      tapeStep(tape, f, { x: track.x, y: marked.y + def.length * 0.03 + 1.5, z: track.z });
      if (lit) mark(tape, legs[f.leg ?? 0]!.speed ? 'Ignition' : 'No ignition');
      if (f.phase === 'empty' && fuelled && !lit) mark(tape, 'Burnout');
      if (f.loose && !f.loose.since) mark(tape, f.loose.fault.cause === 'snap' ? 'Side stack tore off' : 'Out of control');
      if (readout.lock && !tape.notes.some((n) => n.text === 'Lock-on')) mark(tape, 'Lock-on');
      if ((f.leg ?? 0) !== was && samples.length) mark(tape, partingOf(legs[was]!));
    }
    if (wing && isFree(f) && !whole) {
      path.push({ ...f, pos: { ...f.pos } });
      if (path.length > (wing * TRAIL) / STEP + 2) path.shift();
    }
    if (isFree(f)) {
      telemetry.speed = Math.max(telemetry.speed, f.speed);
      telemetry.flown = f.flown;
      closest = Math.min(closest, gapTo(track, def, f.pos, marked.y));
      follows(f);
      if (f.pos.y < SKIM.height) skim += Math.hypot(f.pos.x - ax, f.pos.z - az);
    }
    if ((f.leg ?? 0) !== was) {
      separate(f);
      // ohne Pause gezündet: durch den Gitterring oder als nächster Schritt
      const [old, now] = [legs[was]!, legs[f.leg ?? 0]!];
      if (!(f.coast ?? 0) && now.speed && (now.lit.some((i) => !old.lit.includes(i)) || now.racks?.lit.some((s) => !old.racks?.lit.some((o) => sameSpot(o, s))))) noise('ignite', v.set(f.pos.x, f.pos.y, f.pos.z));
    }
    if (quiet > 0 && (f.coast ?? 0) <= 0 && stats.speed) noise('ignite', v.set(f.pos.x, f.pos.y, f.pos.z));
    if (hanging && isFree(f)) {
      if (rail) {
        readPose(f, 0);
        booster?.drop(scene, direction(f), f.speed);
        trail?.stop();
        trail = null;
      }
      if (legs[f.leg ?? 0]!.speed) noise('ignite', v.set(f.pos.x, f.pos.y, f.pos.z));
    }
    if (stats.bus && isFree(f) && !f.loose && Math.hypot(marked.x - f.pos.x, marked.z - f.pos.z) <= stats.bus.at) return letGo(f);
    missile?.steer(steer.x, steer.y);
    const near = Math.hypot(f.pos.x - track.x, f.pos.z - track.z) < def.length + 20;
    if (near && f.pos.y < ship.height + 12) {
      const pose = { x: track.x, y: ship.group.position.y, z: track.z, heading: track.heading };
      const hit = sweepBoxes(toShip({ x: ax, y: ay, z: az }, pose), toShip(f.pos, pose), ship.boxes, hitMargin(def.length) + (stats.fuze === PROXIMITY ? BURST_GAP : 0));
      if (hit) return strike(snapToBoxes(hit, ship.boxes));
    }
    const other = guards.sweep({ x: ax, y: ay, z: az }, f.pos, stats.fuze === PROXIMITY ? BURST_GAP : 0);
    if (other) return strikeGuard(other.escort, other.local);
    for (const site of sites) {
      if (site.real || site.gone || Math.hypot(f.pos.x - site.x, f.pos.z - site.z) > def.length + 20 || f.pos.y > site.fort.height + 12) continue;
      const pose = { x: site.x, y: 0, z: site.z, heading: 0 };
      const hit = sweepBoxes(toShip({ x: ax, y: ay, z: az }, pose), toShip(f.pos, pose), site.fort.boxes, hitMargin(def.length));
      if (hit) return strikeMock(site, snapToBoxes(hit, site.fort.boxes));
    }
    if (f.pos.y > surface(f.pos.x, f.pos.z)) return;
    if (dry(f.pos.x, f.pos.z)) {
      // im Boden dicht neben einem Gebäude: die Druckwelle reicht noch hin
      const local = toShip(f.pos, { x: track.x, y: 0, z: track.z, heading: 0 });
      const spot = snapToBoxes(local, ship.boxes);
      const gap = Math.hypot(spot.x - local.x, spot.y - local.y, spot.z - local.z);
      if (gap < NEAR) return strike(spot, 0.75 * (1 - gap / NEAR) + 0.1);
    }
    splashDown(f);
  };

  /** Leere Stufe oder leere Zusätze fallen ab */
  /** Ein Seitenstapel reisst mitten in der Kurve ab, oder Flossen verlieren ihre Blätter */
  const tearOff = (f: Flight, spot: Spot | PartId) => {
    if (!missile) return;
    readPose(f, 0);
    missile.group.position.copy(pos);
    missile.group.quaternion.copy(quat).multiply(roll.setFromAxisAngle(v.set(0, 0, 1), f.roll + whirl));
    missile.group.updateMatrixWorld(true);
    const piece = typeof spot === 'object' ? missile.tear(spot) : missile.pluck(f.loose!.fault.section, spot);
    if (!piece) return;
    const at = piece.group.getWorldPosition(new Vector3());
    falling.add(piece, w.copy(dir).multiplyScalar(f.speed).setY(dir.y * f.speed - f.fall), v.copy(dir).negate());
    fx.sparks(at, 30, 22);
    fx.debris(at, 12, 0.5, 16);
    noise('release', at);
  };
  const separate = (f: Flight) => {
    stats = legs[f.leg!]!;
    if (!missile) return;
    readPose(f, 0);
    missile.group.position.copy(pos);
    missile.group.quaternion.copy(quat).multiply(roll.setFromAxisAngle(v.set(0, 0, 1), f.roll + whirl));
    missile.group.updateMatrixWorld(true);
    const joint = missile.nozzle.clone();
    const piece = missile.shed();
    if (!piece) return;
    if (piece.side) telemetry.boosts++;
    else telemetry.stages++;
    if (!piece.side) joint.z -= piece.length;
    missile.group.localToWorld(joint);
    falling.add(piece, w.copy(dir).multiplyScalar(f.speed).setY(dir.y * f.speed - f.fall), v.copy(dir).negate());
    fx.sparks(joint, piece.side ? 8 : 20, piece.side ? 8 : 14);
    if (!piece.side) fx.muzzle(joint, v.copy(dir).negate(), false);
    noise('release', joint);
    shake = Math.min(1, shake + (piece.side ? 0.15 : 0.35));
  };

  /** Der Mehrfachträger lässt los: Er fällt mit allem dahinter weg, und jeder Kopf fliegt für sich */
  const letGo = (f: Flight) => {
    const { bus } = stats;
    if (!bus || !missile || !design) return;
    poseMissile(f, 0);
    missile.group.updateMatrixWorld(true);
    const at = missile.group.localToWorld(v.copy(missile.noseCamera)).clone();
    const vel = w.copy(dir).multiplyScalar(f.speed).setY(dir.y * f.speed - f.fall).clone();
    const rest = missile.cut(1, design.length - 1);
    if (rest) falling.add(rest, vel, dir.clone().negate());
    scene.remove(missile.group);
    missile.dispose();
    const [nose, tray] = design;
    const seats = seatsOf(tray!.id);
    const bodies = seats.map(({ scale }) => {
      const body = createMissile([{ ...nose!, fins: [] }]);
      body.group.scale.set(scale, scale, 0.5 + scale / 2);
      // Leuchtspur am Boden, damit man die Köpfe von hinten sieht
      const light = new Mesh(TRACER, GLOW);
      light.position.z = body.nozzle.z + 0.015;
      body.group.add(light);
      scene.add(body.group);
      return body;
    });
    const [right, up] = [new Vector3(1, 0, 0).applyQuaternion(quat), new Vector3(0, 1, 0).applyQuaternion(quat)];
    const flights = headings(bus.n).map((turn, i): Flight => {
      const spot = at.clone().addScaledVector(right, seats[i]!.x).addScaledVector(up, seats[i]!.y);
      return { ...f, pos: { x: spot.x, y: spot.y, z: spot.z }, yaw: f.yaw + turn, speed: f.speed * (i ? EAGER : 1), phase: 'empty', leg: 0, strain: 0, brake: 0, coast: 0 };
    });
    whole = legs;
    legs = [{ ...headStats(stats), stage: 0, lit: [], balance: legs[f.leg ?? 0]!.balance }];
    stats = legs[0]!;
    dropHeads();
    Object.assign(f, flights[0]);
    missile = bodies[0]!;
    heads = flights.slice(1).map((flight, i) => ({ f: flight, body: bodies[i + 1]! }));
    trail?.stop();
    trail = null;
    readout.lock = readout.fooled = readout.smoke = readout.silent = false;
    fx.sparks(at, 24, 16);
    fx.muzzle(at, v.copy(dir).negate(), false);
    noise('release', at);
    shake = Math.min(1, shake + 0.4);
    if (tape) mark(tape, 'Warheads away');
  };
  /** Der gelenkte Kopf ist abgeschossen: Den nächsten übernehmen, wenn noch einer fliegt */
  const takeOver = (): boolean => {
    const next = heads.shift();
    if (!next || !missile) return false;
    dropHead(missile);
    missile = next.body;
    flight = next.f;
    arrived++;
    if (flak) flak.hull = HULL;
    hush = 0.6;
    torn.x = torn.y = readout.torn = 0;
    if (tape) mark(tape, 'Warhead lost');
    return true;
  };
  /** Ein Schritt für die anderen Köpfe; steer wirkt auf alle gleich */
  const flyHeads = (steer: { x: number; y: number }) => {
    if (!heads.length || !track || !ship || !def) return;
    heads = heads.filter(({ f, body }) => {
      const was = { ...f.pos };
      stepFlight(f, legs, steer, STEP);
      if (!arrive(was, f)) return true;
      arrived++;
      dropHead(body);
      return false;
    });
  };
  /** Ist dieser Kopf irgendwo eingeschlagen? */
  const arrive = (was: { x: number; y: number; z: number }, f: Flight): boolean => {
    if (!track || !ship || !def) return true;
    const gap = stats.fuze === PROXIMITY ? BURST_GAP : 0;
    const note = (r: ReturnType<typeof hurt>) => {
      if (!r) return;
      struck.n++;
      struck.damage += r.damage;
      if (!struck.zone || struck.zone === 'hull') struck.zone = r.zone;
      shake = 1;
    };
    if (Math.hypot(f.pos.x - track.x, f.pos.z - track.z) < def.length + 20 && f.pos.y < ship.height + 12) {
      const pose = { x: track.x, y: ship.group.position.y, z: track.z, heading: track.heading };
      const hit = sweepBoxes(toShip(was, pose), toShip(f.pos, pose), ship.boxes, hitMargin(def.length) + gap);
      if (hit) {
        note(hurt(snapToBoxes(hit, ship.boxes), 1, f));
        return true;
      }
    }
    const other = guards.sweep(was, f.pos, gap);
    if (other) {
      const r = hurtGuard(other.escort, other.local, f);
      if (!struck.guard || r.out) struck.guard = { ...r, e: other.escort };
      return true;
    }
    if (f.pos.y > surface(f.pos.x, f.pos.z)) return false;
    const at = new Vector3(f.pos.x, surface(f.pos.x, f.pos.z), f.pos.z);
    const size = Math.min(12, 3 + stats.damage / 32);
    if (dry(f.pos.x, f.pos.z)) {
      const local = toShip(f.pos, { x: track.x, y: 0, z: track.z, heading: 0 });
      const spot = snapToBoxes(local, ship.boxes);
      const off = Math.hypot(spot.x - local.x, spot.y - local.y, spot.z - local.z);
      if (off < NEAR) note(hurt(spot, 0.75 * (1 - off / NEAR) + 0.1, f));
      else {
        noise('blast', at, size);
        fx.explosion(at, size, { brief: true });
        fx.debris(at, 20, 0.4, 12 + size);
      }
      return true;
    }
    noise('splash', at, size);
    fx.splash(at, 8 + size * 1.4);
    fx.explosion(at, size * 0.45, { water: true });
    env.addFoam(at.x, at.z, 4 + size);
    return true;
  };

  /** Schiff oder Küste aufstellen; nach einem Umbau in der Werft entsteht das Schiff neu */
  const baseFor = (from: Post): OwnShip => {
    const kind = from.pad === 'coast' || from.pad === 'sub' ? from.pad : 'ship';
    const key = kind !== 'ship' ? '' : JSON.stringify(from.refits ?? {});
    let base = bases.get(kind);
    if (base && base.key !== key) {
      scene.remove(base.site.group);
      base.site.dispose();
      base = undefined;
    }
    if (!base) {
      base = { site: kind === 'coast' ? createShoreBattery() : kind === 'sub' ? createOwnBoat() : createOwnShip(from.refits), key };
      bases.set(kind, base);
      scene.add(base.site.group);
    }
    for (const b of bases.values()) b.site.group.visible = b === base;
    return base.site;
  };
  /** Rakete auf die Schiene, mit Vorhalt auf den Kurs des Ziels gedreht */
  const shootFromDeck = (parts: Design, site: OwnShip, course: Track): boolean => {
    const eta = LOAD + Math.hypot(course.x, course.z) / Math.max(60, reach / legs.reduce((n, l) => n + l.range / Math.max(1, l.speed), 0));
    bearing = Math.atan2(-(course.x + Math.cos(course.heading) * course.speed * eta), -(course.z - Math.sin(course.heading) * course.speed * eta));
    flight = launchFromRamp(bearing, site.sink);
    carry = LOAD;
    site.warn(true);
    noise('horn', v.set(0, 5, 0));
    swing = { from: 0, time: carry, hold: 0.25 };
    releaseAt.set(0, RAMP.height - (site.sink ?? 0), 0);
    const rocket = createMissile(parts);
    missile = rocket;
    jut = jutOf(parts);
    scene.add(rocket.group);
    booster = createBooster();
    booster.group.position.copy(rocket.nozzle);
    rocket.group.add(booster.group);
    // Winkel vom Bug zum Ziel, Steuerbord positiv
    const off = -bearing - (post?.course ?? 0);
    site.aim(bearing, Math.atan2(Math.sin(off), Math.cos(off)));
    input.reset();
    readPose(flight, 0);
    look.copy(quat);
    blend = 0;
    wide = 1;
    shake = 0;
    card = false;
    phase = 'fly';
    frameWatch();
    return true;
  };

  const flyCamera = (dt: number) => {
    if (!flight || !missile) return;
    const close = readout.distance < flight.speed * 2.6;
    const nose = !swim && isFree(flight) && !flight.loose && (view === 'nose' || (view === 'auto' && close && !stats.bus && !whole));
    readout.nose = nose;
    blend += Math.sign((nose ? 1 : 0) - blend) * Math.min(Math.abs((nose ? 1 : 0) - blend), dt / 0.5);
    const b = smooth(blend);

    // Verfolger: dreht etwas verzögert nach
    look.slerp(quat, 1 - Math.exp(-dt / 0.13));
    dip += ((swim ? 1 : 0) - dip) * (1 - Math.exp(-dt * 3));
    // mehrere Köpfe: etwas zurückbleiben, damit alle ins Bild passen
    fanned += ((whole ? 1 : 0) - fanned) * (1 - Math.exp(-dt * 2.4));
    from.set(0, 2.5 + 8.5 * dip + 1.4 * fanned, missile.length * 0.5 + 7.5 + 19 * dip + 7 * fanned).applyQuaternion(look);
    let side = 0;
    // erst Flugzeug und Rakete zeigen, nach der Zündung aufschliessen
    if (rail ? flight.time > 0.55 : flight.phase !== 'drop') wide = Math.max(0, wide - dt / 1.4);
    const { jet } = carrier;
    if (wide > 0 && jet && !rail) {
      const far = Math.max(15, (jet.span * 0.5 + 2.2) / halfWidth()) + jet.length * 0.3;
      side = swing.from * smooth(Math.min(1, Math.max(0, (carry - swing.hold) / (swing.time - swing.hold))));
      // um die Rumpfmitte drehen (Horizont bleibt gerade), am Anfang tiefer, damit man unter den Flügel sieht
      const x = -jet.hardpoint.x;
      v.set((camera.aspect < 1 ? 0 : 2.6) - x, 1.1 - side * 1.6, far).applyQuaternion(look).applyAxisAngle(UP, side);
      v.add(w.set(x, 0, 0).applyQuaternion(look));
      from.lerp(v, smooth(wide));
    }
    from.add(pos);
    // Nase: fest an der Rakete
    roll.setFromAxisAngle(v.set(0, 0, 1), flight.roll * 0.55);
    w.copy(missile.noseCamera).applyQuaternion(quat).add(pos);
    camera.position.lerpVectors(from, w, b);
    // im Bogen über die Rakete, nie hindurch
    camera.position.add(v.set(0, Math.sin(Math.PI * b) * 2.3, 0).applyQuaternion(quat));
    // knapp über den Wellen nicht untertauchen
    camera.position.y = Math.max(camera.position.y, surface(camera.position.x, camera.position.z) + 0.9);
    camera.quaternion.copy(look).slerp(quat, b);
    if (side) camera.quaternion.premultiply(turned.setFromAxisAngle(UP, side));
    camera.quaternion.multiply(roll.slerp(IDENTITY, 1 - (0.25 + 0.75 * b)));
    if (dip > 0.01) camera.rotateX(-0.17 * dip);
    if (rail && own && wide > 0) {
      // vom Achterdeck aus zusehen, dann der Rakete nachfliegen
      const k = smooth(wide);
      own.lookout(camera.aspect, carry > 0 ? 1 - carry / swing.time : 1, w);
      camera.position.lerp(w, k);
      m4.lookAt(camera.position, v.copy(pos).addScaledVector(dir, 1.5), UP);
      camera.quaternion.slerp(turned.setFromRotationMatrix(m4), k);
    }
    missile.group.visible = b < 0.9 && !swim;
    const rumble = 0.0016 * flight.speed / 130 * (0.4 + b);
    // Treffer der Flak rütteln
    const jolt = shake * shake * 0.045;
    camera.rotateX(Math.sin(time * 71) * rumble + Math.sin(time * 43) * jolt);
    camera.rotateY(Math.sin(time * 57 + 1) * rumble + Math.sin(time * 37 + 2) * jolt * 0.7);
    camera.rotateZ(Math.sin(time * 31 + 1) * jolt * 0.6);
  };

  /** Zeitlupe: die letzten Meter vor dem Schiff und der Moment danach */
  const slowDown = (dt: number) => {
    let near = false;
    if (phase === 'fly' && flight && ship && track && def && carry <= 0 && isFree(flight) && !calm.matches) {
      const d = direction(flight);
      const ahead = flight.speed * 0.16;
      if (Math.hypot(flight.pos.x - track.x, flight.pos.z - track.z) < def.length + ahead + 10) {
        const pose = { x: track.x, y: ship.group.position.y, z: track.z, heading: track.heading };
        const to = { x: flight.pos.x + d.x * ahead, y: flight.pos.y + d.y * ahead - flight.fall * 0.16, z: flight.pos.z + d.z * ahead };
        near = !!sweepBoxes(toShip(flight.pos, pose), toShip(to, pose), ship.boxes, hitMargin(def.length));
      }
    }
    tempo = near ? 0.32 : Math.min(1, tempo + dt * 5);
  };

  const watchCamera = (dt: number) => {
    watch.angle += dt * 0.055;
    if (watch.ship && track && def) {
      // dem Schiff langsam nachführen
      v.set(track.x, marked.y + Math.min(8, def.length * 0.06), track.z);
      watch.at.lerp(v, 1 - Math.exp(-dt / 1.4));
    }
    camera.position.set(
      watch.at.x + Math.sin(watch.angle) * watch.radius,
      0,
      watch.at.z + Math.cos(watch.angle) * watch.radius
    );
    camera.position.y = Math.max(watch.lift, surface(camera.position.x, camera.position.z) + (land ? 5 : 2.5));
    v.copy(watch.at);
    v.y += watch.radius * (camera.aspect < 1 ? -0.12 : 0.1);
    camera.lookAt(v);
    const s = shake * shake * 0.03;
    camera.rotateX(Math.sin(time * 47) * s);
    camera.rotateZ(Math.sin(time * 39 + 2) * s * 0.6);
  };

  const project = (p: Vector3, out: { x: number; y: number }): boolean => {
    w.copy(p).applyMatrix4(camera.matrixWorldInverse);
    const behind = w.z > -0.01;
    w.applyMatrix4(camera.projectionMatrix);
    out.x = (w.x * 0.5 + 0.5) * width;
    out.y = (-w.y * 0.5 + 0.5) * height;
    return behind;
  };

  const light = (wanted: Mood, where: RegionId = 'home') => {
    if (`${wanted} ${where}` === mood) return;
    mood = `${wanted} ${where}`;
    env.setMood(wanted, where);
    const { sun, power, sky, ground, fill } = env.weather;
    // Rauch hat die Farbe des Lichts; Faktoren so, dass der Abend bleibt, wie er war
    fx.setLight(env.sunDirection, shade.setRGB(...sun).multiplyScalar(power * 0.58), ambient.setRGB(...sky).multiplyScalar(fill * 0.72), floor.setRGB(...ground).multiplyScalar(fill * 0.48));
  };

  /** diese Rakete kommt an den Träger */
  const load = (parts: Design) => {
    design = parts;
    legs = legsOf(design);
    // warmes oder kaltes Wasser, Asche in der Luft: der Suchkopf sieht anders weit
    const sight = { flare: region?.heat ?? 1, chaff: region?.radar ?? 1 };
    for (const l of legs) if (l.bait && l.lock) l.lock *= sight[l.bait];
    stats = legs[0]!;
    reach = legs.reduce((n, l) => n + l.range, 0);
  };
  const battle: Battle = {
    scene,
    camera,
    stage: { scene, env, fx, light },
    get phase() { return phase; },
    get mission() { return mission; },
    readout, telemetry,
    get tape() { return tape; },
    onImpact: () => {},
    onNext: () => {},
    onNoise: () => {},
    peace: false,
    prepare: (next) => carrier.prepare(next, livery?.(next.tier)),
    film(through = camera) {
      const { exposure, color, rain } = env.weather;
      // Sonne auf dem Schirm; am Rand und dahinter laufen die Strahlen aus
      w.copy(env.sunDirection).multiplyScalar(1000).add(through.position).applyMatrix4(through.matrixWorldInverse);
      const ahead = -w.z;
      w.applyMatrix4(through.projectionMatrix);
      const out = Math.max(Math.abs(w.x), Math.abs(w.y));
      film.sun.set(w.x * 0.5 + 0.5, w.y * 0.5 + 0.5, ahead > 0 ? 0.34 * Math.max(0, Math.min(1, (1.7 - out) / 0.9)) : 0);
      thermal.value.set(0, 1, 0);
      if (phase === 'recon') return Object.assign(film, { exposure, color: 0, rain: 0, tv: 0.8, torn: 0, eye: 0, heat: 0, flakes: 0 });
      const nose = phase === 'fly' ? smooth(Math.max(0, blend * 2 - 1)) : 0;
      // Wärmesucher sehen Maschinen, nicht Farben: Eine Attrappe aus Sperrholz bleibt dunkel
      const heat = stats.bait === 'flare' ? nose : 0;
      // der Fernsehkopf regelt nach: je dunkler das Wetter, desto kräftiger
      const glare = env.weather.fog[1] * exposure;
      const eye = nose - heat;
      thermal.value.set(heat, 1 / exposure, eye * 0.5 * Math.max(0, Math.min(1, (0.34 - glare) / 0.24)));
      return Object.assign(film, { exposure, color, heat, flakes: env.weather.flakes ?? 0, rain: rain > 0.9 ? 1 : 0, tv: nose, eye, gain: 1.4 / Math.sqrt(Math.max(0.03, glare)), torn: nose * Math.max(0, 1 - readout.distance / 45) });
    },
    begin(shipDef, parts, next, from, wanted = 'dusk', range = false, attack = { run: 'level', salvo: 1 }) {
      battle.leave();
      region = !post && !range && attack.region ? regionById(attack.region) : null;
      light(wanted, region?.id);
      post = from ?? null;
      jetDef = next;
      rail = !!post && post.pad !== 'hangar';
      if (!rail) carrier.prepare(next, livery?.(next.tier));
      run = post || range ? 'level' : runFor(shipDef.id, attack.run);
      salvo = post || range ? 1 : attack.salvo;
      def = shipDef;
      load(parts);
      mission = newMission(shipDef);
      const side = Math.random() < 0.5 ? 1 : -1;
      track = startTrack(shipDef, side, (Math.random() - 0.5) * 0.7);
      tape = range ? newTape() : null;
      if (range) {
        mission.left = mission.issued = 1;
        track.speed = 0;
      }
      if (post) {
        Object.assign(mission, { hp: post.hp, left: 1, issued: 1, ...(post.hurt && { damage: copyDamage(post.hurt) }) });
        Object.assign(track, { x: post.x, z: post.z, heading: post.heading, course: post.heading, speed: post.speed });
        if (rail) own = baseFor(post);
      }
      land = isLand(shipDef.id) ? shipDef.id : null;
      let boat: Ship;
      if (isLand(shipDef.id)) {
        const { id } = shipDef;
        const { spots } = SHORES[id];
        const real = Math.floor(Math.random() * spots.length);
        coast = createCoast(id, real);
        scene.add(coast.group);
        // auf dem Testgelände ohne Attrappen
        let mocks = 0;
        sites = spots.flatMap((p, i) => (i === real || !range ? [{ ...p, real: i === real, gone: false, fort: createFort(id, i === real ? 0 : ++mocks % 2 ? 1 : 2) }] : []));
        for (const p of sites) {
          p.fort.place(p.x, p.z, 0, time);
          if (!p.real) scene.add(p.fort.group);
        }
        Object.assign(track, { ...spots[real]!, heading: 0, course: 0 });
        boat = fort = sites.find((p) => p.real)!.fort;
      } else {
        boat = createShip(shipDef.id, post?.dress ?? (shipDef.flag ? FLAGSHIP : undefined));
        if (region) {
          if (!views.has(region.id)) views.set(region.id, createScenery(region.id));
          scenery = views.get(region.id)!;
        }
        if (scenery) {
          scenery.look(env.weather);
          scene.add(scenery.group);
        }
      }
      ship = boat;
      Object.assign(marked, { x: track.x, y: land ? levelOf(land) : 0, z: track.z, heading: track.heading, site: sites.findIndex((p) => p.real) });
      scene.add(boat.group);
      sinking = false;
      flak = newFlak(range || (post && !post.armed) ? 'dinghy' : shipDef.id);
      readout.armed = flak.guns.length > 0;
      // nur im richtigen Einsatz: Begleiter, Abfangraketen, startende Jets
      battery = newBattery(post || range ? null : shipDef.id);
      broadside.begin(range || (post && !post.armed) ? null : shipDef.id);
      view = 'auto';
      time = 20 + Math.random() * 60;
      bearing = post ? Math.atan2((post.jet?.x ?? 0) - post.x, (post.jet?.z ?? 0) - post.z) : (Math.random() - 0.5) * 0.5;
      boat.place(track.x, track.z, track.heading, time);
      if (!post && !range) {
        guards.begin(shipDef.guards ?? GUARDS[shipDef.id] ?? [], track, bearing, flak.body);
        deck.begin(shipDef.id);
      }
      leak.set(0, 0, 0);
      // alte Treffer rauchen noch
      for (const h of mission.damage.hits.slice(-3)) {
        boat.hit(leak.set(h.x, h.y, h.z), 0.25, fx);
        for (const i of mission.damage.dead) if (flak.guns[i]) flak.guns[i].dead = true;
      }
      if (sites.length < 2) return void battle.shoot();
      // erst nachsehen, was echt ist
      drone.begin(sites, marked.y);
      input.reset();
      phase = 'recon';
      frameWatch();
    },
    get sites() { return sites; },
    get marked() { return marked.site; },
    mark(i) {
      const site = sites[i];
      if (!site || site.gone) return;
      Object.assign(marked, { x: site.x, z: site.z, site: i });
      if (phase === 'recon') battle.shoot();
    },
    drone,
    get wing() { return wing; },
    get salvo() { return salvo; },
    shoot(other, many = salvo) {
      if (!mission || !def || !track || !design) return false;
      const parts = other ?? design;
      // Raketentorpedos fallen einzeln
      const n = statsOf(parts).effect === 'torpedo' ? 1 : salvoFor((salvo = many), jetDef, mission.left);
      const first = !mission.shots.length;
      if (!fire(mission, n)) return false;
      dropMissile();
      dropWing();
      late = [];
      hush = 0;
      whirl = twist = 0;
      if (other) load(other);
      stats = legs[0]!;
      Object.assign(telemetry, { speed: 0, flown: 0, stages: 0, boosts: 0, hit: false, damage: 0, sunk: false, homing: false });
      readout.lock = readout.fooled = false;
      lures = newLures((post || tape) && !readout.armed ? 'dinghy' : def.id, Math.random() < 0.5 ? 1 : -1);
      if (flak) resetFlak(flak);
      guards.reset();
      if (battery) {
        interceptors.clear();
        battery.out.length = 0;
        if (!tape && !post) refill(battery, def.id);
      }
      floats.forEach((x) => x.veil.stop());
      floats = [];
      smoke = newSmoke(post || tape ? null : def.id, Math.random() < 0.5 ? 1 : -1);
      emcon = newEmcon();
      broadside.reset();
      readout.silent = readout.wall = false;
      skim = 0;
      closest = Infinity;
      trace = newTrace();
      readout.smoke = false;
      readout.sam = null;
      torn.x = torn.y = readout.torn = 0;
      if (rail && own) return shootFromDeck(design, own, track);
      scenery?.place(track.x, track.z, track.heading);
      const drop = dropOf(run, def, marked.y);
      // aus der Zentrale gerufen: so nah, wie es dort angesagt war
      if (post) drop.distance = dropFrom(reachOf(reach));
      flight = launch(drop.distance, bearing, jetDef.speed);
      carry = first ? CARRY : CARRY_NEXT;
      swing = { from: first ? 1 : 0.5, time: carry, hold: 0.25 };
      if (run === 'low') {
        // der Anflug beginnt weiter draussen und dauert, bis man abwirft
        const gap = runIn(jetDef.speed);
        aside = 0;
        carry = LOW.time;
        swing = { from: first ? 1 : 0.5, time: LOW.time, hold: LOW.time - 2.4 };
        flight.yaw = bearing;
        Object.assign(flight.pos, { x: marked.x + Math.sin(bearing) * gap, y: drop.altitude, z: marked.z + Math.cos(bearing) * gap });
      } else {
        // flacher Sinkflug auf das Ziel zu, damit es vor der Rakete zu sehen ist
        flight.pitch = -Math.atan2(drop.altitude, drop.distance) * 0.75;
        releaseAt.set(marked.x + Math.sin(bearing) * drop.distance, drop.altitude, marked.z + Math.cos(bearing) * drop.distance);
        carryOn(flight);
      }
      const rocket = createMissile(design);
      missile = rocket;
      jut = jutOf(design);
      scene.add(rocket.group);
      wing = n - 1;
      spares = Array.from({ length: wing }, () => createMissile(design!));
      for (const m of spares) scene.add(m.group);
      input.reset();
      readPose(flight, 0);
      look.copy(quat);
      blend = 0;
      wide = 1;
      shake = 0;
      card = false;
      phase = 'fly';
      useLens();
      frameWatch();
      return true;
    },
    subject() {
      if (phase === 'fly' && flight && missile) return carry > 0 && carrier.jet && run !== 'low' && !rail ? { at: carrier.jet.group.position, size: carrier.jet.span * 0.8 } : { at: missile.group.position, size: missile.length };
      if (def && ship) return { at: v.copy(ship.group.position).setY(marked.y + Math.min(8, def.length * 0.05)), size: Math.max(9, def.length * 0.55) };
      return { at: watch.at, size: 30 };
    },
    floor: (x, z) => surface(x, z) + 0.7,
    still(through) {
      // aus der Sicht der Spitze war die Rakete selbst unsichtbar
      if (phase === 'fly' && missile && !swim) missile.group.visible = true;
      env.update(time, 0, through);
      fx.update(time, 0, through);
    },
    dropNow() {
      if (phase === 'fly') release();
    },
    makeRoom() {
      card = true;
      frameWatch();
    },
    toggleCamera() {
      if (phase !== 'fly' || carry > 0) return;
      view = readout.nose ? 'chase' : 'nose';
    },
    update(dt) {
      if (!ship || !track || !def) return;
      const boat = ship;
      const course = track;
      const type = def;
      dt = Math.min(dt, 0.1);
      slowDown(dt);
      rest += dt;
      while (rest >= STEP) {
        step();
        rest -= STEP;
      }
      boat.place(course.x, course.z, course.heading, time);
      flak?.guns.forEach((g, i) => boat.aimGun(i, g.aim, g.lift));
      broadside.aim(boat);
      boat.update(time, dt, shipFx);
      for (const s of sites) if (!s.real) s.fort.update(time, dt, fx);
      coast?.update(time);
      scenery?.update(time);
      guards.update(time, dt, shipFx);
      interceptors.update(rest, time);
      deck.update(boat, course.heading, time, dt, !sinking && (mission?.hp ?? 0) > type.hp * 0.45);
      rafts.update(time, dt);
      if (!land) env.setWake(course.x, course.z, course.heading, type.length, type.beam, (course.speed / type.speed) * (1 - boat.sunk));
      if (carry > 0 && !rail) hangJet(rest);
      if (!rail) carrier.show(rest, time);
      own?.update(time, dt);
      if (booster?.update(dt, (at) => surface(at.x, at.z))) fx.splash(booster.group.position, 7);
      falling.update(dt, surface, (at, size) => (dry(at.x, at.z) ? fx.debris(at, 8, 0.3, 7) : fx.splash(at, size)));
      const { jet } = carrier;
      if (rail && phase === 'fly' && wide > 0) env.focusShadow(v.set(0, 5, 0), 26);
      else if (carrier.near && jet) env.focusShadow(jet.group.position, jet.length * 0.75);
      else if (phase === 'recon') env.focusShadow(v.set(drone.at.x + 10, marked.y, drone.at.z), 125);
      else if (land) env.focusShadow(v.set(phase === 'fly' ? marked.x : watch.at.x, marked.y, phase === 'fly' ? marked.z : watch.at.z), type.length * 0.62 + 22);
      else env.focusShadow(boat.group.position, type.length * 0.7 + 10);
      shake = Math.max(0, shake - dt * 0.7);

      const rocket = missile;
      if (phase === 'fly' && flight && rocket) {
        for (const h of heads) {
          readPose(h.f, rest);
          h.body.group.position.copy(pos);
          h.body.group.quaternion.copy(quat);
        }
        poseMissile(flight, rest);
        // die Kette zieht die Rakete auf der Schiene nach vorn
        if (rail && carry > 0) rocket.group.position.addScaledVector(dir, -slideOf(rocket.nozzle.z) * (1 - smooth(Math.min(1, (LOAD - carry) / (LOAD * 0.45)))));
        // Seitenstapel unter dem Rumpf: höher auf die Schiene, nach dem Start sinkt sie auf ihre Bahn
        if (rail && jut.under) rocket.group.position.addScaledVector(v.set(0, 1, 0).applyQuaternion(rocket.group.quaternion), jut.under * (carry > 0 ? 1 : 1 - smooth(Math.min(1, flight.time / 0.9))));
        rocket.settle(dt);
        // ausser Kontrolle stottert der Antrieb und geht aus
        const sputter = flight.loose ? Math.max(0, 1 - flight.loose.since / 0.9) * (0.6 + 0.4 * Math.sin(time * 47)) : 1;
        const thrust = sputter * (!swim && legs[flight.leg ?? 0]!.speed && flight.phase === 'burn' && !((flight.coast ?? 0) > 0) ? Math.min(1, (flight.time - (flight.ramp ? BOOST_TIME : DROP_TIME)) / 0.25) : 0);
        const lift = !swim && flight.phase === 'boost' && carry <= 0 ? Math.min(1, flight.time / 0.12) : 0;
        rocket.setThrust(thrust, time);
        booster?.setThrust(lift, time);
        // Klappflügel gehen auf, sobald der Jet weg ist
        rocket.unfold(carry > 0 ? 0 : 1 - (1 - Math.min(1, Math.max(0, (flight.time - 0.42) / 0.38))) ** 2);
        rocket.brake(flight.brake ?? 0);
        // die anderen der Salve hängen daneben und bleiben nach dem Abwurf zurück
        spares.forEach((m, i) => {
          const back = carry > 0 ? 0 : flight!.time;
          m.group.visible = back < 2.6 && !(flight!.leg ?? 0);
          if (!m.group.visible) return;
          const side = (i % 2 ? -1 : 1) * (0.17 + 0.09 * Math.floor(i / 2)) * (carrier.jet?.span ?? 12) * (i === 2 ? -1 : 1);
          m.group.quaternion.copy(rocket.group.quaternion);
          m.group.position.copy(rocket.group.position).add(v.set(side * (1 + back * 0.5), 0.35 - back * 0.5, 0.4 + back * back * (2.4 + i)).applyQuaternion(rocket.group.quaternion));
        });
        if (thrust > 0 || lift > 0) {
          trail ??= fx.emitter('trail', lift > 0 ? 1.7 : 1);
          trail.position.copy(rocket.nozzle);
          if (lift > 0 && booster) trail.position.z += booster.length;
          trail.position.applyQuaternion(rocket.group.quaternion).add(pos);
          trail.strength = Math.max(thrust, lift);
          // erst ab dem ersten rechten Treffer sichtbar
          trail.soot = flak ? Math.min(1, Math.max(0, (HULL - flak.hull - 15) / 45)) : 0;
        } else if (trail) {
          trail.stop();
          trail = null;
        }
        readout.distance = Math.hypot(pos.x - marked.x, pos.y - marked.y, pos.z - marked.z);
        readout.swim = !!swim;
        readout.heads = whole ? heads.length + arrived + 1 : 0;
        readout.fuel = swim ? swim.left / SWIM.reach : Math.max(0, 1 - flight.flown / reach);
        readout.empty = !swim && flight.phase === 'empty';
        readout.brake = !swim && legs[flight.leg ?? 0]?.brake ? (flight.brake ?? 0) : null;
        readout.carried = carry > 0.2;
        readout.run = run === 'low' && !post && carry > 0;
        readout.wing = wing;
        readout.hull = flak ? flak.hull / HULL : 1;
        readout.strain = flight.loose ? 0 : flight.strain ?? 0;
        readout.height = Math.max(0, pos.y);
        readout.hidden = isFree(flight) && carry <= 0 ? hiddenAt(pos.y) : 0;
        flyCamera(dt);
      } else if (phase === 'recon') {
        camera.fov = DRONE.fov;
        camera.updateProjectionMatrix();
        drone.pose(camera, time);
      } else watchCamera(dt);

      camera.updateMatrixWorld();
      env.update(time, dt, camera);
      fx.update(time, dt, camera);

      v.set(marked.x, marked.y + type.length * 0.05, marked.z);
      readout.target.behind = project(v, readout.target);
      const dist = Math.max(1, camera.position.distanceTo(v));
      readout.target.size = ((type.length * 0.5) / dist / Math.tan((camera.fov * Math.PI) / 360)) * height * 0.5;
      if (flight) project(v.copy(pos).addScaledVector(dir, Math.max(200, readout.distance)), readout.aim);
      const hunter = flight && battery?.out.find((s) => !s.lost);
      if (hunter && flight) {
        const spot = (readout.sam ??= { x: 0, y: 0, behind: false, distance: 0 });
        spot.distance = v.set(hunter.pos.x, hunter.pos.y, hunter.pos.z).distanceTo(pos);
        spot.behind = project(v, spot);
      } else readout.sam = null;
    },
    resize(w2, h2) {
      width = w2;
      height = h2;
      camera.aspect = w2 / h2;
      camera.fov = lens();
      camera.updateProjectionMatrix();
      frameWatch();
    },
    async warmUp() {
      camera.position.set(0, 60, 200);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const m = createMissile(STARTER);
      const s = createShip('dinghy');
      s.place(0, 0, 0, 0);
      m.group.position.set(0, 40, 100);
      m.setThrust(1, 0);
      scene.add(m.group, s.group);
      const { jet } = carrier;
      if (jet) {
        jet.group.visible = true;
        jet.group.position.set(0, 50, 100);
        jet.setThrottle(1.5, 0);
      }
      fx.explosion(v.set(0, 5, 0), 6, { water: true });
      fx.debris(v, 4, 0.5, 5);
      fx.update(0, 0.05, camera);
      env.update(0, 0.05, camera);
      await renderer.compileAsync(scene, camera);
      renderer.render(scene, camera);
      fx.clear();
      scene.remove(m.group, s.group);
      carrier.hide();
      // s bleibt bestehen: hält den übersetzten Schiffs-Schattierer am Leben
      m.dispose();
    },
    where: () => (track ? { x: track.x, z: track.z } : null),
    abort() {
      if (phase !== 'fly' || !flight || carry > 0 || !isFree(flight)) return;
      shotDown(flight, 'abort');
    },
    ear() {
      const { jet, near } = carrier;
      const flying = phase === 'fly' && !!flight;
      if (phase === 'recon') return { place: 'battle', tier: 0, jet: drone.done ? Infinity : 60, thrust: 0, speed: 0, nose: 0, tense: false };
      return {
        place: 'battle', tier: jetDef.tier,
        jet: jet && near ? camera.position.distanceTo(jet.group.position) : Infinity,
        thrust: flying && !swim && carry <= 0 && (flight!.phase === 'burn' || flight!.phase === 'boost') ? 1 : 0,
        speed: flying ? flight!.speed : 0,
        nose: flying ? blend : 0,
        tense: flying && carry <= 0
      };
    },
    get envMap() { return env.envMap; },
    get carry() { return carry; },
    get tempo() { return tempo; },
    state: () => (phase === 'fly' && flight && track && def ? { flight, track, stats, def, guards: guards.list, marked, flak } : null),
    endFlight() {
      if (phase !== 'fly' || !track || !def) return;
      dropMissile();
      dropWing();
      carry = 0;
      carrier.hide();
      watch.ship = true;
      watch.at.set(track.x, marked.y + 2, track.z);
      watch.angle = seaward(bearing);
      blast = 0;
      phase = 'impact';
      frameWatch();
    },
    leave() {
      dropMissile();
      dropWing();
      late = [];
      thermal.value.set(0, 1, 0);
      falling.clear();
      guards.clear();
      interceptors.clear();
      deck.clear();
      rafts.clear();
      carry = 0;
      carrier.hide();
      card = false;
      for (const s of sites) if (!s.real) s.fort.dispose();
      sites = [];
      if (ship) {
        scene.remove(ship.group);
        ship.dispose();
      }
      coast?.dispose();
      coast = null;
      scenery?.group.removeFromParent();
      scenery = null;
      fort = null;
      land = null;
      Object.assign(marked, { x: 0, y: 0, z: 0, heading: 0, site: 0 });
      if (phase === 'recon') useLens();
      fx.clear();
      env.setWake(0, 0, 0, 1, 1, 0);
      if (own) {
        own.group.visible = false;
        own.warn(false);
      }
      post = null;
      ship = null;
      track = null;
      def = null;
      flak = null;
      lures = null;
      torches = [];
      battery = null;
      smoke = null;
      broadside.begin(null);
      floats = [];
      mission = null;
      phase = 'idle';
      rest = 0;
      tempo = 1;
      frameWatch();
    }
  };
  return battle;
}

const IDENTITY = new Quaternion();
const shade = new Color();
const ambient = new Color();
const floor = new Color();
