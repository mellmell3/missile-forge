/**
 * Hangardeck des Trägers: Das Flugzeug steht auf Hebeböcken, hinten ist das Tor zum Aufzug offen, dahinter Meer im Abendlicht.
 * Wie in der Werkstatt bleibt die Kamera stehen und das Stück dreht sich.
 */
import {
  CanvasTexture, Color, FogExp2, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster,
  Scene, SpotLight, SRGBColorSpace, Vector3, type BufferGeometry, type WebGLRenderer
} from 'three';
import type { Jet, Missile } from '../contracts.ts';
import type { Design } from '../core/design.ts';
import type { JetTier } from '../core/jets.ts';
import type { JetLook } from '../core/livery.ts';
import { createJet } from './jets.ts';
import { acquireSkin, Builder, createMissile, jutOf, RADIUS, tone } from './missiles.ts';
import { duskTexture, Floor, h, makeEnvironment, upright, type FloorLook } from './workshop.ts';

export interface Hangar {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Flugzeug hinstellen, darunter die Rakete (null = keine) */
  show(tier: JetTier, look: JetLook, load: Design | null): void;
  dress(look: JetLook): void;
  drag(dx: number, dy: number): void;
  zoom(factor: number, x: number): void;
  resize(width: number, height: number, free: { x: number; y: number; width: number; height: number }): void;
  update(dt: number): void;
  /** Lage fest einstellen, für Bilder: Drehung, Nähe, Stelle auf der Achse, Blick von oben */
  pin(yaw: number, zoom: number, along: number, down: number): void;
  /** Flugzeug weg, Grafikspeicher frei; die Halle bleibt */
  leave(): void;
}

const PI = Math.PI;
const BACK = -14;
const ROOF = 7.7;
const WIDE = 30;
/** Öffnung zum Aufzug: links, rechts, Höhe */
const GATE = [-11, 4.6, 5.6] as const;
const TAN = 0.37;

const PLATE = tone(0x4a5254, 0.1, 0.72, 0.5);
const RIB = tone(0x3d4547, 0.2, 0.66, 0.6);
const GIRDER = tone(0x42494b, 0.2, 0.7, 0.4);
/** Decke: dunkel, sonst leuchtet sie im Abendlicht */
const DEEP = tone(0x25292b, 0.05, 0.85);
const PIPE = tone(0x596062, 0.35, 0.55, 0.4);
const RED = tone(0x55241e, 0.1, 0.6, 0.6);
const YELLOW = tone(0x8a7433, 0.05, 0.6, 1);
const BLACK = tone(0x101214, 0, 0.85);
const TANK = tone(0x868c8a, 0.25, 0.5, 0.5);
const STEEL = tone(0x8e9397, 1, 0.3);

