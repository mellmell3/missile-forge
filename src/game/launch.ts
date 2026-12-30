/**
 * Start einer Trägerrakete: Startplatz am Meer, durch die Wolkendecke, darüber der Blick aus grosser Höhe, dann die Bahn.
 * Gerechnet wird in core/ascent.ts; hier stehen Bild, Kamera, Bedienung und die Durchsagen.
 * Örtlicher Raum: +X Flugrichtung, +Y oben, +Z zur Kamera (Süden). Auf dem Startplatz ist er um «facing» gedreht.
 */
import { Color, DoubleSide, Group, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Emitter, Missile, Shed } from '../contracts.ts';
import {
  airspeed, altitude, arrived, type Ascent, autopilot, burnt, circle, climb, cut, drop, dry, EARTH, type End, type Goal, guide, ignite, impactOf,
  LOW_ORBIT, onPad, orbitOf, SPACE, spent, STEP, stepAscent, throwFor, thrustOf, type Vehicle
} from '../core/ascent.ts';
import { aloft, type Fall, fallWhy, fireRetros, landingOf, letGo, offShip, OPEN_AT, openChute, type Pod, podOf, stepFall } from '../core/crew.ts';
import { crownAt, type Design, layout, lengthOf, type Spot, stagesOf } from '../core/design.ts';
import { partById, sectionOf, sectionPart } from '../core/parts.ts';
import { racksOf, stackOf } from '../core/racks.ts';
import { courseOf, goalOf, hasAutopilot, payloadOf, SCALE, vehicleOf, whyOf } from '../core/rocket.ts';
import { type Crew, type Launch as Flown, type LoadId, placed } from '../core/satellites.ts';
import { type Course, frameOf, groundOf, type Site, siteById, spinOf } from '../core/sites.ts';
import { waveHeight } from '../core/waves.ts';
import { SHROUD } from '../models/cargo.ts';
import { createDescent, type Descent } from '../models/chutes.ts';
import { createMissile, createOwn, createSatellite, RACK_AXIS } from '../models/missiles.ts';
import { createPad, liftOf, type Pad, PAD_TOP } from '../models/pad.ts';
import { createFx, type LitFx } from '../world/fx.ts';
import { createPlume, type Plume } from '../world/plume.ts';
import { createHeights, type Heights } from '../world/space.ts';
import type { Battle, Noise } from './battle.ts';
import { createLaunchCamera } from './launch-camera.ts';
import { createReport } from './launch-report.ts';
import { COUNT, ease, type LaunchCam, type Launcher, type LaunchNow, type LaunchReadout, type Phase, type StageLight, type View, Y } from './launch-types.ts';
import { createPodView, type PodView } from './pod.ts';
import type { Film } from './post.ts';
export { type Phase, type View, type StageLight, type LaunchReadout, type Launcher } from './launch-types.ts';

