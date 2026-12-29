/**
 * Die Schiffe: Aufbau, Schwimmen, Brandschäden, Auseinanderbrechen und Sinken.
 * group trägt nur Ort und Kurs; Schaukeln und Schlagseite liegen darunter in body, die Hälften darin.
 */
import { BufferGeometry, Euler, Group, Mesh, Points, Vector3 } from 'three';
import type { CreateShip, Emitter, EmitterKind, Fx, Ship } from '../contracts.ts';
import type { Box } from '../core/flight.ts';
import { shipById, type ShipId } from '../core/ships.ts';
import { waveHeight } from '../core/waves.ts';
import { clamp, random, smooth, type Builder } from './ship-build.ts';
import { createLamps, createShipMaterials, MAX_HITS } from './ship-material.ts';
import { planHalf, poseHalf, sinkTime, type HalfPlan, type HalfPose } from './ship-sink.ts';
import type { ShipModel, Turret } from './ship-types.ts';
import { wreckGeometry } from './ship-wreck.ts';
import { dinghy, speedboat } from './ship-small.ts';
import { trawler } from './ship-trawler.ts';
import { freighter } from './ship-freighter.ts';
import { carrier, cruiser } from './ship-capital.ts';
import { battleship } from './ship-battleship.ts';
import { corvette, frigate, patrol } from './ship-navy.ts';
import { raft } from './ship-raft.ts';
import { banner, dressUp } from './ship-dress.ts';

const MODELS: Record<ShipId, () => ShipModel> = { dinghy, speedboat, trawler, patrol, corvette, frigate, cruiser, carrier, battleship, freighter, raft };

interface Fire {
  emitter: Emitter;
  kind: EmitterKind;
  /** Ort im Schiffsraum, Hälfte (0 = Heck, 1 = Bug) */
  local: Vector3;
  half: 0 | 1;
  base: number;
  born: number;
  /** Rauch und Dampf bleiben beim Untergehen eine Weile auf dem Wasser */
  floats: boolean;
}
interface Blast { at: number; local: Vector3; half: 0 | 1; size: number }

const tmp = new Vector3();
const tmp2 = new Vector3();
const euler = new Euler();
const pose: HalfPose = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0 };

/** Nächster Punkt auf den festen Teilen des Netzes */
function nearest(g: BufferGeometry, count: number, p: Vector3, out: Vector3): Vector3 {
  const pos = g.getAttribute('position').array as Float32Array;
  const index = g.getIndex()!.array;
  let best = Infinity;
  const [px, py, pz] = [p.x, Math.max(0.15, p.y), p.z];
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    // Lot auf das Dreieck, am Rand grob eingeklemmt: genau genug für Brandstellen
    const [ax, ay, az] = [pos[a]!, pos[a + 1]!, pos[a + 2]!];
    const [ux, uy, uz] = [pos[b]! - ax, pos[b + 1]! - ay, pos[b + 2]! - az];
    const [vx, vy, vz] = [pos[c]! - ax, pos[c + 1]! - ay, pos[c + 2]! - az];
    const [wx, wy, wz] = [px - ax, py - ay, pz - az];
    const uu = ux * ux + uy * uy + uz * uz;
    const vv = vx * vx + vy * vy + vz * vz;
    const uv = ux * vx + uy * vy + uz * vz;
    const wu = wx * ux + wy * uy + wz * uz;
    const wv = wx * vx + wy * vy + wz * vz;
    const det = uu * vv - uv * uv;
    if (det < 1e-10) continue;
    let s = clamp((vv * wu - uv * wv) / det, 0, 1);
    let t = clamp((uu * wv - uv * wu) / det, 0, 1);
    if (s + t > 1) {
      const over = (s + t - 1) / 2;
      s = clamp(s - over, 0, 1);
      t = 1 - s;
    }
    const [qx, qy, qz] = [ax + ux * s + vx * t, ay + uy * s + vy * t, az + uz * s + vz * t];
    const d = (qx - px) ** 2 + (qy - py) ** 2 + (qz - pz) ** 2;
    if (d < best && qy > 0.05) {
      best = d;
      out.set(qx, qy, qz);
    }
  }
  return out;
}

