/**
 * Start einer Trägerrakete: Startplatz am Meer, durch die Wolkendecke, darüber der Blick aus grosser Höhe, dann die Bahn.
 * Gerechnet wird in core/ascent.ts; hier stehen Bild, Kamera, Bedienung und die Durchsagen.
 * Örtlicher Raum: +X Flugrichtung, +Y oben, +Z zur Kamera (Süden). Auf dem Startplatz ist er um «facing» gedreht.
 */
import { Color, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Matrix4, Vector2, Vector3, type Scene, type WebGLRenderer } from 'three';
import type { Emitter, Missile, Shed } from '../contracts.ts';
import {
  airspeed, altitude, arrived, autopilot, climb, cut, drop, dry, EARTH, guide, ignite, LOW_ORBIT, onPad, orbitOf, SPACE, SPIN, spent, STEP, stepAscent, type Ascent, type Orbit, type Vehicle
} from '../core/ascent.ts';
import { lengthOf, stagesOf, type Design } from '../core/design.ts';
import { partById, sectionOf } from '../core/parts.ts';
import { hasAutopilot, PAD_LATITUDE, payloadOf, SCALE, vehicleOf } from '../core/rocket.ts';
import { isSat, placed, type Launch as Flown, type SatId } from '../core/satellites.ts';
import { waveHeight } from '../core/waves.ts';
import { createMissile, createSatellite } from '../models/missiles.ts';
import { createPad, PAD_TOP, type Pad } from '../models/pad.ts';
import type { Scene as Ear } from '../sound/mix.ts';
import { createFx, type LitFx } from '../world/fx.ts';
import type { Mood } from '../world/moods.ts';
import { createPlume, type Plume } from '../world/plume.ts';
import { createHeights, type Heights } from '../world/space.ts';
import type { Battle, Noise } from './battle.ts';
import type { Film } from './post.ts';

/** Startplatz: Länge in rad */
const PAD_LONGITUDE = (-80.5 * Math.PI) / 180;
const EARTH_TURN = 7.2921e-5;
/** Hier liegt die Wolkendecke (m); darüber wechselt das Bild */
const DECK = 2400;
const FAIRING = 110_000;
const COUNT = 6;

export type Phase = 'idle' | 'pad' | 'count' | 'climb' | 'orbit' | 'freed' | 'over';
export type View = 'auto' | 'chase' | 'onboard' | 'ground';
export interface StageLight { name: string; left: number; /** Seitenbooster, null = keine (mehr) */ side: number | null; seconds: number; state: 'wait' | 'burn' | 'gone' }
export interface LaunchReadout {
  phase: Phase;
  /** Sekunden seit dem Abheben, vorher negativ */
  t: number;
  height: number;
  speed: number;
  apo: number;
  peri: number;
  target: number;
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
}
export interface Launcher {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly readout: LaunchReadout;
  film(): Film;
  begin(design: Design, mood: Mood): boolean;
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
  /** Schattierer vorab übersetzen */
  warmUp(): Promise<void>;
  state(): { a: Ascent; v: Vehicle } | null;
}

interface Loose { group: Group; rel: Vector3; vel: Vector3; spin: Vector3; age: number; shed?: Shed; heavy: number; done(): void }

const ease = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const Y = new Vector3(0, 1, 0);