/** Hier liegt die Wolkendecke (m); darüber wechselt das Bild */
const DECK = 2400;
const FAIRING = 110_000;
/** Hier hat der Fluchtturm ausgedient */
const TOWER = 90_000;
/** ungefähr so lange dauert eine Runde um die Erde, in s */
const ROUND = 5300;
/** Fallschirme: Starthöhe des letzten Bilds und Sinktempo */
const CHUTE = { from: 74, fall: 8.5 };
interface Loose { /** hat mit der Kapsel nichts mehr zu tun: bleibt, wo es ist */ free?: boolean; /** fällt nach einer Explosion zu Boden */ falls?: boolean; group: Group; rel: Vector3; vel: Vector3; spin: Vector3; age: number; shed?: Shed; heavy: number; done(): void }
export function createLauncher(renderer: WebGLRenderer, battle: Battle): Launcher {
  const { env, fx: lowFx } = battle.stage;
  const camera = new PerspectiveCamera(38, 1, 0.5, 15_000);
  /** Startplatz samt Rakete, gedreht zur Sonne */
  const yard = new Group();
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
    phase: 'idle', t: 0, height: 0, speed: 0, apo: 0, peri: 0, goal: circle(200_000), miss: null, aim: null, area: '', pitch: Math.PI / 2, want: Math.PI / 2, path: Math.PI / 2, throttle: 1, burning: false, rate: 1, pace: 'auto',
    auto: false, canAuto: false, stages: [], next: null, cloud: 0, view: 'auto', track: [], ahead: [], falls: true, crew: null, lands: null
  };
  let phase: Phase = 'idle';
  let a: Ascent | null = null;
  let v: Vehicle | null = null;
  let design: Design = [];
  /** null = nichts an Bord */
  let load: LoadId | null = 'sat-1';
  /** vom Spieler gesprengt */
  let aborted = false;
  let place: Site = siteById('cape');
  let course: Course = place;
  let goal: Goal = circle(200_000);
  let descent: Descent | null = null;
  /** Testflug: so weit daneben, in Metern, festgehalten beim Aussetzen */
  let hit: number | null = null;
  let splashed = 0;
  /** Missionsuhr beim Aufsetzen */
  let landing = 0;
  /** Mensch an Bord: seine Kapsel, ihr Weg zurück und was man davon sieht */
  let pod: Pod | null = null;
  let fall: Fall | null = null;
  let podView: PodView | null = null;
  /** Fluchtturm steckt noch auf der Rakete */
  let towered = false;
  let via: Crew['from'] = 'hop';
  /** was mit der Rakete war, bevor die Kapsel ging */
  let cause: string | null = null;
  let ended: End | null = null;
  let stuck = false;
  /** vorspulen bis kurz vor dem Schirm */
  let rush = false;
  /** Meter neben dem Schiff, null = kreist und kann nicht bremsen */
  let near: number | null = null;
  let looked = 0;
  /** Überblendung zum Meer */
  let veil = 0;
  /** im tiefen Bild liegt die Mitte so viele Meter vom Startplatz weg */
  let origin = 0;
  /** Tempo des Orts im Bild, und der Ort vorher */
  const flow = new Vector3();
  const was = new Vector3();
  /** Kamera, von der Kapsel aus */
  const arm = new Vector3();
  let sinking = CHUTE.fall;
  let pad: Pad | null = null;
  let rocket: Missile | null = null;
  /** Rakete im Massstab 1:1 */
  const body = new Group();
  body.scale.setScalar(SCALE);
  const plume: Plume = createPlume();
  /** ein Strahl je Seitenstapel mit Antrieb; sie hängen an der Rakete */
  interface Jet { plume: Plume; spot: Spot; behind: number; x: number; y: number }
  let jets: Jet[] = [];
  const jetsOff = () => {
    for (const j of jets) {
      j.plume.mesh.removeFromParent();
      j.plume.dispose();
    }
    jets = [];
  };
  let sat: { group: Group; dispose(): void } | null = null;
  /** klappt Flügel und Schüssel des eigenen Satelliten auf */
  let spread: ((t: number) => void) | null = null;
  /** sein halbes Mass und der Abstand, aus dem man ihn ganz sieht */
  const own = { half: 0, far: 15 };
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
  /** so weit hängen Seitenstapel unten über, in m */
  let under = 0;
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
  const spot = new Vector3();
  const nose = new Vector3();
  const quat = new Quaternion();
  const basis = new Matrix4();
  const [p, q, w] = [new Vector3(), new Vector3(), new Vector3()];
  const film: Required<Pick<Film, 'exposure' | 'color' | 'bloom' | 'edge' | 'grain'>> & { sun: Vector3; rain: number } = { exposure: 1, color: 1, bloom: 0.22, edge: 0.42, grain: 0.16, sun: new Vector3(), rain: 0 };

  // Kamera
  const user = { yaw: 0, pitch: 0, zoom: 1 };
  const cam: LaunchCam = { view: 'auto', away: 0, shake: 0 };
  const now = (): LaunchNow => ({ phase, a, v, time, countdown, landing, place, course, goal, hit, near, via, pod, fall, podView, descent, splashed, freedAt, rolled, pace, auto, high, full, rocket, sat, told, load });
  let mapped = 0;

  const lift = () => liftOf(place.id);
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
    sat = spread = null;
    descent?.dispose();
    descent = null;
  };
  const podOff = () => {
    podView?.dispose();
    podView = null;
    fall = null;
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
    podOff();
    rocket?.dispose();
    rocket = null;
    pad?.dispose();
    pad = null;
    body.removeFromParent();
    plume.mesh.removeFromParent();
    jetsOff();
    yard.removeFromParent();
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
      // die Kapsel kommt irgendwo auf dem Meer herunter, nicht am Startplatz
      yard.visible = !fall;
      if (fall) origin = (Math.atan2(a!.x, a!.y) - a!.spin * a!.t) * EARTH;
    }
    was.set(NaN, 0, 0);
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
      if (fall) at.set(along * EARTH - origin, Math.max(0, altitude(a!)), 0);
      else at.set(along * EARTH, Math.max(0, altitude(a!)) + PAD_TOP + lift() + under + full / 2, 0);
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
    if (fall) vel.add(flow);
    loose.push({ group, rel: group.position.clone().sub(at), vel, spin, age: 0, heavy, done, ...(shed && { shed }), ...(fall && { free: true }) });
  };
  /** gone = welche Seitengruppen abfallen */
  const separate = (what: 'side' | 'stage', gone: readonly number[] = []) => {
    if (!rocket) return;
    const sides = what === 'side' ? v!.stages[a!.stage]!.sides! : [];
    const racks = gone.flatMap((i) => sides[i]!.spot ?? []);
    if (racks.length) {
      body.updateMatrixWorld(true);
      for (const spot of racks) {
        const piece = rocket.tear(spot);
        if (!piece) continue;
        const joint = piece.group.getWorldPosition(new Vector3());
        cast(piece.group, nose.clone().multiplyScalar(-2), new Vector3(), 1.6, () => piece.dispose(), piece);
        if (high) {
          highFx!.sparks(joint, 26, 16);
          if (altitude(a!) < 60_000) highFx!.flak(joint, false);
        } else lowFx.sparks(joint, 40, 18);
      }
      noise('release');
      cam.shake = Math.min(1, cam.shake + 0.4);
      calm = 5;
      if (racks.length === gone.length) {
        launcher.onCall('Side stacks away');
        return;
      }
    }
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
    cam.shake = Math.min(1, cam.shake + 0.4);
    calm = 5;
    launcher.onCall(what === 'side' ? 'Boosters away' : `Stage ${a!.stage + 1} ignition`);
  };
  /** Rettungsteile vor einer gewöhnlichen Nutzlast fliegen mit der Verkleidung weg. Gibt den Platz der Nutzlast zurück */
  const uncrown = (): number => {
    const crown = crownAt(design);
    if (crown) {
      body.updateMatrixWorld(true);
      const cap = rocket?.cut(0, crown - 1);
      if (cap) cast(cap.group, nose.clone().multiplyScalar(14).add(new Vector3(-3, 4, 0)), new Vector3(0.1, 0.06, 0.1), 0, () => cap.dispose(), cap);
    }
    return crown;
  };
  /** Verkleidung in zwei Schalen */
  const unwrap = () => {
    const crown = uncrown();
    const seat = rocket?.bare();
    if (!seat) return;
    const part = sectionOf(design[crown]!);
    const built = load === 'sat-8' ? createOwn(design) : null;
    const long = built ? built.long / SCALE : part.length;
    const r = built ? 0.225 + SHROUD : 0.225;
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
    sat = built ?? createSatellite(load!, design[crown]!.cells ?? 0);
    spread = built?.open ?? null;
    own.half = built ? built.long / 2 : 0;
    own.far = built ? Math.max(17, built.long * 2.4, built.span * 1.7) : 15;
    sat.group.scale.setScalar(1 / SCALE);
    // sitzt auf einem Kegel dicht vor der Oberstufe
    const rear = { 'sat-1': 0.5, 'sat-2': 0.8, 'sat-3': 2.15, 'sat-4': 0.7, 'sat-5': 1.25, 'sat-6': 1.95, 'sat-7': 1.5, 'sat-8': 0, 'cap-1': 0, 'cap-2': 0, 'moon-1': 1.6 }[load!];
    sat.group.position.z = seat.to - (built ? 0.045 : (rear + 0.55) / SCALE);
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
    cam.shake = 1;
  };
  /** Trümmer: jedes Stück fliegt für sich */
  const shatter = () => {
    if (!rocket) return;
    body.updateMatrixWorld(true);
    const parts = rocket.burst();
    const r = () => Math.random() - 0.5;
    parts.forEach((piece, i) => {
      const along = parts.length > 1 ? 0.5 - i / (parts.length - 1) : 0;
      const vel = new Vector3(r() * 26, 8 + Math.random() * 20, r() * 26).addScaledVector(nose, along * 34);
      cast(piece.group, vel, new Vector3(r() * 3, r() * 3, r() * 3), 0, () => piece.dispose(), piece);
      loose.at(-1)!.falls = true;
    });
  };
  const LOST: Partial<Record<End, string>> = { broke: 'Vehicle lost', crash: 'Crashed', reentry: 'Burned up', blast: 'Explosion!', pad: 'Explosion on the pad!', snap: 'Structural failure', dud: 'No ignition' };
  /** Kapsel löst sich vom Rest. up = der Turm zieht sie weg, wreck = die Rakete zerlegt sich */
  const free = (up: boolean, wreck: boolean) => {
    const craft = pod!;
    const old = rocket!;
    via = up ? 'tower' : phase === 'orbit' && aloft(a!) ? 'orbit' : 'hop';
    pose();
    body.updateMatrixWorld(true);
    const spare = old.cut(0, craft.last)!;
    const seat = spare.group.getWorldPosition(new Vector3());
    spare.dispose();
    if (wreck) {
      shatter();
      boom();
    } else {
      const rest = old.cut(craft.last + 1, stagesOf(design).reverse()[a!.stage]!.to);
      if (rest) cast(rest.group, nose.clone().multiplyScalar(-1.4), new Vector3(0.03, 0.01, 0.02), 0, () => rest.dispose(), rest);
      noise('release');
    }
    trail?.stop();
    trail = null;
    plume.mesh.visible = false;
    jetsOff();
    // ab jetzt dreht sich alles um die Kapsel; Trümmer behalten das Tempo der Rakete
    const step = seat.clone().sub(at);
    for (const l of loose) {
      l.rel.sub(step);
      l.vel.add(flow);
      l.free = true;
    }
    fall = letGo(craft, up);
    if (high) float.copy(seat);
    else {
      const flat = seat.clone().applyAxisAngle(Y, -facing);
      origin = 0;
      const angle = flat.x / EARTH + a!.spin * a!.t;
      a!.x = (EARTH + flat.y) * Math.sin(angle);
      a!.y = (EARTH + flat.y) * Math.cos(angle);
    }
    Object.assign(a!, { burning: false, end: null, held: false, coast: 0 });
    const own = design.slice(0, craft.last + 1);
    old.group.removeFromParent();
    loads.push(() => old.dispose());
    rocket = createMissile(own);
    if (!towered && craft.crown) rocket.cut(0, craft.crown - 1)?.dispose();
    towered = false;
    body.add(rocket.group);
    podView = createPodView(own, craft.cloth);
    body.add(podView.group);
    body.visible = true;
    phase = 'fall';
    freedAt = time;
    near = null;
    looked = veil = 0;
    calm = up ? 3 : 4;
    was.copy(seat);
    arm.copy(camera.position).sub(seat);
    cam.view = 'auto';
    Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
    launcher.onCall(up ? 'Escape tower!' : 'Capsule free', true);
    if (up) noise('ignite');
  };
  /** ein Stück der Kapsel fällt ab */
  const part = (lo: number, hi: number, vel: Vector3) => {
    body.updateMatrixWorld(true);
    const piece = rocket!.cut(lo, hi);
    if (piece) cast(piece.group, vel, new Vector3(0.3, 0.12, 0.2), 0, () => piece.dispose(), piece);
    noise('release');
  };
  const canopy = () => {
    const good = openChute(a!, fall!);
    launcher.onCall(good ? 'Parachute out' : 'Parachute torn!', true);
    noise('release');
    calm = good ? 3.2 : 1;
    cam.shake = 0.7;
  };
  /** Heimweg: rechnen, was abfällt, wann es langsam gehen muss */
  const drift = (dt: number) => {
    const f = fall!;
    const here = a!;
    const craft = pod!;
    if (f.end) return;
    const h = altitude(here);
    const { up } = climb(here);
    const rounds = aloft(here);
    // Abstand zum Schiff, nahe daran in jedem Bild
    looked -= dt;
    if (looked <= 0 || (near !== null && Math.abs(near) < 250_000 && rounds)) {
      looked = 0.2;
      const before = near;
      const spot = f.at !== null ? { angle: f.at, time: 0 } : landingOf(here, craft, f, rounds && !f.firing);
      near = spot && offShip(spot.angle, goal.home!);
      readout.lands = spot && geo(spot.angle, here.t + spot.time);
      const due = here.t + (spot?.time ?? 0);
      readout.aim = geo(goal.home!, due);
      if (auto && rounds && f.retro > 0 && !f.firing && before !== null && near !== null && before < 0 && near >= 0 && near < 400_000) launcher.act();
    }
    const from100 = Math.max(0, h - 100_000);
    const slow = calm > 0 || f.firing || f.tower || f.pull > 0 || f.chute === 'open';
    const away = Math.abs(near ?? 0) - 45_000;
    const lazy = slow || (rounds && !f.retro) ? 1
      : rounds ? Math.min(150, away / 7600 / 2.5)
      : h > 100_000 ? (up > 0 ? 20 : Math.min(90, 3 + from100 / -up / 2))
      : f.heat > 0.02 ? 5
      : Math.min(14, (h - OPEN_AT) / Math.max(20, -up) / 2.5);
    const rate = Math.max(1, pace === 'auto' ? lazy : Math.min(pace, h > 110_000 ? 150 : 5));
    readout.rate = Math.round(rate);
    const span = dt * rate;
    const n = Math.max(1, Math.ceil(span / (h > 150_000 && !f.firing ? 0.4 : STEP)));
    const { tower, pack, chute, firing } = f;
    // was dabei abfällt oder schiefgeht, sieht man danach wie sonst auch
    if (rush) for (let i = 0; i < 400_000 && !f.end && !(climb(here).up < 0 && altitude(here) < OPEN_AT + 700); i++) stepFall(here, craft, f, altitude(here) > 150_000 && !f.firing ? 0.4 : STEP);
    else for (let i = 0; i < n && !f.end; i++) stepFall(here, craft, f, span / n);
    if (rush) {
      looked = calm = 0;
      loose.forEach((l) => l.done());
      loose = [];
      fx().clear();
    }
    rush = false;
    top = Math.max(top, altitude(here));
    if (tower && !f.tower) {
      part(0, craft.crown - 1, nose.clone().multiplyScalar(9));
      launcher.onCall('Tower away');
    }
    if (pack && !f.pack && craft.rear <= craft.last) {
      part(craft.rear, craft.last, nose.clone().multiplyScalar(-4));
      launcher.onCall(firing ? 'Retros out, pack away' : 'Retro pack away');
      calm = Math.max(calm, 1.5);
    }
    if (chute === 'packed' && f.chute === 'none') launcher.onCall('Parachute burned', true);
    if (f.heat > 0.25) say('glow', 'Re-entry', true);
    if (f.end === 'burned' || f.end === 'crushed') {
      if (f.end === 'burned') {
        shatter();
        fx().explosion(at, 20, { water: false });
        noise('blast', 16);
        body.visible = false;
        cam.shake = 1;
      }
      launcher.onCall(f.end === 'burned' ? 'Capsule burned up' : 'Too many g', true);
      finish(5);
      return;
    }
    if (f.end) return ditch();
    // Nase gegen die Flugrichtung: Schild voraus; am Turm umgekehrt
    const go = climb(here);
    const course = Math.atan2(go.up, h > 100_000 ? go.along : go.along - here.spin * EARTH);
    const wish = f.tower ? course : course + Math.PI;
    here.pitch += (wish - here.pitch) * (1 - Math.exp((-dt * Math.min(8, rate)) / (f.tower ? 0.5 : 1.3)));
    if (auto && f.chute === 'packed' && !f.tower && up < 0 && altitude(here) < OPEN_AT) canopy();
    if (rounds && !f.retro && !f.firing && calm <= 0 && !stuck) {
      stuck = true;
      launcher.onCall('No way down', true);
      finish(6);
    }
    // offen: Schnitt zum Meer, sonst sieht man bis zum Schluss zu
    if (f.chute === 'open' && f.bloom >= 1 && calm <= 0) veil += dt / 0.9;
    if (veil >= 1 || (altitude(here) < 160 && up < 0 && !f.tower && f.pull <= 0)) ditch();
  };
  const crew = (): Crew | null => {
    // nichts gezündet: Alle steigen wieder aus
    if (!pod || a!.end === 'dud') return null;
    const home = fall?.end === 'water';
    const lost = `${whyOf(v!, a!) ?? 'Lost with the rocket.'}${pod.pull ? '' : ' No escape tower.'}`;
    return {
      way: home ? 'home' : stuck || (!fall && !a!.end) || (fall && !fall.end) ? 'stranded' : 'lost', from: via, rough: home && !!fallWhy(pod, fall!),
      off: home && via === 'orbit' && near !== null ? Math.round(Math.abs(near) / 100) / 10 : null,
      why: stuck ? (pod.retro ? 'The retro pack was too weak.' : 'No retro pack.') : fall?.end ? (fallWhy(pod, fall) ?? cause) : fall ? null : a!.end ? lost : null
    };
  };
  const lose = () => {
    const { end } = a!;
    // der Turm zieht die Kapsel weg
    if (pod && towered && end !== 'dud' && end !== 'reentry') {
      cause = aborted ? 'Blown up from the ground.' : whyOf(v!, a!);
      ended = end;
      launcher.onCall(LOST[end!] ?? 'Vehicle lost');
      free(true, true);
      return;
    }
    // nichts gezündet: Sie steht einfach da
    if (end !== 'dud') {
      pose();
      if (end !== 'reentry') shatter();
      boom();
    }
    launcher.onCall(LOST[end!] ?? 'Vehicle lost', true);
    finish(end === 'dud' ? 2.6 : 5);
  };
  const flown = (): Flown => ({
    top: Math.round(top / 100) / 10, apo: Math.round(orbitOf(a!).apo / 1000), end: a!.end ?? ended, crew: crew(), orbit: phase === 'freed' && !goal.range && load ? placed(load, orbitOf(a!), place.id) : null,
    id: load, site: place.id, g: Math.round(Math.max(peak, fall?.peak ?? 0) * 10) / 10, hand: byHand, miss: hit === null ? null : Math.abs(hit) / 1000, why: aborted ? 'Blown up from the ground.' : phase === 'freed' || hit !== null || (pod && a!.end !== 'dud') ? null : whyOf(v!, a!)
  });
  /** Kapsel samt Hitzeschild löst sich vom Ring */
  const release = () => {
    uncrown();
    const seat = rocket?.bare();
    if (!seat) return;
    sat = createSatellite(load!);
    sat.group.scale.setScalar(1 / SCALE);
    sat.group.position.z = seat.from + 0.3;
    seat.holder.add(sat.group);
  };
  /** die laufende Stufe kann überhaupt schieben */
  const able = (): boolean => !!a && !!v && !burnt(a);
  const finish = (wait: number) => {
    if (over) return;
    over = wait;
  };


  const steps = (dt: number) => {
    if (!a || !v || a.end) return;
    const want = guide(a, v, goal);
    let turn: number;
    if (auto) {
      const { stage, packs } = a;
      const tied = packs.map((p) => p.on);
      const burning = a.burning;
      turn = autopilot(a, v, goal);
      if (a.stage !== stage) separate('stage');
      else if (packs.some((p, i) => tied[i] && !p.on)) separate('side', packs.flatMap((p, i) => (tied[i] && !p.on ? [i] : [])));
      if (burning && !a.burning) say('cut', 'Engine cutoff');
    } else {
      // im Zeitraffer feiner lenken, sonst übersteuert man
      turn = (steer * 1.25) / Math.max(1, readout.rate * 0.8);
      // beim Testflug ist der richtige Moment zum Abschalten die ganze Kunst
      if (a.burning && !a.held && !goal.range && arrived(a, goal)) {
        cut(a);
        say('cut', 'Engine cutoff');
      }
    }
    readout.want = want;
    const before = a.fuel[a.stage]!;
    const full = a.packs.map((p) => p.left > 0);
    const { stage } = a;
    stepAscent(a, v, turn, dt);
    const out = a.stage === stage ? a.packs.findIndex((p, i) => p.on && full[i] && p.left <= 0) : -1;
    if (out >= 0) { calm = 5; if (!auto) launcher.onCall(v.stages[stage]!.sides![out]!.spot ? 'Side stacks empty' : 'Boosters empty'); }
    if (before > 0 && a.fuel[a.stage]! <= 0 && a.stage < v.stages.length - 1) { calm = 5; if (!auto) launcher.onCall('Stage empty'); }
    top = Math.max(top, altitude(a));
    peak = Math.max(peak, a.g);
  };

  const { offBy, nextStep, geo, plot, report } = createReport({ readout, now, cam });

  const calls = () => {
    if (!a || !v || a.held) return;
    const h = altitude(a);
    const empty = () => say('dry', v!.stages[a!.stage]!.dead ? 'Nothing pushes' : 'Out of fuel');
    if (goal.range && phase === 'climb' && dry(a) && h < SPACE && climb(a).up < 0) {
      empty();
      finish(5);
    }
    say('up', 'Liftoff', true);
    if (a.maxQ > 12_000 && a.q < a.maxQ * 0.985) say('q', 'Max Q');
    if (h >= SPACE) say('space', 'You are in space', true);
    if (pod && towered && h >= TOWER) {
      towered = false;
      body.updateMatrixWorld(true);
      const piece = rocket!.cut(0, pod.crown - 1)!;
      cast(piece.group, nose.clone().multiplyScalar(26).add(new Vector3(-5, 7, 0)), new Vector3(0, 0.06, 0.1), 0, () => piece.dispose(), piece);
      v.payload -= pod.above;
      noise('ignite');
      calm = 4;
      launcher.onCall('Escape tower away');
    }
    if (h >= FAIRING && load && !pod && !goal.range && !told.has('fairing')) {
      told.add('fairing');
      unwrap();
    }
    if (goal.range) {
      if (phase !== 'climb' || h < SPACE || (a.burning && !dry(a))) return;
      const off = offBy();
      // zu früh abgeschaltet und noch Treibstoff da: weiter
      if (!dry(a) && off !== null && off < -400_000) return;
      phase = 'orbit';
      launcher.onCall(off === null ? 'Too fast, no splashdown' : 'On the way down range', true);
      calm = 3;
      return;
    }
    if (phase === 'climb' && !a.burning && orbitOf(a).peri >= LOW_ORBIT) {
      phase = 'orbit';
      launcher.onCall(!load ? 'In orbit, nothing aboard' : load === 'moon-1' && orbitOf(a).apo >= goal.far * 0.93 ? 'On the way to the moon' : 'In orbit', true);
      calm = 3;
      if (!load) finish(6);
    }
    if (phase === 'climb' && dry(a) && orbitOf(a).peri < LOW_ORBIT) {
      empty();
      // mit Besatzung ist es noch nicht vorbei: Kapsel lösen, der Autopilot tut es selbst
      if (pod) {
        if (auto && calm <= 0 && climb(a).up < 150) launcher.act();
      } else finish(5);
    }
  };

  const { placeCamera } = createLaunchCamera({ camera, cam, user, now, arm, at, nose, quat, spot, own, out, lift, aspect: () => aspect(), p, q, w });
  /** letzter Stand für den Fotomodus */
  const seen = { range: 0, km: 0 };
  let ratio = 16 / 9;
  const aspect = () => ratio;

  const descends = () => goal.range > 0 && hit !== null;
  /** Schnitt zum Meer: Kapsel hängt an den Schirmen */
  const ditch = () => {
    satOff();
    const f = fall;
    // bis ins Wasser vorausrechnen: Dann steht fest, wie hart sie aufschlägt
    if (f) while (!f.end) stepFall(a!, pod!, f, STEP);
    sinking = f ? Math.max(4, f.speed) : CHUTE.fall;
    const start = f && f.chute !== 'open' ? Math.min(260, sinking * 3.2) : CHUTE.from;
    landing = a!.t + (f ? 0 : (impactOf(a!)?.time ?? 0)) - start / sinking - time;
    swap(false);
    yard.visible = body.visible = plume.mesh.visible = false;
    descent = createDescent(f ? { cloth: pod!.cloth, chute: f.chute === 'open' ? 'open' : f.chute === 'torn' ? 'torn' : 'none' } : undefined);
    descent.group.position.set(0, start, 0);
    veil = 0;
    battle.scene.add(descent.group);
    phase = 'splash';
    splashed = 0;
    Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
    freedAt = time;
    if (!f) launcher.onCall('Parachutes out', true);
  };
  /** letzte Meter bis ins Wasser und danach */
  const sink = (dt: number) => {
    const { position: at } = descent!.group;
    const sea = waveHeight(0, 0, time);
    if (!splashed) {
      at.y -= sinking * dt;
      if (at.y <= sea + 1.4) {
        splashed = 1e-3;
        const hard = fall?.end === 'hit';
        lowFx.splash(p.set(0, sea, 0), hard ? 26 : 8);
        noise('blast', hard ? 14 : 4);
        // so hart aufs Wasser: Es bleibt nichts übrig
        if (hard) descent!.group.visible = false;
        launcher.onCall(hard ? 'Capsule lost' : 'Splashdown', true);
        finish(6.5);
      }
    } else {
      splashed += dt;
      at.y += (sea + 0.5 - at.y) * (1 - Math.exp(-dt * 3));
    }
    descent!.update(time, ease(splashed / 4.5));
  };

  const launcher: Launcher = {
    get scene() { return scene(); },
    camera, readout,
    get dropped() { return !!a && a.stage > 0; },
    onCall: () => {},
    onNoise: () => {},
    onEnd: () => {},
    film(through = camera) {
      const dir = high ? heights!.sun : env.sunDirection;
      w.copy(dir).multiplyScalar(1000).add(through.position).applyMatrix4(through.matrixWorldInverse);
      const front = -w.z;
      w.applyMatrix4(through.projectionMatrix);
      const off = Math.max(Math.abs(w.x), Math.abs(w.y));
      const beam = front > 0 ? Math.max(0, Math.min(1, high ? (1.08 - off) / 0.2 : (1.7 - off) / 0.9)) : 0;
      film.sun.set(w.x * 0.5 + 0.5, w.y * 0.5 + 0.5, beam * (high ? 0.12 : 0.34));
      if (high) Object.assign(film, { exposure: 1, color: 0.78, bloom: 0.26 });
      else Object.assign(film, { exposure: env.weather.exposure, color: env.weather.color, bloom: 0.22 });
      return film;
    },
    subject() {
      if (descent) return { at: p.copy(descent.group.position).setY(descent.group.position.y + 8), size: 16 };
      if ((phase === 'freed' || phase === 'over') && freedAt && sat) return { at: sat.group.getWorldPosition(p), size: 5 };
      return { at, size: (rocket ? rocket.length * SCALE : full) * 0.8 };
    },
    floor: (x, z) => (high ? -Infinity : Math.max(waveHeight(x, z, time) + 0.8, Math.hypot(x, z) < (lift() ? 95 : 160) ? 1.6 + lift() : 0)),
    still(through) {
      if (high) {
        heights!.update(seen.range, seen.km, q.copy(through.position).sub(at), through, time);
        highFx!.update(time, 0, through);
      } else {
        env.update(time, 0, through);
        lowFx.update(time, 0, through);
      }
    },
    begin(plan, mood, from = siteById('cape')) {
      const craft = vehicleOf(plan);
      const top0 = payloadOf(plan);
      if (!craft) return false;
      launcher.leave();
      battle.stage.light(mood);
      design = plan;
      load = (top0?.id ?? null) as LoadId | null;
      aborted = false;
      place = from;
      course = courseOf(top0, place);
      goal = goalOf(top0, place);
      hit = null;
      splashed = 0;
      v = craft;
      podOff();
      pod = podOf(plan);
      towered = !!pod?.pull;
      cause = ended = near = null;
      stuck = rush = false;
      via = 'hop';
      origin = veil = 0;
      a = onPad(craft, spinOf(place, course));
      full = lengthOf(plan) * SCALE;
      const beside = racksOf(plan, layout(plan).starts);
      under = Math.max(0, ...beside.map((r) => (r.front + r.length) * SCALE - full));
      // Startplatz so drehen, dass die Sonne von links hinten kommt
      const { sunDirection: sun } = env;
      facing = Math.atan2(sun.x, sun.z) + 1.12;
      yard.rotation.y = facing;
      const joints: number[] = [];
      let z = 0;
      const total = lengthOf(plan);
      plan.forEach((s, i) => {
        const part = sectionOf(s);
        z += part.length;
        if (i === crownAt(plan) || partById(s.id)!.kind === 'split') joints.push(PAD_TOP + under + (total - z) * SCALE - 1);
      });
      pad = createPad(full + under + Math.max(0, ...beside.map((r) => -r.front * SCALE)), joints, place.id);
      yard.add(pad.group);
      yard.visible = true;
      battle.scene.add(yard);
      rocket = createMissile(plan);
      rocket.clad();
      jetsOff();
      jets = beside.filter((r) => r.stack.some((s) => sectionPart(s.id).kind === 'engine')).flatMap((r) => Array.from({ length: r.n }, (_, i): Jet => {
        const angle = r.angle + (i / r.n) * 2 * Math.PI;
        const own = createPlume();
        // der Strahl ist in echten Metern gezeichnet, die Rakete im Massstab
        own.mesh.scale.setScalar(0.85 / SCALE);
        body.add(own.mesh);
        return { plume: own, spot: r.spot, behind: r.front + r.length, x: Math.cos(angle) * RACK_AXIS, y: Math.sin(angle) * RACK_AXIS };
      }));
      body.add(rocket.group);
      body.visible = true;
      high = true;
      swap(false);
      phase = 'pad';
      rolled = time;
      auto = hasAutopilot(plan);
      byHand = !auto;
      pace = 'auto';
      cam.view = 'auto';
      Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
      told = new Set();
      top = peak = freedAt = over = steer = held = cam.away = cam.shake = calm = sure = 0;
      const chain = stagesOf(plan);
      Object.assign(readout, {
        crew: null, lands: null, goal, area: goal.range ? place.test.name : pod ? place.waters : '', aim: pod ? groundOf(place, course, goal.home!, (goal.home! / (2 * Math.PI)) * ROUND + 900) : goal.range ? groundOf(place, course, goal.range + a.spin * FLIGHT(goal.range), FLIGHT(goal.range)) : null, canAuto: auto, track: [], ahead: [], cloud: 0, rate: 1, falls: true,
        stages: chain.map(({ from, to }): StageLight => ({ name: engineOf(plan.slice(from, to + 1)), left: 1, side: null, seconds: 0, state: 'wait' })).reverse()
      });
      camera.fov = 38;
      // hohe Bilder schon jetzt übersetzen, solange die Rakete ruhig steht: sonst stockt es in der Wolke
      const above = space().scene;
      heights!.update(0, 10, p.set(0, 0, 60), camera, 0);
      for (const thing of [above, body, plume.mesh]) void renderer.compileAsync(thing, camera, above);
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
      if (phase === 'fall') {
        const f = fall!;
        if (nextStep()?.label === 'Fire retros') {
          fireRetros(f);
          noise('ignite');
          launcher.onCall('Retros firing', true);
        } else if (nextStep()) canopy();
        return;
      }
      if (pod && (phase === 'orbit' || (phase === 'climb' && !a.held && dry(a)))) {
        if (!a.burning || dry(a)) free(towered, false);
        return;
      }
      if (phase === 'orbit') {
        if ((!sat && !goal.range) || a.burning) return;
        if (goal.range) {
          hit = offBy();
          release();
        }
        phase = 'freed';
        freedAt = time;
        body.updateMatrixWorld(true);
        scene().attach(sat!.group);
        noise('release');
        launcher.onCall(goal.range ? 'Capsule free' : load === 'moon-1' ? 'Probe free' : 'Satellite free', true);
        // die Kapsel fliegt noch bis ins Meer
        if (!goal.range || hit === null) finish(6.5);
        return;
      }
      if (phase !== 'climb') return;
      if (!a.burning && !burnt(a)) {
        ignite(a);
        told.delete('cut');
        noise('ignite');
        return;
      }
      if (!nextStep()) return;
      // volle Tanks wirft man nicht aus Versehen weg
      const here = v.stages[a.stage]!;
      const own = a.fuel[a.stage]!;
      const hung = a.packs.filter((p) => p.on && p.drops);
      // Leeres fällt zuerst und allein
      const left = hung.length ? (spent(a) ? 0 : Math.max(...a.packs.map((p, i) => (hung.includes(p) ? p.left / Math.max(1, here.sides![i]!.fuel) : 0)))) : burnt(a) ? 0 : Math.max(own / Math.max(1, here.fuel), ...a.packs.map((p, i) => (p.on ? p.left / Math.max(1, here.sides![i]!.fuel) : 0)));
      if (left > 0.02 && time - sure > 1.6) {
        sure = time;
        return launcher.onCall('Fuel left! Press again');
      }
      sure = 0;
      const { packs } = a;
      const tied = packs.map((p) => p.on);
      const what = drop(v, a);
      if (what) separate(what, packs.flatMap((p, i) => (what === 'side' && tied[i] && !p.on ? [i] : [])));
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
      if (phase === 'climb') byHand = false;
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
      const list: ('auto' | number)[] = fall && a && altitude(a) > 110_000 ? ['auto', 1, 2, 4, 10, 50, 150] : ['auto', 1, 2, 4, 10];
      const i = Math.max(0, Math.min(list.length - 1, list.indexOf(pace) + way));
      pace = list[i]!;
    },
    nextView() {
      if (phase === 'pad' || phase === 'count') return;
      const list: View[] = high ? ['auto', 'chase', 'onboard'] : ['auto', 'chase', 'onboard', 'ground'];
      cam.view = list[(list.indexOf(cam.view) + 1) % list.length]!;
      Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
    },
    drag(dx, dy) {
      user.yaw -= dx * 0.0052;
      user.pitch = Math.max(-1.4, Math.min(1.4, user.pitch + dy * 0.004));
    },
    zoom(factor) { user.zoom = Math.max(0.45, Math.min(3.2, user.zoom * factor)); },
    stop() {
      if (!a || !v) return;
      if (over) { over = 0.01; return; }
      if (phase === 'pad' || phase === 'count' || a.held) return launcher.onEnd({ ...flown(), top: 0, why: null }, orbitOf(a));
      if (phase === 'splash' || (phase === 'freed' && descends())) {
        if (phase === 'freed') ditch();
        else finish(0.01);
        return;
      }
      if (a.end || phase === 'freed') return;
      if (pod && (phase === 'orbit' || (fall && aloft(a)))) {
        if (time - sure > 1.6 || !sure) {
          sure = time;
          return launcher.onCall('Crew still up there! Press again');
        }
        return finish(0.01);
      }
      if (fall) {
        // vorspulen bis zum Schirm, am Schirm bis zum Meer
        if (fall.end) return finish(0.01);
        if (fall.chute === 'open') return ditch();
        rush = true;
        return;
      }
      if (pod && !towered) return free(false, false);
      if (phase === 'orbit') return finish(0.01);
      a.end = 'broke';
      aborted = true;
      lose();
    },
    update(dt) {
      if (!a || !v || !rocket) return;
      dt = Math.min(dt, 0.1);
      time += dt;
      sure = sure && time - sure > 1.6 ? 0 : sure;
      calm = Math.max(0, calm - dt);
      if (phase === 'freed' && descends()) {
        // Überblendung: hell wie die Glut beim Eintauchen
        readout.cloud = ease((time - freedAt - 4.4) / 1.1);
        if (time - freedAt > 5.7) ditch();
      }
      if (descent) {
        readout.cloud = Math.max(0, readout.cloud - dt * 0.9);
        readout.rate = 1;
        sink(dt);
        placeCamera(dt);
        env.focusShadow(q.set(0, 10, 0), 40);
        env.update(time, dt, camera);
        lowFx.update(time, dt, camera);
        report();
        if (over > 0) {
          over -= dt;
          if (over <= 0) {
            over = -1;
            const result = flown();
            phase = 'over';
            report();
            launcher.onEnd(result, orbitOf(a));
          }
        }
        return;
      }
      const flying = phase === 'climb' || phase === 'orbit' || phase === 'freed' || phase === 'fall';

      // Bedienung
      const on = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
      const wish = Math.max(-1, Math.min(1, on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight') + held));
      steer += (wish - steer) * (1 - Math.exp(-dt / 0.12));
      if (Math.abs(wish) && auto && phase === 'climb') launcher.toggleAuto();
      const gas = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
      if (v.stages[a.stage]!.solid) {
        if (gas && !a.held) say('solid', 'Solid fuel, no throttle');
        a.throttle = 1;
      } else a.throttle = Math.max(0.35, Math.min(1, a.throttle + gas * dt * 0.6));

      if (phase === 'count') {
        const was = countdown;
        countdown -= dt;
        const live = able();
        if (was > 2.4 && countdown <= 2.4 && live) {
          launcher.onCall('Ignition');
          noise('ignite');
        }
        // der Strahl trifft die eigene Rakete: Sie kommt gar nicht zum Abheben
        const { blast, fuel, sides } = v.stages[0]!;
        if (countdown <= 1.5 && ((blast && fuel) || sides?.some((x) => x.blast && x.motor))) {
          countdown = 0;
          a.burning = true;
          stepAscent(a, v, 0);
        }
        if (countdown <= 0) {
          phase = 'climb';
          byHand = !auto;
          if (a.end) lose();
          else {
            ignite(a);
            if (live) noise('ignite');
          }
        }
      } else if (phase === 'fall') {
        drift(dt);
        // schon im Wasser: ab hier läuft das Bild am Meer
        if (descent) return;
      } else if (flying && !a.end) {
        const h = altitude(a);
        const rest = !a.burning;
        const close = goal.range > 0 && !rest && (impactOf(a)?.angle ?? 9) > goal.range * 0.45;
        const lazy = calm > 0 || a.t < 24 || close ? 1 : rest ? (phase === 'climb' && h > 90_000 ? 6 : 1) : h > 130_000 ? 5 : 3;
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
      if (!(phase === 'freed' && descends())) readout.cloud = a.end && !high ? 0 : ease((h - 1850) / 450) * (1 - ease((h - 2550) / 700));
      if (fall) readout.cloud = Math.max(readout.cloud, ease(veil));

      const fast = Math.min(260, airspeed(a).speed) * (1 - ease((h - 45_000) / 40_000));
      if (high) {
        const dir = airspeed(a);
        const up = Math.atan2(climb(a).up, climb(a).along - a.spin * EARTH);
        if (dir.speed > 1 && !a.end) float.addScaledVector(p.set(Math.cos(up), Math.sin(up), 0), fast * dt);
      }
      pose();
      if (was.x === was.x) flow.copy(at).sub(was).divideScalar(Math.max(1e-3, dt));
      if (fall && was.x === was.x) for (const l of loose) if (l.free) l.rel.sub(p.copy(at).sub(was));
      was.copy(at);
      rocket.settle(dt);

      // Schub, Strahl, Rauch
      const firing = thrustOf(v, { ...a, burning: true, throttle: 1 });
      const push = !a.end && a.burning && a.coast <= 0 && firing.main > 0 ? 1 : 0;
      const lit = fall ? 0 : phase === 'count' ? (firing.main ? ease((2.4 - countdown) / 0.7) : 0) : push ? 0.55 + 0.45 * a.throttle : 0;
      const sideLit = !fall && !a.end && a.coast <= 0 && firing.side > 0 && (a.burning || (phase === 'count' && countdown < 1.6));
      if (fall) rocket.light(null);
      else if (v.stages[a.stage]!.sides) rocket.light({ core: firing.main > 0, racks: v.stages[a.stage]!.sides!.flatMap((x, i) => (x.spot && firing.each[i] ? [x.spot] : [])), boost: v.stages[a.stage]!.sides!.some((x, i) => !x.spot && !!firing.each[i]) });
      else rocket.light(null);
      // Zusatzraketen haben keinen eigenen Strahl, Seitenstapel schon
      const boosting = sideLit && v.stages[a.stage]!.sides!.some((x, i) => !x.spot && !!firing.each[i]);
      rocket.setThrust(sideLit && !push ? 1 : lit, time);
      if (a.end) rocket.setThrust(0, time);
      const thin = Math.min(1, 1 - Math.exp(-h / 24_000));
      if (fall && podView) {
        podView.group.position.z = rocket.nozzle.z + lengthOf(design.slice(0, pod!.last + 1)) / 2 - rocket.length;
        podView.update(fall, thin, time);
        cam.shake = Math.max(cam.shake, Math.min(0.75, fall.heat * 0.45), fall.pull > 0 ? 0.8 : 0, fall.firing ? 0.3 : 0);
      }
      const cold = design.some((s) => s.id === 'bell-5') && readout.stages[a.stage]?.name === partById('bell-5')!.name;
      plume.set(high || h > 30 ? Math.max(lit, boosting ? 1 : 0) : lit * 0.7, thin, cold, time);
      for (const j of jets) {
        const k = v.stages[a.stage]!.sides?.findIndex((x) => x.spot && x.spot.section === j.spot.section && x.spot.fin === j.spot.fin) ?? -1;
        const on = k >= 0 && !!firing.each[k] && (sideLit || (phase === 'count' && lit > 0));
        j.plume.set(on ? (high || h > 30 ? 1 : 0.7) * (phase === 'count' ? ease((2.4 - countdown) / 0.7) : v.stages[a.stage]!.sides![k]!.solid ? 1 : 0.55 + 0.45 * a.throttle) : 0, thin, cold, time);
        j.plume.mesh.position.set(j.x, j.y, rocket.nozzle.z - rocket.length + j.behind);
      }
      plume.mesh.position.copy(rocket.nozzle).multiplyScalar(SCALE).applyQuaternion(quat).add(at);
      plume.mesh.quaternion.copy(quat);
      const solid = !!v.stages[a.stage]!.solid;
      // auch wenn nur die Seite schiebt, raucht es
      const fire = Math.max(lit, sideLit ? 1 : 0);
      const smoky = fire * (1 - ease((h - 12_000) / 16_000)) * (cold ? 0.25 : solid ? 1.5 : 1);
      if (smoky > 0.02 && !a.end) {
        trail ??= fx().emitter('trail', high ? 6.5 : 6);
        trail.position.copy(plume.mesh.position).addScaledVector(nose, -9 - 14 * Math.min(1, h / 200));
        if (!high) trail.position.y = Math.max(trail.position.y, 5 + lift());
        trail.strength = smoky;
      } else if (trail) {
        trail.stop();
        trail = null;
      }
      if (!high && pad) {
        const near = fire * (1 - ease((h - 60) / 260));
        if (near > 0.02 && !steam.length) steam = pad.vents.map((_, i) => lowFx.emitter('steam', i < 2 ? 15 : 9));
        steam.forEach((s, i) => {
          s.position.copy(pad!.vents[i]!).applyAxisAngle(Y, facing);
          s.position.y += lift();
          s.strength = near;
        });
        if (h > 700 && steam.length) {
          steam.forEach((s) => s.stop());
          steam = [];
        }
        pad.update(phase === 'pad' ? 0 : phase === 'count' ? ease((COUNT - countdown) / 3.4) : 1, near, time);
      }
      cam.shake = Math.max(0, cam.shake - dt * 0.8, fire * 0.5 * (1 - ease(h / 1400)) + (a.q / 60_000) * 0.35 * fire);

      // abgeworfene Stücke bleiben zurück
      const span = dt * (flying ? readout.rate : 1);
      const pull = p.copy(nose).multiplyScalar(fall ? 0 : -(a.g * 9.8 + a.q / 9_000) * (push || sideLit ? 1 : 0.15));
      loose = loose.filter((l) => {
        l.age += span;
        if (l.falls) l.vel.y -= 9.8 * span;
        l.vel.addScaledVector(pull, span * l.heavy);
        l.rel.addScaledVector(l.vel, span);
        l.group.position.copy(at).add(l.rel);
        const turn = l.spin.length();
        if (turn > 0) l.group.quaternion.multiply(TURN.setFromAxisAngle(q.copy(l.spin).normalize(), turn * span * Math.min(1, l.age / 0.8)));
        // so grosse Stücke kippen langsam weg
        l.shed?.fling(Math.min(3, l.age * 0.45));
        // am Boden aufgeschlagen
        if (l.falls && !high && l.group.position.y < PAD_TOP + lift() - 2 && l.vel.y < 0) {
          if (l.age > 0.5 && lowFx) lowFx.sparks(l.group.position, 6, 8);
          l.done();
          return false;
        }
        if (l.rel.length() < 2600 && l.age < 60) return true;
        l.done();
        return false;
      });
      if ((phase === 'freed' || phase === 'over') && freedAt) spread?.((time - freedAt - 0.7) / 3.6);
      if ((phase === 'freed' || phase === 'over') && freedAt && sat) sat.group.position.addScaledVector(q.copy(nose), dt * 1.3);

      placeCamera(dt);
      if (high) {
        const angle = Math.atan2(a.x, a.y);
        const range = ((angle - a.spin * a.t) * EARTH) / 1000;
        const world = heights!;
        world.sun.copy(env.sunDirection).applyAxisAngle(Y, -facing);
        // hoch über dem Dunst steht sie freier: flacher Morgen wird etwas heller
        world.sun.y = Math.max(world.sun.y, 0.34);
        world.sun.normalize();
        world.over(frameOf(place, course, angle, a.t));
        Object.assign(seen, { range, km: h / 1000 });
        world.update(range, h / 1000, q.copy(camera.position).sub(at), camera, time);
        const thinAir = Math.min(1, h / 40_000);
        highFx!.setLight(world.sun, SUN.setRGB(1.5, 1.42, 1.3), SKY.setRGB(0.5, 0.6, 0.74).multiplyScalar(1 - 0.75 * thinAir), LOW.setRGB(0.42, 0.45, 0.48));
        highFx!.update(time, dt, camera);
      } else {
        env.focusShadow(h < 900 ? q.set(0, 24 + lift(), 0) : at, h < 900 ? 95 : 60);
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
      readout.next = readout.crew = null;
    },
    ear() {
      const h = a ? altitude(a) : 0;
      const lit = fall ? (fall.pull > 0 ? 1 : fall.firing ? 0.45 : 0) : phase === 'count' ? (countdown < 2.4 && able() ? 0.8 : 0) : a && able() && !a.end && a.burning && a.coast <= 0 ? 1 : 0;
      return { place: 'launch', tier: 0, jet: Infinity, thrust: phase === 'idle' || phase === 'over' ? 0 : lit, speed: a && !a.end ? Math.min(400, a.q / 60) : 0, nose: cam.view === 'onboard' ? 1 : 0, tense: false, height: h };
    },
    release() {
      keys.clear();
      held = 0;
    },
    state: () => (a && v ? { a, v } : null)
  };
  return launcher;
}
/** Name für die Stufenliste */
const engineOf = (stage: Design): string => {
  const motor = stage.findLast((s) => sectionPart(s.id).kind === 'engine') ?? stage.flatMap((s) => s.fins).find((f) => partById(f.id)!.kind === 'boost');
  if (!motor && stage.some((s) => s.fins.some((f) => stackOf(f).some((x) => sectionPart(x.id).kind === 'engine')))) return 'Side stacks';
  return motor ? partById(motor.id)!.name : 'No engine';
};
/** übliche Flugzeit bis zum Einschlag in s, für das Kreuz auf der Karte */
const FLIGHT = (range: number): number => 330 + (range / throwFor(range).speed) * EARTH * 1.18;
const TURN = new Quaternion();
const SUN = new Color();
const SKY = new Color();
const LOW = new Color();
