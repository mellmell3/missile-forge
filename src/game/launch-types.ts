/** Raketenstart: was er nach aussen zeigt, die Teile seines Zustands und gemeinsame Kleinigkeiten */
import { Group, PerspectiveCamera, type Scene, Vector3 } from 'three';
import type { Missile } from '../contracts.ts';
import type { Ascent, Goal, Orbit, Vehicle } from '../core/ascent.ts';
import type { Fall, Pod } from '../core/crew.ts';
import type { Design } from '../core/design.ts';
import type { Crew, Launch as Flown, LoadId } from '../core/satellites.ts';
import type { Course, Site } from '../core/sites.ts';
import type { Descent } from '../models/chutes.ts';
import type { Scene as Ear } from '../sound/mix.ts';
import type { Mood } from '../world/moods.ts';
import type { Noise } from './battle.ts';
import type { Subject } from './photo.ts';
import type { PodView } from './pod.ts';
import type { Film } from './post.ts';

export const COUNT = 6;
export type Phase = 'idle' | 'pad' | 'count' | 'climb' | 'orbit' | 'freed' | /** Kapsel mit Besatzung auf dem Heimweg */ 'fall' | 'splash' | 'over';
export type View = 'auto' | 'chase' | 'onboard' | 'ground';
export interface StageLight { name: string; left: number; /** Seitenbooster, null = keine (mehr) */ side: number | null; seconds: number; state: 'wait' | 'burn' | 'gone'; /** statt der Sekunden */ note?: string }
export interface LaunchReadout {
  phase: Phase;
  /** Sekunden seit dem Abheben, vorher negativ */
  t: number;
  height: number;
  speed: number;
  apo: number;
  peri: number;
  goal: Goal;
  /** Testflug: Meter neben der Mitte des Zielgebiets, negativ = zu kurz; null = fällt gar nicht herunter */
  miss: number | null;
  /** Testflug: Mitte des Zielgebiets (Länge, Breite in Grad) und sein Name */
  aim: [number, number] | null;
  area: string;
  /** Winkel über dem Horizont in rad: Nase, Vorgabe, Flugrichtung */
  pitch: number;
  want: number;
  path: number;
  throttle: number;
  burning: boolean;
  rate: number;
  pace: 'auto' | number;
  auto: boolean;
  canAuto: boolean;
  stages: StageLight[];
  /** was die Leertaste jetzt tut; hot = jetzt dran */
  next: { label: string; hot: boolean } | null;
  /** 0…1: mitten in der Wolke */
  cloud: number;
  view: View;
  /** geflogene Spur und Vorhersage: Länge, Breite in Grad */
  track: [number, number][];
  ahead: [number, number][];
  /** Vorhersage endet im Meer */
  falls: boolean;
  /** Kapsel mit Besatzung, sobald sie frei ist. off = Meter neben dem Schiff, minus = zu kurz, null = kommt nicht herunter */
  crew: { off: number | null; g: number; rows: StageLight[] } | null;
  /** dort ginge sie nieder, würde sie jetzt bremsen */
  lands: [number, number] | null;
}
export interface Launcher {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly readout: LaunchReadout;
  /** erste Stufe heil abgeworfen */
  readonly dropped: boolean;
  film(through?: PerspectiveCamera): Film;
  subject(): Subject;
  floor(x: number, z: number): number;
  still(through: PerspectiveCamera): void;
  begin(design: Design, mood: Mood, site?: Site): boolean;
  /** Leertaste: starten, trennen, aussetzen */
  act(): void;
  key(code: string, down: boolean): boolean;
  /** Knöpfe zum Halten: −1 = Nase zum Meer, 1 = hoch */
  lean(way: number): void;
  toggleAuto(): void;
  toggleEngine(): void;
  setPace(way: number): void;
  nextView(): void;
  drag(dx: number, dy: number): void;
  zoom(factor: number): void;
  /** Flug abbrechen: sprengen oder, wenn schon alles entschieden ist, abschliessen */
  stop(): void;
  update(dt: number): void;
  resize(width: number, height: number): void;
  leave(): void;
  ear(): Ear;
  /** Durchsage der Startleitung */
  onCall: (text: string, big?: boolean) => void;
  onNoise: (kind: Noise, distance: number, power: number) => void;
  /** Flug entschieden */
  onEnd: (flown: Flown, orbit: Orbit) => void;
  /** alle Tasten loslassen */
  release(): void;
  state(): { a: Ascent; v: Vehicle } | null;
}
export const ease = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
export const Y = new Vector3(0, 1, 0);
/** Kamera: Blick, wie weit sie schon beim Satelliten ist, Rütteln */
export interface LaunchCam { view: View; /** 0 = Rakete, 1 = Satellit */ away: number; shake: number }
/** Stand des Flugs in diesem Augenblick, nur zum Lesen */
export interface LaunchNow {
  readonly phase: Phase; readonly a: Ascent | null; readonly v: Vehicle | null; readonly time: number; readonly countdown: number; readonly landing: number;
  readonly place: Site; readonly course: Course; readonly goal: Goal; readonly hit: number | null; readonly near: number | null; readonly via: Crew['from'];
  readonly pod: Pod | null; readonly fall: Fall | null; readonly podView: PodView | null; readonly descent: Descent | null; readonly splashed: number; readonly freedAt: number; readonly rolled: number;
  readonly pace: 'auto' | number; readonly auto: boolean; readonly high: boolean; readonly full: number; readonly rocket: Missile | null; readonly sat: { group: Group } | null; readonly told: Set<string>; readonly load: LoadId | null;
}
