/**
 * Prüfstand in der Werkstatt: Die Rakete ist eingespannt, die Antriebe laufen nach dem Ablauf aus core/hotfire.ts. Was abfällt, liegt danach wirklich auf dem Boden,
 * und ein Knall verteilt die Teile in der Halle. Am Bauplan ändert sich nie etwas: Zum Schluss kommt alles zurück.
 */
import { PointLight, Quaternion, Scene, Vector3, Color, type Camera } from 'three';
import type { Module, Stand } from '../contracts.ts';
import { blazeAt, pushAt, REST, type HotFire } from '../core/hotfire.ts';
import type { Spot } from '../core/design.ts';
import { angleOf, finPart, isFin, ringOf, sectionOf, type FinId, type PartId, type SectionId, type Trim } from '../core/parts.ts';
import { createFx, type LitFx } from '../world/fx.ts';
import { createModule, RACK_AXIS, RADIUS } from './missiles.ts';

/** Was der Stand mit einem Teil auf der Werkbank macht */
export interface Body {
  readonly item: { readonly id: PartId } & Trim;
  readonly spot: Spot | null;
  readonly copy: number;
  readonly roll: number;
  readonly goal: Vector3;
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly module: Module;
}
/** Bruchstück aus einem oder mehreren Teilen, das für sich durch die Halle fliegt. Raum der Rakete: -Z vorn */
interface Wreck {
  has: ReadonlySet<Body>;
  pivot: Vector3;
  at: Vector3;
  speed: Vector3;
  turn: Quaternion;
  spin: Vector3;
  half: number;
  girth: number;
  loud: boolean;
}
type Cue = ReturnType<Stand['take']>[number];
/** Lage der Halle, wie die Rakete sie sieht */
export interface Room {
  /** Höhe der Raketenachse über dem Boden und Drehung um diese Achse */
  height: number;
  turn: number;
  /** Punkt der Rakete in der Welt */
  world(out: Vector3): Vector3;
}

const G = 9.81;
const kindOf = (b: Body): string | null => (isFin(b.item.id) ? finPart(b.item.id).kind : null);
const long = (b: Body): number => (isFin(b.item.id) ? 0 : sectionOf(b.item as { id: SectionId } & Trim).length);
const rnd = (a: number, b: number): number => a + (b - a) * Math.random();

export class TestStand implements Stand {
  run!: HotFire;
  time = 0;
  on = false;
  done = false;
  /** abgebrochen oder weggeräumt: Es gibt nichts mehr zu zeigen */
  void = true;
  thrust = 0;
  /** Zittern des Gestells 0…1 */
  shake = 0;
  private fx: LitFx | null = null;
  private lamp: PointLight | null = null;
  private wrecks: Wreck[] = [];
  private readonly lost = new Set<Body>();
  /** Zusatzraketen und Tanks sind an der Rakete ein einziger Kranz; abgeworfen ist jede ein eigenes Stück */
  private strays: Body[] = [];
  private cues: Cue[] = [];
  private spent = 0;
  private quiet = 99;
  private burnt = false;
  private smoke = 0;
  private readonly scene: Scene;
  private readonly up = new Vector3();
  private readonly v = new Vector3();
  private readonly w = new Vector3();
  private readonly axis = new Vector3();
  private readonly q = new Quaternion();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  start(run: HotFire): void {
    if (!this.fx) {
      this.fx = createFx(this.scene, true);
      this.fx.setLight(new Vector3(-0.35, 0.8, 0.5), new Color(0.62, 0.55, 0.47), new Color(0.13, 0.16, 0.2), new Color(0.05, 0.055, 0.06));
      this.lamp = new PointLight(0xffa866, 0, 0, 2);
      this.scene.add(this.lamp);
    }
    this.fx.clear();
    Object.assign(this, { run, time: 0, on: true, done: false, void: false, thrust: 0, shake: 0, wrecks: [], spent: 0, burnt: false, quiet: 0, cues: ['horn'] });
    this.lost.clear();
  }
  /** Schluss: Die Teile federn von dort, wo sie liegen, zurück an ihren Platz */
  stop(bodies: readonly Body[], played = false): void {
    if (!played) this.void = true;
    if (!this.on) return;
    this.on = false;
    this.done = true;
    this.thrust = this.shake = 0;
    for (const b of bodies) {
      b.module.setThrust(0, 0);
      b.module.group.visible = true;
      b.module.group.rotation.set(0, 0, b.roll);
      if (!this.lost.has(b) && !this.wrecks.some((w) => w.has.has(b))) continue;
      b.at.copy(b.module.group.position).sub(b.goal).clampLength(0, 3).add(b.goal);
      b.speed.set(0, 0, 0);
    }
    this.wrecks = [];
    this.lost.clear();
    this.sweep();
  }
  private sweep(): void {
    for (const s of this.strays) s.module.dispose();
    this.strays = [];
  }
  take(): readonly Cue[] {
    const was = this.cues;
    this.cues = [];
    return was;
  }