function hall(): BufferGeometry {
  const b = new Builder();
  const [x0, x1, top] = GATE;
  // Bordwand mit Spanten, um die Öffnung herum
  b.box((-WIDE + x0) / 2, ROOF / 2, BACK - 0.1, x0 + WIDE, ROOF, 0.2, PLATE, 0.01);
  b.box((WIDE + x1) / 2, ROOF / 2, BACK - 0.1, WIDE - x1, ROOF, 0.2, PLATE, 0.01);
  b.box((x0 + x1) / 2, (top + ROOF) / 2, BACK - 0.1, x1 - x0, ROOF - top, 0.2, PLATE, 0.01);
  for (let x = -WIDE + 0.6; x < WIDE; x += 1.3) {
    if (x > x0 - 0.3 && x < x1 + 0.3) b.box(x, (top + ROOF) / 2 + 0.15, BACK + 0.12, 0.1, ROOF - top - 0.3, 0.26, RIB, 0.01);
    else b.box(x, ROOF / 2, BACK + 0.12, 0.1, ROOF, 0.26, RIB, 0.01);
  }
  for (const y of [2.55, 5.05]) {
    b.box((-WIDE + x0) / 2, y, BACK + 0.1, x0 + WIDE, 0.09, 0.2, RIB, 0.01);
    b.box((WIDE + x1) / 2, y, BACK + 0.1, WIDE - x1, 0.09, 0.2, RIB, 0.01);
  }
  // Rahmen des Tors, das Schiebetor steht rechts davor
  b.box((x0 + x1) / 2, top + 0.14, BACK + 0.16, x1 - x0 + 0.9, 0.3, 0.6, GIRDER, 0.02);
  for (const x of [x0 - 0.18, x1 + 0.18]) b.box(x, top / 2, BACK + 0.14, 0.36, top, 0.5, GIRDER, 0.02);
  for (let y = 0.2; y < 2.4; y += 0.36) for (const x of [x0 - 0.18, x1 + 0.18]) {
    b.at(new Matrix4().makeRotationZ(0.6).setPosition(x, y, BACK + 0.395), () => b.box(0, 0, 0, 0.36, 0.13, 0.012, YELLOW, 0.002));
  }
  b.box(x1 + 3.6, top / 2, BACK + 0.62, 6.4, top, 0.16, PLATE, 0.02);
  for (let i = 0; i < 6; i++) b.box(x1 + 0.7 + i * 1.16, top / 2, BACK + 0.76, 0.14, top - 0.2, 0.16, RIB, 0.01);
  // Aufzug draussen: Plattform, Geländer mit Ketten
  b.box((x0 + x1) / 2, -0.14, BACK - 6.6, x1 - x0 - 0.3, 0.22, 12.6, GIRDER, 0.02);
  for (let x = x0 + 0.4; x < x1; x += 2.42) b.box(x, 0.52, BACK - 12.6, 0.06, 1.1, 0.06, RIB, 0.01);
  for (const y of [0.42, 0.78, 1.06]) b.box((x0 + x1) / 2, y, BACK - 12.6, x1 - x0 - 0.6, 0.025, 0.025, BLACK, 0.004);
  // Decke: Blech, Querträger, Längsrohre
  b.box(0, ROOF + 0.06, 6, WIDE * 2, 0.12, 42, DEEP, 0.01);
  for (let x = -WIDE + 1.2; x < WIDE; x += 2.6) {
    b.box(x, ROOF - 0.34, 6, 0.05, 0.66, 42, DEEP, 0.01);
    b.box(x, ROOF - 0.68, 6, 0.3, 0.05, 42, GIRDER, 0.01);
  }
  for (const [z, r, t] of [[-13.2, 0.13, PIPE], [-12.8, 0.07, RED], [-3.1, 0.11, PIPE], [-2.8, 0.05, RED]] as const) {
    b.at(new Matrix4().makeRotationY(PI / 2).setPosition(0, ROOF - 0.86, z), () => b.turn([t, [r, -WIDE], [r, WIDE]], 16, 0));
  }
  // Zusatztanks unter der Decke, so lagern sie an Bord
  for (const [x, z, turn] of [[-13.6, -9.4, 0], [-13.6, -8.2, 0], [9.8, -10.2, 0], [15.4, -9.6, 0], [15.4, -8.4, 0]] as const) {
    b.at(new Matrix4().makeRotationY(PI / 2 + turn).setPosition(x, ROOF - 1.42, z), () => {
      b.turn([TANK, [0, -2.5], [0.09, -2.4], [0.24, -1.9], [0.36, -1.1], [0.4, -0.2], [0.38, 0.8], [0.26, 1.8], [0.08, 2.5], [0, 2.52]], 28, 0.01);
      for (const o of [-0.8, 0.8]) b.box(0, 0.5, o, 0.04, 0.5, 0.06, BLACK, 0.006);
    });
  }
  // Schott mit Tür, Feuerlöschkasten, Schläuche, Spinde
  b.box(15.2, 1.12, BACK + 0.3, 1.05, 2.0, 0.12, GIRDER, 0.16);
  for (const [x, y] of [[14.78, 0.5], [14.78, 1.7], [15.62, 0.5], [15.62, 1.7]] as const) b.box(x, y, BACK + 0.38, 0.22, 0.05, 0.05, STEEL, 0.01);
  b.at(new Matrix4().makeTranslation(-13, 1.75, BACK + 0.42), () => {
    b.box(0, 0, 0, 1.0, 1.05, 0.34, RED, 0.03);
    b.at(new Matrix4().makeTranslation(0, 0, 0.17), () => b.turn([BLACK, [0, 0], [0.34, 0], [0.36, 0.02], [0.36, 0.1]], 28, 0.01));
  });
  for (let i = 0; i < 5; i++) b.box(-16 - i * 0.62, 0.98, BACK + 0.62, 0.58, 1.9, 0.6, i === 2 ? RIB : PLATE, 0.02);
  // Schleppraupe: flach, gelb, breite Reifen
  b.at(new Matrix4().makeRotationY(-0.5).setPosition(11.8, 0, -7.8), () => {
    b.box(0, 0.62, 0, 1.75, 0.5, 3.5, YELLOW, 0.06);
    b.box(0, 0.95, -1.0, 1.5, 0.24, 1.3, YELLOW, 0.05);
    b.box(0, 0.92, 0.5, 0.62, 0.16, 0.56, BLACK, 0.05);
    b.box(0, 1.2, 0.84, 0.62, 0.5, 0.1, BLACK, 0.04);
    b.at(new Matrix4().makeRotationX(-0.5).setPosition(0, 1.22, -0.18), () => b.turn([BLACK, [0.17, -0.02], [0.2, 0], [0.17, 0.02]], 20, 0.004));
    b.box(0, 0.5, 1.9, 0.3, 0.12, 0.4, GIRDER, 0.02);
    for (const x of [-0.78, 0.78]) for (const z of [-1.1, 1.1]) {
      b.at(new Matrix4().makeRotationY(PI / 2).setPosition(x, 0.38, z), () => b.turn([BLACK, [0, -0.17], [0.32, -0.17], [0.38, -0.13], [0.38, 0.13], [0.32, 0.17], [0, 0.17]], 24, 0.01));
    }
  });
  // Bombenwagen mit zwei Rohlingen
  b.at(new Matrix4().makeRotationY(0.7).setPosition(-12.8, 0, -6.6), () => {
    b.box(0, 0.42, 0, 1.0, 0.1, 2.5, YELLOW, 0.02);
    for (const x of [-0.5, 0.5]) for (const z of [-0.9, 0.9]) b.at(new Matrix4().makeRotationY(PI / 2).setPosition(x, 0.2, z), () => b.turn([BLACK, [0, -0.05], [0.2, -0.05], [0.2, 0.05], [0, 0.05]], 18, 0.01));
    for (const x of [-0.26, 0.26]) b.at(new Matrix4().makeTranslation(x, 0.72, 0), () => b.turn([RIB, [0, -1.5], [0.1, -1.36], [0.21, -0.9], [0.225, -0.3], [0.225, 0.9], [0.14, 1.5], [0, 1.5]], 24, 0.01));
  });
  return b.build();
}

