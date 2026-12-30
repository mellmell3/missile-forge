/**
 * Schnittstellen zwischen den Bausteinen. Einheiten: Meter, Sekunden, y = oben.
 * Schiff lokal:  +X Bug, +Y oben (0 = Wasserlinie), +Z Steuerbord, Ursprung mittschiffs.
 * Rakete lokal:  -Z Spitze (wie eine Kamera), Ursprung in der Mitte.
 */
import type { Camera, Color, Group, Object3D, PerspectiveCamera, Scene, Texture, Vector3, WebGLRenderer } from 'three';
import type { Box } from './core/flight.ts';
import type { Design, Loose, Section, Spot } from './core/design.ts';
import type { HotFire } from './core/hotfire.ts';
import type { Model } from './core/tunnel.ts';
import type { PartId, SectionId, Trim } from './core/parts.ts';
import type { JetTier } from './core/jets.ts';
import type { JetLook } from './core/livery.ts';
import type { Dress } from './core/dress.ts';
import type { ShipId } from './core/ships.ts';
import type { RegionId } from './core/regions.ts';
import type { Mood, Weather } from './world/moods.ts';

/** src/world/environment.ts → createEnvironment(renderer, scene) */
export interface Environment {
  /** Für PBR-Materialien; wird auch als scene.environment gesetzt */
  readonly envMap: Texture;
  sunDirection: Vector3;
  fogColor: Color;
  /** Tageszeit und Wetter wechseln (rechnet den Himmel neu, nur bei Änderung) */
  setMood(mood: Mood, region?: RegionId): void;
  readonly weather: Weather;
  /** Schattenbereich der Sonne um das Ziel legen */
  focusShadow(center: Vector3, radius: number): void;
  /** Schattenkarte: 0 = volle Grösse, ab 1 halb so breit */
  setLean(lean: number): void;
  /** Wellen so viel mal kleiner: 1 = offene See, mehr = geschützte Bucht */
  setFine(times: number): void;
  /** Kielwasser: jeden Frame setzen. strength 0…1, 0 = aus. */
  setWake(x: number, z: number, heading: number, length: number, beam: number, strength: number): void;
  /** Schaumfleck nach einem Einschlag im Wasser, verblasst selbst */
  addFoam(x: number, z: number, radius: number): void;
  update(time: number, dt: number, camera: Camera): void;
  dispose(): void;
}
export type CreateEnvironment = (renderer: WebGLRenderer, scene: Scene) => Environment;

export type EmitterKind = 'fire' | 'smoke' | 'trail' | 'steam' | 'flare' | 'fog';
export interface Emitter {
  /** Weltposition, jeden Frame vom Besitzer gesetzt */
  position: Vector3;
  /** 0 = aus, 1 = normal */
  strength: number;
  /** nur «trail»: 0 = weisse Abgase … 1 = schwarzer Rauch einer beschädigten Rakete */
  soot: number;
  /** hört auf zu erzeugen; vorhandene Teilchen laufen aus */
  stop(): void;
}
/** src/world/fx.ts → createFx(scene) */
export interface Fx {
  /**
   * size in Metern (Radius des Feuerballs): 4 = Schlauchboot, 25 = Fregatte.
   * brief = kurze Rauchsäule, für Treffer auf fahrenden Schiffen (deren eigener Rauch fährt mit)
   */
  explosion(at: Vector3, size: number, opts?: { water?: boolean; brief?: boolean }): void;
  /** Wassersäule, height in Metern */
  splash(at: Vector3, height: number): void;
  /** Trümmer fliegen im Bogen und klatschen ins Wasser */
  debris(at: Vector3, count: number, size: number, spread: number): void;
  sparks(at: Vector3, count: number, speed: number): void;
  /** Wolke glitzernder Metallstreifen, sinkt langsam */
  chaff(at: Vector3): void;
  emitter(kind: EmitterKind, size: number): Emitter;
  /** Leuchtspur mit fester Flugzeit; heavy = grosses Geschütz */
  tracer(at: Vector3, velocity: Vector3, life: number, heavy: boolean): void;
  /** Mündungsfeuer in Schussrichtung (Einheitsvektor) */
  muzzle(at: Vector3, direction: Vector3, heavy: boolean): void;
  /** Abgasstoss eines festgehaltenen Antriebs: count Ballen in Strahlrichtung, w = Breite der Düse */
  exhaust(at: Vector3, direction: Vector3, w: number, count: number): void;
  /** Granate zerplatzt in der Luft: Blitz und schwarze Wolke */
  flak(at: Vector3, heavy: boolean): void;
  update(time: number, dt: number, camera: Camera): void;
  /** alles sofort weg (neuer Einsatz) */
  clear(): void;
  dispose(): void;
}
/** dry = über festem Boden bei y = 0 statt über dem Meer */
export type CreateFx = (scene: Scene, dry?: boolean) => Fx;