export function createLauncher(renderer: WebGLRenderer, battle: Battle): Launcher {
  const { env, fx: lowFx } = battle.stage;
  const camera = new PerspectiveCamera(38, 1, 0.5, 15_000);
  /** Startplatz samt Rakete, gedreht zur Sonne */
  const site = new Group();
  let heights: Heights | null = null;
  let highFx: LitFx | null = null;
  const space = (): Heights => {
    if (!heights) {
      heights = createHeights(renderer);
      highFx = createFx(heights.scene);
    }
    return heights;
  };

  const readout: LaunchReadout = {
    phase: 'idle', t: 0, height: 0, speed: 0, apo: 0, peri: 0, target: 0, pitch: Math.PI / 2, want: Math.PI / 2, path: Math.PI / 2, throttle: 1, burning: false, rate: 1, pace: 'auto',
    auto: false, canAuto: false, stages: [], next: null, cloud: 0, view: 'auto', track: [], ahead: [], falls: true
  };
  let phase: Phase = 'idle';
  let a: Ascent | null = null;
  let v: Vehicle | null = null;
  let design: Design = [];
  let load: SatId = 'sat-1';
  let pad: Pad | null = null;
  let rocket: Missile | null = null;
  /** Rakete im Massstab 1:1 */
  const body = new Group();
  body.scale.setScalar(SCALE);
  const plume: Plume = createPlume();
  let sat: { group: Group; dispose(): void } | null = null;
  let loose: Loose[] = [];
  /** beim Verlassen freigeben */
  let loads: (() => void)[] = [];
  let trail: Emitter | null = null;
  let steam: Emitter[] = [];
  let high = false;
  let time = 20;
  let countdown = 0;
  let facing = 0;
  let full = 40;
  let auto = false;
  let byHand = true;
  let pace: 'auto' | number = 'auto';
  let calm = 0;
  let steer = 0;
  let held = 0;
  let top = 0;
  let peak = 0;
  let over = 0;
  /** seit wann die Rakete steht, und wann der Satellit frei kam */
  let rolled = 0;
  let freedAt = 0;
  let sure = 0;
  let told = new Set<string>();
  const keys = new Set<string>();
  /** Bild: Ort der Rakete im hohen Bild läuft langsam mit, damit die Spur zurückbleibt */
  const float = new Vector3(0, 4000, 0);
  const at = new Vector3();
  const eye = new Vector3();
  const look = new Vector3();
  const spot = new Vector3();
  const nose = new Vector3();
  const quat = new Quaternion();
  const basis = new Matrix4();
  const [p, q, w] = [new Vector3(), new Vector3(), new Vector3()];
  const film: Required<Pick<Film, 'exposure' | 'color' | 'bloom' | 'edge' | 'grain'>> & { sun: Vector3; rain: number } = { exposure: 1, color: 1, bloom: 0.22, edge: 0.42, grain: 0.6, sun: new Vector3(), rain: 0 };

  // Kamera
  let view: View = 'auto';
  const user = { yaw: 0, pitch: 0, zoom: 1 };
  let away = 0;
  let shake = 0;
  let mapped = 0;

  const fx = () => (high ? highFx! : lowFx);
  const scene = () => (high ? heights!.scene : battle.scene);
  /** örtlich → Szene (Richtung oder Ort) */
  const out = (x: Vector3): Vector3 => (high ? x : x.applyAxisAngle(Y, facing));
  const say = (id: string, text: string, big = false) => {
    if (told.has(id)) return;
    told.add(id);
    launcher.onCall(text, big);
  };
  const noise = (kind: Noise, power = 0) => launcher.onNoise(kind, high ? 60 : camera.position.distanceTo(body.position), power);

  const satOff = () => {
    sat?.dispose();
    sat = null;
  };
  const clear = () => {
    loose.forEach((l) => l.done());
    loose = [];
    trail?.stop();
    trail = null;
    steam.forEach((s) => s.stop());
    steam = [];
    loads.forEach((free) => free());
    loads = [];
    satOff();
    rocket?.dispose();
    rocket = null;
    pad?.dispose();
    pad = null;
    body.removeFromParent();
    plume.mesh.removeFromParent();
    site.removeFromParent();
    keys.clear();
    lowFx.clear();
    highFx?.clear();
  };

  /** Bild wechseln: in der Wolke, wo es niemand sieht */
  const swap = (up: boolean) => {
    loose.forEach((l) => l.done());
    loose = [];
    trail?.stop();
    trail = null;
    steam.forEach((s) => s.stop());
    steam = [];
    high = up;
    float.set(0, 4000, 0);
    fx().clear();
    if (up) space().scene.add(body, plume.mesh);
    else {
      battle.scene.add(body, plume.mesh);
      site.visible = true;
    }
  };

  /** Ort und Lage der Rakete */
  const pose = () => {
    const c = Math.cos(a!.pitch);
    const s = Math.sin(a!.pitch);
    nose.set(c, s, 0);
    // Rücken der Rakete zeigt von der Kamera weg nach Norden
    basis.makeBasis(p.set(s, -c, 0), q.set(0, 0, 1), w.set(-c, -s, 0));
    quat.setFromRotationMatrix(basis);
    if (high) at.copy(float);
    else {
      const along = Math.atan2(a!.x, a!.y) - a!.spin * a!.t;
      at.set(along * EARTH, Math.max(0, altitude(a!)) + PAD_TOP + full / 2, 0);
      out(at);
      quat.premultiply(TURN.setFromAxisAngle(Y, facing));
      out(nose);
    }
    body.position.copy(at);
    body.quaternion.copy(quat);
  };

  /** Stück fliegt davon: zurück gegen die Flugrichtung */
  const cast = (group: Group, vel: Vector3, spin: Vector3, heavy: number, done: () => void, shed?: Shed) => {
    scene().attach(group);
    loose.push({ group, rel: group.position.clone().sub(at), vel, spin, age: 0, heavy, done, ...(shed && { shed }) });
  };
  const separate = (what: 'side' | 'stage') => {
    if (!rocket) return;
    body.updateMatrixWorld(true);
    const joint = rocket.nozzle.clone();
    const piece = rocket.shed();
    if (!piece) return;
    if (!piece.side) joint.z -= piece.length;
    body.localToWorld(joint);
    const back = nose.clone().negate();
    const r = () => Math.random() - 0.5;
    cast(piece.group, back.multiplyScalar(what === 'side' ? 2 : 5), what === 'side' ? new Vector3() : new Vector3(0.05 + Math.random() * 0.06, r() * 0.05, r() * 0.1), what === 'side' ? 1.6 : 1, () => piece.dispose(), piece);
    if (high) {
      highFx!.sparks(joint, what === 'side' ? 20 : 46, 16);
      if (altitude(a!) < 60_000) highFx!.flak(joint, false);
    } else lowFx.sparks(joint, 40, 18);
    noise('release');
    shake = Math.min(1, shake + 0.4);
    calm = 5;
    launcher.onCall(what === 'side' ? 'Boosters away' : `Stage ${a!.stage + 1} ignition`);
  };
  /** Verkleidung in zwei Schalen */
  const unwrap = () => {
    const seat = rocket?.bare();
    if (!seat) return;
    const part = sectionOf(design[0]!);
    const long = part.length;
    const r = 0.225;
    const profile = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      return new Vector2(Math.max(0.002, r * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 1.9)) ** 2))), t * long - long / 2);
    });
    body.updateMatrixWorld(true);
    for (const s of [0, 1]) {
      const g = new LatheGeometry(profile, 28, s * Math.PI, Math.PI);
      const m = new MeshStandardMaterial({ color: 0xc9c7bd, roughness: 0.5, side: DoubleSide });
      const half = new Group();
      const mesh = new Mesh(g, m);
      // Drehachse der Schale liegt längs, Spitze nach −Z
      mesh.rotation.x = Math.PI / 2;
      half.add(mesh);
      half.position.z = (seat.from + seat.to) / 2;
      seat.holder.add(half);
      half.updateWorldMatrix(true, false);
      const side = new Vector3(s ? -1 : 1, 0, 0).applyQuaternion(quat);
      cast(half, side.clone().multiplyScalar(5.5).addScaledVector(nose, -1.5), new Vector3(0, s ? -0.5 : 0.5, 0.06), 0.5, () => { half.removeFromParent(); g.dispose(); m.dispose(); });
    }
    sat = createSatellite(load);
    sat.group.scale.setScalar(1 / SCALE);
    // sitzt auf einem Kegel dicht vor der Oberstufe
    const rear = { 'sat-1': 0.5, 'sat-2': 0.8, 'sat-3': 2.15 }[load];
    sat.group.position.z = seat.to - (rear + 0.55) / SCALE;
    seat.holder.add(sat.group);
    const cone = new Mesh(new LatheGeometry([new Vector2(0.21, 0), new Vector2(0.205, 0.012), new Vector2(0.075, 0.06), new Vector2(0.06, 0.06)], 40), new MeshStandardMaterial({ color: 0x8b8f8e, roughness: 0.5, metalness: 0.5, side: DoubleSide }));
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = seat.to;
    seat.holder.add(cone);
    loads.push(() => { cone.removeFromParent(); cone.geometry.dispose(); cone.material.dispose(); });
    noise('release');
    calm = 5;
    launcher.onCall('Fairing away');
  };

  const boom = () => {
    const size = high ? 60 : 46;
    pose();
    fx().explosion(at, size, { water: false });
    noise('blast', size);
    body.visible = false;
    plume.mesh.visible = false;
    trail?.stop();
    trail = null;
    shake = 1;
  };
  const lose = () => {
    boom();
    launcher.onCall(a!.end === 'broke' ? 'Vehicle lost' : a!.end === 'crash' ? 'Crashed' : 'Burned up', true);
    finish(4);
  };
  const flown = (): Flown => ({ top: Math.round(top / 100) / 10, end: a!.end, orbit: phase === 'freed' ? placed(design[0]!.id, orbitOf(a!)) : null, id: load, g: Math.round(peak * 10) / 10, hand: byHand });
  const finish = (wait: number) => {
    if (over) return;
    over = wait;
  };

  /** Was die Leertaste jetzt täte */
  const nextStep = (): { label: string; hot: boolean } | null => {
    if (!a || !v || a.end) return null;
    if (phase === 'pad') return { label: 'Launch', hot: true };
    if (phase === 'count') return { label: 'Hold', hot: false };
    if (phase === 'orbit') return { label: 'Deploy satellite', hot: !a.burning };
    if (phase !== 'climb') return null;
    if (!a.burning && a.fuel[a.stage]! > 0) return { label: 'Ignite', hot: arrived(a, readout.target) === false && altitude(a) > SPACE && climb(a).up < 60 };
    if (a.strapped) return { label: 'Drop boosters', hot: spent(a) };
    if (a.stage < v.stages.length - 1) return { label: `Stage ${a.stage + 2}`, hot: spent(a) };
    return null;
  };

  const steps = (dt: number) => {
    if (!a || !v || a.end) return;
    const want = guide(a, v, readout.target);
    let turn: number;
    if (auto) {
      const [stage, tied] = [a.stage, a.strapped];
      const burning = a.burning;
      turn = autopilot(a, v, readout.target);
      if (tied && !a.strapped && a.stage === stage) separate('side');
      else if (a.stage !== stage) separate('stage');
      if (burning && !a.burning) say('cut', 'Engine cutoff');
    } else {
      // im Zeitraffer feiner lenken, sonst übersteuert man
      turn = (steer * 1.25) / Math.max(1, readout.rate * 0.8);
      if (a.burning && !a.held && arrived(a, readout.target)) {
        cut(a);
        say('cut', 'Engine cutoff');
      }
    }
    readout.want = want;
    const before = a.fuel[a.stage]!;
    const sideBefore = a.side;
    stepAscent(a, v, turn, dt);
    if (sideBefore > 0 && a.side <= 0 && a.strapped) { calm = 5; if (!auto) launcher.onCall('Boosters empty'); }
    if (before > 0 && a.fuel[a.stage]! <= 0 && a.stage < v.stages.length - 1) { calm = 5; if (!auto) launcher.onCall('Stage empty'); }
    top = Math.max(top, altitude(a));
    peak = Math.max(peak, a.g);
  };

  /** Bahn vorausrechnen: Länge und Breite in Grad */
  const geo = (angle: number, t: number): [number, number] => {
    const [cl, sl, cb, sb] = [Math.cos(PAD_LONGITUDE), Math.sin(PAD_LONGITUDE), Math.cos(PAD_LATITUDE), Math.sin(PAD_LATITUDE)];
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const x = cb * cl * c - sl * s;
    const y = cb * sl * c + cl * s;
    const lon = Math.atan2(y, x) - EARTH_TURN * t;
    return [(((lon * 180) / Math.PI + 540) % 360) - 180, (Math.asin(sb * c) * 180) / Math.PI];
  };
  const plot = () => {
    if (!a) return;
    const here = geo(Math.atan2(a.x, a.y), a.t);
    const last = readout.track.at(-1);
    if (!last || Math.hypot(here[0] - last[0], here[1] - last[1]) > 0.6) readout.track.push(here);
    let [x, y, vx, vy] = [a.x, a.y, a.vx, a.vy];
    const list: [number, number][] = [here];
    readout.falls = true;
    const h = Math.max(4, Math.min(40, altitude(a) / 4000));
    if (altitude(a) > 2000) for (let i = 0; i < 260; i++) {
      const r = Math.hypot(x, y);
      if (r < EARTH) break;
      const k = -3.986e14 / r ** 3;
      vx += k * x * h;
      vy += k * y * h;
      x += vx * h;
      y += vy * h;
      if (i % 3 === 2) list.push(geo(Math.atan2(x, y), a.t + (i + 1) * h));
      if (i === 259 || (i > 100 && i * h > 5600)) { readout.falls = false; break; }
    }
    readout.ahead = list;
  };

  const report = () => {
    if (!a || !v) return;
    const h = Math.max(0, altitude(a));
    const o = orbitOf(a);
    const air = airspeed(a);
    const go = climb(a);
    readout.phase = phase;
    readout.t = phase === 'pad' ? -COUNT : phase === 'count' ? -countdown : a.t;
    readout.height = h;
    // am Boden zählt das Tempo über Grund, oben das im Raum
    readout.speed = air.speed + (Math.hypot(a.vx, a.vy) - air.speed) * ease((h - 20_000) / 70_000);
    readout.apo = o.apo;
    readout.peri = o.peri;
    readout.pitch = a.pitch;
    readout.path = air.speed > 25 ? Math.atan2(go.up, h > 60_000 ? go.along : go.along - SPIN * Math.cos(PAD_LATITUDE)) : a.pitch;
    readout.throttle = a.throttle;
    readout.burning = a.burning;
    readout.pace = pace;
    readout.auto = auto;
    readout.view = view;
    readout.next = nextStep();
    readout.stages.forEach((s, i) => {
      const tank = v!.stages[i]!;
      s.left = a!.fuel[i]! / tank.fuel;
      s.side = tank.side && (i > a!.stage || (i === a!.stage && a!.strapped)) ? (i > a!.stage ? 1 : a!.side / tank.side.fuel) : null;
      s.seconds = a!.fuel[i]! / (tank.vac / tank.flow) / (i === a!.stage ? Math.max(0.2, a!.throttle) : 1);
      s.state = i < a!.stage ? 'gone' : i === a!.stage && phase !== 'pad' && phase !== 'count' ? 'burn' : 'wait';
    });
  };

  const calls = () => {
    if (!a || !v) return;
    const h = altitude(a);
    if (!a.held) say('up', 'Liftoff', true);
    if (a.maxQ > 12_000 && a.q < a.maxQ * 0.985) say('q', 'Max Q');
    if (h >= SPACE) say('space', 'You are in space', true);
    if (h >= FAIRING && !told.has('fairing')) {
      told.add('fairing');
      unwrap();
    }
    if (phase === 'climb' && !a.burning && orbitOf(a).peri >= LOW_ORBIT) {
      phase = 'orbit';
      launcher.onCall('In orbit', true);
      calm = 3;
    }
    if (phase === 'climb' && dry(a) && orbitOf(a).peri < LOW_ORBIT) {
      say('dry', 'Out of fuel');
      finish(5);
    }
  };

  // ───────────── Kamera ─────────────
  const ground = new Vector3();
  const placeCamera = (dt: number) => {
    const h = altitude(a!);
    const long = rocket ? rocket.length * SCALE : full;
    const still = phase === 'pad' || phase === 'count';
    const near = Math.min(aspect(), 1.25);
    let fov = 38;
    const orbitAt = (yaw: number, tilt: number, dist: number) => {
      const t = Math.min(1.45, Math.max(-1.3, tilt + user.pitch));
      const s = yaw + user.yaw;
      return p.set(Math.sin(s) * Math.cos(t), Math.sin(t), Math.cos(s) * Math.cos(t)).multiplyScalar(dist * user.zoom);
    };
    const chase = view === 'chase' || (view === 'auto' && (still || h > 420)) || (high && view === 'ground');
    if (view === 'onboard' && !still && phase !== 'freed') {
      // Kamera aussen an der Oberstufe, Blick nach hinten
      const back = q.set(0, 0, 1).applyQuaternion(quat);
      const outer = w.set(-1, 0, 0).applyQuaternion(quat);
      const rest = (full - long) / 2;
      eye.copy(at).addScaledVector(outer, 6.4).addScaledVector(back, -Math.min(9, long * 0.24) + rest * 0);
      look.copy(eye).addScaledVector(back, 10).addScaledVector(outer, -2.6);
      camera.up.copy(outer);
      fov = 62;
    } else {
      camera.up.copy(Y);
      if ((phase === 'freed' || phase === 'over') && freedAt && sat) {
        sat.group.getWorldPosition(spot);
        away += (1 - away) * (1 - Math.exp(-dt / 1.6));
        look.copy(at).lerp(spot, away);
        eye.copy(look).add(orbitAt(-0.62 + (time - freedAt) * 0.03, 0.16, (long * 2.1) * (1 - away) + 15 * away));
      } else if (chase) {
        const up = ease((h - 420) / 1500);
        const wide = ease((h - 30_000) / 90_000);
        const yaw = still ? -0.5 + 0.022 * (time - rolled) : -0.42 - 0.22 * wide + 0.14 * Math.sin(time * 0.05);
        const tilt = still ? 0.03 : 0.02 + 0.13 * up + 0.05 * wide;
        const dist = (still ? long * 1.6 + 52 : long * 2.3 + 38) / near;
        eye.copy(out(orbitAt(yaw, tilt, dist))).add(at);
        look.copy(at);
        // Rakete etwas links, damit die Tafeln frei bleiben
        look.y -= long * (still ? 0.1 : 0.06);
        if (view === 'auto' && !still && h < 1300) {
          // weicher Übergang von der Kamera am Boden
          const k = ease((h - 420) / 880);
          eye.lerp(q.copy(ground), 1 - k);
        }
      } else {
        eye.copy(ground);
        look.copy(at);
        const far = eye.distanceTo(at);
        fov = Math.max(9, Math.min(38, (long * 3.4 * 57.3) / far));
      }
      if (still) ground.copy(eye);
      else if (!high && phase === 'climb' && h < 420 && !told.has('spot')) {
        told.add('spot');
        ground.copy(out(q.set(-0.52, 0, 0.85).normalize().multiplyScalar(full * 1.5 + 118))).setY(9);
      }
    }
    if (!high) eye.y = Math.max(eye.y, waveHeight(eye.x, eye.z, time) + 2.5, Math.hypot(eye.x, eye.z) < 160 ? 5.5 : 0);
    camera.position.copy(eye);
    camera.lookAt(look);
    const s = shake * shake * 0.016;
    camera.rotateX(Math.sin(time * 47) * s);
    camera.rotateZ(Math.sin(time * 39 + 2) * s * 0.7);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = view === 'onboard' ? fov : camera.fov + (fov - camera.fov) * (1 - Math.exp(-dt / 0.35));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };
  let ratio = 16 / 9;
  const aspect = () => ratio;

  const launcher: Launcher = {
    get scene() { return scene(); },
    camera, readout,
    onCall: () => {},
    onNoise: () => {},
    onEnd: () => {},
    film() {
      const dir = high ? heights!.sun : env.sunDirection;
      w.copy(dir).multiplyScalar(1000).add(camera.position).applyMatrix4(camera.matrixWorldInverse);
      const front = -w.z;
      w.applyMatrix4(camera.projectionMatrix);
      const off = Math.max(Math.abs(w.x), Math.abs(w.y));
      const beam = front > 0 ? Math.max(0, Math.min(1, high ? (1.08 - off) / 0.2 : (1.7 - off) / 0.9)) : 0;
      film.sun.set(w.x * 0.5 + 0.5, w.y * 0.5 + 0.5, beam * (high ? 0.12 : 0.34));
      if (high) Object.assign(film, { exposure: 1, color: 0.78, bloom: 0.26 });
      else Object.assign(film, { exposure: env.weather.exposure, color: env.weather.color, bloom: 0.22 });
      return film;
    },
    begin(plan, mood) {
      launcher.leave();
      const craft = vehicleOf(plan);
      const top0 = payloadOf(plan);
      if (!craft || !top0 || !isSat(top0.id)) return false;
      battle.stage.light(mood);
      design = plan;
      load = top0.id;
      v = craft;
      a = onPad(craft, PAD_LATITUDE);
      full = lengthOf(plan) * SCALE;
      // Startplatz so drehen, dass die Sonne von links hinten kommt
      const { sunDirection: sun } = env;
      facing = Math.atan2(sun.x, sun.z) + 1.12;
      site.rotation.y = facing;
      const joints: number[] = [];
      let z = 0;
      const total = lengthOf(plan);
      plan.forEach((s, i) => {
        const part = sectionOf(s);
        z += part.length;
        if (i === 0 || partById(s.id)!.kind === 'split') joints.push(PAD_TOP + (total - z) * SCALE - 1);
      });
      pad = createPad(full, joints);
      site.add(pad.group);
      battle.scene.add(site);
      rocket = createMissile(plan);
      body.add(rocket.group);
      body.visible = true;
      high = true;
      swap(false);
      phase = 'pad';
      rolled = time;
      auto = hasAutopilot(plan);
      byHand = !auto;
      pace = 'auto';
      view = 'auto';
      Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
      told = new Set();
      top = peak = freedAt = over = steer = held = away = shake = calm = sure = 0;
      const chain = stagesOf(plan);
      Object.assign(readout, {
        target: top0.orbit! * 1000, canAuto: auto, track: [], ahead: [], cloud: 0, rate: 1, falls: true,
        stages: chain.map(({ from, to }): StageLight => ({ name: partById(plan.slice(from, to + 1).find((s) => partById(s.id)!.kind === 'engine')!.id)!.name, left: 1, side: null, seconds: 0, state: 'wait' })).reverse()
      });
      camera.fov = 38;
      // hohe Bilder schon jetzt vorbereiten, solange die Rakete ruhig steht
      space();
      pose();
      placeCamera(0);
      report();
      return true;
    },
    act() {
      if (!a || !v || a.end || over) return;
      if (phase === 'pad') {
        phase = 'count';
        countdown = COUNT;
        launcher.onCall('Range is go');
        return;
      }
      if (phase === 'count') {
        if (countdown < 2.4) return;
        phase = 'pad';
        launcher.onCall('Hold');
        return;
      }
      if (phase === 'orbit') {
        if (!sat || a.burning) return;
        phase = 'freed';
        freedAt = time;
        body.updateMatrixWorld(true);
        scene().attach(sat.group);
        noise('release');
        launcher.onCall('Satellite free', true);
        finish(6.5);
        return;
      }
      if (phase !== 'climb') return;
      if (!a.burning && a.fuel[a.stage]! > 0) {
        ignite(a);
        told.delete('cut');
        noise('ignite');
        return;
      }
      if (!nextStep()) return;
      // volle Tanks wirft man nicht aus Versehen weg
      const left = a.strapped ? a.side / v.stages[a.stage]!.side!.fuel : a.fuel[a.stage]! / v.stages[a.stage]!.fuel;
      if (left > 0.02 && time - sure > 1.6) {
        sure = time;
        return launcher.onCall('Fuel left! Press again');
      }
      sure = 0;
      const what = drop(v, a);
      if (what) separate(what);
    },
    key(code, down) {
      if (phase === 'idle') return false;
      if (['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(code)) {
        if (down) keys.add(code);
        else keys.delete(code);
        return true;
      }
      if (!down) return false;
      if (code === 'Space' || code === 'Enter') launcher.act();
      else if (code === 'KeyC') launcher.nextView();
      else if (code === 'KeyP') launcher.toggleAuto();
      else if (code === 'KeyX') launcher.toggleEngine();
      else if (code === 'Comma' || code === 'Period') launcher.setPace(code === 'Period' ? 1 : -1);
      else return false;
      return true;
    },
    lean(way) { held = way; },
    toggleAuto() {
      if (!readout.canAuto) return launcher.onCall('No autopilot aboard');
      auto = !auto;
      if (!auto && phase === 'climb') byHand = false;
      launcher.onCall(auto ? 'Autopilot on' : 'Autopilot off');
    },
    toggleEngine() {
      if (!a || a.held || a.end || (phase !== 'climb' && phase !== 'orbit')) return;
      if (a.burning) {
        cut(a);
        launcher.onCall('Engine cutoff');
      } else if (a.fuel[a.stage]! > 0) {
        ignite(a);
        phase = 'climb';
        noise('ignite');
        told.delete('cut');
      }
    },
    setPace(way) {
      const list = ['auto', 1, 2, 4, 10] as const;
      const i = Math.max(0, Math.min(list.length - 1, list.indexOf(pace as 1) + way));
      pace = list[i]!;
    },
    nextView() {
      if (phase === 'pad' || phase === 'count') return;
      const list: View[] = high ? ['auto', 'chase', 'onboard'] : ['auto', 'chase', 'onboard', 'ground'];
      view = list[(list.indexOf(view) + 1) % list.length]!;
      Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
    },
    drag(dx, dy) {
      user.yaw -= dx * 0.0052;
      user.pitch = Math.max(-1.4, Math.min(1.4, user.pitch + dy * 0.004));
    },
    zoom(factor) { user.zoom = Math.max(0.45, Math.min(3.2, user.zoom * factor)); },
    stop() {
      if (!a || !v) return;
      if (phase === 'pad' || phase === 'count' || a.held) return launcher.onEnd({ ...flown(), top: 0 }, orbitOf(a));
      if (over) { over = 0.01; return; }
      if (a.end || phase === 'freed') return;
      if (phase === 'orbit') return finish(0.01);
      a.end = 'broke';
      lose();
    },
    update(dt) {
      if (!a || !v || !rocket) return;
      dt = Math.min(dt, 0.1);
      time += dt;
      sure = sure && time - sure > 1.6 ? 0 : sure;
      calm = Math.max(0, calm - dt);
      const flying = phase === 'climb' || phase === 'orbit' || phase === 'freed';

      // Bedienung
      const on = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
      const wish = Math.max(-1, Math.min(1, on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight') + held));
      steer += (wish - steer) * (1 - Math.exp(-dt / 0.12));
      if (Math.abs(wish) && auto && phase === 'climb') launcher.toggleAuto();
      a.throttle = Math.max(0.35, Math.min(1, a.throttle + (on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')) * dt * 0.6));

      if (phase === 'count') {
        const was = countdown;
        countdown -= dt;
        if (was > 2.4 && countdown <= 2.4) {
          launcher.onCall('Ignition');
          noise('ignite');
        }
        if (countdown <= 0) {
          phase = 'climb';
          ignite(a);
          noise('ignite');
          byHand = !auto;
        }
      } else if (flying && !a.end) {
        const h = altitude(a);
        const rest = !a.burning;
        const lazy = calm > 0 || a.t < 24 ? 1 : rest ? (phase === 'climb' && h > 90_000 ? 6 : 1) : h > 130_000 ? 5 : 3;
        const rate = phase === 'freed' ? 1 : pace === 'auto' ? lazy : a.burning ? Math.min(5, pace) : pace;
        readout.rate = rate;
        const span = dt * rate;
        const n = Math.max(1, Math.ceil(span / STEP));
        for (let i = 0; i < n && !a.end; i++) steps(span / n);
        calls();
        if (a.end) lose();
      }

      // Wolkendecke
      const h = altitude(a);
      if (!high && h > DECK) swap(true);
      else if (high && h < DECK - 150) swap(false);
      readout.cloud = a.end && !high ? 0 : ease((h - 1850) / 450) * (1 - ease((h - 2550) / 700));

      const fast = Math.min(260, airspeed(a).speed) * (1 - ease((h - 45_000) / 40_000));
      if (high) {
        const dir = airspeed(a);
        const up = Math.atan2(climb(a).up, climb(a).along - SPIN * Math.cos(PAD_LATITUDE));
        if (dir.speed > 1 && !a.end) float.addScaledVector(p.set(Math.cos(up), Math.sin(up), 0), fast * dt);
      }
      pose();
      rocket.settle(dt);

      // Schub, Strahl, Rauch
      const push = !a.end && a.burning && a.coast <= 0 && a.fuel[a.stage]! > 0 ? 1 : 0;
      const lit = phase === 'count' ? ease((2.4 - countdown) / 0.7) : push ? 0.55 + 0.45 * a.throttle : 0;
      const sideLit = !a.end && a.burning && a.strapped && a.side > 0;
      rocket.setThrust(sideLit && !push ? 1 : lit, time);
      if (a.end) rocket.setThrust(0, time);
      const thin = Math.min(1, 1 - Math.exp(-h / 24_000));
      const cold = design.some((s) => s.id === 'bell-5') && readout.stages[a.stage]?.name === partById('bell-5')!.name;
      plume.set(high || h > 30 ? Math.max(lit, sideLit ? 1 : 0) : lit * 0.7, thin, cold, time);
      plume.mesh.position.copy(rocket.nozzle).multiplyScalar(SCALE).applyQuaternion(quat).add(at);
      plume.mesh.quaternion.copy(quat);
      const smoky = lit * (1 - ease((h - 12_000) / 16_000)) * (cold ? 0.25 : 1);
      if (smoky > 0.02 && !a.end) {
        trail ??= fx().emitter('trail', high ? 6.5 : 6);
        trail.position.copy(plume.mesh.position).addScaledVector(nose, -9 - 14 * Math.min(1, h / 200));
        if (!high) trail.position.y = Math.max(trail.position.y, 5);
        trail.strength = smoky;
      } else if (trail) {
        trail.stop();
        trail = null;
      }
      if (!high && pad) {
        const near = lit * (1 - ease((h - 60) / 260));
        if (near > 0.02 && !steam.length) steam = pad.vents.map((_, i) => lowFx.emitter('steam', i < 2 ? 15 : 9));
        steam.forEach((s, i) => {
          s.position.copy(pad!.vents[i]!).applyAxisAngle(Y, facing);
          s.strength = near;
        });
        if (h > 700 && steam.length) {
          steam.forEach((s) => s.stop());
          steam = [];
        }
        pad.update(phase === 'pad' ? 0 : phase === 'count' ? ease((COUNT - countdown) / 3.4) : 1, near, time);
      }
      shake = Math.max(0, shake - dt * 0.8, lit * 0.5 * (1 - ease(h / 1400)) + (a.q / 60_000) * 0.35 * lit);

      // abgeworfene Stücke bleiben zurück
      const span = dt * (flying ? readout.rate : 1);
      const pull = p.copy(nose).multiplyScalar(-(a.g * 9.8 + a.q / 9_000) * (push || sideLit ? 1 : 0.15));
      loose = loose.filter((l) => {
        l.age += span;
        l.vel.addScaledVector(pull, span * l.heavy);
        l.rel.addScaledVector(l.vel, span);
        l.group.position.copy(at).add(l.rel);
        const turn = l.spin.length();
        if (turn > 0) l.group.quaternion.multiply(TURN.setFromAxisAngle(q.copy(l.spin).normalize(), turn * span * Math.min(1, l.age / 0.8)));
        l.shed?.fling(Math.min(3, l.age));
        if (l.rel.length() < 2600 && l.age < 60) return true;
        l.done();
        return false;
      });
      if ((phase === 'freed' || phase === 'over') && freedAt && sat) sat.group.position.addScaledVector(q.copy(nose), dt * 1.3);

      placeCamera(dt);
      if (high) {
        const angle = Math.atan2(a.x, a.y);
        const range = ((angle - a.spin * a.t) * EARTH) / 1000;
        const place = heights!;
        place.sun.copy(env.sunDirection).applyAxisAngle(Y, -facing);
        // hoch über dem Dunst steht sie freier: flacher Morgen wird etwas heller
        place.sun.y = Math.max(place.sun.y, 0.34);
        place.sun.normalize();
        place.over(PAD_LONGITUDE - EARTH_TURN * a.t, PAD_LATITUDE, angle);
        place.update(range, h / 1000, q.copy(camera.position).sub(at), camera, time);
        const thinAir = Math.min(1, h / 40_000);
        highFx!.setLight(place.sun, SUN.setRGB(1.5, 1.42, 1.3), SKY.setRGB(0.5, 0.6, 0.74).multiplyScalar(1 - 0.75 * thinAir), LOW.setRGB(0.42, 0.45, 0.48));
        highFx!.update(time, dt, camera);
      } else {
        env.focusShadow(h < 900 ? q.set(0, 24, 0) : at, h < 900 ? 95 : 60);
        env.update(time, dt, camera);
        lowFx.update(time, dt, camera);
      }
      mapped -= dt;
      if (mapped <= 0) {
        mapped = 0.4;
        plot();
      }
      report();
      if (over > 0) {
        over -= dt;
        if (over <= 0) {
          over = -1;
          const result = flown();
          const orbit = orbitOf(a);
          phase = 'over';
          report();
          launcher.onEnd(result, orbit);
        }
      }
    },
    resize(width, height) {
      ratio = width / height;
      camera.aspect = ratio;
      camera.updateProjectionMatrix();
      heights?.resize(height);
    },
    leave() {
      if (phase === 'idle') return;
      clear();
      phase = 'idle';
      high = false;
      a = null;
      v = null;
      readout.phase = 'idle';
      readout.next = null;
    },
    ear() {
      const h = a ? altitude(a) : 0;
      const lit = phase === 'count' ? (countdown < 2.4 ? 0.8 : 0) : a && !a.end && a.burning && a.coast <= 0 ? 1 : 0;
      return { place: 'launch', tier: 0, jet: Infinity, thrust: phase === 'idle' || phase === 'over' ? 0 : lit, speed: a && !a.end ? Math.min(400, a.q / 60) : 0, nose: view === 'onboard' ? 1 : 0, tense: false, height: h };
    },
    async warmUp() {
      const place = space();
      place.scene.add(plume.mesh);
      plume.mesh.visible = true;
      place.update(0, 5, p.set(0, 0, 0), camera, 0);
      await renderer.compileAsync(place.scene, camera);
      plume.mesh.removeFromParent();
    },
    state: () => (a && v ? { a, v } : null)
  };
  return launcher;
}
const TURN = new Quaternion();
const SUN = new Color();
const SKY = new Color();
const LOW = new Color();
