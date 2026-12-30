/** The launch as a short film. Contracts decide hit or miss beforehand; everything here is staged along fixed curves. */
import { AdditiveBlending, CatmullRomCurve3, ConeGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, Vector3, type WebGLRenderer } from 'three';
import type { Emitter, Jet, Ship } from '../contracts.ts';
import { shipById } from '../core/ships.ts';
import { createJet } from '../models/jets.ts';
import { createShip } from '../models/ships.ts';
import type { Noise } from '../game/battle-types.ts';
import { createEnvironment } from '../world/environment.ts';
import { createFx } from '../world/fx.ts';
import type { Contract, Need } from './contracts.ts';
import { buildModel, type Model } from './model.ts';
import { BURNS, starter, WORKS, type Design, type Path } from './parts.ts';
import { rate, type Ratings } from './ratings.ts';
import type { Track } from './scope.ts';

const LENGTH = 15;
const DROP = 3.4;
const FORWARD = new Vector3(-1, 0, 0);
export interface Film {
  readonly scene: Scene; readonly camera: PerspectiveCamera; readonly playing: boolean;
  play(d: Design, c: Contract, failed: Need | null, over: () => void): void;
  skip(): void; stop(): void;
  /** share of the way flown 0…1 and what the narrator says */
  ear(): { place: 'battle'; jet: number; tier: number; thrust: number; speed: number; nose: number; tense: boolean };
  status(): { way: number; line: string; /** what happened so far */ log: readonly string[]; speed: number; height: number; left: number };
  track(): Track | null;
  update(dt: number): void; resize(aspect: number): void;
}