export const createShip: CreateShip = (id, dress): Ship => {
  const def = shipById(id);
  const model = MODELS[id]();
  const { build, hull, look } = model;
  const L = def.length;
  if (dress) dressUp(build, id, dress);
  build.bakeShade(hull.ground, model.shade);
  const solid = build.solidCount;
  const geometry = build.build();
  // Gleitende Boote liegen mit dem Bug höher: die Oberkanten der Kästen gehen mit
  const { angle: rise, pivot: hinge, lift: raised } = model.trim ?? { angle: 0, pivot: 0, lift: 0 };
  const boxes = build.hits.map((box) => {
    const up = raised + Math.sin(rise) * ((box.min[0] + box.max[0]) / 2 - hinge);
    return { min: box.min, max: [box.max[0], box.max[1] + up, box.max[2]] } satisfies Box;
  });
  const height = geometry.boundingBox!.max.y;
  const mats = createShipMaterials(look);
  const { uniforms } = mats;

  const group = new Group();
  const body = new Group();
  group.add(body);
  // Hälften: 0 = Heck (zeigt bis zum Bruch das ganze Schiff), 1 = Bug
  const halves = mats.halves.map((h) => {
    const mesh = new Mesh(geometry, h.material);
    mesh.customDepthMaterial = h.depth;
    mesh.castShadow = mesh.receiveShadow = true;
    body.add(mesh);
    return mesh;
  });
  halves[1]!.visible = false;
  const lamps: Points = createLamps(model.lamps, uniforms.uPower);
  halves[0]!.add(lamps);
  const colors = dress?.flag ? banner(id, dress.flag) : null;
  if (colors) halves[0]!.add(colors.mesh);
  const spinGeometry = model.spin?.build.build();
  const spinner = spinGeometry ? new Mesh(spinGeometry, mats.halves[0].material) : null;
  if (spinner && model.spin) {
    spinner.position.set(model.spin.x, model.spin.y, model.spin.z);
    // Der Bruch rechnet im Schiffsraum, das Radar hat seinen eigenen Ursprung
    const cuts = spinGeometry!.getAttribute('aCut');
    for (let i = 0; i < cuts.count; i++) cuts.setX(i, model.spin.x);
    halves[0]!.add(spinner);
  }

  const owned: BufferGeometry[] = spinGeometry ? [geometry, spinGeometry] : [geometry];
  // Geschütze: im Schiffsraum gebaut (Rost, Brandflecken und Bruch stimmen so), gedreht um ihren Drehpunkt
  const turrets = (model.guns ?? []).map((def: Turret) => {
    const make = (part: Builder): Mesh => {
      part.shade.push(...build.shade);
      part.bakeShade(hull.ground, model.shade);
      const g = part.build();
      owned.push(g);
      const mesh = new Mesh(g, mats.halves[0].material);
      mesh.customDepthMaterial = mats.halves[0].depth;
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };
    const [base, tilt] = [new Group(), new Group()];
    const [mount, tube] = [make(def.mount), make(def.tube)];
    const [ax, az] = [Math.cos(def.rest), -Math.sin(def.rest)];
    base.position.set(def.x, def.y, def.z);
    mount.position.copy(base.position).negate();
    tilt.position.set(ax * def.lead, 0, az * def.lead);
    tube.position.copy(mount.position).sub(tilt.position);
    const end = new Vector3(ax * def.length, Math.sin(def.tilt) * def.length, az * def.length);
    tilt.add(tube);
    base.add(mount, tilt);
    halves[0]!.add(base);
    return { def, base, tilt, end, meshes: [mount, tube], up: Math.sign(ax) || 1 };
  });
  const fires: Fire[] = [];
  const blasts: Blast[] = [];
  const rnd = random(L * 31 + 7);
  const plans: HalfPlan[] = [];
  const scale = L / 142;
  let hits = 0;
  let list = 0;
  let listGoal = 0;
  let sinking = -1;
  let total = 1;
  let sunk = 0;
  let now = 0;
  let nextFoam = 0;
  const cutPoint = new Vector3();

  // Wellen: kleine Boote folgen jeder Welle, grosse mitteln über Länge und Breite
  const follow = { heave: mixSize(L, 1, 0.75), pitch: mixSize(L, 1, 0.55), roll: mixSize(L, 0.9, 0.14) };
  const swayRate = 2.4 / Math.sqrt(1 + L / 12);
  const sway = 0.022 / (1 + L / 70);

  function place(x: number, z: number, heading: number, time: number): void {
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    let sum = 0;
    let along = 0;
    let across = 0;
    const half = L * 0.42;
    const side = def.beam * 0.4;
    for (let i = -2; i <= 2; i++) {
      for (let k = -1; k <= 1; k++) {
        const lx = (i / 2) * half;
        const lz = k * side;
        const y = waveHeight(x + c * lx + s * lz, z - s * lx + c * lz, time);
        sum += y;
        along += y * lx;
        across += y * lz;
      }
    }
    // Ausgleichsgerade durch die Messpunkte
    const pitch = along / (3 * half * half * 2.5);
    const roll = across / (10 * side * side);
    const calm = sinking >= 0 ? 1 - 0.6 * smooth(0, 0.5, sunk) : 1;
    const speed = 1 - smooth(0, 0.25, sunk);
    const trim = (model.trim?.angle ?? 0) * speed;
    group.position.set(x, (sum / 15) * follow.heave * calm, z);
    group.rotation.set(0, heading, 0);
    const p = Math.atan(pitch) * follow.pitch * calm + trim + Math.sin(time * swayRate * 1.3 + 1) * sway * 0.35;
    const r = -Math.atan(roll) * follow.roll * calm + Math.sin(time * swayRate) * sway + list;
    body.rotation.set(r, 0, p, 'YZX');
    body.position.set(0, (model.trim?.lift ?? 0) * speed - Math.sin(trim) * (model.trim?.pivot ?? 0), 0);
  }

  function burn(fx: Fx, kind: EmitterKind, size: number, base: number, local: Vector3, half: 0 | 1, floats = false): void {
    const emitter = fx.emitter(kind, size);
    emitter.strength = 0;
    fires.push({ emitter, kind, local: local.clone(), half, base, born: now, floats });
  }

  function hit(local: Vector3, power: number, fx: Fx): void {
    if (sunk >= 1) return;
    const p = nearest(geometry, solid, local, tmp).clone();
    const strength = clamp(power, 0, 1);
    const slot = hits % MAX_HITS;
    hits++;
    const radius = clamp(def.beam * 0.16 + L * 0.022, 0.45, 5) * (0.75 + 0.6 * strength);
    uniforms.uHits.value[slot]!.set(p.x, p.y, p.z, radius);
    uniforms.uHeat.value.setComponent(slot, 1);
    heatBorn[slot] = now;
    const half: 0 | 1 = sinking >= 0 && p.x > cutPoint.x ? 1 : 0;
    const flame = clamp(radius * (L < 20 ? 0.55 : 0.8), 0.3, 4.2);
    // Feuer sitzt knapp vor der Wand, Rauch etwas höher
    const out = p.clone();
    out.z += Math.sign(p.z || local.z) * radius * 0.12;
    out.y += radius * 0.15;
    burn(fx, 'fire', flame, 0.7 + 0.5 * strength, out, half);
    out.y += radius * 0.4;
    burn(fx, 'smoke', flame * 1.5, 0.6 + 0.5 * strength, out, half);
    const steep = L < 20 ? 0.13 : L < 60 ? 0.075 : 0.045;
    listGoal = clamp(listGoal + clamp(p.z / (def.beam * 0.5), -1, 1) * steep * (0.4 + strength), -steep * 1.4, steep * 1.4);
  }
  const heatBorn = [-99, -99, -99, -99];

  /** Bruchstelle etwas verschieben, damit keine Querwand in schwebende Fetzen zerfällt */
  function freeCut(x: number): number {
    let best = x;
    let score = -Infinity;
    for (let i = -8; i <= 8; i++) {
      const c = clamp(x + (i * look.tear) / 2, -L * 0.25, L * 0.25);
      let room = 3 * look.tear;
      for (const r of build.rooms) room = Math.min(room, Math.abs(r.min[0] - c), Math.abs(r.max[0] - c));
      const value = room - Math.abs(c - x) * 0.35;
      if (value > score) {
        score = value;
        best = c;
      }
    }
    return best;
  }

  function sink(local: Vector3, fx: Fx): void {
    if (sinking >= 0) return;
    sinking = 0;
    total = sinkTime(L);
    const cut = freeCut(clamp(local.x, -L * 0.25, L * 0.25));
    cutPoint.set(cut, clamp(local.y, 0.3, hull.deck(hull.station(cut, 0)) + 0.5), 0);
    let tall = hull.sheer(hull.station(cut, 0));
    for (const r of build.rooms) if (r.min[0] < cut && r.max[0] > cut) tall = Math.max(tall, r.max[1]);
    const bias = listGoal !== 0 ? Math.sign(listGoal) : local.z >= 0 ? 1 : -1;
    for (const [i, h] of mats.halves.entries()) {
      const dir = i === 0 ? -1 : 1;
      plans.push(planHalf(dir, cut, L, boxes, tall, total, bias));
      h.cut.value.set(cut, dir, 0, 1);
      const g = wreckGeometry(model, cut, dir);
      owned.push(g);
      const inner = new Mesh(g, h.material);
      inner.customDepthMaterial = h.depth;
      inner.castShadow = inner.receiveShadow = true;
      halves[i]!.add(inner);
      halves[i]!.rotation.order = 'YZX';
    }
    halves[1]!.visible = true;
    if (spinner && model.spin!.x > cut) halves[1]!.add(spinner);
    if (spinner && model.spin!.x > cut) spinner.material = mats.halves[1].material;
    for (const t of turrets) {
      if (t.def.x <= cut) continue;
      halves[1]!.add(t.base);
      for (const mesh of t.meshes) {
        mesh.material = mats.halves[1].material;
        mesh.customDepthMaterial = mats.halves[1].depth;
      }
    }
    for (const f of fires) {
      f.half = f.local.x > cut ? 1 : 0;
      // Rauch vom Einschlag steht sonst genau vor dem Bruch: auf die abgewandte Seite damit
      if (f.kind === 'smoke' && Math.abs(f.local.x - cut) < L * 0.12) {
        f.local.z = -bias * def.beam * 0.3;
        f.base *= 0.4;
      }
    }

    // Den Feuerball des Einschlags macht das Spiel; hier kommt, was aus dem Rumpf fliegt
    group.updateMatrixWorld(true);
    const world = body.localToWorld(tmp2.copy(cutPoint));
    fx.debris(world, Math.round(10 + 24 * scale), 0.25 + 1.6 * scale, 6 + 26 * scale);
    fx.sparks(world, Math.round(20 + 50 * scale), 9 + 22 * scale);
    // Feuer an beiden Bruchkanten, Dampf dazwischen
    const deckY = hull.deck(hull.station(cut, 0));
    const w = def.beam * 0.28;
    const size = clamp(0.16 + L * 0.038, 0.4, 4.5);
    for (const half of [0, 1] as const) {
      const dir = half ? 1 : -1;
      const x = cut + dir * (look.tear * 1.2 + L * 0.008);
      // Rauch und Glut auf der abgewandten Seite: von der Einschlagseite bleibt der Bruch sichtbar
      burn(fx, 'fire', size, 1.1, new Vector3(x, deckY * 0.7, -bias * w * (half ? 1 : 0.5)), half);
      burn(fx, 'smoke', size * 1.35, 0.85, new Vector3(x + dir * size * 0.3, deckY + size * 0.6, -bias * w), half, true);
      burn(fx, 'steam', size * 1.1, 0.9, new Vector3(x, 0.2, bias * w * dir), half, true);
    }
    // Folgeexplosionen
    const more = L < 20 ? 1 : Math.round(2 + 4 * scale);
    for (let i = 0; i < more; i++) {
      const half: 0 | 1 = rnd() < 0.5 ? 0 : 1;
      const dir = half ? 1 : -1;
      const x = cut + dir * (0.04 + rnd() * 0.26) * L;
      const at = total * (0.1 + ((L < 20 ? 0.16 : 0.55) * (i + rnd() * 0.7)) / more);
      const y = hull.deck(hull.station(clamp(x, -L * 0.45, L * 0.45), 0)) + rnd() * L * 0.02;
      blasts.push({ at, local: new Vector3(x, y, (rnd() - 0.5) * def.beam * 0.5), half, size: (0.9 + 9.5 * scale) * (0.55 + rnd() * 0.6) });
    }
    blasts.sort((a, b) => a.at - b.at);
  }

  /** Schiffsraum → Welt, je nach Hälfte */
  const toWorld = (local: Vector3, half: 0 | 1, out: Vector3): Vector3 =>
    (sinking >= 0 ? halves[half]! : halves[0]!).localToWorld(out.copy(local));

  function update(time: number, dt: number, fx: Fx): void {
    const step = clamp(dt, 0, 0.25);
    now += step;
    uniforms.uTime.value = time % 1000;
    colors?.wave(time);
    list += (listGoal - list) * (1 - Math.exp(-step / (1.2 + L * 0.02)));
    for (let i = 0; i < MAX_HITS; i++) {
      const age = now - heatBorn[i]!;
      uniforms.uHeat.value.setComponent(i, age > 90 ? 0 : 0.32 + 0.68 * Math.exp(-age / 4));
    }
    if (spinner && model.spin && sinking < 0) spinner.rotation.y = time * model.spin.speed;
    if (sunk >= 1) return;

    if (sinking >= 0) {
      sinking += step;
      // Strom fällt flackernd aus
      uniforms.uPower.value = sinking > 0.9 ? 0 : Math.sin(sinking * 47) * Math.sin(sinking * 31) > -0.1 ? 0.9 - sinking * 0.6 : 0.1;
      lamps.visible = sinking < 0.35;
      sunk = Math.min(1, sinking / total);
      for (let i = 0; i < 2; i++) {
        const p = plans[i]!;
        poseHalf(p, sinking, pose);
        const h = halves[i]!;
        h.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX');
        // Drehung um den Schwerpunkt der Hälfte
        euler.copy(h.rotation);
        tmp.set(p.pivot, 0, 0).applyEuler(euler);
        h.position.set(p.pivot - tmp.x + pose.x, pose.y - tmp.y, pose.z - tmp.z);
        mats.halves[i]!.cut.value.w = 0.25 + 0.75 * Math.exp(-sinking / (total * 0.45));
      }
    }
    group.updateMatrixWorld(true);

    while (blasts.length && blasts[0]!.at <= sinking) {
      const e = blasts.shift()!;
      toWorld(e.local, e.half, tmp);
      if (tmp.y < 0.5) continue;
      fx.explosion(tmp, e.size);
      fx.debris(tmp, Math.round(5 + 12 * scale), 0.2 + scale, 4 + 16 * scale);
      fx.sparks(tmp, 24, 8 + 14 * scale);
    }
    // Schaum und Blasen, wo das Wasser einströmt
    if (sinking > total * 0.06 && sinking >= nextFoam) {
      nextFoam = sinking + 0.16 + rnd() * 0.26;
      const half: 0 | 1 = rnd() < 0.5 ? 0 : 1;
      const dir = half ? 1 : -1;
      const x = cutPoint.x + dir * rnd() * rnd() * L * 0.34;
      toWorld(tmp2.set(x, 0, (rnd() * 2 - 1) * def.beam * 0.55), half, tmp);
      tmp.y = waveHeight(tmp.x, tmp.z, time);
      fx.splash(tmp, (0.6 + 5 * scale) * (0.6 + rnd() * 0.8));
    }

    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]!;
      toWorld(f.local, f.half, tmp);
      const water = waveHeight(tmp.x, tmp.z, time);
      let k = Math.min(1, (now - f.born) / 0.35);
      if (sinking >= 0) {
        if (f.floats) {
          // sitzt auf dem Wasser, bis die Hälfte weg ist
          const fade = 1 - smooth(0.4, 0.85, sunk);
          k *= tmp.y < water ? fade : 1;
          tmp.y = Math.max(tmp.y, water + 0.1);
          if (f.kind === 'steam') k *= smooth(0.02, 0.15, sunk) * fade;
        } else k *= clamp((tmp.y - water) / (0.3 + L * 0.006), 0, 1);
      }
      f.emitter.position.copy(tmp);
      f.emitter.strength = f.base * k;
      if (sinking >= 0 && sunk > 0.1 && k <= 0) {
        f.emitter.stop();
        fires.splice(i, 1);
      }
    }
    if (sunk >= 1) {
      for (const f of fires) f.emitter.stop();
      fires.length = 0;
      group.visible = false;
    }
  }

  return {
    group, boxes, height, place, hit, sink, update,
    aimGun(i, aim, lift) {
      const t = turrets[i];
      if (!t) return;
      t.base.rotation.y = aim - t.def.rest;
      t.tilt.rotation.z = (lift - t.def.tilt) * t.up;
    },
    muzzle(i, out) {
      const t = turrets[i];
      return t ? t.tilt.localToWorld(out.copy(t.end)) : out;
    },
    get sunk() {
      return sunk;
    },
    dispose() {
      for (const f of fires) f.emitter.stop();
      fires.length = 0;
      for (const g of owned) g.dispose();
      colors?.dispose();
      lamps.geometry.dispose();
      (lamps.material as { dispose(): void }).dispose();
      mats.dispose();
      group.removeFromParent();
    }
  };
};

/** Wert zwischen Schlauchboot (7 m) und Fregatte (142 m) */
function mixSize(length: number, small: number, large: number): number {
  const t = clamp(Math.log(length / 7) / Math.log(142 / 7), 0, 1);
  return small + (large - small) * t;
}
