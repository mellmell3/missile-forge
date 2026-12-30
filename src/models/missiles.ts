/**
 * Raketenteile und zusammengebaute Rakete. Alles erfunden, alles im Code erzeugt.
 * Achsen: -Z Spitze, Ursprung in der Mitte. Flügel und Ruder stehen im X (45°),
 * damit unten Platz für den Ständer und dazwischen für die Lufteinläufe bleibt.
 */
import { Group, Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import type { CreateMissile, CreateModule, CreatePart, Glow, Module, Shed } from '../contracts.ts';
import { busOf } from '../core/bus.ts';
import { rides } from '../core/cargo.ts';
import { crownAt, type Design, type Fin, kitEnd, layout, legsOf, sameSpot, type Spot, stagesOf } from '../core/design.ts';
import { angleOf, type FinId, finPart, isFin, partById, type PartId, ringOf, type SectionId, sectionOf, sectionPart, spanOf, type Trim } from '../core/parts.ts';
import { rackLength, racksOf, stackOf } from '../core/racks.ts';
import { SCALE } from '../core/rocket.ts';
import { createSpread, SHROUD, spanOpen, type Spread } from './cargo.ts';
import { createDecal } from './decals.ts';
import { seatsOf, skirt, skirtOf } from './missile-body.ts';
import { FLAMES, PIVOT, SWIVEL } from './missile-engine.ts';
import { brace, hose } from './missile-fins.ts';
import { type Along, DARK_IRON, lengthOf, lugs, type P, paint, R, RACK_AXIS } from './missile-kit.ts';
import { addFlame, Blades, flung, Folding, inkOn, Kit, MAX_SWIVEL, Pods } from './missile-moving.ts';
import { anglesOf, CARGO, LEG_STRUT, RINGS_OF, shape, SPACE } from './missile-parts.ts';
export { RADIUS, RACK_AXIS, type Tone, tone, Builder, type DecalName } from './missile-kit.ts';
export { clouds, dataTexture, acquireSkin } from './missile-skin.ts';
export { seatsOf, skirtOf } from './missile-body.ts';
export { type FinPlan } from './missile-fins.ts';
export { type Tools, partShapes, shapesKept, hasFlame } from './missile-parts.ts';

/** So weit stehen Seitenstapel oben und unten über den Rumpf hinaus: Flugzeug und Startschiene halten so viel Abstand */
export function jutOf(design: Design): { over: number; under: number } {
  const out = { over: 0, under: 0 };
  for (const f of design.flatMap((s) => s.fins)) {
    if (!stackOf(f).length) continue;
    const n = ringOf(f);
    for (let i = 0; i < n; i++) {
      const up = Math.sin(angleOf(f) + (i / n) * 2 * Math.PI) * RACK_AXIS;
      out.over = Math.max(out.over, up);
      out.under = Math.max(out.under, -up);
    }
  }
  return out;
}
/** Ein Teil zum Zusammenstecken: Rumpfteile mit der Vorderkante bei z = 0, Flossen um ihre Mitte */
export const createModule: CreateModule = (id, look = {}, behind): Module => {
  const kit = new Kit();
  const group = new Group();
  group.name = id;
  // gedreht und verkehrt herum: gleiche Form, nur anders eingebaut
  const { turn: rolled, flip, ...form } = look;
  const trim: Trim = isFin(id) ? look : form;
  const roll = isFin(id) ? 0 : ((rolled ?? 0) * Math.PI) / 180;
  const body = roll || flip ? new Group() : group;
  if (body !== group) {
    group.add(body);
    if (flip) body.position.z = sectionOf({ id: id as SectionId, ...form }).length;
    body.rotation.set(0, flip ? Math.PI : 0, flip ? -roll : roll);
  }
  let blades: Blades | null = null;
  let folding: Folding | null = null;
  let flap = false;
  const swivels: Group[] = [];
  const pods: Pods[] = [];
  let decal: ReturnType<typeof createDecal> | null = null;
  const flames: ReturnType<typeof addFlame>[] = [];
  if (isFin(id)) {
    const plan = RINGS_OF[id];
    const span = spanOf(trim.size);
    const y: Along = (m) => R + m * span;
    const angles = anglesOf(id, trim);
    if (plan.fixed) group.add(kit.mesh(id, (b) => plan.fixed!(b, y, (draw) => b.around(angles.length, angles[0]!, draw)), trim));
    if (plan.blade) {
      const geometry = kit.geometry(`${id}/blade`, (b) => plan.blade!(b, y), trim);
      if (plan.hinge) {
        folding = new Folding(geometry, kit.skin.material, plan.hinge, angles, plan.swing, plan.swing && kit.geometry(`${id}/strut`, (b) => LEG_STRUT(b)));
        if (folding.struts) group.add(folding.struts);
        if ((flap = !!plan.flap)) folding.open(0);
      }
      else if (plan.pod) {
        pods.push(new Pods(geometry, kit.skin.material, plan.pod[0], angles));
        if (trim.feed) pods.push(new Pods(kit.geometry('line-1/hose', hose), kit.skin.material, plan.pod[0], angles));
        if (trim.brace) pods.push(new Pods(kit.geometry('strut-1/rods', brace), kit.skin.material, plan.pod[0], angles));
      }
      else blades = new Blades(geometry, kit.skin.material, angles);
      group.add(...(pods.length ? pods : [(folding ?? blades)!]).map((x) => x.mesh));
      if (id in FLAMES) for (const a of angles) {
        const arm = new Group();
        arm.rotation.z = a - Math.PI / 2;
        group.add(arm);
        flames.push(addFlame(id, kit, arm, plan.pod![1], plan.pod![0]));
      }
    }
  } else {
    // hinter einem Halter sitzt der Antrieb mehrfach, vor einem Mehrfachträger die Spitze, dafür kleiner
    const { kind: role } = sectionPart(id);
    const seats = (role === 'engine' || role === 'nose' ? seatsOf(behind) : [{ x: 0, y: 0, scale: 1 }]).map((seat) => {
      if (seat.scale === 1) return body;
      const own = new Group();
      const deep = 0.5 + seat.scale / 2;
      own.position.set(seat.x, seat.y, role === 'nose' ? lengthOf(id) * (1 - deep) : 0);
      own.scale.set(seat.scale, seat.scale, deep);
      body.add(own);
      return own;
    });
    for (const seat of seats) seat.add(kit.mesh(id, shape(id, trim), trim));
    if (trim.decal) {
      decal = createDecal(trim.decal, trim.serial ?? 1, id === 'body-4' ? R + 0.009 : R, sectionOf({ id, ...trim }).length, inkOn(id, trim));
      body.add(decal.group);
    }
    if (id === 'engine-5') for (const seat of seats) {
      const swivel = new Group();
      swivel.position.z = PIVOT;
      swivel.add(kit.mesh(`${id}/swivel`, SWIVEL, trim));
      flames.push(addFlame(id, kit, swivel, lengthOf(id) - PIVOT - 0.03));
      seat.add(swivel);
      swivels.push(swivel);
    } else if (sectionPart(id).kind === 'engine') for (const seat of seats) flames.push(addFlame(id, kit, seat, lengthOf(id) - 0.03));
    const cover = sectionPart(id).kind === 'split' && skirtOf(behind);
    if (cover) group.add(kit.mesh(`${id}/${behind}`, skirt(id === 'split-2' || id === 'ring-2', ...cover, id === 'ring-1'), trim));
  }
  let alive = true;
  return {
    group,
    setThrust: (amount, time) => flames.forEach((f) => f.set(amount, time)),
    steer(x, y) {
      blades?.steer(x, y);
      // Strahl zeigt zur gewünschten Seite, das Heck wird weggedrückt
      const [c, s] = [Math.cos(roll), Math.sin(roll)];
      for (const swivel of swivels) swivel.rotation.set(-(y * c - x * s) * MAX_SWIVEL, (x * c + y * s) * MAX_SWIVEL, 0);
    },
    unfold: (amount) => { if (!flap) folding?.open(amount); },
    brake: (amount) => { if (flap) folding?.open(isFin(id) && RINGS_OF[id].swing ? amount : amount * 0.76); },
    fling: (t) => pods.forEach((p) => p.fling(t)),
    scatter(t) {
      const mesh = (blades ?? folding)?.mesh;
      if (!mesh) return;
      const m = new Matrix4();
      anglesOf(id as FinId, trim).forEach((a, i) => mesh.setMatrixAt(i, flung(m, a, i, R + 0.15, t)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
    },
    dispose() {
      if (!alive) return;
      alive = false;
      group.removeFromParent();
      flames.forEach((f) => f.dispose());
      decal?.dispose();
      pods.forEach((p) => p.mesh.dispose());
      blades?.mesh.dispose();
      folding?.mesh.dispose();
      kit.dispose();
    }
  };
};
/** Braucht vorn oder hinten keine Platte: Spitze, Antrieb und alles, was schon einen Deckel hat */
const closed = (id: SectionId, front: boolean): boolean => (front ? ['nose', 'frame', 'mount', 'bus', 'rescue'] : ['engine', 'tail', 'frame', 'mount', 'bus', 'rescue']).includes(sectionPart(id).kind);
/** Seitenträger mit seinem Stapel, rundherum gleich oft; motors = Antriebe im Stapel, die Treibstoff bekommen */
function createRack(arm: Fin, motors: readonly number[]): Module {
  const base = createModule(arm.id, arm);
  const stack = stackOf(arm);
  const long = rackLength(stack);
  const ends = [stack[0]!, stack.at(-1)!].filter((s, i) => !closed(s.id, s.flip ? !!i : !i));
  const plates: ReturnType<typeof createCaps>[] = [];
  const copies = anglesOf(arm.id, arm).map((angle, i) => {
    const group = new Group();
    group.matrixAutoUpdate = false;
    base.group.add(group);
    let z = -long / 2;
    const modules = stack.map((s) => {
      const m = createModule(s.id, s);
      m.group.position.set(0, RACK_AXIS, z);
      z += sectionOf(s).length;
      group.add(m.group);
      if (ends.includes(s)) {
        const plate = createCaps(s.id, s);
        plates.push(plate);
        m.group.add(plate.mesh);
      }
      return m;
    });
    return { group, modules, angle, i };
  });
  const fling = (t: number) => {
    base.fling(t);
    for (const { group, angle, i } of copies) {
      flung(group.matrix, angle, i, RACK_AXIS, t);
      group.matrixWorldNeedsUpdate = true;
    }
  };
  fling(0);
  return {
    ...base, fling,
    setThrust: (amount, time) => copies.forEach((c) => motors.forEach((k) => c.modules[k]!.setThrust(amount, time + c.i * 0.37))),
    // Schwenkdüsen drehen im eigenen, gedrehten Raum
    steer: (x, y) => copies.forEach(({ modules, angle }) => {
      const [c, s] = [Math.cos(angle - Math.PI / 2), Math.sin(angle - Math.PI / 2)];
      modules.forEach((m) => m.steer(x * c + y * s, y * c - x * s));
    }),
    dispose() {
      plates.forEach((p) => p.dispose());
      copies.forEach((c) => c.modules.forEach((m) => m.dispose()));
      base.dispose();
    }
  };
}
/** Teil, nach dem sich dieses richtet: das davor, bei einer Spitze der Mehrfachträger dahinter */
export const neighbor = (design: Design, i: number): SectionId | undefined => (i || !busOf(design) ? design[i - 1] : design[1])?.id;
export const createMissile: CreateMissile = (design) => {
  const group = new Group();
  group.name = 'missile';
  // rückt nach einer Trennung nach, damit der Rest wieder um den Ursprung liegt
  const stack = new Group();
  group.add(stack);
  const { length, starts, fins, hull } = layout(design);
  const front = -length / 2;
  interface Piece { id?: PartId; trim?: Trim; group: Object3D; module?: Module; /** Ruder vor dem Schwerpunkt schlagen umgekehrt aus */ way: number; z: number; section: number; kind: string; /** Seitenstapel: sein Platz */ rack?: Spot }
  let pieces: Piece[] = [];
  const place = (item: { readonly id: PartId } & Trim, z: number, section: number, behind?: SectionId) => {
    const module = createModule(item.id, item, behind);
    module.group.position.z = front + z;
    stack.add(module.group);
    pieces.push({ id: item.id, trim: item, group: module.group, module, way: 1, z, section, kind: partById(item.id)!.kind });
  };
  design.forEach((s, i) => place(s, starts[i]!, i, neighbor(design, i)));
  const racks = racksOf(design, starts);
  for (const f of fins) {
    const own = racks.find((r) => sameSpot(r.spot, f.spot));
    if (!own) {
      place(f.item, f.z, f.spot.section);
      continue;
    }
    const module = createRack(own.fin, own.motors);
    module.group.position.z = front + f.z;
    stack.add(module.group);
    pieces.push({ group: module.group, module, way: 1, z: f.z, section: f.spot.section, kind: 'arm', rack: f.spot });
  }
  // offene Enden bekommen eine Platte
  const plates = [0, design.length - 1].filter((i, k) => design[i] && !sectionPart(design[i]!.id).space && !closed(design[i]!.id, design[i]!.flip ? !!k : !k)).map((i) => {
    const plate = createCaps(design[i]!.id, design[i]!);
    pieces[i]!.group.add(plate.mesh);
    return plate;
  });
  // Ösen für den Träger, um die Mitte
  const kit = new Kit();
  const near = (z: number) => Math.min(hull[1] - 0.1, Math.max(hull[0] + 0.1, z));
  if (hull[1] - hull[0] > 0.4) {
    const lug = kit.geometry('lug', (b) => lugs(b, [0]));
    for (const z of [near(length / 2 - 0.45), near(length / 2 + 0.45)]) {
      const mesh = new Mesh(lug, kit.skin.material);
      mesh.position.z = front + z;
      mesh.castShadow = mesh.receiveShadow = true;
      stack.add(mesh);
      pieces.push({ group: mesh, way: 1, z, section: starts.findLastIndex((q) => q <= z), kind: 'lug' });
    }
  }
  const legs = legsOf(design);
  let leg = 0;
  /** Ende des Rests und um wie viel er nachgerückt ist */
  let tail = length;
  /** vorn abgetrennt bis hier */
  let head = 0;
  let shift = 0;
  const aim = () => {
    const { weight } = legs[leg]!.balance;
    for (const p of pieces) p.way = p.z < weight ? -1 : 1;
  };
  aim();
  const nozzle = new Vector3(0, 0, length / 2);
  const noseCamera = new Vector3(0, 0, front - 0.12);
  /** brennt gerade: nur die hinterste Stufe, Zusatzraketen und Seitenstapel nur in ihrem Abschnitt */
  let glow: Glow | null = null;
  const burns = (p: Piece) => {
    if (glow) {
      if (p.rack) return glow.racks.some((s) => sameSpot(s, p.rack));
      if (p.section < stagesOf(design)[legs[leg]!.stage]!.from) return false;
      return (glow.core && p.kind === 'engine') || (glow.boost && p.kind === 'boost');
    }
    const { stage, side, racks: sides, lit } = legs[leg]!;
    if (p.rack) return !!sides?.lit.some((s) => sameSpot(s, p.rack));
    if (sides && p.kind === 'engine') return lit.includes(p.section);
    return p.section >= stagesOf(design)[stage]!.from && (p.kind === 'engine' || (p.kind === 'boost' && side === 'boost'));
  };
  /** Teile in eine eigene Gruppe um z umhängen; sie fliegen danach für sich */
  const loosen = (gone: readonly Piece[], z: number, long: number, side: boolean): Shed => {
    const part = new Group();
    part.name = 'shed';
    part.position.z = z;
    stack.add(part);
    for (const p of gone) {
      p.module?.setThrust(0, 0);
      p.group.position.z -= z;
      part.add(p.group);
    }
    return {
      group: part, length: long, side,
      fling: (t) => gone.forEach((p) => p.module?.fling(t)),
      dispose() {
        part.removeFromParent();
        gone.forEach((p) => p.module?.dispose());
      }
    };
  };
  let alive = true;
  return {
    group,
    get length() { return tail; },
    nozzle,
    noseCamera,
    light: (now) => { glow = now; },
    setThrust: (amount, time) => pieces.forEach((p) => p.module?.setThrust(burns(p) ? amount : 0, time)),
    steer: (x, y) => pieces.forEach((p) => p.module?.steer(x * p.way, y * p.way)),
    unfold: (amount) => pieces.forEach((p) => p.module?.unfold(amount)),
    brake: (amount) => pieces.forEach((p) => p.module?.brake(amount)),
    shed() {
      const { stage, side: kind, racks: sides, cut } = legs[leg]!;
      if (leg + 1 >= legs.length) return null;
      // Folge von Hand: Seitenstapel und alles hinter dem Ring gehen in einem Stück
      if (cut !== undefined && !kind) {
        const gone = pieces.filter((p) => (cut !== null && p.section >= cut) || sides!.gone.some((s) => sameSpot(s, p.rack)));
        pieces = pieces.filter((p) => !gone.includes(p));
        leg++;
        aim();
        if (!gone.length) return null;
        const [z0, z1] = cut === null ? [gone[0]!.z, gone[0]!.z] : [starts[cut]!, tail];
        if (cut !== null) tail = z0;
        return loosen(gone, front + (z0 + z1) / 2, z1 - z0, cut === null);
      }
      const { from, to } = stagesOf(design)[stage]!;
      // Seitenstapel fallen einzeln ab; fest verschraubte bleiben dran, dann ändert sich nur, was brennt
      const beside = !!sides && !sides.last && !kind;
      const side = !!kind || beside;
      const gone = pieces.filter((p) => (beside ? sides.gone.some((s) => sameSpot(s, p.rack)) : p.section >= from && (!kind || p.kind === kind)));
      if (beside && !gone.length) {
        leg++;
        aim();
        return null;
      }
      pieces = pieces.filter((p) => !gone.includes(p));
      const z0 = side ? Math.min(...gone.map((p) => p.z)) : starts[from]!;
      const z1 = side ? z0 : starts[to]! + sectionOf(design[to]!).length;
      leg++;
      if (!side) tail = z0;
      aim();
      return loosen(gone, front + (z0 + z1) / 2, z1 - z0, side);
    },
    tear(spot) {
      const gone = pieces.filter((p) => sameSpot(p.rack, spot));
      if (!gone.length) return null;
      pieces = pieces.filter((p) => !gone.includes(p));
      return loosen(gone, front + gone[0]!.z, 0, true);
    },
    pluck(section, fins) {
      const lost = pieces.filter((p) => p.section === section && p.id === fins);
      if (!lost.length) return null;
      // der Beschlag bleibt am Rumpf, die Blätter fliegen als eigener Kranz davon
      const only = (module: Module, blades: boolean) => module.group.children.forEach((c) => { c.visible = ['blades', 'folding'].includes(c.name) === blades; });
      const loose = lost.map((p) => {
        only(p.module!, false);
        const module = createModule(p.id!, p.trim);
        only(module, true);
        module.group.position.copy(p.group.position);
        stack.add(module.group);
        return { group: module.group, module, way: 1, z: p.z, section, kind: p.kind };
      });
      return { ...loosen(loose, front + lost[0]!.z, 0, true), fling: (t) => loose.forEach((p) => p.module.scatter(t)) };
    },
    burst() {
      const all = pieces;
      pieces = [];
      // Seitenstapel fliegen für sich
      const parts = [...new Set(all.map((p) => p.section))].sort((a, b) => a - b).map((section) => all.filter((p) => p.section === section && !p.rack));
      return [...parts, ...all.filter((p) => p.rack).map((p) => [p])].filter((gone) => gone.length).map((gone) => {
        const { section } = gone[0]!;
        const { length: long } = sectionOf(design[section]!);
        const part = new Group();
        part.name = 'shed';
        part.position.z = front + starts[section]! + long / 2;
        stack.add(part);
        for (const p of gone) {
          p.module?.setThrust(0, 0);
          p.group.position.z -= part.position.z;
          part.add(p.group);
        }
        return {
          group: part, length: long, side: false,
          fling: (t) => { if (gone[0]!.rack) gone[0]!.module!.fling(t); },
          dispose() {
            part.removeFromParent();
            gone.forEach((p) => p.module?.dispose());
          }
        };
      });
    },
    settle(dt) {
      shift += ((length - tail - head) / 2 - shift) * (1 - Math.exp(-dt / 0.7));
      stack.position.z = shift;
      nozzle.z = front + tail + shift;
      noseCamera.z = front + head + shift - 0.12;
    },
    cut(lo, hi) {
      const gone = pieces.filter((p) => p.section >= lo && p.section <= hi);
      if (!gone.length) return null;
      pieces = pieces.filter((p) => !gone.includes(p));
      const [z0, z1] = [starts[lo]!, starts[hi]! + sectionOf(design[hi]!).length];
      if (!lo) head = z1;
      else tail = Math.min(tail, z0);
      return loosen(gone, front + (z0 + z1) / 2, z1 - z0, false);
    },
    clad() {
      const last = kitEnd(design);
      if (last < 0) return;
      const crown = crownAt(design);
      const inside = pieces.filter((p) => p.section >= crown && p.section <= last && !p.rack && !['boost', 'pod', 'lug'].includes(p.kind));
      pieces = pieces.filter((p) => !inside.includes(p));
      for (const p of inside) { p.group.removeFromParent(); p.module?.dispose(); }
      const long = starts[last]! + sectionOf(design[last]!).length - starts[crown]!;
      const cover = new Group();
      cover.name = 'shroud';
      cover.add(kit.mesh(`shroud/${long.toFixed(2)}`, (b) => SPACE.shroud(b, long, R + SHROUD)));
      cover.position.z = front + starts[crown]!;
      stack.add(cover);
      pieces.push({ group: cover, way: 1, z: starts[crown]!, section: crown, kind: 'nose' });
    },
    bare() {
      const crown = crownAt(design);
      const nose = pieces.find((p) => p.section === crown && p.kind === 'nose');
      if (!nose) return null;
      pieces = pieces.filter((p) => p !== nose);
      nose.group.removeFromParent();
      nose.module?.dispose();
      return { holder: stack, from: front + starts[crown]!, to: front + starts[Math.max(crown, kitEnd(design))]! + sectionOf(design[Math.max(crown, kitEnd(design))]!).length };
    },
    dispose() {
      if (!alive) return;
      alive = false;
      group.removeFromParent();
      pieces.forEach((p) => p.module?.dispose());
      plates.forEach((p) => p.dispose());
      kit.dispose();
    }
  };
};
/** Satellit ohne Verkleidung, in echten Metern um seine Mitte */
export function createSatellite(id: string, cells = 0): { group: Group; dispose(): void } {
  const kit = new Kit();
  const group = new Group();
  group.name = id;
  group.add(kit.mesh(`${id}/satellite${cells}`, (b) => SPACE.sats[id]!(b, cells)));
  return { group, dispose: () => { group.removeFromParent(); kit.dispose(); } };
}
/** Eigener Satellit ohne Verkleidung, in echten Metern; die Hinterkante liegt bei z = 0. open: 0 = gefaltet, 1 = offen */
export function createOwn(design: Design): { group: Group; long: number; /** so breit mit offenen Flügeln */ span: number; open(t: number): void; dispose(): void } {
  const [crown, last] = [crownAt(design), kitEnd(design)];
  const own = design.slice(crown, last + 1);
  const { length: long, starts, fins } = layout(own);
  const kit = new Kit();
  const group = new Group();
  group.name = 'sat-8';
  const inner = new Group();
  inner.scale.setScalar(SCALE);
  inner.position.z = -long * SCALE;
  group.add(inner);
  const modules = own.map((s, i) => {
    const m = createModule(s.id, s);
    m.group.position.z = starts[i]!;
    inner.add(m.group);
    return m;
  });
  const wings: Spread[] = [];
  for (const { item, z } of fins) {
    const { kind } = finPart(item.id);
    if (kind === 'panel' || kind === 'dish') wings.push({ id: item.id, z, angles: anglesOf(item.id, item) });
    else if (rides(kind)) {
      const m = createModule(item.id, item);
      m.group.position.z = z;
      inner.add(m.group);
      modules.push(m);
    }
  }
  const spread = createSpread(wings, CARGO, (key, draw) => kit.mesh(key, draw));
  inner.add(spread.group);
  return { group, long: long * SCALE, span: Math.max(R * 2, ...wings.map((w) => spanOpen(w.id))) * SCALE, open: spread.open, dispose: () => { group.removeFromParent(); modules.forEach((m) => m.dispose()); kit.dispose(); } };
}
/** Anschlussplatten, damit man nicht in ein einzelnes Rumpfteil hineinsieht */
function caps(kit: Kit, id: SectionId, long: number): Mesh {
  const { kind } = sectionPart(id);
  return kit.mesh(`${['nose', 'engine', 'split', 'frame', 'mount', 'bus', 'tail', 'rescue'].includes(kind) ? kind : 'body'}/${long.toFixed(2)}/cap`, (b) => {
    const plate = (z: number, s: number) => {
      const pts: P[] = [[0, z - s * 0.012], [R * 0.5, z - s * 0.012], [R * 0.55, z - s * 0.002], [R - 0.013, z - s * 0.002]];
      b.turn([DARK_IRON, ...(s < 0 ? pts : pts.reverse())], 48);
      b.around(8, 0, () => b.at(new Matrix4().makeRotationX(s < 0 ? -Math.PI / 2 : Math.PI / 2).setPosition(0, R * 0.75, z), () => b.bolt(0, 0, 0, 0.012)));
    };
    if (kind !== 'split' && !closed(id, true)) plate(0, -1);
    if (!closed(id, false)) plate(long, 1);
  });
}
/** Platten für ein Rumpfteil in seiner angepassten Länge */
export function createCaps(id: SectionId, trim: Trim): { mesh: Mesh; dispose(): void } {
  const kit = new Kit();
  const { length } = sectionOf({ id, ...trim });
  const mesh = caps(kit, id, length);
  if (trim.flip) {
    mesh.rotation.y = Math.PI;
    mesh.position.z = length;
  }
  return { mesh, dispose: () => { mesh.removeFromParent(); kit.dispose(); } };
}
/** Einzelteil um den Ursprung, fürs Vorschaubild. Freigeben mit part.userData.dispose(). */
export const createPart: CreatePart = (partId) => {
  const module = createModule(partId);
  // auf dem Bild halb offen, sonst erkennt man sie nicht
  module.brake(0.62);
  const kit = new Kit();
  const group: Object3D = new Group();
  group.name = partId;
  const inner = new Group();
  group.add(inner);
  inner.add(module.group);
  if (isFin(partId)) {
    // kurze Hülse, die die Flossen zusammenhält
    const [a, c] = finPart(partId).reach;
    const [z0, z1] = [-a - 0.1, c + 0.1];
    inner.add(kit.mesh(`${partId}/sleeve`, (b) => b.turn([DARK_IRON, [0, z0 + 0.03], [R - 0.05, z0 + 0.03], [R - 0.05, z0], [R, z0],
      paint(0x2c3134, 0.55, 0.4), [R, z1], [R - 0.05, z1], [R - 0.05, z1 - 0.03], [0, z1 - 0.03]], 64)));
    inner.position.z = -(z0 + z1) / 2;
  } else {
    const { length: long } = sectionPart(partId);
    inner.add(caps(kit, partId, long));
    inner.position.z = -long / 2;
  }
  group.userData.dispose = () => {
    module.dispose();
    kit.dispose();
  };
  return group;
};
