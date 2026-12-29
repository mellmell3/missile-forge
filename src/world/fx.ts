/**
 * Alle Teilchen-Effekte: Explosion, Wassersäule, Trümmer, Funken, Feuer, Rauch, Abgasspur, Dampf.
 * Drei Zeichenaufrufe (Teilchen, Wasserringe, Trümmer) und zwei Punktlichter, die immer da sind.
 */
import { Color, PointLight, Vector3, type Camera, type Scene } from 'three';
import type { CreateFx, Emitter, EmitterKind, Fx } from '../contracts.ts';
import { waveHeight } from '../core/waves.ts';
import { DROPS, FLAME, FLAMES, PUFFS, SPRAY, SPRAYS, WISP, WISPS, fxTextures } from './fx-atlas.ts';
import { Debris } from './fx-debris.ts';
import { GLOW, Particles, SPARK, type Lighting, type Seed } from './fx-particles.ts';
import { Rings } from './fx-rings.ts';

/** Fx mit einstellbarem Licht für die Rauchschattierung */
export interface LitFx extends Fx {
  /** direction zeigt zur Sonne; ground = Licht von unten, sonst aus ambient abgeleitet */
  setLight(direction: Vector3, sun: Color, ambient: Color, ground?: Color): void;
}

const TAU = Math.PI * 2;
/** Grösserer Sprung in einem Bild = versetzt, keine Spur dazwischen */
const JUMP = 60;

interface Source extends Emitter {
  kind: EmitterKind;
  size: number;
  last: Vector3;
  started: boolean;
  stopped: boolean;
  /** angefangene Teilchen */
  due: number;
  due2: number;
}
/** Rauchsäule, die nach einer Explosion noch nachschiebt */
interface Column { x: number; y: number; z: number; size: number; age: number; life: number; due: number }
interface Flash { x: number; y: number; z: number; size: number; age: number; life: number }