  private at(b: Body): Vector3 {
    return this.v.copy(b.goal).setZ(b.goal.z + long(b) / 2);
  }
  /** loses Stück aus diesen Teilen */
  private loosen(parts: readonly Body[], speed: Vector3, spin: Vector3): Wreck | null {
    const has = new Set(parts.filter((b) => !this.lost.has(b) && !this.wrecks.some((w) => w.has.has(b))));
    if (!has.size) return null;
    let [z0, z1, girth] = [Infinity, -Infinity, RADIUS];
    const pivot = new Vector3();
    for (const b of has) {
      pivot.add(this.at(b));
      z0 = Math.min(z0, b.goal.z);
      z1 = Math.max(z1, b.goal.z + long(b));
      if (isFin(b.item.id)) girth = RADIUS * 1.5;
    }
    pivot.divideScalar(has.size).setZ((z0 + z1) / 2);
    const wreck: Wreck = { has, pivot, at: new Vector3(), speed: speed.clone(), turn: new Quaternion(), spin: spin.clone(), half: Math.max(0.12, (z1 - z0) / 2), girth, loud: false };
    this.wrecks.push(wreck);
    return wreck;
  }

  private drop(bodies: readonly Body[], from: number | null, spots: readonly Spot[], room: Room): void {
    const fx = this.fx!;
    const side = (b: Body) => spots.some((s) => b.spot!.section === s.section && b.spot!.fin === s.fin);
    const own = bodies.filter((b) => b.spot);
    if (from !== null) {
      const tail = own.filter((b) => b.spot!.section >= from);
      const seam = Math.min(...tail.filter((b) => b.spot!.fin === undefined).map((b) => b.goal.z));
      // die Federn im Ring stossen sie weg
      this.loosen(tail, new Vector3(0, 0, 2.1), new Vector3(rnd(0.25, 0.5), 0, 0));
      fx.sparks(room.world(this.v.set(0, 0, seam)), 26, 6);
    }
    for (const copy of new Set(own.filter((b) => side(b) && b.copy >= 0).map((b) => b.copy))) {
      const stack = own.filter((b) => side(b) && b.copy === copy);
      const out = this.w.copy(stack[0]!.goal).setZ(0).normalize();
      this.loosen(stack, out.multiplyScalar(2.2).clone().addScaledVector(this.up, 0.5), new Vector3(rnd(-0.4, 0.4), rnd(-0.5, 0.5), 0));
      fx.sparks(room.world(this.v.copy(stack[0]!.goal)), 12, 5);
    }
    for (const b of own) if (side(b) && b.copy < 0 && kindOf(b) !== 'arm') this.split(b, room);
    this.cues.push('release');
  }
  /** Kranz in einzelne Stücke zerlegen und abwerfen */
  private split(b: Body, room: Room): void {
    if (this.lost.has(b)) return;
    this.lost.add(b);
    b.module.group.visible = false;
    const item = b.item as { id: FinId } & Trim;
    const n = ringOf(item);
    const reach = finPart(item.id).reach;
    for (let copy = 0; copy < n; copy++) {
      const angle = angleOf(item) + (copy / n) * 2 * Math.PI;
      const trim = { ...item, count: 1, turn: (angle * 180) / Math.PI };
      const stray: Body = { item: trim, spot: null, copy, roll: 0, goal: b.goal.clone(), at: new Vector3(), speed: new Vector3(), module: createModule(item.id, trim) };
      b.module.group.parent!.add(stray.module.group);
      this.strays.push(stray);
      const out = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const w = this.loosen([stray], out.clone().multiplyScalar(2.4).addScaledVector(this.up, 0.6), new Vector3(rnd(-0.5, 0.5), rnd(-0.5, 0.5), 0))!;
      w.pivot.addScaledVector(out, RACK_AXIS);
      w.half = Math.max(...reach);
      w.girth = 0.12;
      this.fx!.sparks(room.world(this.v.copy(w.pivot)), 10, 5);
    }
  }
  private blast(bodies: readonly Body[], section: number, room: Room): void {
    const fx = this.fx!;
    const own = bodies.filter((b) => b.spot && !this.wrecks.some((w) => w.has.has(b)));
    const heart = own.find((b) => b.spot!.section === section && b.spot!.fin === undefined);
    const z = heart ? this.at(heart).z : 0;
    const at = room.world(this.v.set(0, 0, z)).clone();
    fx.explosion(at, 2.3, { brief: true });
    this.cues.push('blast');
    // jedes Rumpfteil mit seinen Flossen für sich, jeder Seitenstapel auch; das schuldige Teil bleibt nicht übrig
    const groups = new Map<string, Body[]>();
    for (const b of own) {
      const key = b.copy >= 0 ? `s${b.spot!.section}.${b.spot!.fin}.${b.copy}` : `b${b.spot!.section}`;
      groups.set(key, [...(groups.get(key) ?? []), b]);
    }
    for (const [key, all] of groups) {
      for (const b of all) if (['boost', 'pod'].includes(kindOf(b) ?? '')) this.split(b, room);
      const parts = all.filter((b) => !this.lost.has(b));
      if (!parts.length) continue;
      if (key === `b${section}`) {
        for (const b of parts) {
          this.lost.add(b);
          b.module.group.visible = false;
        }
        continue;
      }
      const from = this.at(parts[0]!).clone();
      const away = new Vector3(from.x + rnd(-0.5, 0.5), from.y + rnd(0.1, 0.9), (from.z - z) * 1.5);
      const hit = 3.6 / (0.9 + away.length());
      this.loosen(parts, away.normalize().multiplyScalar(hit + rnd(0.4, 1.6)).addScaledVector(this.up, rnd(1.2, 3.4)), new Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-3, 3)));
    }
  }
  private fall(w: Wreck, dt: number, height: number): void {
    const { up, axis } = this;
    w.speed.addScaledVector(up, -G * dt);
    w.at.addScaledVector(w.speed, dt);
    const rate = w.spin.length();
    if (rate > 1e-4) w.turn.premultiply(this.q.setFromAxisAngle(this.v.copy(w.spin).divideScalar(rate), rate * dt)).normalize();
    axis.set(0, 0, 1).applyQuaternion(w.turn);
    const lean = axis.dot(up);
    const low = height + this.v.copy(w.pivot).add(w.at).dot(up) - w.half * Math.abs(lean) - w.girth * Math.sqrt(1 - Math.min(1, lean * lean));
    if (low > 0) return;
    w.at.addScaledVector(up, -low);
    const down = w.speed.dot(up);
    if (down < 0) {
      if (down < -1.2 && !w.loud) {
        w.loud = true;
        this.cues.push('thud');
      }
      w.speed.addScaledVector(up, -down * (down < -0.8 ? 1.26 : 1));
    }
    // Beton: Reibung, und das tiefere Ende drückt das Stück flach auf den Boden
    const grip = Math.exp(-dt * 5);
    const rest = w.speed.dot(up);
    w.speed.addScaledVector(up, -rest).multiplyScalar(grip).addScaledVector(up, rest);
    w.spin.addScaledVector(this.v.copy(up).cross(axis), Math.max(-1, Math.min(1, lean * 5)) * dt * (9 / Math.max(0.35, w.half))).multiplyScalar(Math.exp(-dt * (Math.abs(lean) < 0.1 ? 9 : 2.4)));
  }

  /** ein Bild weiter; room = Lage der Rakete */
  update(dt: number, time: number, bodies: readonly Body[], room: Room, camera: Camera): void {
    const { fx, lamp } = this;
    if (!fx || !lamp) return;
    this.up.set(Math.sin(room.turn), Math.cos(room.turn), 0);
    let glare = 0;
    if (this.on) {
      const { run } = this;
      const was = this.time;
      this.time += dt;
      const now = this.time;
      for (const b of run.blazes) if (was < b.start && now >= b.start && b.push && b.fresh.length) this.cues.push('ignite');
      while (this.spent < run.blazes.length && now >= run.blazes[this.spent]!.end) {
        const { drop } = run.blazes[this.spent++]!;
        if (run.bang && this.spent === run.blazes.length) this.blast(bodies, run.bang.fault.section, room);
        else if (drop.from !== null || drop.spots.length) this.drop(bodies, drop.from, drop.spots, room);
      }
      if (run.scorch && !this.burnt && now >= run.scorch.at) {
        this.burnt = true;
        for (const b of bodies) if (b.spot?.section === run.scorch.section && b.spot.fin !== undefined && b.spot.sub === undefined && !['boost', 'pod', 'arm'].includes(kindOf(b)!)) {
          this.lost.add(b);
          b.module.group.visible = false;
          fx.sparks(room.world(this.v.copy(b.goal)), 40, 7);
        }
      }
      const blaze = blazeAt(run, now);
      const push = pushAt(run, now);
      const gas = blaze && blaze.push ? Math.min(1, push / blaze.push) : 0;
      let most = 0;
      for (const b of bodies) {
        const { spot } = b;
        if (!spot || !blaze) {
          b.module.setThrust(0, 0);
          continue;
        }
        const burns = spot.fin === undefined ? blaze.core.includes(spot.section)
          : spot.sub !== undefined ? blaze.sides.some((s) => s.spot.section === spot.section && s.spot.fin === spot.fin && s.motors.includes(spot.sub!))
            : blaze.boost.some((s) => s.section === spot.section && s.fin === spot.fin);
        b.module.setThrust(burns ? gas : 0, time + (b.copy + 1) * 0.37);
        if (!burns) continue;
        most++;
        const out = room.world(this.v.copy(b.goal).setZ(b.goal.z + long(b)));
        this.w.copy(out);
        glare = Math.max(glare, gas);
        lamp.position.copy(this.w);
      }
      this.thrust = gas;
      this.shake = gas * Math.min(1, 0.35 + most * 0.2);
      // Abgas rollt nach hinten durch die Halle
      this.smoke += dt * gas * Math.min(34, 12 + most * 6);
      if (this.smoke >= 1) {
        const n = Math.floor(this.smoke);
        this.smoke -= n;
        const lit = bodies.filter((b) => b.spot && blaze && (b.spot.fin === undefined ? blaze.core.includes(b.spot.section) : b.spot.sub !== undefined && blaze.sides.some((s) => s.spot.section === b.spot!.section && s.spot.fin === b.spot!.fin && s.motors.includes(b.spot!.sub!))));
        const b = lit[Math.floor(Math.random() * lit.length)];
        if (b) {
          const from = room.world(this.v.copy(b.goal).setZ(b.goal.z + long(b))).clone();
          const to = room.world(this.v.copy(b.goal).setZ(b.goal.z + long(b) + 1)).clone().sub(from);
          fx.exhaust(from, to, 0.24, n);
        }
      }
      for (const w of this.wrecks) for (let i = 0; i < 2; i++) this.fall(w, dt / 2, room.height);
      for (const s of this.strays) this.place(s);
      if (now > run.end + (run.bang ? REST + 1.2 : REST)) this.stop(bodies, true);
    } else this.quiet += dt;
    lamp.intensity = glare * (34 + 5 * Math.sin(time * 41) + 4 * Math.sin(time * 67));
    // Rauch zieht noch ab, dann kostet es nichts mehr
    if (this.quiet < 9) fx.update(time, dt, camera);
    else if (this.quiet < 90) {
      this.quiet = 99;
      fx.clear();
    }
  }
  /** Teil an seinen Platz im Bruchstück setzen; false = es sitzt noch an der Rakete */
  place(b: Body): boolean {
    if (this.lost.has(b)) return true;
    const w = this.wrecks.find((x) => x.has.has(b));
    if (!w) return false;
    b.module.group.position.copy(b.goal).sub(w.pivot).applyQuaternion(w.turn).add(w.pivot).add(w.at);
    b.module.group.quaternion.copy(w.turn).multiply(this.q.setFromAxisAngle(this.axis.set(0, 0, 1), b.roll));
    return true;
  }
  dispose(): void {
    this.sweep();
    this.fx?.dispose();
    this.lamp?.removeFromParent();
    this.lamp?.dispose();
    this.fx = this.lamp = null;
  }
}
