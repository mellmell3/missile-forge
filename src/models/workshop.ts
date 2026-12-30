/**
 * Werkstatt: dunkler Hangar, in der Mitte die Rakete auf einem Drehständer.
 * Die Kamera bleibt fast fest; gedreht und gekippt wird die Rakete, damit das Licht über das Metall wandert.
 */
import { Color, Matrix4, type Object3D, Raycaster, Vector2, Vector3 } from 'three';
import type { Air, CreateWorkshop, Joint, Point, Stray, Workshop } from '../contracts.ts';
import { balanceOf, type Design, type Fin, itemAt, layout, sameSpot, type Section, type Spot, stagesOf } from '../core/design.ts';
import { angleOf, type FinId, finPart, isFin, partById, ringOf, sectionPart, trimKey } from '../core/parts.ts';
import { isArm, rackLength, stackOf } from '../core/racks.ts';
import { dragForce, type Model, modelOf, newSwing, stepSwing, tornOff } from '../core/tunnel.ts';
import { createCaps, createModule, neighbor, RACK_AXIS, skirtOf } from './missiles.ts';
import { type Room, TestStand } from './stand.ts';
import { createTunnel, newOutline, type Tunnel } from './tunnel.ts';
import { APART, apiece, besides, isOpen, long, longOf, outline, pairUp, type Place, type View } from './workshop-places.ts';
import { buildHall, PI, SADDLE } from './workshop-room.ts';
import { clamp, DEG, renderThumbnails } from './workshop-thumbs.ts';
export { makeEnvironment, corrugated, duskTexture, type FloorLook, Floor, upright, h } from './workshop-room.ts';

