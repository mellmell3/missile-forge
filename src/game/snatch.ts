/** Filmkapsel fangen: das Transportflugzeug schleppt Haken unter sich her, darunter hängt die Kapsel am Schirm. */
import {
  BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Line, LineBasicMaterial, Matrix4, Mesh, MeshBasicMaterial,
  DoubleSide, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type Scene
} from 'three';
import type { Jet } from '../contracts.ts';
import { again, CANOPY, DROP, FALL, holds, HOOK, newGrab, offOf, SPEED, START, stepGrab, type Grab, type Outcome } from '../core/midair.ts';
import type { Scene as Ear } from '../sound/mix.ts';
import type { Noise } from './battle.ts';
import type { Film } from './post.ts';
import type { Subject } from './photo.ts';
import type { Battle } from './battle.ts';
import { createBucket, type Bucket } from '../models/bucket.ts';
import { createHauler } from '../models/jets.ts';
import { waveHeight } from '../core/waves.ts';
import type { Mood } from '../world/moods.ts';

export interface SnatchReadout {
  pass: number;
  /** Höhe der Kapsel in m, Sekunden bis zu den Haken */
  height: number;
  left: number;
  off: { x: number; y: number };
  /** in halben Bildhöhen um die Mitte: Rahmen, in den der Schirm gehört, und der Schirm selbst */
  frame: { x: number; y: number; w: number; h: number };
  chute: { x: number; y: number; r: number; behind: boolean };
  phase: 'run' | 'held' | 'gone' | 'turn' | 'sea';
}
export interface Snatch {
  readonly active: boolean;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly readout: SnatchReadout;
  film(through?: PerspectiveCamera): Film;
  subject(): Subject;
  floor(x: number, z: number): number;
  still(through: PerspectiveCamera): void;
  begin(mood: Mood): void;
  key(code: string, down: boolean): boolean;
  release(): void;
  update(dt: number): void;
  /** abbrechen: der Film kommt nass aus dem Meer */
  skip(): void;
  ear(): Ear;
  resize(width: number, height: number): void;
  leave(): void;
  state(): Grab | null;
  onCall(text: string, big?: boolean): void;
  onNoise(kind: Noise, distance: number, power: number): void;
  onEnd(out: Outcome): void;
}
const KEYS: Record<string, readonly [number, number]> = { KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1] };
/** Kamera hinter den Haken; auf der Linie, auf der sie fliegen */
const BEHIND = 27;
const FOV = 46;
/** Heckrampe, von dort gehen die Stangen aus */
const RAMP = new Vector3(0, -1.35, 7.5);
const TIP = new Vector3(HOOK.half - 0.4, -HOOK.high + 0.3, HOOK.back);
/** Gezeichnet wird tiefer, als sie fliegen: aus 12 000 Fuss wäre das Meer nur noch eine graue Fläche */
const NEAR = 0.32;
/** Wolken zwischen diesen Höhen im Bild */
const DECK = [330, 640] as const;
const Y = new Vector3(0, 1, 0);
const ease = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Haufenwolken unter dem Flugzeug; sie ziehen vorbei und geben das Gefühl für Tempo und Höhe */
const KINDS = 4;
function createWisps(each: number) {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  /** oben hell und bauschig, unten flach und grau */
  const paint = (): CanvasTexture => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [256, 128];
    const c = canvas.getContext('2d')!;
    const heads = Array.from({ length: 4 + Math.floor(rnd() * 3) }, () => ({ x: 60 + rnd() * 136, r: 22 + rnd() * 26 }));
    const puffs = heads.flatMap(({ x, r }) => Array.from({ length: 15 }, () => {
      const [a, d] = [rnd() * Math.PI, rnd() ** 0.5 * r];
      return { x: x + Math.cos(a) * d * 1.25, y: 92 - Math.sin(a) * d * 1.05, r: 7 + rnd() * 12 };
    })).sort((p, q) => q.y - p.y);
    for (const p of puffs) {
      const lit = Math.round(176 + 79 * Math.min(1, Math.max(0, (98 - p.y) / 52)));
      const g = c.createRadialGradient(p.x, p.y - p.r * 0.25, 0, p.x, p.y, p.r);
      g.addColorStop(0, `rgba(${lit},${lit},${Math.min(255, lit + 3)},0.62)`);
      g.addColorStop(0.55, `rgba(${lit},${lit},${Math.min(255, lit + 3)},0.3)`);
      g.addColorStop(1, `rgba(${lit},${lit},${lit},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 128);
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  };
  const group = new Group();
  const plane = new PlaneGeometry(1, 1);
  const DEEP = 3600;
  const kinds = Array.from({ length: KINDS }, () => {
    const material = new MeshBasicMaterial({ map: paint(), transparent: true, depthWrite: false, fog: false, side: DoubleSide });
    const mesh = new InstancedMesh(plane, material, each);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);
    return { material, mesh, puffs: Array.from({ length: each }, () => ({ x: (rnd() - 0.5) * 4600, y: DECK[0] + rnd() * (DECK[1] - DECK[0]), z: rnd() * DEEP, size: 210 + rnd() ** 2 * 420, flat: 0.4 + rnd() * 0.12, way: rnd() < 0.5 ? -1 : 1 })) };
  });
  const [m, at, scale] = [new Matrix4(), new Vector3(), new Vector3()];
  return {
    group,
    tint: (c: Color) => kinds.forEach((k) => k.material.color.copy(c)),
    update(camera: PerspectiveCamera) {
      for (const { mesh, puffs } of kinds) {
        puffs.forEach((p, i) => {
          // vor der Kamera im Kreis, damit immer neue kommen
          const far = (((camera.position.z - p.z) % DEEP) + DEEP) % DEEP - 200;
          at.set(p.x, p.y, camera.position.z - far);
          const k = ease((far + 180) / 260) * ease((DEEP - 200 - far) / 800);
          scale.set(p.size * k * p.way + 0.01, p.size * p.flat * k + 0.01, 1);
          mesh.setMatrixAt(i, m.compose(at, camera.quaternion, scale));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      plane.dispose();
      for (const { mesh, material } of kinds) {
        material.map!.dispose();
        material.dispose();
        mesh.dispose();
      }
    }
  };
}

/** zwei Stangen am Heck, dazwischen drei Seile mit Haken */
function createRig() {
  const group = new Group();
  const steel = new MeshStandardMaterial({ color: 0x4a4d50, metalness: 0.7, roughness: 0.45 });
  const rope = new LineBasicMaterial({ color: 0xd9d3bd });
  const [q, dir, a, b] = [new Quaternion(), new Vector3(), new Vector3(), new Vector3()];
  const rods: BufferGeometry[] = [];
  const end = (side: number, t: number, out: Vector3) => out.set(side * (1.15 + (TIP.x - 1.15) * t), RAMP.y + (TIP.y - RAMP.y) * t, RAMP.z + (TIP.z - RAMP.z) * t);
  for (const side of [-1, 1]) {
    end(side, 0, a);
    end(side, 1, b);
    dir.copy(b).sub(a);
    const g = new CylinderGeometry(0.055, 0.1, dir.length(), 10);
    const pole = new Mesh(g, steel);
    pole.position.copy(a).add(b).multiplyScalar(0.5);
    pole.quaternion.copy(q.setFromUnitVectors(Y, dir.normalize()));
    pole.castShadow = true;
    rods.push(g);
    group.add(pole);
  }
  const hook = new CylinderGeometry(0.05, 0.05, 0.5, 6);
  rods.push(hook);
  for (const t of [0.3, 0.62, 0.97]) {
    end(-1, t, a);
    end(1, t, b);
    const pts: number[] = [];
    for (let i = 0; i <= 20; i++) {
      const k = i / 20;
      const sag = 4 * k * (1 - k);
      pts.push(a.x + (b.x - a.x) * k, a.y - sag * 0.5, a.z + sag * 1.5);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pts, 3));
    rods.push(g);
    group.add(new Line(g, rope));
    for (const k of [0.25, 0.5, 0.75]) {
      const sag = 4 * k * (1 - k);
      const h = new Mesh(hook, steel);
      h.position.set(a.x + (b.x - a.x) * k, a.y - sag * 0.5 - 0.18, a.z + sag * 1.5 + 0.1);
      h.rotation.x = 0.9;
      group.add(h);
    }
  }
  return { group, dispose: () => { group.removeFromParent(); rods.forEach((g) => g.dispose()); steel.dispose(); rope.dispose(); } };
}

export function createSnatch(battle: Battle): Snatch {
  const { env, fx, light } = battle.stage;
  const camera = new PerspectiveCamera(FOV, 1.6, 0.5, 15_000);
  let g: Grab | null = null;
  let jet: Jet | null = null;
  let rig: ReturnType<typeof createRig> | null = null;
  let wisps: ReturnType<typeof createWisps> | null = null;
  let bucket: Bucket | null = null;
  let line: Line | null = null;
  let time = 0;
  let after = 0;
  let turn = 0;
  let ended = false;
  let roll = 0;
  let pitch = 0;
  let talk = 0;
  let last = '';
  let splashed = 0;
  const keys = new Set<string>();
  const [p, q, hook, aim] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const swing = { a: 0, v: 0, side: 0 };
  const loose = new Vector3();
  const readout: SnatchReadout = { pass: 1, height: START, left: 0, off: { x: 0, y: 0 }, frame: { x: 0, y: 0, w: 0, h: 0 }, chute: { x: 0, y: 0, r: 0, behind: false }, phase: 'run' };
  const sun = new Vector3();
  const film: Film = { exposure: 1, color: 1, bloom: 0.2, edge: 0.34, grain: 0.2, sun, rain: 0 };

  /** Versatz zwischen Rechnung und Bild, je Anflug fest */
  let sink = 0;
  /** Höhe im Bild */
  const up = (y: number) => y - sink;
  const say = (text: string, big = false) => { last = text; snatch.onCall(text, big); };
  /** Ansagen des Windenmanns, höchstens alle zwei Sekunden */
  const guide = (dt: number) => {
    talk -= dt;
    if (!g || talk > 0) return;
    const { x, y } = offOf(g);
    const [ax, ay] = [Math.abs(x), Math.abs(y)];
    const text = ax < 3 && ay < 2.6 ? 'On line' : ax / 1.4 > ay ? `${ax > 25 ? 'Come' : 'Easy'} ${x > 0 ? 'right' : 'left'}` : `${ay > 14 ? 'Come' : 'Easy'} ${y > 0 ? 'up' : 'down'}`;
    if (text === last) return;
    talk = 1.7;
    say(text);
  };
  const start = (next: Grab) => {
    g = next;
    sink = next.cy * (1 - NEAR);
    after = turn = splashed = 0;
    talk = 2.4;
    last = '';
    roll = pitch = 0;
    Object.assign(swing, { a: 0, v: 0, side: 0 });
    camera.fov = FOV;
    bucket!.shape(1, 0);
    bucket!.group.rotation.set(0, 0, 0);
    bucket!.group.visible = true;
    line!.visible = false;
    Object.assign(readout, { pass: g.pass, phase: 'run' });
    say(g.pass === 1 ? 'Capsule in sight' : `Pass ${g.pass}`, true);
  };
  const finish = (out: Outcome) => {
    if (ended) return;
    ended = true;
    snatch.onEnd(out);
  };
  const box = (z: number, w: number, h: number, x: number, y: number, out: { x: number; y: number; w: number; h: number }) => {
    const far = Math.max(1, camera.position.z - z) * Math.tan((camera.fov * Math.PI) / 360);
    p.set(x, y, z).project(camera);
    Object.assign(out, { x: p.x * camera.aspect, y: p.y, w: w / far, h: h / far });
  };
  /** Blick nach dem Flugzeug; swing 0…1 geht nach dem Fang um es herum */
  const view = (around: number, dt: number) => {
    const s = g!;
    const mid = up(s.y) - DROP;
    aim.set(s.x, mid + 1.2, s.z - 200);
    camera.position.set(s.x, mid + 0.6, s.z + HOOK.back + BEHIND);
    if (around > 0) {
      const a = 0.95 * ease(around);
      const r = HOOK.back + BEHIND - 6 * ease(around);
      camera.position.set(s.x + Math.sin(a) * r, mid + 0.6 + 7 * ease(around), s.z + 6 * ease(around) + Math.cos(a) * r);
      aim.lerp(q.set(s.x, up(s.y) - 3.2, s.z + 8), ease(around * 1.3));
    }
    const shake = 0.02 + 0.03 * (s.pass - 1);
    camera.position.x += Math.sin(time * 7.3) * shake;
    camera.position.y += Math.sin(time * 9.1) * shake;
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.rotateZ(roll * 0.16 * (1 - ease(around)));
    camera.updateMatrixWorld();
    void dt;
  };

  const snatch: Snatch = {
    get active() { return !!g; },
    get scene() { return battle.scene; },
    camera, readout,
    onCall: () => {}, onNoise: () => {}, onEnd: () => {},
    film(through = camera) {
      const { exposure, color } = env.weather;
      q.copy(env.sunDirection).multiplyScalar(1000).add(through.position).applyMatrix4(through.matrixWorldInverse);
      const ahead = -q.z;
      q.applyMatrix4(through.projectionMatrix);
      const out = Math.max(Math.abs(q.x), Math.abs(q.y));
      sun.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5, ahead > 0 ? 0.14 * Math.max(0, Math.min(1, (1.6 - out) / 0.9)) : 0);
      return Object.assign(film, { exposure, color });
    },
    subject: () => (readout.phase === 'sea' ? { at: bucket!.group.position.clone().setY(4), size: 9 } : { at: jet!.group.position.clone().add(new Vector3(0, -3, 6)), size: 17 }),
    floor: (x, z) => waveHeight(x, z, time) + 0.8,
    still(through) {
      wisps!.update(through);
      env.update(time, 0, through);
      fx.update(time, 0, through);
    },
    begin(mood) {
      snatch.leave();
      light(mood);
      time = 0;
      ended = false;
      jet = createHauler();
      rig = createRig();
      jet.group.add(rig.group);
      bucket = createBucket();
      wisps = createWisps(15);
      const rope = new BufferGeometry();
      rope.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3));
      line = new Line(rope, new LineBasicMaterial({ color: 0xe4dec8 }));
      line.frustumCulled = false;
      battle.scene.add(jet.group, bucket.group, wisps.group, line);
      // Wolken: heller als der Dunst, aber nicht reinweiss
      wisps.tint(new Color().copy(env.fogColor).lerp(new Color(1, 1, 1), 0.5));
      start(newGrab(Math.random));
      snatch.update(0);
    },
    key(code, down) {
      if (!(code in KEYS)) return false;
      if (down) keys.add(code);
      else keys.delete(code);
      return true;
    },
    release: () => keys.clear(),
    update(dt) {
      if (!g || !jet || !bucket) return;
      time += dt;
      const steer = { x: 0, y: 0 };
      if (!g.out) for (const k of keys) { steer.x += KEYS[k]![0]; steer.y += KEYS[k]![1]; }
      stepGrab(g, steer, dt);
      if (g.out) {
        if (!after) {
          const caught = holds(g.out);
          readout.phase = caught ? 'held' : 'gone';
          if (caught) {
            swing.v = 1.5;
            swing.side = offOf(g).x;
            say(g.out === 'clean' ? 'Clean catch!' : 'Got it!', true);
            snatch.onNoise('release', 20, 0);
          } else if (g.out === 'struck') {
            say('Chute on the wing!', true);
            snatch.onNoise('hurt', 24, 0);
            loose.set(0, 0, 0);
          } else say(g.out === 'wide' ? 'Wide!' : g.out === 'high' ? 'Too high!' : 'Too low!', true);
        }
        after += dt;
        // geradeaus weiter: nach dem Fang steigt das Flugzeug langsam
        g.z -= SPEED * dt;
        g.vx *= Math.exp(-dt / 0.8);
        g.x += g.vx * dt;
        g.vy += ((holds(g.out) ? 1.5 : 5) - g.vy) * (1 - Math.exp(-dt / 1.6));
        g.y += g.vy * dt;
        if (!holds(g.out) && g.out !== 'struck' && readout.phase !== 'sea') g.cy -= FALL * dt;
      }
      // ── Flugzeug ──
      const lean = 1 - Math.exp(-dt / 0.35);
      roll += (-g.vx / 27 - roll) * lean;
      pitch += ((g.out ? 0 : g.vy / 15) - pitch) * lean;
      jet.group.position.set(g.x, up(g.y), g.z);
      jet.group.rotation.set(pitch * 0.07 + 0.02, 0, roll * 0.3, 'YXZ');
      jet.setThrottle(0.8, time);
      jet.steer(steer.x, steer.y);
      jet.group.updateMatrixWorld(true);

      // ── Kapsel und Schirm ──
      const held = !!g.out && holds(g.out);
      if (readout.phase === 'sea') {
        // unten am Meer: die letzten Meter, dann schwimmt sie
        const sea = waveHeight(0, 0, time);
        // zerrissen: halb offen und schneller
        const torn = g.out === 'struck';
        if (!splashed) {
          g.cy -= FALL * (torn ? 1.7 : 1) * dt;
          if (g.cy - CANOPY.long <= sea + 1.2) {
            splashed = 1e-3;
            fx.splash(p.set(0, sea, 0), 5);
            snatch.onNoise('blast', 6, 2);
            say('Splashdown. Divers on the way', true);
          }
        } else {
          splashed += dt;
          g.cy += (sea + CANOPY.long + 1.25 - g.cy) * (1 - Math.exp(-dt * 3));
        }
        bucket.group.position.set(0, g.cy, 0);
        bucket.shape(torn ? 0.42 : 1, ease(splashed / 3.4));
        camera.position.set(17, Math.max(7.5, waveHeight(17, 23, time) + 3), 23);
        camera.lookAt(p.set(0, Math.max(3, g.cy - CANOPY.long * 0.72), 0));
        camera.updateMatrixWorld();
        if (splashed > 4.2) finish(g.out ?? 'low');
      } else if (held) {
        // die Leine läuft aus, dann zieht die Winde
        const reel = ease((after - 2.4) / 5.2);
        swing.v += (-swing.a * 3.4 + (1.32 - swing.a) * 7 - swing.v * 1.5) * dt;
        swing.a += swing.v * dt;
        hook.set(Math.max(-3.6, Math.min(3.6, swing.side * (1 - reel))), -DROP + (DROP - 1.0) * reel, HOOK.back + 5 * ease(after / 1.4) - (HOOK.back + 5 - 6.2) * reel);
        jet.group.localToWorld(p.copy(hook));
        bucket.group.position.copy(p);
        // der Schirm fällt zusammen und zieht die Kapsel waagrecht hinterher
        bucket.group.rotation.set(-swing.a, 0, Math.sin(time * 3.1) * 0.12 * (1 - reel) + swing.side * 0.03 * Math.exp(-after));
        bucket.shape(Math.max(0.16, 1 - after * (g.out === 'clean' ? 1.5 : 1.2)), 0);
        bucket.group.visible = after < 7.7;
        line!.visible = after < 7.7;
        const rope = line!.geometry.getAttribute('position') as Float32BufferAttribute;
        jet.group.localToWorld(q.copy(RAMP).setY(-0.4).setZ(4.9));
        rope.setXYZ(0, q.x, q.y, q.z);
        rope.setXYZ(1, p.x, p.y, p.z);
        rope.needsUpdate = true;
        if (after > 8.4) finish(g.out!);
      } else if (g.out === 'struck') {
        // hängt kurz am Flügel, reisst ab und fällt zurück
        const free = Math.max(0, after - 0.5);
        loose.z += Math.min(1, free) * SPEED * 0.9 * dt;
        loose.y -= Math.min(26, 30 * free) * dt;
        bucket.group.position.set(g.cx, up(g.y) - 1 + loose.y, g.z - 2 + loose.z);
        bucket.group.rotation.set(-1.2 - free * 1.7, 0, free * 1.1);
        bucket.shape(0.3, 0);
      } else {
        bucket.group.position.set(g.cx, up(g.cy), 0);
        bucket.group.rotation.set(0.05 * Math.sin(time * 0.9), 0, (0.03 + 0.05 * (g.pass - 1)) * Math.sin(time * 1.25 + g.phase));
        bucket.shape(1, 0);
      }
      bucket.sway(time);

      if (readout.phase !== 'sea') view(held ? (after - 0.7) / 4 : 0, dt);
      // ── verfehlt: Kehrtwende, danach der nächste Anflug; zuletzt fällt sie ins Meer ──
      if (!held && g.out && readout.phase !== 'sea') {
        if (after > 2.3 && readout.phase !== 'turn') {
          readout.phase = 'turn';
          turn = 0;
          const next = again(g, Math.random);
          say(next ? 'Coming around' : g.out === 'struck' ? 'No second pass' : 'Too low for another pass', true);
        }
        if (readout.phase === 'turn' && (turn += dt) > 2.2) {
          const next = again(g, Math.random);
          if (next) start(next);
          else dive();
        }
      }
      // ── Anzeige ──
      camera.updateProjectionMatrix();
      const { x, y } = offOf(g);
      Object.assign(readout.off, { x, y });
      readout.height = readout.phase === 'turn' && !again(g, () => 0.5) ? 0 : Math.max(0, g.cy);
      readout.left = Math.max(0, (g.z + HOOK.back) / SPEED);
      if (!g.out) {
        guide(dt);
        // Rahmen dort, wo die Haken am Schirm vorbeikommen
        box(Math.min(0, g.z + HOOK.back), HOOK.half, (HOOK.high - HOOK.low) / 2, g.x, up(g.y) - DROP, readout.frame);
        const c = { x: 0, y: 0, w: 0, h: 0 };
        box(0, CANOPY.r, CANOPY.r, g.cx, up(g.cy), c);
        Object.assign(readout.chute, { x: c.x, y: c.y, r: c.w, behind: camera.position.z < 0 });
      }
      wisps!.group.visible = readout.phase !== 'sea';
      wisps!.update(camera);
      const center = readout.phase === 'sea' ? bucket.group.position : jet.group.position;
      env.focusShadow(center, 34);
      env.update(time, dt, camera);
      fx.update(time, dt, camera);
    },
    skip() {
      if (!g || ended) return;
      if (readout.phase === 'sea') return finish(g.out ?? 'low');
      if (g.out && holds(g.out)) return finish(g.out);
      // verfehlt: gleich zum nächsten Anflug, nicht aufgeben
      const next = g.out && again(g, Math.random);
      if (next) start(next);
      else dive();
    },
    ear() {
      const sea = readout.phase === 'sea';
      return { place: 'battle', jet: sea ? Infinity : 30, tier: 0, thrust: 0, speed: sea ? 0 : SPEED, nose: 0, tense: false };
    },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    state: () => g,
    leave() {
      if (!g) return;
      g = null;
      keys.clear();
      jet?.dispose();
      rig?.dispose();
      bucket?.dispose();
      wisps?.dispose();
      if (line) {
        line.removeFromParent();
        line.geometry.dispose();
        (line.material as LineBasicMaterial).dispose();
      }
      jet = rig = bucket = wisps = line = null;
      fx.clear();
    }
  };
  /** Schnitt zum Meer */
  const dive = () => {
    readout.phase = 'sea';
    splashed = sink = 0;
    after ||= 1;
    g!.cy = CANOPY.long + 15;
    g!.out ??= 'low';
    jet!.group.visible = line!.visible = false;
    bucket!.group.visible = true;
    bucket!.group.rotation.set(0, 0, 0);
    camera.fov = 40;
    camera.updateProjectionMatrix();
  };
  return snatch;
}
