/** Sturzflug auf den Mond: Rechnung aus core/moon.ts, Fernsehbild in Schüben, unterwegs entstehen Fotos. */
import type { PerspectiveCamera, Scene } from 'three';
import { framesOf, missOf, newApproach, project, speedAt, stepApproach, timeLeft, warpAt, type Approach } from '../core/moon.ts';
import { createLunar, LENS, type Lunar } from '../world/lunar.ts';
import type { Film } from './post.ts';

export interface Photo { sheet: HTMLCanvasElement; /** Höhe in km */ h: number; frame: number }
export interface MoonReadout {
  h: number;
  speed: number;
  /** echte Sekunden bis zum Einschlag */
  left: number;
  warp: number;
  gas: number;
  frame: number;
  miss: number;
  /** Ziel im Bild, in halben Bildhöhen; ring = Radius für 1 km dort */
  aim: { x: number; y: number; behind: boolean; ring: number };
  jets: { x: number; y: number };
  down: boolean;
}
export interface MoonResult { miss: number; frames: number; last: number; photos: readonly Photo[] }
export interface Moonshot {
  readonly active: boolean;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly readout: MoonReadout;
  film(): Film;
  begin(at: { x: number; y: number }): void;
  key(code: string, down: boolean): boolean;
  release(): void;
  update(dt: number): void;
  /** direkt nach dem Zeichnen: hebt Fotos auf */
  shoot(canvas: HTMLCanvasElement): void;
  /** vorspulen bis zum Einschlag */
  skip(): void;
  resize(width: number, height: number): void;
  leave(): void;
  onPhoto(photo: Photo): void;
  onEnd(result: MoonResult): void;
}
/** Fotos in diesen Höhen in km */
const STOPS = [1900, 620, 190, 52, 12, 2.2] as const;
const PHOTO = { w: 320, h: 200 } as const;
const KEYS: Record<string, readonly [number, number]> = { KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1] };

export function createMoonshot(): Moonshot {
  let lunar: Lunar | null = null;
  let size: [number, number] = [1280, 720];
  let a: Approach | null = null;
  const keys = new Set<string>();
  let photos: Photo[] = [];
  /** Höhe des Bilds, das gerade auf dem Schirm steht */
  let shown = 0;
  let next = 0;
  let gone = 0;
  let final = 0;
  let told = false;
  const readout: MoonReadout = { h: 0, speed: 0, left: 0, warp: 1, gas: 1, frame: 0, miss: 0, aim: { x: 0, y: 0, behind: false, ring: 0 }, jets: { x: 0, y: 0 }, down: false };
  const view: Film = { exposure: 1, color: 0, bloom: 0.08, edge: 0.3, grain: 0.9, tv: 1, torn: 0 };
  /** ein neues Fernsehbild */
  const expose = () => {
    if (!a) return;
    shown = a.h;
    // unten im Meer ist es dunkler: die Blende geht auf
    view.exposure = 1 + 0.38 * Math.min(1, Math.max(0, Math.log(1500 / Math.max(1, a.h)) / Math.log(8)));
    lunar!.look(a.h, a.x, a.y);
    const at = project(-a.x, -a.y, a.h, LENS);
    const near = project(-a.x + 1, -a.y, a.h, LENS);
    Object.assign(readout, { h: a.h, miss: missOf(a), frame: framesOf(a.real), aim: { ...at, ring: Math.hypot(near.x - at.x, near.y - at.y) } });
  };
  const moon: Moonshot = {
    get active() { return !!a; },
    get scene() { return lunar!.scene; },
    get camera() { return lunar!.camera; },
    readout,
    film: () => view,
    begin(at) {
      lunar ??= createLunar();
      lunar.resize(...size);
      a = newApproach(at);
      photos = [];
      next = gone = final = 0;
      told = false;
      keys.clear();
      view.torn = 0;
      expose();
    },
    key(code, down) {
      if (!(code in KEYS)) return false;
      if (down) keys.add(code);
      else keys.delete(code);
      return true;
    },
    release: () => keys.clear(),
    update(dt) {
      if (!a) return;
      const steer = { x: 0, y: 0 };
      for (const k of keys) { steer.x += KEYS[k]![0]; steer.y += KEYS[k]![1]; }
      stepApproach(a, steer, dt);
      Object.assign(readout, { speed: speedAt(a.h), left: timeLeft(a.h), warp: warpAt(a.h), gas: a.gas, jets: { x: a.jetX, y: a.jetY }, down: a.down });
      if (a.down) {
        // letztes Bild steht angerissen, dann nur noch Rauschen
        gone += dt;
        view.torn = gone < 0.5 ? 0.3 : Math.min(1, 0.3 + (gone - 0.5) * 6);
        if (gone > 2.2 && !told) {
          told = true;
          moon.onEnd({ miss: missOf(a), frames: framesOf(a.real), last: final, photos });
        }
        return;
      }
      next -= dt;
      if (next > 0) return;
      // je näher, desto schneller folgen die Bilder
      next = a.h > 300 ? 0.32 : a.h > 20 ? 0.24 : 0.16;
      final = a.h;
      expose();
    },
    shoot(canvas) {
      if (!a || a.down) return;
      const stop = STOPS[photos.length];
      const last = shown < 1 && photos.length === STOPS.length;
      if (last) photos.pop();
      else if (stop === undefined || shown > stop) return;
      const sheet = document.createElement('canvas');
      [sheet.width, sheet.height] = [PHOTO.w, PHOTO.h];
      const wide = Math.min(canvas.width, (canvas.height * PHOTO.w) / PHOTO.h);
      const high = (wide * PHOTO.h) / PHOTO.w;
      sheet.getContext('2d', { alpha: false })!.drawImage(canvas, (canvas.width - wide) / 2, (canvas.height - high) / 2, wide, high, 0, 0, PHOTO.w, PHOTO.h);
      photos.push({ sheet, h: shown, frame: readout.frame });
      moon.onPhoto(photos.at(-1)!);
    },
    skip() {
      for (let i = 0; a && !a.down && i < 6000; i++) stepApproach(a, { x: 0, y: 0 }, 1 / 60);
      if (a) { a.gas = 0; final = Math.min(final, 1); gone = 1.9; }
    },
    resize(width, height) {
      size = [width, height];
      lunar?.resize(width, height);
    },
    leave() {
      a = null;
      keys.clear();
    },
    onPhoto() {},
    onEnd() {}
  };
  return moon;
}