/** halber Blickwinkel über die Breite des freien Bereichs */
const TAN_WIDE = 0.31;
/** mindestens so viel Blickwinkel in der Höhe, sonst stünde die Kamera im Breitbild zu weit weg */
const TAN_HIGH = 0.235;
/** Kamera schaut leicht nach unten */
const LOOK_DOWN = 0.115;
const MARGIN = 1.045;
/** so weit bleiben lose Teile von der Raketenachse und vom Bildrand weg */
const ROOM = 0.7;
const MAX_PITCH = (50 * PI) / 180;
const REST_HEIGHT = 1.62;
export const createWorkshop: CreateWorkshop = (renderer): Workshop => {
  const { scene, camera, env, owned, own, warm, dust, floor, table, lift, head, cradle, glows, knots } = buildHall(renderer);
  let nodes: readonly Joint[] = [];
  let pulse = 0;
  let taken = -1;
  /** beim Umstecken dreht sich die Rakete um ihre Achse, damit Seitenstapel nicht vor dem Rumpf liegen; now folgt goal */
  const turn = { now: 0, goal: 0 };
  /** so viel höher liegt sie auf dem Sattel, weil unten ein Seitenstapel hängt */
  const rise = { now: 0, goal: 0 };
  const [free1, taken1, spare] = [new Color(0.75, 1.25, 1.9), new Color(2.1, 1.35, 0.45), new Matrix4()];

  // Zustand
  let views: View[] = [];
  let shown: Design = [];
  let mark: Spot | null = null;
  /** Rakete ohne das gehaltene Teil; steht still, solange umgesteckt wird */
  let still: Design | null = null;
  /** hervorgehobene Stufe */
  let focus: number | null = null;
  /** Vergrösserung: 1 = ganze Rakete; zoomAt = Stelle, die dabei in der Mitte bleibt */
  let zoom = 1;
  let zoomAt = 0;
  let look = 0;
  /** Lage der vordersten Rumpfnaht, solange still gilt */
  let anchor = 0;
  /** Lage der Spitze im Raum der Rakete */
  let origin = 0;
  let length = 4;
  const loose = new Vector3();
  /** Teil am Zeiger: so weit gekippt, im Bogenmass */
  let tilted = 0;
  let strays: readonly Stray[] = [];
  const balance = { weight: 0, air: 0 };
  const smooth = { weight: 0, air: 0 };
  let hull: Float32Array = new Float32Array(0);
  let yaw = 2.15;
  let pitch = 0.1;
  let side = yaw;
  let yawSpeed = 0;
  let pitchSpeed = 0;
  let movedX = 0;
  let movedY = 0;
  let held = false;
  let tanH = TAN_WIDE;
  let tanV = TAN_WIDE;
  let distance = 9;
  let goal = 9;
  let screen = { width: 1, height: 1 };

  // Windkanal
  let tunnel: Tunnel | null = null;
  /** eingestellter Wind; null = aus */
  let wind: number | null = null;
  let model: Model | null = null;
  let swing = newSwing();
  let news: 'bang' | 'snap' | null = null;
  /** Nase links: Der Wind kommt von links */
  const facing = () => PI / 2 + Math.round((yaw - PI / 2) / (2 * PI)) * 2 * PI;
  /** 0 = Werkbank, 1 = Kanal steht */
  const inside = { now: 0, goal: 0 };
  /** verschoben, damit der Schwerpunkt über dem Gelenk liegt */
  const slip = { now: 0, goal: 0 };
  /** abgerissen: diese Teile fliegen davon und kommen nach einer Weile zurück */
  let gone: { of(spot: Spot): boolean; for: number } | null = null;
  // Prüfstand
  const stand = new TestStand(scene);
  owned.push(stand);
  const room: Room = { height: 1.6, turn: 0, world: (out) => cradle.localToWorld(out) };
  const target = new Vector3();
  const aimAt = new Vector3();
  const buffer = new Vector2();
  const ray = new Raycaster();
  const v = new Vector3();
  const w = new Vector3();
  const w1 = new Vector3();

  /** kleinster Abstand, bei dem die Rakete in jeder Lage im freien Bereich bleibt */
  function fit(): number {
    const cd = Math.cos(LOOK_DOWN);
    const sd = Math.sin(LOOK_DOWN);
    let d = 0;
    for (let k = -2; k <= 2; k++) {
      const cp = Math.cos((k / 2) * MAX_PITCH);
      const sp = Math.sin((k / 2) * MAX_PITCH);
      for (let i = 0; i < hull.length; i += 3) {
        const x0 = hull[i]!;
        const along = hull[i + 2]! + slip.goal;
        const y0 = hull[i + 1]! * cp - along * sp;
        const z0 = hull[i + 1]! * sp + along * cp;
        for (let j = 0; j < 36; j++) {
          const a = (j / 36) * 2 * PI;
          const x = x0 * Math.cos(a) + z0 * Math.sin(a);
          const z1 = -x0 * Math.sin(a) + z0 * Math.cos(a);
          const y = y0 * cd - z1 * sd;
          const z = y0 * sd + z1 * cd;
          d = Math.max(d, z + Math.abs(x) / tanH, z + Math.abs(y) / tanV);
        }
      }
    }
    // einzelne Teile nicht riesig zeigen, sonst fehlt der Platz zum Ziehen
    // im Kanal braucht es vorn und hinten Platz für den Wind
    // lose Teile bleiben von der Seite im Bild
    if (!stand.on && wind === null && !apart) for (const { what, at } of strays) d = Math.max(d, (Math.abs(at[2]) + longOf(what) / 2) / tanH, (Math.abs(at[1]) + ROOM) / tanV);
    return Math.max(d, 1.6 * Math.hypot(1, 1 / tanH)) * (stand.on ? 1.34 : wind === null ? MARGIN : 1.24);
  }

  /** Winkel, bei dem jeder Seitenstapel möglichst weit neben dem Rumpf zu sehen ist */
  function spread(angles: readonly number[]): number {
    let best = { score: -1, roll: 0 };
    for (let k = 0; angles.length && k <= 12; k++) for (const s of [-1, 1]) {
      const roll = (s * k * PI) / 24;
      const score = Math.min(...angles.map((a) => Math.abs(Math.sin(a + roll)))) - k * 0.004;
      if (score > best.score) best = { score, roll };
    }
    return best.roll;
  }
  /** Platz für einen Stapel, der unten über dem Sattel hängt */
  function settle(): void {
    rise.goal = Math.max(0, ...layout(shown).fins.map(({ item, z }) => {
      const half = Math.max(0.17, rackLength(stackOf(item)) / 2);
      if (!isArm(item) || Math.abs(origin + slip.goal + z) > half + 0.3) return 0;
      const n = ringOf(item);
      const low = Math.max(...Array.from({ length: n }, (_, i) => -Math.sin(angleOf(item) + (i / n) * 2 * PI + turn.goal)));
      return clamp((low - 0.6) / 0.3, 0, 1) * (stackOf(item).length ? RACK_AXIS : 0.09);
    }));
  }
  function pose(): void {
    const saddle = SADDLE + rise.now;
    cradle.position.set(0, saddle, slip.now);
    cradle.rotation.z = turn.now;
    const reach = Math.max(-origin - slip.now, origin + length + slip.now);
    // im Kanal bleibt das Gelenk auf einer Höhe
    const tilt = Math.abs(pitch) + (MAX_PITCH - Math.abs(pitch)) * inside.now;
    const height = Math.max(REST_HEIGHT, reach * Math.sin(tilt) + 0.78 * Math.cos(tilt) + 0.34) + rise.now * 0.7;
    const joint = height - saddle * Math.cos(pitch);
    table.rotation.y = yaw;
    lift.position.y = joint;
    head.position.y = joint;
    head.rotation.x = pitch;
    // das Gestell zittert unter dem Schub
    if (stand.shake) head.position.y += stand.shake * 0.004 * Math.sin(pulse * 71) * Math.sin(pulse * 113 + 1);
    // Mitte der Rakete in der Welt
    const back = saddle * Math.sin(pitch);
    target.set(Math.sin(yaw) * back, height, Math.cos(yaw) * back);
    // vergrössert: der Blick rückt zur angeschauten Stelle
    const flat0 = Math.cos(pitch) * look;
    aimAt.set(target.x + Math.sin(yaw) * flat0, height - Math.sin(pitch) * look, target.z + Math.cos(yaw) * flat0);
    const end = (out: Vector3, at: number) => {
      const z = at + slip.now;
      const flat = Math.cos(pitch) * z;
      out.set(target.x + Math.sin(yaw) * flat, height - Math.sin(pitch) * z, target.z + Math.cos(yaw) * flat);
    };
    end(floor.tip, origin);
    end(floor.tail, origin + length);
    camera.position.set(aimAt.x, aimAt.y + Math.sin(LOOK_DOWN) * distance, aimAt.z + Math.cos(LOOK_DOWN) * distance);
    camera.rotation.set(-LOOK_DOWN, 0, 0);
    camera.updateMatrixWorld();
    table.updateMatrixWorld();
    // der warme Schein bleibt am Horizont, also auf Augenhöhe
    warm.position.y = camera.position.y + 0.1;
  }

  /** Teile auf die gewünschten Plätze verteilen; gleiche Teile behalten Modell und Reihenfolge */
  function arrange(places: Place[], first: boolean): void {
    const kept = new Map<Place, View>();
    const used = new Set<View>();
    const keep = (place: Place, test: (x: View) => boolean) => {
      const view = !kept.has(place) && views.find((x) => x.item.id === place.item.id && x.copy === (place.copy ?? -1) && !used.has(x) && test(x));
      if (!view) return;
      kept.set(place, view);
      used.add(view);
    };
    // lose Teile bleiben, wo sie sind; was eben noch in der Hand war, ist beim Loslassen das gleiche Stück
    for (const p of places) if (p.lie) keep(p, (x) => x.lie === p.lie && x.n === p.n);
    for (const p of places) if (!p.spot) keep(p, (x) => !x.spot && x.n === p.n && (!x.lie || !strays.includes(x.lie)));
    for (const id of new Set(places.map((p) => p.item.id))) {
      // erst jede Kopie eines Seitenstapels für sich, dann alles, was übrig ist
      const lanes = [...new Set(places.filter((p) => p.item.id === id).map((p) => p.copy ?? -1))];
      for (const lane of [...lanes, null]) {
        const spots = places.filter((p) => p.item.id === id && !kept.has(p) && (lane === null || (p.copy ?? -1) === lane)).map((place) => ({ place, z: place.spot ? place.z : (place.lie?.at[2] ?? loose.z) + place.z })).sort((a, b) => a.z - b.z);
        const have = views.filter((x) => x.item.id === id && !used.has(x) && (lane === null || x.copy === lane)).map((view) => ({ view, z: view.spot ? view.goal.z : view.at.z })).sort((a, b) => a.z - b.z);
        for (const [i, k] of pairUp(have.map((x) => x.z), spots.map((x) => x.z))) {
          kept.set(spots[k]!.place, have[i]!.view);
          used.add(have[i]!.view);
        }
      }
    }
    for (const view of views) if (!used.has(view)) {
      view.caps?.dispose();
      view.module.dispose();
    }
    views = places.map((place) => {
      let view = kept.get(place);
      const { item, angle } = place;
      const [x, y, roll] = angle === undefined ? [0, 0, 0] : [Math.cos(angle) * RACK_AXIS, Math.sin(angle) * RACK_AXIS, angle - PI / 2];
      const { kind: role } = partById(item.id)!;
      const behind = (role === 'split' && skirtOf(place.behind)) || (place.behind && { engine: 'mount', nose: 'bus' }[role as string] === partById(place.behind)!.kind) ? place.behind : undefined;
      const look = `${trimKey(item)}${behind ?? ''}/${item.decal ?? 0}.${item.serial ?? 0}`;
      if (view && !!view.item.flip !== !!item.flip && !isFin(item.id)) {
        // umgekehrt: Es dreht sich um seine Mitte weiter, statt zu springen
        const half = long(item) / 2;
        const mid = v.set(0, -Math.sin(view.lean) * half, Math.cos(view.lean) * half).add(view.at);
        view.lean += view.lean > 0 ? -PI : PI;
        view.at.set(mid.x, mid.y + Math.sin(view.lean) * half, mid.z - Math.cos(view.lean) * half);
      }
      if (view && view.look !== look) {
        // angepasst: neues Modell am gleichen Ort
        view.caps?.dispose();
        view.caps = undefined;
        view.module.dispose();
        view.module = createModule(item.id, item, behind);
        view.look = look;
        cradle.add(view.module.group);
      }
      if (!view) {
        const module = createModule(item.id, item, behind);
        view = { item, look, module, spot: place.spot, lie: null, n: 0, lean: 0, at: new Vector3(x, y, place.z), goal: new Vector3(), speed: new Vector3(), spread: 0, roll, copy: -1, open: false };
        if (!first && place.spot) {
          const kind = isFin(item.id) ? 'fin' : sectionPart(item.id).kind;
          if (angle !== undefined) view.at.set(x * 2, y * 2, place.z);
          else if (kind === 'fin') view.spread = 0.6;
          else if (kind === 'nose') view.at.z -= 0.5;
          else if (kind === 'engine') view.at.z += 0.5;
          else view.at.y += 0.55;
        } else if (!place.spot) {
          view.at.set(x, y, place.z);
          view.lean = place.lie ? place.lie.tilt * DEG : tilted;
          afloat(place.lie ?? null, view.at);
        }
        cradle.add(module.group);
      }
      view.item = item;
      view.spot = place.spot;
      view.lie = place.lie ?? null;
      view.n = place.n ?? 0;
      // bei losen Teilen nur die Lage innerhalb der Gruppe
      view.goal.set(x, y, place.z);
      view.roll = roll;
      view.copy = place.copy ?? -1;
      view.open = !!place.open;
      return view;
    });
  }

  /** Schwerpunkt und Druckpunkt: der ganzen Rakete oder in dem Moment, in dem die hervorgehobene Stufe fliegt */
  function weigh(): void {
    const stages = stagesOf(shown);
    const part = focus === null ? shown : shown.slice(0, stages[focus]!.to + 1);
    Object.assign(balance, balanceOf(part));
  }

  /** Umriss für den Wind: Rumpf, Seitenstapel und wo es wirbelt */
  function trace(): void {
    if (!tunnel || !shown.length) return;
    const o = newOutline(origin + slip.goal, origin + slip.goal + length);
    const n = o.core.length;
    for (const view of views) {
      if (!view.spot || (gone && gone.of(view.spot))) continue;
      const { item } = view;
      const points = outline(item, view.module.group);
      const fin = isFin(item.id);
      const [z0, z1] = fin ? [-finPart(item.id as FinId).reach[0], finPart(item.id as FinId).reach[1]] : [0, long(item as Section)];
      const rings = new Float32Array(7);
      for (let i = 0; i < points.length; i += 3) {
        const j = clamp(Math.floor(((points[i + 2]! - z0) / (z1 - z0)) * 7), 0, 6);
        rings[j] = Math.max(rings[j]!, Math.hypot(points[i]!, points[i + 1]!));
      }
      const { drag, kind } = partById(item.id)!;
      const rough = fin ? drag * 6 : kind === 'nose' ? Math.max(0, drag - 0.3) * 1.5 : drag * 1.6;
      const span = Math.max(...rings);
      const base = view.goal.z + slip.goal - o.from;
      for (let k = Math.max(0, Math.ceil((base + z0) / o.step)); k < n && k * o.step <= base + z1 + 1e-6; k++) {
        const t = clamp(((k * o.step - base - z0) / (z1 - z0)) * 7 - 0.5, 0, 6);
        const j = Math.min(5, Math.floor(t));
        const r = rings[j]! + (rings[j + 1]! - rings[j]!) * (t - j);
        o.rough[k] = Math.min(1.6, o.rough[k]! + rough);
        o.reach[k] = Math.max(o.reach[k]!, fin ? span : r + 0.05);
        if (fin) continue;
        if (view.copy < 0) o.core[k] = Math.max(o.core[k]!, r);
        o.top[k] = Math.max(o.top[k]!, view.goal.y + r);
        o.low[k] = Math.max(o.low[k]!, r - view.goal.y);
      }
    }
    // flache Stirn: Die Luft reisst sofort ab
    if (partById(shown[0]!.id)!.kind !== 'nose') for (let k = 0; k < 6 && k < n; k++) {
      o.rough[k] = 1.5;
      o.reach[k] = Math.max(o.reach[k]!, o.core[k]! + 0.16);
    }
    tunnel.shape(o);
  }
  /** Schwerpunkt übers Gelenk rücken und neu wägen, solange der Kanal läuft */
  function hang(): void {
    model = wind === null ? null : modelOf(shown);
    slip.goal = wind === null || !shown.length ? 0 : -(origin + balanceOf(shown).weight);
    if (gone && !shown.some((_, section) => gone!.of({ section }) || shown[section]!.fins.some((_, fin) => gone!.of({ section, fin })))) gone = null;
  }
  function frameHull(): void {
    const all: number[] = [];
    for (const view of views) {
      if (!view.spot) continue;
      const points = outline(view.item, view.module.group);
      aside(view, v.copy(view.goal));
      const [c, s] = [Math.cos(view.roll), Math.sin(view.roll)];
      for (let i = 0; i < points.length; i += 3) all.push(points[i]! * c - points[i + 1]! * s + v.x, points[i]! * s + points[i + 1]! * c + v.y, points[i + 2]! + v.z);
    }
    hull = new Float32Array(all);
  }

  let apart = false;
  /** auseinandergezogen: Stapel längs, Seitenstapel dazu nach aussen */
  const aside = (view: View, out: Vector3): void => {
    if (!apart || !view.spot) return;
    out.z += (view.spot.section - (shown.length - 1) / 2) * APART;
    if (view.spot.sub === undefined) return;
    const { stack } = itemAt(shown, { section: view.spot.section, fin: view.spot.fin! }) as Fin;
    out.set(out.x * 1.75, out.y * 1.75, out.z + (view.spot.sub - (stack!.length - 1) / 2) * APART * 0.8);
  };
  /** Platten an die offenen Enden setzen oder wegnehmen */
  function cap(): void {
    for (const view of views) {
      if (isFin(view.item.id)) continue;
      if ((apart || view.open) && !view.caps && (view.spot || view.open) && !view.look.includes('bus-')) view.module.group.add((view.caps = createCaps(view.item.id, view.item)).mesh);
      // erst wenn die Teile wieder beisammen sind, sieht man die Platten nicht mehr
      if (!apart && !view.open && view.caps && Math.abs(view.at.z - view.goal.z) < 0.004) {
        view.caps.dispose();
        view.caps = undefined;
      }
    }
  }

  /** von der Lage im Stück zur Lage im Raum der Rakete; lie null = am Zeiger */
  function afloat(lie: Stray | null, out: Vector3): void {
    const a = lie ? lie.tilt * DEG : tilted;
    out.set(out.x, out.y * Math.cos(a) - out.z * Math.sin(a), out.y * Math.sin(a) + out.z * Math.cos(a));
    if (lie) out.add(w1.set(...lie.at));
    else out.add(loose);
  }
  /** Teile federn an ihren Platz */
  function slide(dt: number): void {
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    for (const view of views) {
      const free = view.spot === null;
      if (gone && view.spot && gone.of(view.spot)) {
        // weg mit dem Wind, taumelnd
        view.speed.z = Math.min(16, view.speed.z + 26 * dt);
        view.speed.y += ((view.at.y >= 0 ? 2.2 : -2.2) - view.speed.y) * Math.min(1, dt * 3);
        view.at.addScaledVector(view.speed, dt);
        view.module.group.position.copy(view.at);
        view.module.group.rotation.set(gone.for * (2.2 + (view.spot.section % 3) * 0.7), 0, view.roll);
        continue;
      }
      if (stand.on && view.spot && stand.place(view)) continue;
      if (view.lie) view.module.group.visible = !apart && wind === null && !stand.on;
      const lean = view.spot ? 0 : view.lie ? view.lie.tilt * DEG : tilted;
      view.lean += (lean - view.lean) * (1 - Math.exp(-dt / 0.06));
      if (Math.abs(lean - view.lean) < 1e-4) view.lean = lean;
      view.module.group.rotation.set(view.lean, 0, view.roll);
      w.copy(view.goal);
      aside(view, w);
      if (free) afloat(view.lie, w);
      const k = free ? 900 : 460;
      const c = 2 * Math.sqrt(k) * (free ? 1 : 0.72);
      for (let i = 0; i < steps && dt > 0; i++) {
        view.speed.addScaledVector(v.copy(w).sub(view.at), k * h).multiplyScalar(1 / (1 + c * h));
        view.at.addScaledVector(view.speed, h);
      }
      view.spread *= Math.exp(-dt / 0.07);
      view.module.group.position.copy(view.at);
      view.module.group.scale.set(1 + view.spread, 1 + view.spread, 1);
      // Klappflügel gehen beim Anstecken auf
      view.module.unfold(1 - Math.min(1, view.spread / 0.5));
      view.module.brake(Math.min(1, view.spread * 2.4));
    }
    knots.count = still ? nodes.length : 0;
    for (let i = 0; i < knots.count; i++) {
      const big = i === taken ? 1.35 : 1 + 0.12 * Math.sin(pulse * 5);
      knots.setMatrixAt(i, spare.makeScale(big, big, big).setPosition(...sideways(nodes[i]!.angle), origin + nodes[i]!.z));
      knots.setColorAt(i, i === taken ? taken1 : free1);
    }
    if (knots.count) {
      knots.instanceMatrix.needsUpdate = true;
      knots.instanceColor!.needsUpdate = true;
    }
    cap();
    const ease = dt > 0 ? 1 - Math.exp(-dt / 0.08) : 1;
    smooth.weight += (origin + balance.weight - smooth.weight) * ease;
    smooth.air += (origin + balance.air - smooth.air) * ease;
    // Ringe an beiden Enden des gewählten Teils, bei Spitze und Antrieb nur an der Naht
    const chosen = views.filter((x) => sameSpot(x.spot, mark));
    const stage = !chosen.length && focus !== null && !still && !apart ? stagesOf(shown)[focus] : undefined;
    glows.forEach((mesh, i) => {
      if (stage) {
        const { starts, length: all } = layout(shown);
        mesh.visible = i === 0 ? stage.from > 0 : i === 1 && stage.to < shown.length - 1;
        mesh.position.set(0, 0, origin + (i ? starts[stage.to + 1] ?? all : starts[stage.from]!));
        return;
      }
      const view = chosen[i >> 1];
      const end = i % 2;
      mesh.visible = !!view;
      if (!view) return;
      const { id } = view.item;
      if (isFin(id)) {
        const { reach } = finPart(id);
        mesh.position.set(0, view.at.y, view.at.z + (end ? reach[1] : -reach[0]));
        return;
      }
      const { kind } = sectionPart(id);
      mesh.visible = !((kind === 'nose' && !end) || (kind === 'engine' && end));
      mesh.position.set(view.at.x, view.at.y, view.at.z + (end ? long(view.item) : 0));
    });
  }

  /** Punkt auf der Achse oder daneben → CSS-Pixel, w = Tiefe */
  function project(z: number, x = 0, y = 0): Point & { w: number } {
    v.set(x, y, z).applyMatrix4(cradle.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    v.applyMatrix4(camera.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * screen.width, y: (0.5 - v.y * 0.5) * screen.height, w: depth };
  }
  const sideways = (angle?: number): [number, number] => (angle === undefined ? [0, 0] : [Math.cos(angle) * RACK_AXIS, Math.sin(angle) * RACK_AXIS]);
  const aim = (x: number, y: number) => ray.setFromCamera(new Vector2((x / screen.width) * 2 - 1, 1 - (y / screen.height) * 2), camera);

  const workshop: Workshop = {
    scene,
    camera,
    show(design, chosen = null, free = null, others = []) {
      const first = views.length === 0 && shown.length === 0;
      const plan = layout(design);
      if (stand.on && design !== shown) stand.stop(views);
      shown = design;
      mark = chosen;
      length = plan.length;
      origin = still ? anchor - plan.hull[0] : -length / 2;
      const places: Place[] = design.map((s, section) => ({ item: s, spot: { section }, z: origin + plan.starts[section]!, behind: neighbor(design, section), open: isOpen(design, section) }));
      for (const f of plan.fins) {
        places.push({ item: f.item, spot: f.spot, z: origin + f.z });
        if (isArm(f.item)) places.push(...besides(f.item, f.spot, origin + f.z));
      }
      strays = others;
      if (free) places.push(...apiece(free).map((p, n) => ({ ...p, n })));
      for (const lie of strays) places.push(...apiece(lie.what).map((p, n) => ({ ...p, n, lie })));
      arrange(places, first);
      settle();
      if (focus !== null && focus >= stagesOf(design).length) focus = null;
      weigh();
      hang();
      if (!still) {
        frameHull();
        trace();
        goal = hull.length ? fit() : goal;
      }
      if (first) {
        distance = goal;
        slide(0);
      }
      pose();
    },
    pull(x, y, tilt = 0) {
      tilted = tilt * DEG;
      // Ebene durch die Rakete, quer zum Blick
      aim(x, y);
      const { origin: from, direction: to } = ray.ray;
      camera.getWorldDirection(v);
      const t = w.copy(target).sub(from).dot(v) / to.dot(v);
      cradle.worldToLocal(loose.copy(from).addScaledVector(to, t));
    },
    spare(size) {
      const [half, top] = [size / 2, Math.max(0.8, (goal * tanV) / MARGIN - ROOM)];
      const wide = Math.max(half, (goal * tanH) / MARGIN - half);
      const z = clamp(loose.z, -wide, wide);
      // nicht im Rumpf und nicht im Gestell darunter
      const over = z + half > origin - 0.1 && z - half < origin + length + 0.1;
      const y = clamp(over && Math.abs(loose.y) < ROOM ? (loose.y < 0 ? -ROOM : ROOM) : loose.y, -Math.min(top, REST_HEIGHT - 0.3), top);
      const post = y < 0 && Math.abs(z) < half + 0.3;
      return [post ? Math.sign(cradle.worldToLocal(w.copy(camera.position)).x) * 0.5 : 0, y, z].map((q) => Math.round(q * 100) / 100) as [number, number, number];
    },
    hold(next, extra = 0, angles = []) {
      turn.goal = next ? spread(angles) : 0;
      if (next) {
        workshop.explode(false);
        workshop.burn(null);
        const { hull: seam, length: long } = layout(next);
        // die vorderste Naht bleibt, wo sie ist
        if (!still) anchor = origin + layout(shown).hull[0];
        still = next;
        side = wind === null ? PI / 2 + Math.round((yaw - PI / 2) / PI) * PI : facing();
        // Platz für die Rakete samt Teil, auch wenn sie dann nicht mehr in der Mitte steht
        const reach = Math.max(seam[0] - anchor, long + extra - seam[0] + anchor, extra) + 0.15;
        goal = Math.max(goal, (reach / tanH) * MARGIN);
      } else still = null;
      settle();
      yawSpeed = pitchSpeed = 0;
    },
    joints(at, on = -1) {
      nodes = at.slice(0, 96);
      taken = on;
    },
    point: ({ z, angle }) => project(origin + z, ...sideways(angle)),
    touch(x, y) {
      const from = still ? anchor - layout(still).hull[0] : origin;
      const long = Math.max(1, still ? layout(still).length : length);
      const a = project(from);
      const b = project(from + long);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const size = Math.max(1, Math.hypot(dx, dy));
      const s = ((x - a.x) * dx + (y - a.y) * dy) / (size * size);
      const z = (long * s * a.w) / (s * a.w + (1 - s) * b.w);
      const off = Math.abs((x - a.x) * dy - (y - a.y) * dx) / size;
      let spot: Spot | null = null;
      aim(x, y);
      const near = views.filter((q) => (q.spot || q.lie) && q.module.group.visible);
      const hit = ray.intersectObjects(near.map((q) => q.module.group), true).find((q) => q.object.name !== 'flame');
      let over: Object3D | null = hit?.object ?? null;
      while (over && !near.some((q) => q.module.group === over)) over = over.parent;
      const under = over && near.find((q) => q.module.group === over);
      if (under) spot = under.spot;
      if (under && under.lie) return { z, off, spot: null, stray: strays.indexOf(under.lie) };
      // knapp daneben zählt auch, die Rakete ist am Handy dünn
      if (!spot && !still && off < 20 && z >= 0 && z <= long) {
        const { starts } = layout(shown);
        spot = { section: starts.findLastIndex((q) => q <= z) };
      }
      return { z, off, spot, stray: -1 };
    },
    explode(on) {
      if (on) {
        workshop.blow(null);
        workshop.burn(null);
      }
      if (on === apart) return;
      apart = on;
      frameHull();
      if (hull.length) goal = fit();
    },
    get apart() { return apart; },
    parts: () => views.flatMap((view) => (view.spot && view.copy < 1 ? [{ spot: view.spot, at: project(view.at.z + (isFin(view.item.id) ? 0 : long(view.item) / 2), view.at.x, view.at.y) }] : [])),
    focus(stage) {
      if (stage === focus) return;
      focus = stage;
      weigh();
    },
    zoom(factor, x, y) {
      if (zoom >= 1 && factor < 1) zoomAt = 0;
      // die Stelle unter dem Zeiger kommt näher
      if (factor < 1) {
        const at = workshop.touch(x, y).z + origin;
        zoomAt += (clamp(at, origin, origin + length) - zoomAt) * 0.35;
      }
      zoom = clamp(zoom * factor, 0.3, 1.25);
    },
    get scale() {
      const a = project(-0.5);
      const b = project(0.5);
      // von vorn gesehen ist sie kurz, darum über die Tiefe
      return Math.max(Math.hypot(b.x - a.x, b.y - a.y), screen.height / (2 * a.w * Math.tan((camera.fov * PI) / 360)));
    },
    marks: () => ({ weight: project(smooth.weight), air: project(smooth.air) }),
    burn(run) {
      stand.stop(views);
      if (run && shown.length && !still) {
        workshop.explode(false);
        workshop.blow(null);
        zoom = 1;
        zoomAt = 0;
        stand.start(run);
      }
      if (hull.length) goal = fit();
    },
    get stand() { return stand.void ? null : stand; },
    blow(to) {
      if (to !== null) {
        workshop.burn(null);
        workshop.explode(false);
        if (!tunnel) {
          tunnel = own(createTunnel());
          scene.add(tunnel.root);
        }
        if (wind === null) {
          swing = newSwing();
          tunnel.clear();
          zoom = 1;
          zoomAt = 0;
        }
      }
      if (to === wind) return;
      const turned = (to === null) !== (wind === null);
      wind = to;
      if (!turned) return;
      if (to === null) gone = null;
      hang();
      if (hull.length) goal = fit();
      trace();
    },
    nudge() {
      if (wind !== null && !still) swing.rate += 2.6;
    },
    get air(): Air | null {
      if (wind === null || !model) return null;
      return {
        goal: wind, wind: swing.wind, angle: swing.angle, drag: dragForce(model, swing.wind, swing.angle), model, torn: !!gone,
        take: () => { const was = news; news = null; return was; }
      };
    },
    drag(dx, dy, x) {
      held = true;
      if (stand.on) return;
      if (wind !== null) {
        // wer am Heck zieht, hebt das Heck
        const tail = x !== undefined && x > project(-slip.now).x;
        pitch = clamp(pitch + (tail ? dy : -dy) * 0.0062, -MAX_PITCH, MAX_PITCH);
        return;
      }
      movedX += dx;
      movedY += dy;
      yaw += dx * 0.0085;
      pitch = clamp(pitch - dy * 0.0062, -MAX_PITCH, MAX_PITCH);
    },
    release() {
      held = false;
    },
    resize(width, height, free) {
      screen = { width, height };
      const w = Math.max(1, free.width);
      const f = Math.max(1, free.height);
      tanH = Math.max(TAN_WIDE, (TAN_HIGH * w) / f);
      tanV = (tanH * f) / w;
      const cx = free.x + w / 2;
      const cy = free.y + f / 2;
      camera.aspect = width / height;
      camera.fov = (2 * Math.atan((tanH * height) / w) * 180) / PI;
      camera.setViewOffset(width, height, width / 2 - cx, height / 2 - cy, width, height);
      const ratio = renderer.getPixelRatio();
      floor.resize(width * ratio, height * ratio);
      if (hull.length) goal = distance = fit();
      pose();
    },
    update(time, dt) {
      const step = clamp(dt, 0, 0.1);
      pulse = time;
      inside.goal = wind === null ? 0 : 1;
      if (step > 0 && stand.on) {
        // eingespannt, Nase links
        yaw += (facing() - yaw) * (1 - Math.exp(-step / 0.12));
        pitch += (0 - pitch) * (1 - Math.exp(-step / 0.1));
        yawSpeed = pitchSpeed = 0;
      } else if (step > 0 && wind !== null && model) {
        const face = facing();
        yaw += (face - yaw) * (1 - Math.exp(-step / 0.12));
        yawSpeed = pitchSpeed = 0;
        if (still) pitch += (0 - pitch) * (1 - Math.exp(-step / 0.09));
        swing.held = held || !!still || inside.now < 0.8;
        if (swing.held) swing.angle = pitch;
        const what = stepSwing(swing, model, gone ? 0 : wind, step);
        if (!swing.held) pitch = swing.angle;
        if (what) news = what;
        if (what === 'snap') {
          gone = { of: tornOff(shown, model.snap!), for: 0 };
          for (const view of views) view.speed.set(0, 0, 0);
          trace();
        } else if (gone && (gone.for += step) > 2.8) {
          // zurück an den Platz: Es war nur ein Versuch
          for (const view of views) if (view.spot && gone.of(view.spot)) view.at.sub(view.goal).clampLength(0, 4).add(view.goal);
          gone = null;
          swing.torn = false;
          swing.angle = pitch;
          swing.rate = 0;
          trace();
        }
      } else if (step > 0) {
        if (still) {
          yaw += (side - yaw) * (1 - Math.exp(-step / 0.09));
          pitch += (0 - pitch) * (1 - Math.exp(-step / 0.09));
        } else if (held) {
          // Tempo des Fingers glätten, für den Schwung beim Loslassen
          const k = 1 - Math.exp(-step / 0.05);
          yawSpeed += ((movedX * 0.0085) / step - yawSpeed) * k;
          pitchSpeed += ((-movedY * 0.0062) / step - pitchSpeed) * k;
        } else {
          const slow = Math.exp(-step / 0.4);
          yawSpeed = clamp(yawSpeed, -9, 9) * slow;
          pitchSpeed = clamp(pitchSpeed, -5, 5) * slow;
          yaw += yawSpeed * step;
          pitch = clamp(pitch + pitchSpeed * step, -MAX_PITCH, MAX_PITCH);
        }
      }
      if (step > 0) {
        movedX = movedY = 0;
        for (const x of [turn, rise, slip]) x.now += (x.goal - x.now) * (1 - Math.exp(-step / 0.09));
        inside.now += clamp(inside.goal - inside.now, -step / 0.45, step / 0.45);
        const near = still ? 1 : zoom;
        distance += (goal * near - distance) * (1 - Math.exp(-step / 0.11));
        look += ((near < 1 ? clamp(zoomAt, origin, origin + length) * Math.min(1, (1 - near) * 2.2) : 0) - look) * (1 - Math.exp(-step / 0.11));
      }
      const burning = stand.on;
      room.height = head.position.y + cradle.position.y;
      room.turn = turn.now;
      stand.update(step, time, views, room, camera);
      if (burning && !stand.on && hull.length) goal = fit();
      slide(step);
      pose();
      if (tunnel) {
        tunnel.root.visible = inside.now > 0.01;
        // geblasen wird erst, wenn alles steht
        if (inside.now < 1) tunnel.clear();
        if (tunnel.root.visible) tunnel.update(step, {
          speed: inside.now < 1 ? 0 : swing.wind, angle: pitch, x: target.x, y: target.y, mid: target.y, half: tanH * goal + (1 - inside.now) * 3,
          arc: Math.max(-origin - slip.now, origin + length + slip.now) + 0.1
        });
      }
      dust.material.uniforms.uTime!.value = time % 3600;
      renderer.getDrawingBufferSize(buffer);
      dust.material.uniforms.uSize!.value = buffer.y * 0.028;
    },
    thumbnails: (size) => renderThumbnails(renderer, env.texture, size),
    dispose() {
      for (const view of views) {
        view.caps?.dispose();
        view.module.dispose();
      }
      views = [];
      shown = [];
      for (const x of owned) x.dispose();
      owned.length = 0;
      scene.clear();
    }
  };
  pose();
  return workshop;
};