/** Dreibein mit Spindel bis zur Höhe y */
function jack(b: Builder, x: number, z: number, y: number): void {
  const neck = Math.max(0.5, Math.min(1.25, y * 0.62));
  b.at(new Matrix4().makeTranslation(x, 0, z), () => {
    upright(b, [STEEL, h(0, y - 0.005), h(0.075, y - 0.005), h(0.085, y - 0.06), h(0.045, y - 0.09), h(0.045, neck), YELLOW, h(0.095, neck), h(0.1, 0.16), h(0.075, 0.12), h(0, 0.12)], 22, 0.006);
    for (let i = 0; i < 3; i++) {
      b.at(new Matrix4().makeRotationY((i / 3) * 2 * PI + 0.5), () => {
        const reach = 0.5 + neck * 0.24;
        const high = neck * 0.86;
        b.at(new Matrix4().makeRotationZ(Math.atan2(reach, high)).setPosition(reach / 2, high / 2 + 0.03, 0), () => b.box(0, 0, 0, 0.055, Math.hypot(reach, high), 0.055, YELLOW, 0.012));
        b.box(reach / 2, 0.17, 0, reach, 0.035, 0.035, YELLOW, 0.008);
        b.box(reach, 0.025, 0, 0.2, 0.05, 0.2, STEEL, 0.012);
      });
    }
  });
}