export function createFilm(renderer: WebGLRenderer, onNoise: (kind: Noise, distance: number, power: number) => void): Film {
  const scene = new Scene();
  const camera = new PerspectiveCamera(48, 1, 0.3, 14000);
  const env = createEnvironment(renderer, scene);
  env.setMood('day');
  const fx = createFx(scene);
  let clock = 0;
  let t = 0;
  /** a faster missile makes a quicker film */
  let pace = 1;
  let push = 0;
  const noise = (kind: Noise, at: Vector3, power: number): void => onNoise(kind, camera.position.distanceTo(at) * 0.5, power);
  let run: { d: Design; c: Contract; failed: Need | null; over: () => void; model: Model; prey: Prey; curve: CatmullRomCurve3; end: Vector3; own: Ship | null; plane: Jet | null; trail: Emitter; fallen: boolean; done: boolean; ended: boolean; decoys: number; r: Ratings; path: Path; burnout: number; chaff: Vector3[]; log: string[]; told: Set<string> } | null = null;
  interface Prey { at(t: number, out: Vector3): Vector3; show(t: number, dt: number): void; kill(at: Vector3): void; dispose(): void; ship: Ship | null; size: number }
  const [a, b, dir, eye, look] = [0, 1, 2, 3, 4].map(() => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3];
  const turn = new Quaternion();
  // bright at the source, gone at the far end
  const cone = new ConeGeometry(1, 1, 40, 8, true).translate(0, -0.5, 0);
  const spots = cone.getAttribute('position');
  cone.setAttribute('color', new Float32BufferAttribute(Array.from({ length: spots.count * 3 }, (_, i) => (1 + spots.getY(Math.floor(i / 3))) ** 1.4), 3));
  const beam = new Mesh(cone, new MeshBasicMaterial({ color: 0x6cc4ff, vertexColors: true, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
  beam.visible = false;
  beam.frustumCulled = false;
  scene.add(beam);
  const DOWN = new Vector3(0, -1, 0);
  const [from, to, line] = [new Vector3(), new Vector3(), new Vector3()];
  /** a light cone from one point towards another */
  function shine(start: Vector3, aim: Vector3, length: number, width: number, color: number, strength: number): void {
    line.copy(aim).sub(start).normalize();
    beam.visible = true;
    beam.position.copy(start);
    beam.quaternion.setFromUnitVectors(DOWN, line);
    beam.scale.set(width, length, width);
    beam.material.color.setHex(color);
    beam.material.opacity = strength;
  }
  function tell(text: string): void {
    if (!run || run.told.has(text)) return;
    run.told.add(text);
    run.log.push(text);
  }

  /** the target's own scratch space, so it never disturbs the missile and the camera */
  const [p1, p2, p3] = [new Vector3(), new Vector3(), new Vector3()];
  function prey(c: Contract): Prey {
    if (c.ship) {
      const def = shipById(c.ship);
      const ship = createShip(c.ship);
      scene.add(ship.group);
      const at = (s: number, out: Vector3): Vector3 => out.set(-40 + s * 5, 0, -2300);
      return {
        ship, size: def.length, at,
        show(s, dt) { at(s, p1); ship.place(p1.x, p1.z, 0, clock); ship.update(clock, dt, fx); env.setWake(p1.x, p1.z, 0, def.length, def.beam, 0.7); },
        kill() { ship.sink(new Vector3(0, 3, 0), fx); },
        dispose() { scene.remove(ship.group); ship.dispose(); env.setWake(0, 0, 0, 1, 1, 0); }
      };
    }
    const high = c.foe === 'skimmer' ? 9 : c.foe === 'bomber' ? 900 : 420;
    const wild = c.foe === 'fighter' ? 90 : c.foe === 'jet' ? 45 : 6;
    const jet = c.foe === 'skimmer' ? null : createJet(c.jet ?? 2);
    const small = jet ? null : buildModel({ ...starter(), paint: 0x59615a });
    const group = jet ? jet.group : small!.group;
    scene.add(group);
    const toward = c.from === 'air' ? -45 : 60;
    let dead = -1;
    const at = (s: number, out: Vector3): Vector3 => {
      const late = Math.max(0, s - 6);
      return out.set(120 + Math.sin(late * 0.9) * wild * Math.min(1, late / 3), high + Math.sin(late * 1.3) * wild * 0.4, -2000 + (s - LENGTH) * toward);
    };
    return {
      ship: null, size: jet ? jet.span : 5, at,
      show(s) {
        at(s, group.position);
        at(s + 0.05, p1).sub(group.position).normalize();
        if (jet) {
          at(s + 0.6, p2).sub(group.position).normalize();
          const bank = Math.max(-1.2, Math.min(1.2, (p2.x - p1.x) * 5 * Math.sign(-p1.z || 1)));
          group.lookAt(p3.copy(group.position).sub(p1));
          group.rotateZ(-bank);
          jet.setThrottle(1, clock);
        } else { group.quaternion.setFromUnitVectors(FORWARD, p1); small!.flame(0.7, clock); }
        if (dead < 0 && run?.done && !run.failed) dead = s;
        group.visible = dead < 0;
      },
      kill(p) { fx.debris(p, 26, 1.6, 34); fx.sparks(p, 60, 40); },
      dispose() { scene.remove(group); jet?.dispose(); small?.dispose(); }
    };
  }

  function clean(): void {
    beam.visible = false;
    if (!run) return;
    run.trail.stop();
    scene.remove(run.model.group);
    if (run.model.booster) scene.remove(run.model.booster);
    run.model.dispose();
    run.prey.dispose();
    if (run.own) { scene.remove(run.own.group); run.own.dispose(); }
    if (run.plane) { scene.remove(run.plane.group); run.plane.dispose(); }
    fx.clear();
    run = null;
  }
  /** where the film ends: on the target, or wherever this failure leads */
  function finish(c: Contract, failed: Need | null, target: Vector3): Vector3 {
    const p = target.clone();
    if (c.ship) p.y = 5;
    if (failed === 'range' || failed === 'alt') return new Vector3(p.x * 0.6, 0, p.z * 0.66);
    if (failed === 'stealth') return new Vector3(p.x * 0.84, 0, p.z * 0.84).setY(c.ship ? 24 : p.y);
    if (failed === 'speed') return new Vector3(p.x, Math.max(6, p.y - 30), p.z + 190);
    if (failed === 'trick') return p.add(new Vector3(75, c.ship ? 12 : -35, 45));
    if (failed === 'agility') return p.add(new Vector3(26, c.ship ? 32 : 14, 0));
    if (failed === 'seeker') return p.add(new Vector3(-230, c.ship ? 90 : 60, 0));
    return p;
  }

  function play(d: Design, c: Contract, failed: Need | null, over: () => void): void {
    clean();
    t = 0;
    push = 0;
    env.setMood(c.id === 'radar' || c.id === 'frigate' ? 'dusk' : c.id === 'skimmer' ? 'dawn' : 'day');
    const model = buildModel(d);
    scene.add(model.group);
    const hunted = prey(c);
    const end = finish(c, failed, hunted.at(LENGTH, new Vector3()));
    const air = c.from === 'air';
    const own = air ? null : createShip('corvette');
    const plane = air ? createJet(3) : null;
    if (own) { scene.add(own.group); own.place(0, 0, Math.PI / 2, 0); }
    if (plane) scene.add(plane.group);
    const r = rate(d, air);
    pace = Math.min(1.25, Math.max(0.8, 0.72 + r.speed * 0.11));
    const engine = d.sections.some((s) => s.kind === 'cruise');
    const burn = d.sections.find((s) => s.kind === 'motor')?.burn ?? 'steady';
    const path: Path = engine ? 'low' : (d.sections.find((s) => s.kind === 'guidance')?.path ?? 'straight');
    const cruise = path === 'low' || d.sections.some((s) => s.kind === 'cruise') || c.foe === 'skimmer';
    const top = failed === 'alt' ? 330 : cruise ? 26 : path === 'arc' ? 880 + end.y * 0.5 : c.ship ? 330 : Math.max(end.y + 40, 260);
    const points = air
      ? [new Vector3(0, 395, 0), new Vector3(2, 385, -130), new Vector3(10, cruise ? 60 : Math.max(top, 400), -900)]
      : [new Vector3(0, 13, -6), new Vector3(0, 60, -40), new Vector3(3, cruise ? 95 : 230, -230), new Vector3(20, top, -1000)];
    if (cruise) points.push(new Vector3(end.x * 0.7, 14, end.z * 0.75));
    const curve = new CatmullRomCurve3([...points, new Vector3((end.x + 20) / 2 + 20, failed === 'range' || failed === 'alt' ? 150 : cruise ? Math.max(9, end.y) : (end.y + top) / 2, -1000 + (end.z + 1000) * 0.66), end], false, 'centripetal');
    if (failed === 'range' || failed === 'alt') curve.points.splice(-2, 1);
    run = { d, c, failed, over, model, prey: hunted, curve, end, own, plane, trail: fx.emitter('trail', 1.5), fallen: false, done: false, ended: false, decoys: 0, r, path, burnout: engine ? 99 : 9 * BURNS[burn].reach, chaff: [], log: [], told: new Set() };
    tell(air ? 'Released from the aircraft' : 'Launch');
  }
  /** slow off the rail, then quick */
  const ease = (s: number): number => { const u = Math.min(1, s / LENGTH); return u * u * (1.55 - 0.55 * u); };

  function strike(): void {
    const r = run!;
    beam.visible = false;
    r.done = true;
    r.trail.stop();
    push = 0;
    const { failed, c, end } = r;
    if (failed === 'agility' || failed === 'seeker' || failed === 'speed') return;
    r.model.group.visible = false;
    if (failed === 'range' || failed === 'alt') { noise('splash', end, 1); fx.splash(end, 26); env.addFoam(end.x, end.z, 9); return; }
    const big = failed ? 7 : c.ship ? 18 : 13;
    if (failed === 'stealth') tell('Shot down by the ship');
    noise('blast', end, failed ? 0.4 : 1);
    fx.explosion(end, big, { water: !!c.ship });
    if (!failed) r.prey.kill(end);
  }

  function update(dt: number): void {
    clock += dt;
    const r = run;
    if (r) {
      t += dt * pace;
      const air = r.c.from === 'air';
      const u = ease(t);
      const g = r.model.group;
      const late = t - LENGTH;
      r.curve.getPointAt(Math.min(1, u), a);
      r.curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)), dir);
      if (late > 0) a.addScaledVector(dir, late * 190).setY(Math.max(-9, a.y - late * late * 6));
      g.position.copy(a);
      g.quaternion.copy(turn.setFromUnitVectors(FORWARD, dir));
      const empty = r.failed === 'range' || r.failed === 'speed';
      const thrust = t < 0.25 && air ? 0 : t > r.burnout || (empty && t > 8) ? 0 : late > 0 ? 0.3 : t < DROP + 1 ? 1 : 0.55;
      if (thrust && !push && !r.done) noise(air ? 'release' : 'ignite', a, 1);
      push = r.done ? 0 : thrust;
      r.model.flame(thrust, clock);
      if (!thrust && t > 1) tell('Motor burned out, coasting');
      r.trail.position.copy(a).addScaledVector(dir, -r.model.length - 1);
      r.trail.strength = thrust;
      const drop = r.model.booster;
      if (drop && t > DROP) {
        if (!r.fallen) { r.fallen = true; tell('Booster dropped'); scene.attach(drop); r.model.stage(); drop.userData.v = dir.clone().multiplyScalar(45); fx.sparks(r.trail.position, 14, 9); }
        const v = drop.userData.v as Vector3;
        v.y -= 14 * dt;
        drop.position.addScaledVector(v, dt);
        drop.rotateZ(dt * 0.8);
      }
      r.own?.place(0, 0, Math.PI / 2, clock);
      r.own?.update(clock, dt, fx);
      if (r.plane) { r.plane.group.position.set(-14 - t * t * 2, 400 + t * t * 1.5, -t * 28); r.plane.group.rotation.set(0.05, 0, Math.min(0.9, t * 0.18)); r.plane.setThrottle(1, clock); }
      r.prey.show(t, dt);
      const target = r.prey.at(t, new Vector3());
      const tricky = r.c.trick > 0;
      if (tricky && t > 11 + r.decoys * 0.7 && r.decoys < 5) { r.decoys++; tell('Target throws decoys'); fx.chaff(b.copy(target).add(new Vector3(r.decoys * 14, r.c.ship ? 25 : -14, 26))); r.chaff.push(b.clone()); }
      const works = WORKS[r.d.sections[0]!.seeker!];
      const lit = u > works.on && !r.done && r.failed !== 'seeker';
      beam.visible = false;
      if (lit) {
        tell(works.line);
        const flick = 0.75 + 0.25 * Math.sin(clock * 14);
        if (works.beam === 'ship') {
          from.set(air ? -14 : 0, air ? 400 : 24, air ? -t * 28 : 0);
          shine(from, target, from.distanceTo(target), 26, 0x6cc4ff, 0.07 * flick);
        } else {
          to.copy(target);
          if (works.beam === 'listen') shine(to, a, to.distanceTo(a), 40, 0xff7a5c, 0.06 * flick);
          else shine(a, to, Math.min(a.distanceTo(to), 260), works.beam === 'own' ? 42 : 20, works.beam === 'own' ? 0x6cc4ff : 0xff6a3c, 0.2 * flick);
        }
      }
      if (r.failed === 'seeker' && u > 0.6) tell('Seeker finds nothing');
      if (r.failed === 'trick' && t > 13) tell('Seeker switches to a decoy');
      if (r.failed !== 'trick' && r.decoys > 2 && t < LENGTH) tell('Seeker ignores the decoys');
      if (r.failed === 'agility' && t > 14) tell('Cannot turn tightly enough');
      // ships shoot at what they see: early if it stands out, late if it hides
      const seen = r.prey.ship && r.c.stealth ? 13.6 - (100 - r.r.stealth) * 0.035 : 99;
      if (t > seen && !r.done && r.prey.ship) {
        tell('The ship opens fire');
        if (Math.random() < dt * 26) {
          from.copy(target).setY(14);
          line.copy(a).sub(from).normalize().multiplyScalar(420).add(to.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(26));
          fx.tracer(from, line, 1.1, false);
          noise('pointGun', from, 0.5);
        }
      }
      if (!r.done && t >= LENGTH) strike();
      // three shots: the launch, along for the ride, waiting at the target
      const len = r.model.length;
      if (t < 2.6) {
        const near = air ? 24 : 38 + t * 9;
        eye.set(near, air ? 393 : 9 + a.y * 0.35, air ? -14 - t * 16 : 24);
        look.copy(a);
        if (!air) look.y = Math.max(12, a.y * 0.7);
      } else if (t < 10.8) {
        const s = t < 6.5 ? 1 : -1;
        const near = 6 + len * 1.7;
        eye.copy(a).addScaledVector(dir, t < 6.5 ? -near : near * 0.55).add(b.set(s * near * 0.7, near * 0.32, 0));
        eye.y = Math.max(3, eye.y);
        look.copy(a).addScaledVector(dir, t < 6.5 ? 5 : -len * 0.5);
      } else {
        const away = r.prey.ship ? r.prey.size * 0.85 + 45 : r.prey.size * 2.2 + 38;
        r.prey.at(LENGTH, b);
        eye.set(b.x - away, Math.max(5, b.y + (r.prey.ship ? 16 : -12)), b.z - away * 0.75);
        look.copy(target).lerp(r.failed && r.failed !== 'punch' ? a : target, r.failed ? Math.max(0, 0.45 - Math.max(0, late) * 0.4) : 0);
        look.y = Math.max(2, look.y);
        if (r.failed === 'range' || r.failed === 'alt') { eye.copy(r.end).add(b.set(-90, 14, -120)); look.copy(late > 0 ? r.end : a); }
      }
      camera.position.copy(eye);
      camera.lookAt(look);
      env.focusShadow(t < 10.8 ? a : look, t < 10.8 ? 40 : r.prey.ship ? r.prey.size : 50);
      if (late > (r.failed ? 3.6 : 5) && !r.ended) { r.ended = true; r.over(); }
    }
    camera.updateMatrixWorld();
    fx.update(clock, dt, camera);
    env.update(clock, dt, camera);
  }
  return {
    scene, camera, play, update,
    ear: () => ({ place: 'battle', jet: run && !run.prey.ship ? camera.position.distanceTo(run.prey.at(t, look)) : Infinity, tier: 2, thrust: push, speed: run && !run.done ? 150 : 0, nose: 0.2, tense: false }),
    get playing() { return !!run && !run.ended; },
    skip() { if (run && !run.ended) { run.ended = true; run.over(); } },
    stop: clean,
    status() {
      if (!run) return { way: 0, line: '', log: [], speed: 0, height: 0, left: 0 };
      const f = run.failed;
      const say = t < 2.6 ? 'Launch' : run.model.booster && t > DROP && t < 5 ? 'Booster away' : t < 9 ? 'On its way' : t < LENGTH ? (f === 'seeker' ? 'Searching… nothing there' : f === 'trick' && t > 13 ? 'It is following a decoy!' : f === 'stealth' ? 'They have seen it!' : f === 'range' ? 'Out of fuel' : 'Seeker sees the target') : f === 'stealth' ? 'Shot down' : f === 'punch' ? 'Hit! But the target keeps going' : f ? 'Miss' : 'Hit!';
      const way = ease(t) * (f === 'range' || f === 'alt' ? 0.7 : f === 'stealth' ? 0.84 : 1);
      const y = Math.max(0, run.model.group.position.y);
      const goal = run.prey.at(LENGTH, look).y;
      const height = run.c.alt && run.c.alt > 1 ? (y / Math.max(1, goal)) * run.c.alt : y * 0.012;
      const pushing = t < run.burnout ? Math.min(1, t / 4) : Math.max(0.65, 1 - (t - run.burnout) * 0.05);
      return { way, line: say, log: run.log, speed: run.done ? 0 : run.r.speed * pushing, height, left: Math.max(0, run.c.range * (1 - way)) };
    },
    track() {
      if (!run) return null;
      const goal = run.prey.at(LENGTH, look).clone();
      const share = (p: Vector3): { x: number; z: number; y: number } => ({ x: p.x / 2300, z: p.z / goal.z, y: p.y / 1000 });
      const seeker = run.d.sections[0]!.seeker!;
      const works = WORKS[seeker];
      return { missile: share(run.model.group.position), target: share(run.prey.at(t, new Vector3())), seeker, beam: works.beam, on: ease(t) > works.on, alive: !run.done, hit: run.done && !run.failed, decoys: run.chaff.map(share), range: run.c.range };
    },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
  };
}