/** src/models/ships.ts → createShip(id) */
export interface Ship {
  group: Group;
  /** Trefferkästen im Schiffsraum, passend zur Form (Rumpf und Aufbauten) */
  boxes: readonly Box[];
  /** höchster Punkt über Wasser (Mastspitze) */
  height: number;
  /** Setzt Ort und Kurs, legt das Schiff auf die Wellen (waveHeight) und lässt es schaukeln */
  place(x: number, z: number, heading: number, time: number): void;
  /** Treffer im Schiffsraum: Brandspur, Feuer und Rauch an der Stelle. power 0…1 = Anteil der Schiffsstärke */
  hit(local: Vector3, power: number, fx: Fx): void;
  /** Bricht an dieser Stelle auseinander und sinkt; beide Teile kippen, brennen, gehen unter */
  sink(local: Vector3, fx: Fx): void;
  /** Geschütz i ausrichten: aim um y (0 = Bug), lift = Rohr nach oben, in rad */
  aimGun(i: number, aim: number, lift: number): void;
  /** Mündung von Geschütz i in der Welt */
  muzzle(i: number, out: Vector3): Vector3;
  /** 0 = schwimmt … 1 = ganz weg */
  readonly sunk: number;
  update(time: number, dt: number, fx: Fx): void;
  dispose(): void;
}
export type CreateShip = (id: ShipId, dress?: Dress) => Ship;

/** src/models/missiles.ts → createModule(id): ein steckbares Teil, Rumpfteile mit Vorderkante bei z = 0, Flossen um ihre Mitte */
export interface Module {
  group: Group;
  /** nur Antriebe: Flamme 0…1 */
  setThrust(amount: number, time: number): void;
  /** nur Ruder und Schwenkdüse: je -1…1 */
  steer(x: number, y: number): void;
  /** nur Klappflügel: 0 = angelegt … 1 = offen */
  unfold(amount: number): void;
  /** nur Bremsklappen: 0 = angelegt … 1 = offen */
  brake(amount: number): void;
  /** nur Zusatzraketen und Abwurftanks: Sekunden seit dem Abwurf */
  fling(t: number): void;
  /** nur Flossen: Sekunden, seit die Blätter abgerissen sind; der Beschlag bleibt */
  scatter(t: number): void;
  dispose(): void;
}
/** behind = Teil davor im Stapel; ein Trennring hinter einem Antrieb bekommt eine Verkleidung um dessen Düse */
export type CreateModule = (id: PartId, trim?: Trim, behind?: SectionId) => Module;

/** Abgeworfenes Stück: eine Stufe oder ein Kranz von Zusätzen */
export interface Shed {
  group: Group;
  length: number;
  side: boolean;
  /** Zusätze fliegen auseinander */
  fling(t: number): void;
  dispose(): void;
}