/** Schablonenschrift an der Bordwand */
function signs(): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9c5b4';
  g.font = "400 104px 'DIN Condensed', 'Bahnschrift', 'Arial Narrow', sans-serif";
  g.textBaseline = 'middle';
  g.fillText('HANGAR BAY 2', 10, 70);
  g.fillStyle = '#a8513f';
  g.fillText('NO SMOKING', 560, 70);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(7.2, 0.9), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new Color(0.42, 0.43, 0.44) }));
  mesh.position.set((GATE[0] + GATE[1]) / 2, GATE[2] + 0.72, BACK + 0.32);
  return mesh;
}

/** Leuchten zwischen den Trägern, Warnlampe am Tor */
function lamps(): Group {
  const tube = new PlaneGeometry(1.9, 0.34).rotateX(PI / 2);
  const all = new Group();
  const cool = new MeshBasicMaterial({ color: new Color(1.5, 1.72, 1.85) });
  for (let x = -WIDE + 2.5; x < WIDE; x += 5.2) for (const z of [-9.6, -1.4, 6.8]) {
    const m = new Mesh(tube, cool);
    m.position.set(x, ROOF - 0.55, z);
    all.add(m);
  }
  return all;
}

const DECK: FloorLook = {
  name: 'hangar', size: [WIDE * 2, 46], z: 9, girth: 3.4, dark: 'vec3(0.024, 0.028, 0.030)', light: 'vec3(0.066, 0.071, 0.073)',
  marks: `
// Deckplatten, Zurrpunkte im Raster, gelber Kreis: hier schwenkt das Flugzeug
vec2 flCell = abs(fract(flP / 7.8 + 0.5) - 0.5) * 7.8;
flJoint = max(flLine(3.9 - flCell.x, 0.01), flLine(3.9 - flCell.y, 0.01));
flBase *= 1.0 - 0.5 * flJoint;
float flTie = length((fract(flP / 2.6) - 0.5) * 2.6);
flBase *= 1.0 - 0.72 * (1.0 - smoothstep(0.09, 0.12, flTie));
flBase = mix(flBase, vec3(0.11, 0.115, 0.115), flLine(flTie - 0.13, 0.014) * 0.7);
float flRing = flLine(length(flP) - 10.6, 0.06);
float flSill = step(${(BACK + 0.7).toFixed(2)}, flP.y) * step(flP.y, ${(BACK + 1.3).toFixed(2)}) * step(${(GATE[0]).toFixed(2)}, flP.x) * step(flP.x, ${GATE[1].toFixed(2)});
float flStripe = step(0.5, fract((flP.x + flP.y) * 0.8));
flBase = mix(flBase, vec3(0.19, 0.15, 0.06), max(flRing, flSill * flStripe) * flWorn * 0.75);`,
  beam: `
float flGo = vFloor.z - ${BACK.toFixed(1)};
float flSoft = 0.3 + flGo * 0.2;
float flBeam = smoothstep(${GATE[0].toFixed(1)} - flSoft, ${GATE[0].toFixed(1)} + flSoft, vFloor.x) * (1.0 - smoothstep(${GATE[1].toFixed(1)} - flSoft, ${GATE[1].toFixed(1)} + flSoft, vFloor.x)) * 2.4 * exp(-flGo * 0.12);`
};

