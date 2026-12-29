/** Die erste Stufe kommt zurück: aus den Wolken auf den Platz neben dem Startturm. Gerechnet wird in core/landing.ts. */
import { Group, Matrix4, PerspectiveCamera, Quaternion, Vector3, type Scene } from 'three';
import type { Emitter, Missile, Shed } from '../contracts.ts';
import type { Design } from '../core/design.ts';
import { LANDING, newHoming, pilotHoming, stepHoming, stopping, type Booster, type Homing, type Touch } from '../core/landing.ts';
import { SCALE } from '../core/rocket.ts';
import type { Site } from '../core/sites.ts';
import { waveHeight } from '../core/waves.ts';
import { createMissile } from '../models/missiles.ts';
import { createPad, type Pad } from '../models/pad.ts';
import type { Scene as Ear } from '../sound/mix.ts';
import type { Mood } from '../world/moods.ts';
import { createPlume, type Plume } from '../world/plume.ts';
import type { Battle, Noise } from './battle.ts';
import type { Subject } from './photo.ts';
import type { Film } from './post.ts';

export interface HomingReadout {
  /** Fusshöhe in m, Sinktempo in m/s */
  height: number;
  sink: number;
  /** 0…1 */
  fuel: number;
  gas: number;
  lit: boolean;
  /** so hoch muss sie zünden, in m; hot = jetzt */
  burnAt: number;
  hot: boolean;
  /** Platz im Bild und Ort, an dem sie ankäme, in halben Bildhöhen um die Mitte */
  pad: { x: number; y: number; behind: boolean };
  lands: { x: number; y: number; behind: boolean };
  auto: boolean;
  canAuto: boolean;
  cloud: number;
  down: boolean;
}
export interface Homecoming {
  readonly active: boolean;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly readout: HomingReadout;
  film(through?: PerspectiveCamera): Film;
  subject(): Subject;
  floor(x: number, z: number): number;
  still(through: PerspectiveCamera): void;
  begin(o: { plan: Design; booster: Booster; tall: number; site: Site; mood: Mood; canAuto: boolean; auto: boolean }): void;
  key(code: string, down: boolean): boolean;
  /** Triebwerk zünden */
  ignite(): void;
  toggleAuto(): void;
  release(): void;
  update(dt: number): void;
  /** vorspulen: Der Autopilot fliegt, sonst fällt sie */
  skip(): void;
  resize(width: number, height: number): void;
  leave(): void;
  ear(): Ear;
  state(): Homing | null;
  onCall(text: string, big?: boolean): void;
  onNoise(kind: Noise, distance: number, power: number): void;
  onEnd(out: Touch): void;
}
const KEYS: Record<string, readonly [number, number]> = { KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0], KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1] };
const Y = new Vector3(0, 1, 0);
const ease = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const SAY: Record<Touch, string> = { dot: 'Right on the dot', pad: 'Touchdown', rough: 'Hard landing', beside: 'Down, beside the pad', tipped: 'Tipping over!', hard: 'Stage lost', sea: 'In the water' };