/** src/models/missiles.ts → createMissile(design), createPart(id) */
/** Was gerade brennt: Antrieb im Rumpf, Zusatzraketen, Seitenstapel */
export interface Glow { core: boolean; boost: boolean; racks: readonly Spot[] }
export interface Missile {
  group: Group;
  /** Länge von dem, was noch dranhängt */
  readonly length: number;
  /** Düse, lokal (für Feuer und Rauchspur) */
  nozzle: Vector3;
  /** Kamera in der Spitze, lokal, leicht vor der Nase */
  noseCamera: Vector3;
  /** Flamme 0…1; time für das Flackern */
  setThrust(amount: number, time: number): void;
  /** Von aussen bestimmen, welche Antriebe brennen; null = wie im Bauplan */
  light(now: Glow | null): void;
  /** Ruder ausschlagen lassen, je -1…1 */
  steer(x: number, y: number): void;
  /** Klappflügel: 0 = angelegt … 1 = offen (so wird die Rakete gebaut) */
  unfold(amount: number): void;
  /** Bremsklappen: 0 = angelegt … 1 = offen */
  brake(amount: number): void;
  /** Nächstes Stück abtrennen; hängt noch in der Rakete, bis es jemand in die Szene holt. null = nichts mehr übrig */
  shed(): Shed | null;
  /** Ein Seitenstapel reisst ab, ausser der Reihe */
  tear(spot: Spot): Shed | null;
  /** Flossen an diesem Rumpfteil verlieren ihre Blätter */
  pluck(section: number, fins: PartId): Shed | null;
  /** Zerlegt sich: jedes Rumpfteil mit seinen Flossen einzeln; danach ist die Rakete leer */
  burst(): Shed[];
  /** Rest rückt langsam in die Mitte */
  settle(dt: number): void;
  /** Teile lo bis hi (Nummern im Bauplan) lösen sich zusammen. null = schon weg */
  cut(lo: number, hi: number): Shed | null;
  /** Verkleidung weg: Ort, an den der Satellit gehört (from/to = vorn und hinten im Raum von holder). null = keine mehr da */
  /** Verkleidung über den eigenen Satelliten ziehen; bare() nimmt sie wieder weg */
  clad(): void;
  bare(): { holder: Object3D; from: number; to: number } | null;
  dispose(): void;
}
export type CreateMissile = (design: Design) => Missile;
/** Ein einzelnes Teil, um den Ursprung zentriert, für das Vorschaubild */
export type CreatePart = (id: PartId) => Object3D;

