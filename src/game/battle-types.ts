/** Angriff: was er nach aussen zeigt, und die Teile seines Zustands */
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import type { Emitter, Environment, Missile, Ship } from '../contracts.ts';
import type { RunId, Salvo } from '../core/attack.ts';
import type { Damage, Zone } from '../core/damage.ts';
import type { Design, Leg } from '../core/design.ts';
import type { Dress } from '../core/dress.ts';
import type { Emcon } from '../core/emcon.ts';
import type { Flak } from '../core/flak.ts';
import type { Flight } from '../core/flight.ts';
import type { JetDef } from '../core/jets.ts';
import type { Lure, Lures } from '../core/lures.ts';
import type { Mission } from '../core/mission.ts';
import type { PadId } from '../core/pads.ts';
import type { Stats } from '../core/parts.ts';
import type { Tape } from '../core/recorder.ts';
import type { Refits } from '../core/refit.ts';
import type { Region, RegionId } from '../core/regions.ts';
import type { Telemetry } from '../core/research.ts';
import type { Battery } from '../core/sam.ts';
import type { LandId, ShipDef } from '../core/ships.ts';
import type { Float, Smoke } from '../core/smoke.ts';
import type { Swim } from '../core/swim.ts';
import type { Track } from '../core/track.ts';
import type { OwnShip } from '../models/own-ship.ts';
import type { Scene as Ear } from '../sound/mix.ts';
import type { LitFx } from '../world/fx.ts';
import type { Mood } from '../world/moods.ts';
import type { Escort } from './guards.ts';
import type { Subject } from './photo.ts';
import type { Film } from './post.ts';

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
/** Kamera im Flug und nach dem Einschlag */
export interface Cam {
  view: 'auto' | 'nose' | 'chase';
  /** 0 = Verfolger, 1 = Nase */
  blend: number;
  shake: number;
  /** Kamera steigt über die Blasenspur, 0…1 */
  dip: number;
  /** Mehrfachträger: etwas zurück, damit alle Köpfe ins Bild passen, 0…1 */
  fanned: number;
  /** 1 = Blick auf Flugzeug und Rakete, 0 = dicht hinter der Rakete */
  wide: number;
  /** Schwenk von der Seite hinter das Flugzeug, in rad */
  swing: { from: number; time: number; hold: number };
  /** Zeitlupe */
  tempo: number;
  /** Grösse der letzten Explosion und ob die Ergebniskarte Platz braucht */
  blast: number;
  card: boolean;
}
/** Abwehr des Ziels */
export interface Arms {
  flak: Flak | null;
  lures: Lures | null;
  battery: Battery | null;
  smoke: Smoke | null;
  emcon: Emcon;
  /** brennende Rauchbojen */
  floats: { float: Float; veil: Emitter }[];
  /** brennende Leuchtfackeln */
  torches: { lure: Lure; fire: Emitter; at: Vector3 }[];
  /** Sekunden, in denen die Feuerleitung nach einem Wechsel noch sucht */
  hush: number;
}
/** Stand des Angriffs in diesem Augenblick, nur zum Lesen */
export interface Now {
  readonly phase: Phase; readonly time: number; readonly width: number; readonly height: number;
  readonly def: ShipDef | null; readonly ship: Ship | null; readonly track: Track | null; readonly mission: Mission | null; readonly land: LandId | null; readonly region: Region | null;
  readonly flight: Flight | null; readonly missile: Missile | null; readonly swim: Swim | null; readonly stats: Stats; readonly whole: Leg[] | null; readonly sinking: boolean; readonly tape: Tape | null;
  readonly carry: number; readonly rail: boolean; readonly run: RunId; readonly jetDef: JetDef; readonly post: Post | null; readonly own: OwnShip | null;
}