export function createHangar(renderer: WebGLRenderer): Hangar {
  const scene = new Scene();
  scene.name = 'hangar-deck';
  scene.background = new Color(0x0c1013);
  scene.fog = new FogExp2(0x161e23, 0.017);
  scene.environment = makeEnvironment(renderer).texture;
  scene.environmentIntensity = 0.95;
  const camera = new PerspectiveCamera(40, 1, 0.5, 300);
  const skin = acquireSkin();

  const room = new Mesh(hall(), skin.material);
  room.receiveShadow = false;
  const dusk = new Mesh(new PlaneGeometry(190, 88), new MeshBasicMaterial({ map: duskTexture(), fog: false, color: new Color(2.1, 2.1, 2.1) }));
  dusk.position.set(-14, 0, -130);
  // dunkles Wasser unter dem Rand des Abendbilds
  const sea = new Mesh(new PlaneGeometry(190, 60), new MeshBasicMaterial({ fog: false, color: new Color(0x141b21).multiplyScalar(2.1) }));
  sea.position.set(0, -73.9, -0.2);
  dusk.add(sea);
  scene.add(room, dusk, signs(), lamps());

  const spot = (hex: number, power: number, x: number, y: number, z: number, angle: number): SpotLight => {
    const l = new SpotLight(hex, power, 0, angle, 0.8, 2);
    l.position.set(x, y, z);
    l.target.position.set(0, 1.6, 0);
    scene.add(l, l.target);
    return l;
  };
  const key = spot(0xfff0dc, 1900, -8, 14, 15, 0.62);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 6;
  key.shadow.camera.far = 40;
  key.shadow.radius = 2.4;
  key.shadow.normalBias = 0.04;
  key.shadow.bias = -0.0005;
  spot(0xcfe0ee, 1000, 13, 11, 12, 0.7);
  // Abendlicht durch das Tor als Kante auf Rücken und Flügeln
  spot(0xffb984, 1300, -7, 4.6, -21, 0.5);
  const outside = new PointLight(0xffc7a0, 90, 14, 2);
  outside.position.set(-3, 3.4, -20);
  scene.add(outside);
  const wall = new PointLight(0xdfeaf2, 60, 0, 2);
  wall.position.set(9, 5.6, -8);
  scene.add(wall, new HemisphereLight(0x9fb2c0, 0x23282b, 1.1));

  const floor = new Floor(skin.grunge, [], DECK);
  scene.add(floor.mesh);

  // Drehbar: Flugzeug, Böcke, Rakete
  const table = new Group();
  const stand = new Group();
  table.add(stand);
  scene.add(table);
  let jacks: Mesh | null = null;
  let jet: Jet | null = null;
  let missile: Missile | null = null;
  let tierNow: JetTier | null = null;
  let half = 8;
  let height = 2.5;
  let yaw = -2.2;
  let lift = 0.045;
  let spin = 0;
  let moved = 0;
  let near = 1;
  let zoomed = 1;
  let aim = 0;
  let aimed = 0;
  const goal = new Vector3();
  const free = { x: 0, width: 1 };

  function pose(): void {
    table.rotation.y = yaw;
    const far = Math.hypot(half / TAN, half) * 1.02 * zoomed;
    const shift = aimed * (1 - zoomed);
    goal.set(Math.sin(yaw) * shift, height + 0.15 * (1 - zoomed), Math.cos(yaw) * shift);
    camera.position.set(goal.x, goal.y + Math.sin(lift) * far, goal.z + Math.cos(lift) * far);
    camera.rotation.set(-lift, 0, 0);
    camera.updateMatrixWorld();
    // der Horizont liegt immer auf Augenhöhe
    dusk.position.y = camera.position.y - 44 + 88 * 0.885;
    table.updateMatrixWorld();
    floor.tip.set(0, height, -half * 0.86).applyMatrix4(table.matrixWorld);
    floor.tail.set(0, height, half * 0.86).applyMatrix4(table.matrixWorld);
  }

  /** Böcke unter Bug und Flügel stellen: von unten gegen die Haut messen */
  function support(): void {
    if (jacks) {
      stand.remove(jacks);
      jacks.geometry.dispose();
      jacks = null;
    }
    if (!jet) return;
    table.rotation.y = 0;
    table.updateMatrixWorld(true);
    const ray = new Raycaster();
    const body = jet.group.getObjectByName('skin')!;
    const hit = (x: number, z: number): number | null => {
      ray.set(new Vector3(x, -3, z), new Vector3(0, 1, 0));
      return ray.intersectObject(body, false)[0]?.point.y ?? null;
    };
    const b = new Builder();
    const { z: mid } = jet.group.position;
    const front = -half + jet.length * 0.17;
    const y = hit(0, front);
    if (y !== null) jack(b, 0, front, y);
    const under = mid + jet.hardpoint.z;
    for (const side of [-1, 1]) {
      let best: [number, number, number] | null = null;
      for (const out of [0.19, 0.16, 0.12, 0.28, 0.1, 0.33]) for (const back of [0.6, 1.2, 0, 1.8, -0.6]) {
        const x = side * jet.span * out;
        // nicht dort, wo Rakete oder Tank hängt
        if (Math.abs(Math.abs(x) - Math.abs(jet.hardpoint.x)) < 0.8) continue;
        const at: number | null = best ? null : hit(x, under + back);
        if (at !== null && at < height + 1.6) best = [x, under + back, at];
      }
      if (best) jack(b, ...best);
    }
    jacks = new Mesh(b.build(), skin.material);
    jacks.castShadow = jacks.receiveShadow = true;
    stand.add(jacks);
  }

  const drop = (): void => {
    missile?.dispose();
    missile = null;
    jet?.dispose();
    jet = null;
    tierNow = null;
  };
  const hangar: Hangar = {
    scene,
    camera,
    show(tier, look, load) {
      if (tierNow !== tier) {
        drop();
        jet = createJet(tier, look);
        tierNow = tier;
        half = Math.max(jet.length, jet.span) / 2;
        jet.setThrottle(0, 0);
        stand.add(jet.group);
        const { geometry } = jet.group.getObjectByName('skin') as Mesh;
        geometry.computeBoundingBox();
        const box = geometry.boundingBox!;
        const low = Math.max(1.25 - box.min.y, 0.75 + RADIUS * 2 - jet.hardpoint.y);
        height = low + (box.min.y + Math.min(box.max.y, box.min.y + 3.4)) / 2;
        jet.group.position.set(0, low, -(box.min.z + box.max.z) / 2);
        support();
        near = 1;
        aim = 0;
      } else jet!.dress(look);
      missile?.dispose();
      missile = null;
      jet!.setBay(load ? 1 : 0);
      if (load) {
        missile = createMissile(load);
        missile.group.position.copy(jet!.hardpoint).add(jet!.group.position);
        missile.group.position.y -= RADIUS + jutOf(load).over;
        stand.add(missile.group);
      }
      pose();
    },
    dress(look) { jet?.dress(look); },
    drag(dx, dy) {
      moved += dx * 0.007;
      yaw += dx * 0.007;
      lift = Math.min(0.42, Math.max(-0.02, lift + dy * 0.003));
    },
    zoom(factor, x) {
      if (factor < 1) {
        // die Stelle unter dem Zeiger kommt näher
        const at = ((x - free.x) / free.width - 0.5) * 2 * half * 1.05 * zoomed + Math.sin(yaw) * aimed * (1 - zoomed);
        const along = Math.sin(yaw);
        if (Math.abs(along) > 0.35) aim += (Math.min(half, Math.max(-half, at / along)) - aim) * 0.5;
      }
      near = Math.min(1.08, Math.max(0.34, near * factor));
    },
    resize(width, height_, room_) {
      free.x = room_.x;
      free.width = Math.max(1, room_.width);
      camera.aspect = width / height_;
      camera.fov = (2 * Math.atan((TAN * height_) / free.width) * 180) / PI;
      camera.setViewOffset(width, height_, width / 2 - (room_.x + room_.width / 2), height_ / 2 - (room_.y + room_.height / 2), width, height_);
      const ratio = renderer.getPixelRatio();
      floor.resize(width * ratio, height_ * ratio);
      pose();
    },
    update(dt) {
      const step = Math.min(0.1, Math.max(0, dt));
      if (step > 0) {
        if (moved) spin += (moved / step - spin) * (1 - Math.exp(-step / 0.05));
        else {
          spin *= Math.exp(-step / 0.35);
          yaw += Math.max(-6, Math.min(6, spin)) * step;
        }
        moved = 0;
        const k = 1 - Math.exp(-step / 0.12);
        zoomed += (near - zoomed) * k;
        aimed += (aim - aimed) * k;
      }
      pose();
    },
    pin(to, close, along, down) {
      yaw = to;
      near = zoomed = close;
      aim = aimed = along;
      lift = down;
      spin = moved = 0;
      pose();
    },
    leave: drop
  };
  pose();
  return hangar;
}