export interface Point { x: number; y: number }
/** Wo der Zeiger auf der Rakete liegt */
export interface Touch {
  /** Meter ab der Spitze, auch vor und hinter der Rakete */
  z: number;
  /** Abstand zur Raketenachse in CSS-Pixeln */
  off: number;
  /** Teil unter dem Zeiger */
  spot: Spot | null;
  /** loses Teil unter dem Zeiger: Nummer in der Liste, die show() bekommen hat; sonst -1 */
  stray: number;
}
/** Teil, das lose bei der Rakete schwebt: at = seine Mitte im Raum der Rakete in Metern, tilt = gekippt, in Grad */
export interface Stray {
  readonly what: readonly Section[] | Loose;
  readonly at: readonly [number, number, number];
  readonly tilt: number;
}
/** src/models/workshop.ts → createWorkshop(renderer) */
/** Naht zum Anstecken, in Metern ab der Spitze; angle = am Seitenstapel in dieser Richtung */
export interface Joint { z: number; angle?: number }
/** Stand im Windkanal */
export interface Air {
  /** eingestellt und gerade, in m/s */
  goal: number; wind: number;
  /** Nase hoch = plus, in rad */
  angle: number;
  /** Widerstand in Newton */
  drag: number;
  model: Model;
  torn: boolean;
  /** seit dem letzten Fragen passiert */
  take(): 'bang' | 'snap' | null;
}
export interface Workshop {
  scene: Scene;
  camera: PerspectiveCamera;
  /**
   * Rakete zeigen; bekannte Teile rutschen an ihren neuen Platz, neue fliegen ein.
   * mark = hervorgehobenes Teil, loose = Teil, das frei am Zeiger hängt, strays = Teile, die lose daneben schweben
   */
  show(design: Design, mark?: Spot | null, loose?: readonly Section[] | Loose | null, strays?: readonly Stray[]): void;
  /** Stufe hervorheben (0 = vorderste); Schwerpunkt und Druckpunkt gelten dann für ihren Flug. null = ganze Rakete */
  focus(stage: number | null): void;
  /** Näher heran (factor < 1) oder weiter weg, an der Stelle unter dem Zeiger */
  zoom(factor: number, x: number, y: number): void;
  /** Zeiger (CSS-Pixel), an dem das lose Teil hängt; tilt = so weit ist es gekippt, in Grad */
  pull(x: number, y: number, tilt?: number): void;
  /** Hier kann ein Teil dieser Länge liegen bleiben, das jetzt am Zeiger hängt: im Bild und neben der Rakete */
  spare(length: number): [number, number, number];
  /** Umstecken: Seitenansicht, base (Rakete ohne das Teil) bleibt stehen. extra = Platz für das Teil in Metern, angles = Seitenstapel, die man sehen soll; null = fertig */
  hold(base: Design | null, extra?: number, angles?: readonly number[]): void;
  /** freie Nähte zeigen, in Metern ab der Spitze der gezeigten Rakete; on = Nummer der Naht, an der das Teil gerade sitzt */
  joints(at: readonly Joint[], on?: number): void;
  /** Naht der gezeigten Rakete in CSS-Pixeln */
  point(joint: Joint): Point;
  /** Zeiger (CSS-Pixel) auf die Rakete umrechnen, beim Umstecken auf base */
  touch(x: number, y: number): Touch;
  /** CSS-Pixel je Meter Rakete */
  readonly scale: number;
  /** Schwerpunkt und Druckpunkt in CSS-Pixeln */
  marks(): { weight: Point; air: Point };
  /** Teile auseinandergezogen zeigen; beim Umstecken rücken sie von selbst zusammen */
  explode(on: boolean): void;
  readonly apart: boolean;
  /** Mitte jedes Teils in CSS-Pixeln, für die Schilder */
  parts(): { spot: Spot; at: Point }[];
  /** Rakete drehen, in Pixeln (von der Oberfläche gemeldet); x = Zeiger, im Windkanal zählt, an welchem Ende man zieht */
  drag(dx: number, dy: number, x?: number): void;
  /** Losgelassen: Schwung läuft aus */
  release(): void;
  /** Windkanal: Wind in m/s, null = aus. Die Rakete hängt dann in ihrem Schwerpunkt und richtet sich selbst aus */
  blow(wind: number | null): void;
  /** Stoss gegen die Nase */
  nudge(): void;
  readonly air: Air | null;
  /** Prüfstand: diesen Ablauf am Boden durchspielen; null = aufhören, alles zurück an seinen Platz */
  burn(run: HotFire | null): void;
  readonly stand: Stand | null;
  /** Bildbereich, der nicht von Bedienfeldern verdeckt ist, in CSS-Pixeln der Leinwand width × height */
  resize(width: number, height: number, free: { x: number; y: number; width: number; height: number }): void;
  update(time: number, dt: number): void;
  /** Vorschaubilder aller Teile als data-URL (durchsichtiger Grund) */
  thumbnails(size: number): Record<PartId, string>;
  dispose(): void;
}
/** laufender oder eben beendeter Versuch auf dem Prüfstand */
export interface Stand {
  readonly run: HotFire;
  /** Sekunden im Ablauf, mit der Pause davor */
  readonly time: number;
  /** Schub 0…1, für den Ton */
  readonly thrust: number;
  /** alles liegt wieder an seinem Platz */
  readonly done: boolean;
  /** was seit dem letzten Mal zu hören war */
  take(): readonly ('horn' | 'ignite' | 'release' | 'blast' | 'thud')[];
}
export type CreateWorkshop = (renderer: WebGLRenderer) => Workshop;

/** src/models/jets.ts → createJet(tier). Lokal wie die Rakete: -Z Bug, +Y oben, Ursprung im Schwerpunkt. */
export interface Jet {
  group: Group;
  length: number;
  span: number;
  /** Aufhängepunkt: hier liegt die Mitte der Raketenoberseite (Rakete parallel zum Rumpf) */
  hardpoint: Vector3;
  /** 0…1 = normaler Schub, bis 2 = Nachbrenner (nur wo es passt); time für das Flackern */
  setThrottle(amount: number, time: number): void;
  /** Ruder bewegen, je -1…1 (roll > 0 = rechts tiefer, pitch > 0 = Nase hoch) */
  steer(roll: number, pitch: number): void;
  /** Waffenschacht 0 = zu … 1 = offen (nur Stufe 4, sonst ohne Wirkung) */
  setBay(open: number): void;
  /** Lackierung, Bordnummer, Kennung und Abschüsse; ohne Aufruf ab Werk */
  dress(look: JetLook): void;
  dispose(): void;
}
export type CreateJet = (tier: JetTier, look?: JetLook) => Jet;