export function createHomecoming(battle: Battle): Homecoming {
  const { env, fx, light } = battle.stage;
  const camera = new PerspectiveCamera(42, 1.6, 0.5, 15_000);
  /** Startplatz mit Landeplatz, wie beim Start zur Sonne gedreht */
  const yard = new Group();
  let pad: Pad | null = null;
  let rocket: Missile | null = null;
  const body = new Group();
  body.scale.setScalar(SCALE);
  let plume: Plume | null = null;
  let h: Homing | null = null;
  let b: Booster = { push: 24, burn: 30 };
  let spot = LANDING.cape;
  let facing = 0;
  let time = 0;
  let after = 0;
  let ended = false;
  let auto = false;
  let shake = 0;
  /** Füsse unter der Mitte der Stufe, Düse unter der Mitte, in m */
  let feet = 20;
  let bottom = 20;
  /** Umfallen nach dem Aufsetzen */
  let tip = 0;
  let fell = 0;
  let trail: Emitter | null = null;
  let dust: Emitter[] = [];
  let loose: { shed: Shed; vel: Vector3; spin: Vector3; age: number }[] = [];
  const keys = new Set<string>();
  const told = new Set<string>();
  const [p, q, at, nose, eye, look] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const ground = new Vector3();
  const basis = new Matrix4();
  const turn = new Quaternion();
  const sun = new Vector3();
  const film: Film = { exposure: 1, color: 1, bloom: 0.22, edge: 0.42, grain: 0.16, sun, rain: 0 };
  const readout: HomingReadout = { height: 0, sink: 0, fuel: 1, gas: 0.8, lit: false, burnAt: 0, hot: false, pad: { x: 0, y: 0, behind: false }, lands: { x: 0, y: 0, behind: false }, auto: false, canAuto: false, cloud: 1, down: false };

  /** örtlich auf dem Startplatz → Szene */
  const out = (v: Vector3): Vector3 => v.applyAxisAngle(Y, facing);
  const say = (id: string, text: string, big = false) => {
    if (told.has(id)) return;
    told.add(id);
    home.onCall(text, big);
  };
  const noise = (kind: Noise, power = 0) => home.onNoise(kind, camera.position.distanceTo(at), power);
  const pose = () => {
    // am Schluss kippt sie über einen Fuss
    const lean = h!.lean * (h!.out && h!.out !== 'tipped' ? 1 - ease(after / 0.6) : 1) + tip;
    const [s, c] = [Math.sin(lean), Math.cos(lean)];
    nose.set(s, c, 0);
    basis.makeBasis(p.set(c, -s, 0), q.set(0, 0, 1), look.set(-s, -c, 0));
    turn.setFromRotationMatrix(basis);
    at.set(spot.x + h!.x, spot.y + 0.1 + h!.y, spot.z).addScaledVector(nose, feet);
    out(at);
    out(nose);
    body.position.copy(at);
    body.quaternion.copy(turn).premultiply(q2.setFromAxisAngle(Y, facing));
  };
  const q2 = new Quaternion();
  const mark = (x: number, y: number, z: number, into: { x: number; y: number; behind: boolean }) => {
    out(p.set(x, y, z));
    const front = q.copy(p).applyMatrix4(camera.matrixWorldInverse).z < 0;
    p.project(camera);
    Object.assign(into, { x: p.x * camera.aspect, y: p.y, behind: !front });
  };
  /** oben schaut man an der Stufe vorbei hinunter auf den Platz, unten steht die Kamera neben ihm */
  const view = () => {
    const s = h!;
    const long = feet + (rocket ? rocket.length * SCALE - bottom : 20);
    const high = ease((s.y - 260) / 1100);
    const near = 1 - ease((s.y - 40) / 420);
    const wide = 1.35 / Math.min(1.5, camera.aspect);
    // neben der Stufe, von schräg oben
    p.set(spot.x + s.x, spot.y + s.y + feet, spot.z);
    eye.copy(p).add(q.set((-34 + 22 * high) * wide, 16 + (long * 0.9 + 74) * high, ((long * 1.5 + 46) * (1 - high) + (long * 0.5 + 34) * high) * wide));
    // fester Platz am Boden
    ground.set(spot.x - 46, spot.y + 5.5, spot.z + (86 + long * 0.75) * wide);
    eye.lerp(ground, near);
    if (after) eye.add(q.set(after * 2.6, after * 0.5, 0));
    // Blick zwischen Stufe und Platz hindurch: beide bleiben im Bild
    look.copy(p).add(q.set(0, -long * 0.3, 0)).sub(eye).normalize();
    q.set(spot.x, spot.y, spot.z).sub(eye).normalize();
    look.lerp(q, 0.5 * high).add(eye);
    out(eye);
    out(look);
    camera.position.copy(eye);
    camera.position.y = Math.max(camera.position.y, waveHeight(camera.position.x, camera.position.z, time) + 2.4);
    // von oben gesehen bleibt rechts rechts
    camera.up.copy(out(q.set(0, 1 - high, -high).normalize()));
    camera.lookAt(look);
    // weit oben ist nichts nah: so reicht die Tiefe für Platte und Boden
    const close = 0.5 + 24 * high;
    if (Math.abs(camera.near - close) > 0.05) {
      camera.near = close;
      camera.updateProjectionMatrix();
    }
    const j = shake * shake * 0.013;
    camera.rotateX(Math.sin(time * 47) * j);
    camera.rotateZ(Math.sin(time * 39 + 2) * j * 0.7);
    camera.updateMatrixWorld();
  };
  const report = () => {
    const s = h!;
    const need = stopping(s, b, 0.86);
    Object.assign(readout, { height: s.y, sink: -s.vy, fuel: Math.max(0, 1 - s.burn / b.burn), gas: s.gas, lit: s.lit, burnAt: need + 20, hot: !s.lit && !s.out && s.burn < b.burn && s.y < need + 70, auto, down: !!s.out });
    readout.cloud = Math.max(0, 1 - s.t / 1.3);
    mark(spot.x, spot.y, spot.z, readout.pad);
    // wo sie ankäme, wenn es so weiterginge
    const left = s.y / Math.max(6, -s.vy * (s.lit ? 0.6 : 1));
    mark(spot.x + s.x + s.vx * left * (s.lit ? 0.75 : 1), spot.y, spot.z, readout.lands);
  };
  const wreck = (big: boolean) => {
    if (!rocket) return;
    pose();
    body.updateMatrixWorld(true);
    const r = () => Math.random() - 0.5;
    for (const shed of rocket.burst()) {
      battle.scene.attach(shed.group);
      loose.push({ shed, vel: new Vector3(r() * 26, 7 + Math.random() * 18, r() * 26), spin: new Vector3(r() * 3, r() * 3, r() * 3), age: 0 });
    }
    p.copy(at);
    p.y = Math.max(2, p.y - feet * 0.6);
    fx.explosion(p, big ? 44 : 30, { water: false });
    noise('blast', big ? 44 : 30);
    body.visible = false;
    shake = 1;
  };
  const touch = () => {
    const s = h!;
    const what = s.out!;
    home.onCall(SAY[what], true);
    if (what === 'hard') wreck(true);
    else if (what === 'sea') {
      fx.splash(p.copy(at).setY(0), 34);
      noise('splash', 30);
      body.visible = false;
    } else {
      shake = Math.min(1, 0.25 + s.hit * 0.09);
      noise('release', 1);
      if (what === 'rough') fx.sparks(p.copy(at).addScaledVector(nose, -feet), 30, 12);
    }
  };

  const home: Homecoming = {
    get active() { return !!h; },
    get scene() { return battle.scene; },
    camera, readout,
    onCall: () => {}, onNoise: () => {}, onEnd: () => {},
    film(through = camera) {
      const { exposure, color } = env.weather;
      q.copy(env.sunDirection).multiplyScalar(1000).add(through.position).applyMatrix4(through.matrixWorldInverse);
      const ahead = -q.z;
      q.applyMatrix4(through.projectionMatrix);
      const off = Math.max(Math.abs(q.x), Math.abs(q.y));
      sun.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5, ahead > 0 ? 0.34 * Math.max(0, Math.min(1, (1.7 - off) / 0.9)) : 0);
      return Object.assign(film, { exposure, color });
    },
    subject: () => ({ at, size: (rocket ? rocket.length * SCALE : 30) * 0.8 }),
    floor: (x, z) => Math.max(waveHeight(x, z, time) + 0.8, spot.land ? 4.6 : 0),
    still(through) {
      env.update(time, 0, through);
      fx.update(time, 0, through);
    },
    begin(o) {
      home.leave();
      light(o.mood);
      b = o.booster;
      spot = { ...LANDING[o.site.id] };
      const { sunDirection: s } = env;
      facing = Math.atan2(s.x, s.z) + 1.12;
      yard.rotation.y = facing;
      pad = createPad(o.tall, [], o.site.id);
      yard.add(pad.group);
      battle.scene.add(yard);
      rocket = createMissile(o.plan);
      rocket.brake(0);
      body.add(rocket.group);
      body.visible = true;
      plume = createPlume();
      battle.scene.add(body, plume.mesh);
      // tiefster Punkt: Fuss des Beins oder die Düse
      bottom = rocket.nozzle.z * SCALE;
      feet = footOf(rocket, body) ?? bottom;
      feet = Math.max(feet, bottom + 0.6);
      h = newHoming(Math.random);
      time = after = shake = tip = fell = 0;
      ended = false;
      told.clear();
      keys.clear();
      auto = o.auto && o.canAuto;
      readout.canAuto = o.canAuto;
      camera.fov = 42;
      camera.updateProjectionMatrix();
      pose();
      view();
      report();
      home.onCall('First stage coming down', true);
    },
    key(code, down) {
      if (code in KEYS) {
        if (down) keys.add(code);
        else keys.delete(code);
        return true;
      }
      if (!down || !h || h.out) return false;
      if (code === 'Space') home.ignite();
      else if (code === 'KeyX') h.lit = false;
      else if (code === 'KeyP') home.toggleAuto();
      else return false;
      return true;
    },
    ignite() {
      if (!h || h.out || h.lit) return;
      if (h.burn >= b.burn) return home.onCall('Out of fuel');
      h.lit = true;
      noise('ignite');
      say('burn', 'Landing burn');
    },
    toggleAuto() {
      if (!readout.canAuto) return home.onCall('No autopilot aboard');
      auto = !auto;
      home.onCall(auto ? 'Autopilot on' : 'You have it');
    },
    release: () => keys.clear(),
    update(dt) {
      if (!h || !rocket || !plume) return;
      time += dt;
      const was = { lit: h.lit, legs: h.legs };
      if (!h.out) {
        let [steer, gas] = [0, 0];
        for (const k of keys) { steer += KEYS[k]![0]; gas += KEYS[k]![1]; }
        if (auto && (steer || gas)) home.toggleAuto();
        const n = Math.max(1, Math.ceil(dt / 0.02));
        for (let i = 0; i < n && !h.out; i++) {
          if (auto) ({ steer, gas } = pilotHoming(h, b));
          stepHoming(h, b, steer, gas, dt / n, spot.land);
        }
        if (h.lit && !was.lit) {
          noise('ignite');
          say('burn', 'Landing burn');
        }
        if (h.legs > 0 && !was.legs) {
          say('legs', 'Legs down');
          noise('release');
        }
        if (h.burn >= b.burn) say('dry', 'Out of fuel');
        if (h.out) touch();
      } else {
        after += dt;
        if (h.out === 'tipped' && !fell) {
          tip += (0.05 + Math.abs(tip) * 1.5) * dt * (h.lean + h.vx * 0.02 >= 0 ? 1 : -1);
          if (Math.abs(tip) > 1.35) {
            fell = after;
            wreck(false);
          }
        }
        if (after > (h.out === 'tipped' ? fell ? fell + 2.6 : 9 : 5) && !ended) {
          ended = true;
          home.onEnd(h.out);
        }
      }
      rocket.brake(ease(h.legs));
      pose();
      const power = h.lit ? 0.45 + 0.55 * h.gas : 0;
      rocket.setThrust(power, time);
      plume.set(body.visible ? power * 0.8 : 0, 0.02, false, time);
      plume.mesh.position.copy(rocket.nozzle).multiplyScalar(SCALE).applyQuaternion(body.quaternion).add(at);
      plume.mesh.quaternion.copy(body.quaternion);
      // Spur in der Luft, Staub und Dampf über dem Platz
      if (power && h.y > 160) {
        trail ??= fx.emitter('trail', 4.5);
        trail.position.copy(plume.mesh.position).addScaledVector(nose, -16);
        trail.strength = 0.16 * power;
      } else if (trail) {
        trail.stop();
        trail = null;
      }
      const blow = power * (1 - ease((h.y - 20) / 110));
      if (blow > 0.03 && !dust.length) dust = [0, 1, 2, 3].map(() => fx.emitter('steam', 9));
      dust.forEach((d, i) => {
        const a = i * 1.571 + 0.5;
        out(d.position.set(spot.x + h!.x + Math.cos(a) * 19, spot.y + 1.4, spot.z + Math.sin(a) * 19));
        d.strength = blow * 0.7;
      });
      if (dust.length && blow <= 0.03) {
        dust.forEach((d) => d.stop());
        dust = [];
      }
      shake = Math.max(0, shake - dt * 0.8, power * (0.18 + 0.4 * (1 - ease(h.y / 500))));
      loose = loose.filter((l) => {
        l.age += dt;
        l.vel.y -= 9.8 * dt;
        l.shed.group.position.addScaledVector(l.vel, dt);
        const w = l.spin.length();
        if (w > 0) l.shed.group.quaternion.multiply(q2.setFromAxisAngle(p.copy(l.spin).normalize(), w * dt));
        if (l.shed.group.position.y < spot.y + 1.2) {
          l.shed.group.position.y = spot.y + 1.2;
          l.vel.set(l.vel.x * 0.3, Math.abs(l.vel.y) > 5 ? -l.vel.y * 0.25 : 0, l.vel.z * 0.3);
          l.spin.multiplyScalar(0.3);
        }
        return true;
      });
      pad!.update(1, 0, time);
      view();
      env.focusShadow(q.copy(at).setY(Math.min(at.y, 60)), 75);
      env.update(time, dt, camera);
      fx.update(time, dt, camera);
      report();
    },
    skip() {
      if (!h || h.out) { after = Math.max(after, 60); fell ||= 1; return; }
      const fly = readout.canAuto;
      for (let i = 0; i < 9000 && !h.out; i++) {
        const { steer, gas } = fly ? pilotHoming(h, b) : { steer: 0, gas: 0 };
        stepHoming(h, b, steer, gas, 0.02, spot.land);
      }
      pose();
      touch();
      view();
    },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    leave() {
      if (!h && !pad) return;
      h = null;
      trail?.stop();
      trail = null;
      dust.forEach((d) => d.stop());
      dust = [];
      loose.forEach((l) => l.shed.dispose());
      loose = [];
      rocket?.dispose();
      rocket = null;
      body.clear();
      body.removeFromParent();
      plume?.mesh.removeFromParent();
      plume?.dispose();
      plume = null;
      pad?.dispose();
      pad = null;
      yard.removeFromParent();
      keys.clear();
      fx.clear();
    },
    ear: () => ({ place: 'launch', tier: 0, jet: Infinity, thrust: h?.lit ? 0.35 + 0.65 * h.gas : 0, speed: h && !h.out ? Math.min(260, Math.hypot(h.vx, h.vy) * 1.3) : 0, nose: 0, tense: false, height: h ? h.y : 0 }),
    state: () => h
  };
  return home;
}
/** wie tief die ausgeklappten Füsse unter der Mitte liegen, in m */
function footOf(rocket: Missile, body: Group): number | null {
  rocket.brake(1);
  let deep = -Infinity;
  const [m, v] = [new Matrix4(), new Vector3()];
  body.updateMatrixWorld(true);
  const back = new Matrix4().copy(body.matrixWorld).invert();
  rocket.group.traverse((o) => {
    const mesh = o as unknown as { isInstancedMesh?: boolean; name: string; count: number; getMatrixAt(i: number, m: Matrix4): void; matrixWorld: Matrix4; geometry: { boundingBox: { max: Vector3; min: Vector3 } | null; computeBoundingBox(): void } };
    if (!mesh.isInstancedMesh || mesh.name !== 'folding') return;
    mesh.geometry.computeBoundingBox();
    const { max } = mesh.geometry.boundingBox!;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      v.set(0, max.y, 0).applyMatrix4(m).applyMatrix4(mesh.matrixWorld).applyMatrix4(back);
      deep = Math.max(deep, v.z);
    }
  });
  rocket.brake(0);
  return deep === -Infinity ? null : deep * SCALE;
}