export const createFx = ((scene: Scene, dry = false): LitFx => {
  /** Boden für alles, was herunterfällt: das Meer, oder in der Halle der Beton */
  const level = dry ? (): number => 0 : waveHeight;
  let state = 0x2f6e2b1;
  /** 0…1, wiederholbar */
  const rnd = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (a: number, b: number): number => a + (b - a) * rnd();
  const pick = (first: number, count: number): number => first + Math.min(count - 1, Math.floor(rnd() * count));

  const lighting: Lighting = {
    direction: new Vector3(-0.5, 0.12, -0.85).normalize(),
    sun: new Color(1.4, 0.96, 0.66),
    sky: new Color(0.6, 0.69, 0.8),
    ground: new Color(0.13, 0.155, 0.18),
    flashAt: [new Vector3(), new Vector3()],
    flash: [new Color(0, 0, 0), new Color(0, 0, 0)]
  };
  const textures = fxTextures();
  const particles = new Particles(textures, lighting, rnd, level);
  if (dry) particles.gale = 0.12;
  const rings = new Rings(textures, lighting);
  const debris = new Debris(rnd, { trail: debrisTrail, hitWater }, dry);
  const lights = [new PointLight(0xffa45c, 0, 0, 2), new PointLight(0xff8a3c, 0, 0, 2)] as const;
  scene.add(particles.mesh, rings.mesh, debris.mesh, lights[0], lights[1]);

  const sources: Source[] = [];
  const columns: Column[] = [];
  const flashes: (Flash | null)[] = [null, null];
  let now = 0;

  /** Russ, fast schwarz, leicht bräunlich */
  function soot(s: Seed, k: number): void {
    const v = range(0.1, 0.175) * k;
    s.r = v * 1.08; s.g = v; s.b = v * 0.96;
  }
  function white(s: Seed, v: number): void {
    s.r = v * 0.95; s.g = v; s.b = v * 1.03;
  }

  function sparks(at: Vector3, count: number, speed: number): void {
    const thick = 0.045 * Math.sqrt(Math.max(1, speed / 8));
    for (let i = 0; i < count; i++) {
      const s = particles.reset();
      const a = rnd() * TAU;
      const up = range(-0.25, 1);
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      const v = speed * (0.25 + 0.95 * rnd() * rnd());
      s.x = at.x; s.y = at.y; s.z = at.z;
      s.vx = Math.cos(a) * flat * v; s.vy = up * v + speed * 0.12; s.vz = Math.sin(a) * flat * v;
      s.life = range(0.5, 1.3) * Math.sqrt(Math.max(0.6, speed / 25));
      s.size = thick * range(0.6, 1.5); s.sizeEnd = s.size * 0.5;
      s.drag = 1.3; s.lift = -9.81; s.swirl = speed * 0.25;
      s.tile = SPARK; s.heat = range(0.6, 1); s.cool = 0.8 / s.life; s.glow = 1;
      s.axisSpeed = 0.022; s.fadeOut = 0.45; s.water = 2;
      particles.add();
    }
  }

  function chaff(at: Vector3): void {
    for (let i = 0; i < 150; i++) {
      const s = particles.reset();
      const a = rnd() * TAU;
      const up = range(-0.8, 1);
      const flat = Math.sqrt(1 - up * up);
      const v = range(6, 34);
      s.x = at.x; s.y = at.y; s.z = at.z;
      s.vx = Math.cos(a) * flat * v; s.vy = up * v * 0.7; s.vz = Math.sin(a) * flat * v;
      s.life = range(2.4, 4.6); s.size = range(0.07, 0.17); s.sizeEnd = s.size;
      s.drag = 2.4; s.wind = 1; s.lift = -0.7; s.swirl = 5; s.rot = rnd() * TAU; s.spin = range(-9, 9);
      s.tile = SPARK; s.r = s.g = 1.7; s.b = 1.8; s.glow = 0.55; s.alpha = range(0.5, 1);
      s.ax = range(-0.5, 0.5); s.ay = range(-0.5, 0.5); s.az = range(-0.5, 0.5); s.axisSize = 1.2; s.fadeOut = 0.5; s.water = 2;
      particles.add();
    }
  }

  function throwDebris(at: Vector3, count: number, size: number, spread: number): void {
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU;
      const up = range(0.25, 1);
      const v = spread * range(0.45, 1.15);
      const flat = Math.sqrt(1 - up * up * 0.9);
      const big = i < count * 0.25;
      debris.add(at.x, at.y, at.z, Math.cos(a) * flat * v, up * v, Math.sin(a) * flat * v,
        size * (big ? range(0.8, 1.2) : range(0.25, 0.7)), big ? 1 : 0, 14);
    }
  }

  /** Spur hinter einem Trümmerstück */
  function debrisTrail(from: Vector3, to: Vector3, size: number, burning: boolean, part: number): void {
    const s = particles.reset();
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const way = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    s.x = (from.x + to.x) / 2; s.y = (from.y + to.y) / 2; s.z = (from.z + to.z) / 2;
    // langgezogen, damit die Spur nicht wie eine Perlenkette aussieht
    s.ax = dx / way; s.ay = dy / way; s.az = dz / way; s.axis = way * 1.15;
    s.vx = dx * 0.6; s.vy = dy * 0.6; s.vz = dz * 0.6;
    s.wind = 1; s.drag = 1.2; s.warp = 0.3; s.erodeEnd = 0.7; s.fadeOut = 0.1;
    s.tile = pick(WISP, WISPS); s.swirl = 2;
    soot(s, 1);
    const thin = 1 - 0.7 * part;
    if (burning) {
      s.size = size * 0.4 * thin; s.sizeEnd = size * 1.3 * thin; s.grow = 1.6;
      s.life = range(1.2, 2.4) * Math.sqrt(size); s.heat = range(0.9, 1.15) * (1 - 0.7 * part); s.cool = 4 / Math.sqrt(size);
      s.lift = 0.8;
    } else {
      s.size = size * 0.22; s.sizeEnd = size * 0.9; s.grow = 1.3; s.life = range(1.2, 2.2); s.alpha = 0.55 * thin;
    }
    particles.add();
  }

  /** Kleiner Klatscher, wenn ein Trümmerstück ins Wasser fällt */
  function hitWater(x: number, z: number, size: number, speed: number): void {
    const h = Math.min(7, size * (1.2 + speed * 0.05));
    if (h < 0.6) return;
    const y = level(x, z, now);
    rings.add(x, z, h * 0.15, h * 0.9, 1.6, 1, 0.7, rnd());
    for (let i = 0; i < 4; i++) {
      const s = particles.reset();
      const k = Math.sqrt(h);
      s.x = x; s.y = y; s.z = z;
      s.vx = range(-1, 1) * k * 0.6; s.vz = range(-1, 1) * k * 0.6; s.vy = k * range(2.6, 4.4);
      s.life = range(0.6, 1) * Math.sqrt(k); s.drag = 0.8; s.lift = -9.81;
      s.size = h * 0.14; s.sizeEnd = h * 0.4; s.grow = 2.5; s.ay = 1; s.axisSize = 0.8;
      s.tile = i === 3 ? DROPS : pick(SPRAY, SPRAYS); s.alpha = 0.85; s.erodeEnd = 0.8; s.water = 2;
      white(s, 0.62);
      particles.add();
    }
  }

  /** Gischt als Vorlage; k = Zeitmass */
  function spray(k: number, drag: number): Seed {
    const s = particles.reset();
    s.drag = drag; s.lift = -9.81 * 1.25; s.wind = 0.25; s.grow = 2.2 / k;
    s.tile = pick(SPRAY, SPRAYS); s.warp = 0.18; s.fadeOut = 0.45; s.erode = 0.02; s.erodeEnd = 0.98; s.alpha = 0.95; s.water = 2;
    white(s, range(0.45, 0.62));
    return s;
  }
  /** Wassersäule: in der Mitte am höchsten, oben ausgefranst. base = Radius am Fuss */
  function plume(x: number, y: number, z: number, height: number, base: number, k: number, count: number): void {
    // Schnell hoch, starker Widerstand, dann fällt und zerfasert alles
    const drag = 2.7 / k;
    for (let i = 0; i < count; i++) {
      const s = spray(k, drag);
      const a = rnd() * TAU;
      const out = Math.sqrt((i + rnd()) / count);
      const c = Math.cos(a), n = Math.sin(a);
      // aussen niedriger; jeder dritte Strahl bleibt tief und füllt den Fuss
      const h = height * (1 - 0.62 * out * out) * (i % 3 === 0 ? range(0.3, 0.6) : range(0.72, 1.04));
      s.x = x + c * out * base * 0.7; s.z = z + n * out * base * 0.7; s.y = y;
      s.vy = h * (drag + 0.9); s.vx = c * out * height * 0.2; s.vz = n * out * height * 0.2;
      s.age = -0.08 * k * rnd();
      s.size = base * range(0.4, 0.55); s.sizeEnd = base * range(0.95, 1.4);
      s.ay = 1; s.ax = c * out * 0.3; s.az = n * out * 0.3; s.axisSize = range(0.7, 1.5);
      s.life = range(1.5, 2.3) * k;
      particles.add();
    }
    // Dichter Kern aus aufgewühltem Wasser
    for (let i = 0; i < count / 3; i++) {
      const s = spray(k, drag);
      const a = rnd() * TAU;
      s.x = x + Math.cos(a) * base * 0.35; s.z = z + Math.sin(a) * base * 0.35; s.y = y;
      s.vy = height * range(0.12, 0.62) * (drag + 0.9); s.vx = Math.cos(a) * base * 0.8; s.vz = Math.sin(a) * base * 0.8;
      s.tile = pick(WISP, WISPS); s.rot = rnd() * TAU; s.spin = range(-0.8, 0.8); s.warp = 0.35;
      s.size = base * 0.45; s.sizeEnd = base * range(0.9, 1.3); s.life = range(1.2, 1.9) * k; s.alpha = 0.8;
      particles.add();
    }
  }
  /** Kranz: Strahlen schräg nach aussen, in zwei Lagen */
  function crown(x: number, y: number, z: number, radius: number, speed: number, k: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const s = spray(k, 1.2 / k);
      const a = ((i + rnd() * 1.4) / count) * TAU;
      const c = Math.cos(a), n = Math.sin(a);
      const low = i % 2 === 0;
      const v = speed * (low ? range(0.75, 1.2) : range(0.4, 0.8));
      const up = low ? range(0.4, 0.8) : range(1.2, 2);
      s.x = x + c * radius; s.y = y; s.z = z + n * radius;
      s.vx = c * v; s.vy = v * up; s.vz = n * v;
      s.size = radius * range(0.24, 0.36); s.sizeEnd = radius * range(0.6, 1);
      s.ax = c * 0.7; s.ay = up; s.az = n * 0.7; s.axisSize = range(0.4, 0.9);
      if (i % 5 === 0) s.tile = DROPS;
      s.life = range(1, 1.7) * k;
      particles.add();
    }
  }
  /** Dunst, der flach nach aussen rollt und mit dem Wind abzieht */
  function mist(x: number, y: number, z: number, radius: number, speed: number, size: number, k: number, count: number, alpha: number): void {
    for (let i = 0; i < count; i++) {
      const s = particles.reset();
      const a = ((i + rnd()) / count) * TAU;
      const v = speed * range(0.5, 1.1);
      s.x = x + Math.cos(a) * radius; s.y = y + size * 0.3; s.z = z + Math.sin(a) * radius;
      s.vx = Math.cos(a) * v; s.vz = Math.sin(a) * v; s.vy = speed * range(0.02, 0.2);
      s.drag = 2.2 / k; s.wind = 0.8; s.swirl = 1.2;
      s.size = size * 0.5; s.sizeEnd = size * range(1.1, 1.7); s.grow = 1.5 / k;
      s.rot = rnd() * TAU; s.spin = range(-0.25, 0.25); s.tile = pick(WISP, WISPS); s.warp = 0.35;
      s.life = range(2.2, 3.4) * k; s.fadeIn = 0.15 * k; s.fadeOut = 0.1; s.erode = 0.12; s.erodeEnd = 0.75; s.alpha = alpha; s.water = 1;
      white(s, 0.6);
      particles.add();
    }
  }

  function splash(at: Vector3, height: number): void {
    const { x, z } = at;
    const y = level(x, z, now);
    const k = Math.sqrt(height / 18);
    const base = height * 0.13;
    plume(x, y - 0.5, z, height, base, k, 26);
    crown(x, y, z, base * 1.1, height * 0.5, k, 22);
    mist(x, y, z, base, height * 0.42, height * 0.2, k, 13, 0.5);
    rings.add(x, z, base, height * 0.75, 2.1 * k, 0, 0.8, rnd());
    rings.add(x, z, base * 1.2, height * 0.42, 5 * k, 1, 0.95, rnd());
  }

  function explosion(at: Vector3, size: number, opts?: { water?: boolean; brief?: boolean }): void {
    const { x, y, z } = at;
    // Zeitmass: gross = langsam und schwer
    const k = Math.sqrt(size / 12);

    // 1. Blitz
    for (let i = 0; i < 2; i++) {
      const s = particles.reset();
      s.x = x; s.y = y + size * 0.15; s.z = z; s.tile = GLOW; s.glow = 1;
      s.r = 1; s.g = i ? 0.5 : 0.82; s.b = i ? 0.2 : 0.6;
      s.heat = i ? 0.55 : 6; s.cool = i ? 2.5 / k : 20 / k; s.life = i ? 1.1 * k : 0.16 * k;
      s.size = size * (i ? 2 : 1.3); s.sizeEnd = size * (i ? 3 : 2.1); s.grow = 9 / k; s.fadeOut = 0.1;
      particles.add();
    }
    let slot = 0;
    if (flashes[0] && (!flashes[1] || flashes[1].age > flashes[0].age)) slot = 1;
    flashes[slot] = { x, y: y + size * 0.4, z, size, age: 0, life: 1.6 * k };

    // 2. Feuerball aus mehreren Lappen
    const lobes = 7;
    const turn = rnd() * TAU;
    for (let l = 0; l < lobes; l++) {
      const a = turn + (l / (lobes - 1)) * TAU + range(-0.3, 0.3);
      const up = l === lobes - 1 ? 1 : range(0.02, 0.75);
      const flat = Math.sqrt(1 - up * up);
      const reach = range(0.75, 1.15) * (l === lobes - 1 ? 1.1 : 1);
      const n = l === lobes - 1 ? 10 : 8;
      for (let i = 0; i < n; i++) {
        const s = particles.reset();
        const u = Math.pow((i + rnd()) / n, 0.7);
        const wide = 0.3;
        const dx = Math.cos(a) * flat + range(-wide, wide);
        const dy = up + range(-wide, wide) * 0.8;
        const dz = Math.sin(a) * flat + range(-wide, wide);
        const v = (size * 0.66 * u * reach * 8) / k;
        s.x = x + dx * size * 0.12; s.y = y + dy * size * 0.12; s.z = z + dz * size * 0.12;
        s.vx = dx * v; s.vy = dy * v; s.vz = dz * v;
        s.drag = 8 / k; s.wind = 0.7; s.lift = (range(9, 17) * k) / k; s.swirl = (size * 1.1) / k;
        s.size = size * range(0.16, 0.22); s.sizeEnd = size * range(0.42, 0.62) * (1.1 - 0.3 * u); s.grow = 4.5 / k;
        s.rot = rnd() * TAU; s.spin = range(-0.5, 0.5) / k;
        s.tile = pick(0, PUFFS); s.warp = 0.22;
        s.heat = range(0.98, 1.22) - 0.18 * u; s.cool = range(0.85, 1.8) / k;
        s.life = range(2.6, 5.5) * k; s.fadeOut = 0.6; s.erodeEnd = 0.95; s.water = 1;
        soot(s, 1);
        particles.add();
      }
    }

    // 3. Brennende Brocken mit Rauchfahnen, Trümmer, Funken
    const chunks = 5 + Math.round(size / 7);
    for (let i = 0; i < chunks; i++) {
      const a = turn + (i / chunks) * TAU + range(-0.4, 0.4);
      const up = range(0.55, 1.3);
      const v = Math.sqrt(size) * range(6, 9.5);
      debris.add(x, y + size * 0.2, z, Math.cos(a) * v, up * v, Math.sin(a) * v, Math.pow(size, 0.8) * range(0.13, 0.2), 2, range(1.3, 2.2) * k);
    }
    at0.set(x, y + size * 0.15, z);
    throwDebris(at0, 8 + Math.round(size * 0.8), 0.35 + size * 0.055, 9 + 5 * Math.sqrt(size));
    sparks(at0, 50 + Math.round(size * 1.5), 16 + 10 * Math.sqrt(size));

    // 4. Rauchsäule
    columns.push({ x, y, z, size, age: 0, life: (opts?.brief ? 1.2 : 7) * Math.sqrt(k), due: 0 });

    // 5. Druckwelle und Wasser
    const sea = level(x, z, now);
    if (!dry && y - sea < size * 1.4) {
      rings.add(x, z, size * 0.5, size * 4.6, 1.2 * k, 0, opts?.water ? 0.8 : 0.4, rnd());
      rings.add(x, z, size * 0.6, size * 1.9, 6 * k, 1, opts?.water ? 0.9 : 0.35, rnd());
    }
    if (opts?.water) {
      const height = size * 1.4 + 11;
      plume(x, sea - 0.5, z, height, size * 0.55, k * 1.15, 26);
      crown(x, sea, z, size * 0.8, height * 0.36, k * 1.15, 32);
      mist(x, sea, z, size * 0.7, (size * 3) / k, size * 0.45, k, 16, 0.5);
    }
  }
  const at0 = new Vector3();

  function feedColumn(c: Column, dt: number): void {
    const { size } = c;
    const k = Math.sqrt(size / 12);
    const part = Math.min(1, c.age / c.life);
    const rate = (15 * (1 - 0.25 * part)) / Math.pow(k, 0.35);
    c.due += rate * dt;
    while (c.due >= 1) {
      c.due -= 1;
      const s = particles.reset();
      const a = rnd() * TAU;
      const out = Math.sqrt(rnd()) * size * (0.36 - 0.2 * part);
      s.x = c.x + Math.cos(a) * out; s.y = c.y + size * range(0, 0.35); s.z = c.z + Math.sin(a) * out;
      s.age = c.due / rate;
      s.vx = range(-1, 1) * size * 0.08; s.vz = range(-1, 1) * size * 0.08;
      s.vy = Math.sqrt(size) * range(1.7, 2.9) * (1 - 0.35 * part);
      s.drag = 0.7 / k; s.lift = range(2.2, 3.6); s.wind = 0.85; s.swirl = Math.sqrt(size) * 0.8;
      s.size = size * range(0.22, 0.32) * (1 - 0.55 * part); s.sizeEnd = size * range(0.7, 1.35) * (1 - 0.5 * part); s.grow = 0.36 / k;
      s.rot = rnd() * TAU; s.spin = range(-0.3, 0.3) / k; s.tile = pick(0, PUFFS); s.warp = 0.3;
      s.heat = range(0.75, 1.05) * (1 - 0.55 * part); s.cool = range(1.1, 1.8) / k;
      s.life = range(5, 8) * Math.sqrt(k); s.fadeIn = 0.2 * k; s.fadeOut = 0.6; s.erodeEnd = 0.95; s.water = 1;
      soot(s, 1.1);
      particles.add();
    }
  }

  function emitter(kind: EmitterKind, size: number): Emitter {
    const e: Source = {
      kind, size, position: new Vector3(), strength: 1, last: new Vector3(), started: false, stopped: false, soot: 0, due: rnd(), due2: rnd(),
      stop() { e.stopped = true; }
    };
    sources.push(e);
    return e;
  }

  function place(s: Seed, e: Source, f: number, spread: number): void {
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd()) * spread;
    s.x = e.last.x + (e.position.x - e.last.x) * f + Math.cos(a) * r;
    s.y = e.last.y + (e.position.y - e.last.y) * f;
    s.z = e.last.z + (e.position.z - e.last.z) * f + Math.sin(a) * r;
  }

  /** Feuer: Flammenzungen und kurzer dunkler Rauch darüber */
  function feedFire(e: Source, dt: number): void {
    const w = e.size * (0.45 + 0.55 * e.strength);
    const q = Math.sqrt(w);
    const rate = 32 * e.strength;
    e.due += rate * dt;
    while (e.due >= 1) {
      e.due -= 1;
      const s = particles.reset();
      const back = e.due / rate;
      const mid = Math.sqrt(rnd());
      place(s, e, 1 - Math.min(1, back / dt), 0);
      const a = rnd() * TAU;
      s.x += Math.cos(a) * mid * w * 0.42; s.z += Math.sin(a) * mid * w * 0.42;
      s.age = back;
      // innen höher als aussen
      const tall = range(0.75, 1.25) * (1.35 - 0.8 * mid);
      s.life = range(0.55, 0.9) * (0.5 + 0.3 * q);
      s.vy = q * 1.7 * tall; s.lift = q * 2.6 * tall; s.drag = 0.8; s.wind = 0.4; s.swirl = q * 3;
      s.size = w * range(0.24, 0.38); s.sizeEnd = s.size * range(0.7, 1.1); s.grow = 2;
      s.ay = 1; s.ax = range(-0.15, 0.3); s.az = range(-0.2, 0.25); s.axisSize = range(0.3, 1.1) * tall;
      s.y += s.size * (0.75 + s.axisSize * 0.8);
      s.tile = pick(FLAME, FLAMES);
      s.warp = 0.5; s.heat = range(0.5, 0.74); s.cool = 0.5 / s.life; s.glow = 0.3;
      s.fadeIn = 0.1; s.fadeOut = 0.35; s.erode = 0.05; s.erodeEnd = 0.8; s.alpha = 0.85;
      soot(s, 0.8);
      particles.add();
    }
    const smoke = 3.4 * e.strength;
    e.due2 += smoke * dt;
    while (e.due2 >= 1) {
      e.due2 -= 1;
      const s = particles.reset();
      place(s, e, rnd(), w * 0.3);
      s.y += w * range(0.7, 1.3);
      s.vy = q * range(2, 3); s.lift = 1.4; s.drag = 0.6; s.wind = 0.8; s.swirl = q;
      s.size = w * 0.24; s.sizeEnd = w * range(0.8, 1.2); s.grow = 0.8; s.life = range(1.8, 3);
      s.rot = rnd() * TAU; s.spin = range(-0.6, 0.6); s.tile = pick(0, PUFFS); s.warp = 0.3;
      s.heat = 0.42; s.cool = 2.6; s.fadeIn = 0.3; s.fadeOut = 0.3; s.erode = 0.1; s.erodeEnd = 0.9; s.alpha = 0.8;
      soot(s, 1);
      particles.add();
    }
  }

  /** Schwerer schwarzer Schiffsrauch oder weisser Dampf */
  function feedSmoke(e: Source, dt: number, steam: boolean): void {
    const w = e.size;
    const q = Math.sqrt(w);
    const rate = (steam ? 7 : 6.5) * Math.sqrt(e.strength) / Math.max(1, Math.sqrt(q * 0.6));
    e.due += rate * dt;
    while (e.due >= 1) {
      e.due -= 1;
      const s = particles.reset();
      const back = e.due / rate;
      place(s, e, 1 - Math.min(1, back / dt), w * 0.22);
      s.age = back;
      const big = 0.55 + 0.45 * e.strength;
      s.life = range(8.5, 12) * (steam ? 0.42 : 1);
      // steigt rund 20-mal so hoch, wie es unten breit ist
      const climb = (w * (steam ? 9 : 20) * big) / s.life;
      s.drag = 0.55; s.lift = climb * 0.45; s.vy = climb * range(1.3, 1.9); s.wind = 0.95; s.swirl = q * 0.75;
      s.vx = range(-0.4, 0.4) * q; s.vz = range(-0.4, 0.4) * q;
      s.size = w * range(0.42, 0.62) * big; s.sizeEnd = w * range(3.2, 5) * big * (steam ? 0.6 : 1); s.grow = steam ? 0.4 : 0.2;
      s.rot = rnd() * TAU; s.spin = range(-0.3, 0.3); s.warp = 0.32;
      s.tile = steam ? pick(WISP, WISPS) : pick(0, PUFFS);
      s.fadeIn = 0.35; s.fadeOut = steam ? 0.35 : 0.65; s.erode = steam ? 0.1 : 0; s.erodeEnd = steam ? 0.85 : 1; s.alpha = steam ? 0.6 : 0.96;
      if (steam) white(s, 0.62);
      else { soot(s, 0.75); s.heat = 0.3; s.cool = 2; }
      particles.add();
    }
  }

  /** Nebelwand: dicht, bleibt am Wasser liegen und läuft in die Breite */
  function feedFog(e: Source, dt: number): void {
    const w = e.size;
    const rate = 3.4 * Math.sqrt(e.strength);
    e.due += rate * dt;
    while (e.due >= 1) {
      e.due -= 1;
      const s = particles.reset();
      const back = e.due / rate;
      place(s, e, 1 - Math.min(1, back / dt), w * 0.3);
      s.age = back;
      s.life = range(9, 13);
      s.vx = range(-1, 1) * w * 0.12; s.vz = range(-1, 1) * w * 0.12; s.vy = range(1.6, 3.2);
      s.drag = 0.3; s.lift = range(0.1, 0.5); s.wind = 0.55; s.swirl = 1.6;
      s.size = w * range(0.3, 0.42); s.sizeEnd = w * range(1.1, 1.7); s.grow = 0.5;
      s.y += s.size * 0.5;
      s.rot = rnd() * TAU; s.spin = range(-0.12, 0.12); s.warp = 0.3; s.tile = pick(0, PUFFS);
      s.fadeIn = 0.6; s.fadeOut = 0.5; s.erode = 0; s.erodeEnd = 0.75; s.alpha = 0.94; s.water = 1;
      white(s, 0.85);
      particles.add();
    }
  }

  /** Abgasspur nach Weg statt nach Zeit, damit sie bei 240 m/s keine Lücken hat */
  function feedTrail(e: Source, dt: number): void {
    const dx = e.position.x - e.last.x, dy = e.position.y - e.last.y, dz = e.position.z - e.last.z;
    const way = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (way < 1e-4) return;
    const w = e.size;
    const gap = Math.max(1.8, w * 1.4);
    const start = e.due;
    e.due += way / gap;
    let f = (1 - start) * gap / way;
    while (e.due >= 1) {
      e.due -= 1;
      const s = particles.reset();
      place(s, e, Math.min(1, f), w * 0.1);
      s.age = (1 - Math.min(1, f)) * dt;
      f += gap / way;
      const speed = way / dt;
      s.vx = (dx / way) * speed * 0.03 + range(-1, 1); s.vy = (dy / way) * speed * 0.03 + range(-0.8, 1.2); s.vz = (dz / way) * speed * 0.03 + range(-1, 1);
      s.drag = 1.6; s.wind = 0.9; s.swirl = 2.6; s.lift = 0.3;
      s.size = w * range(0.3, 0.42); s.sizeEnd = w * range(2.6, 4.4); s.grow = 1.15;
      s.ax = dx / way; s.ay = dy / way; s.az = dz / way; s.axis = gap * 1.25;
      s.tile = pick(WISP, WISPS); s.warp = 0.45; s.life = range(2.4, 3.6);
      // vorne dünn und glühend, damit die Rakete frei bleibt; dicht wird es erst dahinter
      s.heat = 1.1; s.cool = 24; s.fadeIn = 0.08; s.fadeOut = 0.12; s.erode = 0.03; s.erodeEnd = 0.7; s.alpha = 0.85 * Math.min(1, e.strength);
      white(s, 0.5);
      if (e.soot > 0) {
        // beschädigt: schwarz, dichter und unruhig
        const k = 0.62 * (1 - e.soot) + 0.05;
        s.r = s.r * k; s.g = s.g * k; s.b = s.b * k;
        s.size *= 1 + e.soot * 0.7; s.sizeEnd *= 1 + e.soot * 0.5; s.swirl += 3 * e.soot; s.alpha = Math.min(1, s.alpha * (1 + 0.2 * e.soot)); s.cool = 24 - 17 * e.soot;
      }
      particles.add();
    }
  }

  function tracer(at: Vector3, velocity: Vector3, life: number, heavy: boolean): void {
    const s = particles.reset();
    s.x = at.x; s.y = at.y; s.z = at.z;
    s.vx = velocity.x; s.vy = velocity.y; s.vz = velocity.z;
    s.life = life; s.tile = SPARK; s.glow = 1; s.heat = heavy ? 0.74 : 0.62;
    s.r = 1; s.g = 0.62; s.b = 0.3;
    s.size = s.sizeEnd = heavy ? 0.3 : 0.17; s.axisSpeed = heavy ? 0.02 : 0.014; s.fadeOut = 0.97;
    particles.add();
  }

  function muzzle(at: Vector3, d: Vector3, heavy: boolean): void {
    const w = heavy ? 2.4 : 0.8;
    const s = particles.reset();
    s.x = at.x + d.x * w * 0.6; s.y = at.y + d.y * w * 0.6; s.z = at.z + d.z * w * 0.6;
    s.tile = GLOW; s.glow = 1; s.r = 1; s.g = 0.75; s.b = 0.45; s.heat = heavy ? 4 : 2; s.cool = 30;
    s.size = w * 1.3; s.sizeEnd = w * 2.2; s.grow = 20; s.life = heavy ? 0.13 : 0.06;
    particles.add();
    for (let i = 0; i < (heavy ? 5 : 1); i++) {
      const p = particles.reset();
      const v = w * range(6, 16);
      p.x = at.x; p.y = at.y; p.z = at.z;
      p.vx = d.x * v + range(-1, 1); p.vy = d.y * v + range(-1, 1); p.vz = d.z * v + range(-1, 1);
      p.drag = 4; p.wind = 0.9; p.lift = 0.5; p.size = w * 0.25; p.sizeEnd = w * range(0.9, 1.5); p.grow = 3;
      p.rot = rnd() * TAU; p.tile = pick(WISP, WISPS); p.heat = 0.9; p.cool = 7; p.life = range(0.9, 1.7) * (heavy ? 1 : 0.5); p.erodeEnd = 0.85; p.alpha = 0.6;
      white(p, 0.42);
      particles.add();
    }
  }

  function exhaust(at: Vector3, d: Vector3, w: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = particles.reset();
      const v = w * range(16, 30);
      const off = w * 0.5;
      p.x = at.x + d.x * w * 5 + range(-off, off); p.y = at.y + d.y * w * 5 + range(-off, off); p.z = at.z + d.z * w * 5 + range(-off, off);
      p.vx = d.x * v + range(-1, 1) * w * 2; p.vy = d.y * v + range(-0.6, 1) * w * 2; p.vz = d.z * v + range(-1, 1) * w * 2;
      p.drag = 1.5; p.lift = range(0.15, 0.6); p.swirl = 1.1; p.size = w * range(0.5, 0.8); p.sizeEnd = w * range(3.4, 5.6); p.grow = 1.1;
      p.rot = rnd() * TAU; p.spin = range(-0.4, 0.4); p.tile = i % 3 ? pick(0, PUFFS) : pick(WISP, WISPS); p.warp = 0.35; p.heat = 0.5; p.cool = 9;
      p.life = range(2.6, 4.4); p.fadeIn = 0.16; p.fadeOut = 0.25; p.erodeEnd = 0.92; p.alpha = 0.42; p.water = 1;
      white(p, 0.5);
      particles.add();
    }
  }

  function flak(at: Vector3, heavy: boolean): void {
    const w = heavy ? 5.2 : 1.7;
    const s = particles.reset();
    s.x = at.x; s.y = at.y; s.z = at.z; s.tile = GLOW; s.glow = 1; s.r = 1; s.g = 0.72; s.b = 0.42;
    s.heat = heavy ? 5 : 2.4; s.cool = 26; s.size = w * 0.8; s.sizeEnd = w * 1.5; s.grow = 16; s.life = heavy ? 0.16 : 0.09;
    particles.add();
    sparks(at, heavy ? 12 : 3, heavy ? 42 : 24);
    // Wolke aus wenigen Ballen: innen dicht, bleibt mit dem Wind stehen
    for (let i = 0; i < (heavy ? 8 : 2); i++) {
      const p = particles.reset();
      const a = rnd() * TAU;
      const up = range(-0.9, 0.9);
      const flat = Math.sqrt(1 - up * up);
      const v = w * range(1.2, 4.4);
      p.x = at.x; p.y = at.y; p.z = at.z;
      p.vx = Math.cos(a) * flat * v; p.vy = up * v; p.vz = Math.sin(a) * flat * v;
      p.drag = 5; p.wind = 1; p.lift = 0.15; p.swirl = w * 0.3;
      p.size = w * range(0.16, 0.26); p.sizeEnd = w * range(0.5, 0.85); p.grow = 5; p.rot = rnd() * TAU; p.spin = range(-0.3, 0.3);
      p.tile = pick(0, PUFFS); p.warp = 0.3; p.heat = range(0.8, 1.1); p.cool = 6; p.life = range(3.4, 5.6) * (heavy ? 1 : 0.55);
      p.fadeOut = 0.35; p.erodeEnd = 0.9; p.alpha = 0.92;
      soot(p, 0.8);
      particles.add();
    }
  }

  /** Magnesiumfackel: gleissender Punkt mit weisser Rauchfahne */
  function feedFlare(e: Source, dt: number): void {
    const s = particles.reset();
    s.x = e.position.x; s.y = e.position.y; s.z = e.position.z; s.tile = GLOW; s.glow = 1; s.r = 1; s.g = 0.8; s.b = 0.55;
    s.heat = range(3.4, 5.2); s.cool = 9; s.size = e.size * range(1.6, 2.2); s.sizeEnd = s.size * 0.7; s.life = Math.min(0.07, dt * 1.6);
    particles.add();
    e.due += 11 * dt;
    while (e.due >= 1) {
      e.due -= 1;
      const p = particles.reset();
      place(p, e, rnd(), e.size * 0.2);
      p.vy = range(0.5, 2); p.drag = 0.8; p.wind = 0.9; p.lift = 0.6; p.swirl = 1.2;
      p.size = e.size * 0.35; p.sizeEnd = e.size * range(1.5, 2.6); p.grow = 0.8; p.rot = rnd() * TAU; p.spin = range(-0.4, 0.4);
      p.tile = pick(0, PUFFS); p.warp = 0.3; p.life = range(2.2, 3.6); p.fadeIn = 0.1; p.fadeOut = 0.3; p.erodeEnd = 0.9; p.alpha = 0.6; p.heat = 0.7; p.cool = 6;
      white(p, 0.75);
      particles.add();
    }
    e.due2 += 14 * dt;
    if (e.due2 >= 1) {
      e.due2 -= 1;
      sparks(e.position, 1, 9);
    }
  }

  function feed(e: Source, dt: number): void {
    const p = e.position;
    if (!e.started) {
      // Noch nie gesetzt (Ursprung): warten, sonst entstünde etwas am Nullpunkt
      if (p.x === 0 && p.y === 0 && p.z === 0) return;
      e.started = true;
      e.last.copy(p);
      if (e.kind === 'trail') return;
    }
    if (p.distanceToSquared(e.last) > JUMP * JUMP) e.last.copy(p);
    if (e.strength > 0.01 && dt > 0) {
      if (e.kind === 'fire') feedFire(e, dt);
      else if (e.kind === 'trail') feedTrail(e, dt);
      else if (e.kind === 'flare') feedFlare(e, dt);
      else if (e.kind === 'fog') feedFog(e, dt);
      else feedSmoke(e, dt, e.kind === 'steam');
    }
    e.last.copy(p);
  }

  function updateLights(time: number, dt: number): void {
    for (let i = 0; i < 2; i++) {
      const light = lights[i]!;
      const f = flashes[i];
      let power = 0;
      if (f) {
        f.age += dt;
        const k = Math.sqrt(f.size / 12);
        if (f.age >= f.life) flashes[i] = null;
        else {
          power = f.size * f.size * (130 * Math.exp(-f.age / (0.075 * k)) + 9 * Math.exp(-f.age / (0.5 * k)) * (1 - f.age / f.life));
          light.position.set(f.x, f.y, f.z);
          light.color.setRGB(1, 0.56, 0.25);
        }
      } else if (i === 1) {
        // Freies Licht: flackert beim stärksten Feuer
        let best: Source | null = null;
        for (const e of sources) {
          if (e.kind === 'fire' && e.started && e.strength > 0 && (!best || e.size * e.strength > best.size * best.strength)) best = e;
        }
        if (best) {
          const w = best.size * best.strength;
          const flicker = 0.8 + 0.13 * Math.sin(time * 13.1) + 0.1 * Math.sin(time * 23.7 + 1.3) + 0.08 * Math.sin(time * 7.3);
          power = 14 * w * w * flicker;
          light.position.copy(best.position);
          light.position.y += w * 0.9;
          light.color.setRGB(1, 0.46, 0.16);
        }
      }
      light.intensity = power;
      lighting.flashAt[i]!.copy(light.position);
      // Rauch bekommt weniger ab als Oberflächen: die Ballen verdecken sich gegenseitig
      lighting.flash[i]!.copy(light.color).multiplyScalar((power / Math.PI) * (f ? 0.3 : 0.4));
    }
  }

  return {
    explosion,
    splash,
    debris: throwDebris,
    sparks,
    chaff,
    emitter,
    tracer,
    muzzle,
    exhaust,
    flak,
    update(time: number, step: number, camera: Camera): void {
      const dt = Math.min(0.1, Math.max(0, step));
      now = time;
      particles.update(time, dt);
      for (let i = columns.length - 1; i >= 0; i--) {
        const c = columns[i]!;
        c.age += dt;
        if (c.age < c.life) feedColumn(c, dt);
        else columns.splice(i, 1);
      }
      for (let i = sources.length - 1; i >= 0; i--) {
        const e = sources[i]!;
        if (e.stopped) sources.splice(i, 1);
        else feed(e, dt);
      }
      debris.update(time, dt);
      rings.update(time, dt);
      updateLights(time, dt);
      camera.updateMatrixWorld();
      particles.write(time, dt, camera);
    },
    clear(): void {
      particles.clear();
      rings.clear();
      debris.clear();
      sources.length = 0;
      columns.length = 0;
      flashes[0] = flashes[1] = null;
      updateLights(now, 0);
    },
    dispose(): void {
      particles.dispose();
      rings.dispose();
      debris.dispose();
      for (const l of lights) { l.removeFromParent(); l.dispose(); }
    },
    setLight(direction, sun, ambient, ground): void {
      lighting.direction.copy(direction).normalize();
      lighting.sun.copy(sun);
      lighting.sky.copy(ambient);
      if (ground) lighting.ground.copy(ground);
      else lighting.ground.copy(ambient).multiplyScalar(0.27);
    }
  };
}) satisfies CreateFx;
