/**
 * Das CIC als Raum: Geräte, Tafeln und Papiere stehen an ihrem Platz, die Kamera gleitet zu dem, was man anklickt.
 * Der Raum rechnet nichts vom Spiel; er zeigt nur, was ihm die Zentrale gibt.
 */
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight,
  Quaternion, Raycaster, Scene, SphereGeometry, SpotLight, SRGBColorSpace, Texture, Vector2, Vector3, type Object3D, type WebGLRenderer
} from 'three';
import type { Watch } from '../core/watch.ts';
import { Firing } from './console.ts';
import { FIRING, furniture, LAMPS, ORDERS, PLACE, PLOT, PRINTER, ROOM, SAFE, SCOPE, SONAR, STATUS, TABLE, TV } from './furniture.ts';
import { LABEL, Plot, Status } from './glass.ts';
import { FALL, FRONT, GRAM, Listening, type Patch } from './listen.ts';
import { roomMaterial } from './material.ts';
import { Sheet, Teletype } from './papers.ts';
import { createSwingers } from './swing.ts';
import { createPpi, type Ppi, type View } from './ppi.ts';
import { Sailor } from './sailor.ts';
import { Tv } from './tv.ts';
import { Breakers, POWER } from './breakers.ts';
import { hasLights, hasRadar } from '../core/power.ts';

export type Station = 'room' | 'orders' | 'order' | 'intel' | 'card' | 'scope' | 'plot' | 'status' | 'chart' | 'weapons' | 'log' | 'tv' | 'sonar' | 'power' | 'door' | 'safe';
/** freier Platz auf dem Schirm in Pixeln */
export interface Free { x: number; y: number; w: number; h: number }
export interface Hit { station: Station; /** Ort auf der Fläche: 0…1, v von oben */ u: number; v: number }
export interface CicRoom {
  scene: Scene;
  camera: PerspectiveCamera;
  ppi: Ppi;
  plot: Plot;
  status: Status;
  firing: Firing;
  teletype: Teletype;
  tv: Tv;
  sonar: Listening;
  breakers: Breakers;
  order: Sheet;
  intel: Sheet;
  card: Sheet;
  chart: Sheet;
  readonly at: Station;
  /** Kamera zu einer Station; sofort ohne Fahrt */
  go(station: Station, now?: boolean, free?: Free): void;
  resize(w: number, h: number, free: Free): void;
  light(night: boolean): void;
  /** was unter dem Zeiger liegt; x/y in Pixeln */
  hit(x: number, y: number): Hit | null;
  /** Station unter dem Zeiger hervorheben */
  hover(station: Station | null): void;
  look(x: number, y: number): void;
  /** Ort auf dem Schirm */
  project(station: Station, u: number, v: number): { x: number; y: number };
  update(dt: number, s: { watch: Watch | null; view: View; roll: number; minutes: number; row: { v: number; h: number } | null; alarm: number; /** Gefechtsalarm: nur noch rotes Licht */ battle: boolean; /** Sekunden seit einem Treffer, erst dunkel, dann Notlicht */ jolt: number }): void;
  readonly moving: boolean;
}
interface Spot { mesh: Mesh; w: number; h: number; pad: number; parent: Station }

/** Kamera im Raum: Platz des Wachoffiziers */
const EYE = new Vector3(0, 1.58, 1.95);
const LOOK = new Vector3(0, 1.16, -1.4);

export function createCicRoom(renderer: WebGLRenderer): CicRoom {
  const scene = new Scene();
  scene.background = new Color(0x020303);
  const camera = new PerspectiveCamera(50, 1.6, 0.05, 20);
  const solid = new Mesh(furniture(), roomMaterial());
  solid.castShadow = solid.receiveShadow = true;
  scene.add(solid);
  const swingers = createSwingers();
  scene.add(swingers.root);

  // ————— Licht —————
  const sky = new HemisphereLight(0xb8c8c0, 0x232a28, 0.5);
  scene.add(sky);
  const bulbs = LAMPS.map(([x, y, z], i) => {
    const light = new PointLight(0xffe8c8, 1, 6, 1.8);
    light.position.set(x, y - 0.06, z);
    if (i === 0) {
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.bias = -0.002;
      light.shadow.normalBias = 0.02;
      light.shadow.radius = 4;
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true;
    }
    const bulb = new Mesh(new SphereGeometry(0.036, 16, 10), new MeshBasicMaterial({ color: 0xffffff }));
    bulb.position.set(x, y - 0.04, z);
    scene.add(light, bulb);
    return { light, bulb: bulb.material as MeshBasicMaterial };
  });
  const place = (at: { x: number; z: number; turn: number }): Group => {
    const g = new Group();
    g.position.set(at.x, 0, at.z);
    g.rotation.y = at.turn;
    scene.add(g);
    return g;
  };
  const orders = place(PLACE.orders);
  const lamp = new SpotLight(0xffe0b4, 2.1, 2.6, 1.05, 0.75, 1.4);
  lamp.position.set(0, ORDERS.y + ORDERS.h / 2 + 0.16, 0.6);
  lamp.target.position.set(0, ORDERS.y - 0.2, 0);
  orders.add(lamp, lamp.target);
  const tube = new PointLight(0x5dffa0, 0.42, 1.8, 1.6);
  tube.position.set(0, SCOPE.y + 0.3, PLACE.scope.z + 0.34);
  // Licht der Tafelkanten: trifft die Schreiber dahinter
  const edges = [PLOT, STATUS].map((g) => {
    const l = new PointLight(0xcfeedd, 0.32, 2.2, 1.5);
    l.position.set(g.x, g.y + g.h / 2 - 0.1, g.z - 0.12);
    return l;
  });
  const glowing = new PointLight(0xe8e6cc, 0.35, 1.6, 1.6);
  scene.add(tube, glowing, ...edges);

  // ————— Flächen —————
  const spots = new Map<Station, Spot>();
  const faces: Mesh[] = [];
  const hoverMark = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0xe9d9a8, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  hoverMark.renderOrder = 5;
  hoverMark.visible = false;
  scene.add(hoverMark);
  const face = (station: Station, parent: Object3D, w: number, h: number, pose: { x?: number; y: number; z?: number; rx?: number; ry?: number; rz?: number }, pad = 1.06, from: Station = 'room'): Mesh => {
    const m = new Mesh(new PlaneGeometry(w, h));
    m.visible = false;
    m.position.set(pose.x ?? 0, pose.y, pose.z ?? 0);
    m.rotation.set(pose.rx ?? 0, pose.ry ?? 0, pose.rz ?? 0);
    m.userData.station = station;
    parent.add(m);
    faces.push(m);
    spots.set(station, { mesh: m, w, h, pad, parent: from });
    return m;
  };
  const cover = (m: Mesh, map: Texture, o: { lit?: number; clear?: boolean } = {}): Mesh => {
    const { width, height } = (m.geometry as PlaneGeometry).parameters;
    const material = o.clear
      ? new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
      : new MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, ...(o.lit && { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: o.lit }) });
    const out = new Mesh(new PlaneGeometry(width, height), material);
    out.position.copy(m.position);
    out.rotation.copy(m.rotation);
    m.parent!.add(out);
    return out;
  };

  // Befehlstafel mit drei Blättern an Klammern
  const order = new Sheet(1024, 1360);
  const intel = new Sheet(1024, 1330);
  const card = new Sheet(720, 640);
  const board = face('orders', orders, ORDERS.w, ORDERS.h, { y: ORDERS.y, z: 0.012 });
  void board;
  const pin = (station: Station, sheet: Sheet, x: number, y: number, h: number, rz: number) => {
    const w = (h * sheet.w) / sheet.h;
    const m = face(station, orders, w, h, { x, y: ORDERS.y + y, z: 0.022, rz }, 1.04, 'orders');
    const paper = cover(m, sheet.texture, { lit: 0.12 });
    paper.receiveShadow = true;
    const clip = new Mesh(new PlaneGeometry(0.075, 0.03), new MeshStandardMaterial({ color: 0x5d6662, roughness: 0.42, metalness: 0.6 }));
    clip.position.set(x - Math.sin(rz) * h * 0.5, ORDERS.y + y + h / 2 + 0.002, 0.028);
    clip.rotation.z = rz;
    orders.add(clip);
  };
  pin('intel', intel, -0.475, 0.03, 0.52, 0.02);
  pin('order', order, 0.02, 0.0, 0.74, -0.008);
  pin('card', card, 0.505, 0.17, 0.32, -0.03);
  // Zettel mit dem Wahlspruch: reine Zierde
  const slip = new Sheet(420, 300);
  slip.paper('#cfc49a', 12, false);
  slip.type('WHEN IN DOUBT', 34, 96, 38, 'rgb(38 36 34 / 0.9)', true);
  slip.type('ASK TWICE.', 34, 152, 38, 'rgb(38 36 34 / 0.9)', true);
  slip.type('SHOOT ONCE.', 34, 208, 38, 'rgb(38 36 34 / 0.9)', true);
  slip.done();
  const note = new Mesh(new PlaneGeometry(0.21, 0.15), new MeshStandardMaterial({ map: slip.texture, roughness: 0.95 }));
  note.position.set(0.5, ORDERS.y - 0.21, 0.02);
  note.rotation.z = 0.05;
  orders.add(note);

  // Radar
  const scopeDesk = place(PLACE.scope);
  const plate = new Group();
  plate.position.y = SCOPE.y;
  plate.rotation.x = -SCOPE.tilt;
  scopeDesk.add(plate);
  const ppi = createPpi(SCOPE.r);
  ppi.root.position.z = 0.004;
  plate.add(ppi.root);
  const dial = new Mesh(new PlaneGeometry((SCOPE.r + 0.075) * 2, (SCOPE.r + 0.075) * 2), new MeshBasicMaterial({ map: bearingRing(), transparent: true, depthWrite: false, opacity: 0.9 }));
  dial.position.z = 0.0115;
  plate.add(dial);
  const window_ = new Mesh(new PlaneGeometry(SCOPE.r * 2, SCOPE.r * 2), new MeshStandardMaterial({ color: 0x000000, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.12, alphaMap: roundMask(), depthWrite: false }));
  window_.position.z = 0.013;
  plate.add(window_);
  face('scope', plate, (SCOPE.r + 0.08) * 2, (SCOPE.r + 0.08) * 2, { y: 0, z: 0.012 }, 1.03);

  // Glastafeln
  const plot = new Plot();
  const status = new Status();
  const glass = (station: Station, g: typeof PLOT | typeof STATUS, grid: Texture, ink: Texture) => {
    const m = face(station, scene, g.w, g.h, { x: g.x, y: g.y, z: g.z }, 1.07);
    const pane = new Mesh(new PlaneGeometry(g.w, g.h), new MeshStandardMaterial({ color: 0x0b1412, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.5, side: DoubleSide, depthWrite: false }));
    pane.position.set(g.x, g.y, g.z - 0.006);
    pane.renderOrder = 1;
    scene.add(pane);
    const below = cover(m, grid, { clear: true });
    below.renderOrder = 2;
    (below.material as MeshBasicMaterial).opacity = 0.85;
    const above = cover(m, ink, { clear: true });
    above.position.z += 0.004;
    above.renderOrder = 3;
  };
  glass('plot', PLOT, plot.grid, plot.pane.texture);
  glass('status', STATUS, status.grid, status.pane.texture);
  const rowMark = new Mesh(new PlaneGeometry(STATUS.w - 0.04, 1), new MeshBasicMaterial({ color: 0xe9d9a8, transparent: true, opacity: 0.11, depthWrite: false }));
  rowMark.renderOrder = 2;
  rowMark.visible = false;
  scene.add(rowMark);
  const sailors = [new Sailor({ x: PLOT.x + 0.3, z: PLOT.z - 0.36 }, 3), new Sailor({ x: STATUS.x - 0.2, z: STATUS.z - 0.36 }, 4)] as const;
  scene.add(...sailors.map((s) => s.root));

  // Kartentisch, von unten beleuchtet
  const chart = new Sheet(1400, 1098);
  const table = place(PLACE.chart);
  cover(face('chart', table, TABLE.w, TABLE.h, { y: TABLE.y, z: 0, rx: TABLE.tilt }, 1.05), chart.texture, { lit: 0.26 });
  glowing.position.set(PLACE.chart.x, TABLE.y + 0.34, PLACE.chart.z + 0.05);

  // Waffenpult
  const firing = new Firing();
  const guns = place(PLACE.weapons);
  const panel = cover(face('weapons', guns, FIRING.w, FIRING.h, { y: FIRING.y, z: 0, rx: FIRING.tilt }, 1.06), firing.sheet.texture, { lit: 0.62 });
  panel.position.y += 0.052 * Math.cos(FIRING.tilt);
  panel.position.z -= 0.052 * Math.sin(FIRING.tilt);
  spots.get('weapons')!.mesh.position.copy(panel.position);

  // Fernschreiber: Das Papier steigt aus der Maschine und biegt sich nach hinten
  const teletype = new Teletype();
  const desk = place(PLACE.log);
  const strip = face('log', desk, PRINTER.w, PRINTER.h, { y: PRINTER.y, z: -0.155, rx: PRINTER.tilt }, 1.05);
  const sheetPaper = cover(strip, teletype.sheet.texture, { lit: 0.14 });
  (sheetPaper.material as MeshStandardMaterial).side = DoubleSide;
  const reading = new SpotLight(0xffe0b4, 1.7, 2.2, 0.75, 0.8, 1.4);
  reading.position.set(0.1, 1.85, 0.5);
  reading.target.position.set(0, 1.05, -0.1);
  desk.add(reading, reading.target);

  // Monitor der Brückenkamera; sein Schein fällt in den Raum
  const tv = new Tv();
  const tvFace = face('tv', scene, TV.w, TV.h, { x: TV.x, y: TV.y, z: TV.z, rx: TV.tilt }, 1.12);
  tv.mesh.position.copy(tvFace.position);
  tv.mesh.rotation.copy(tvFace.rotation);
  tv.mesh.translateZ(0.002);
  scene.add(tv.mesh);
  const screenGlow = new PointLight(0xc8dcec, 0.16, 1.7, 1.6);
  screenGlow.position.set(TV.x, TV.y - 0.08, TV.z + 0.3);
  scene.add(screenGlow);

  // Horchgerät: feste Front, darauf die zwei laufenden Papiere
  const sonar = new Listening();
  const rack = face('sonar', scene, SONAR.w, SONAR.h, { x: SONAR.x, y: SONAR.y, z: SONAR.z, rx: SONAR.tilt }, 1.05);
  rack.translateZ(0.006);
  const papers = new Group();
  papers.position.copy(rack.position);
  papers.quaternion.copy(rack.quaternion);
  scene.add(papers);
  const patch = (map: Texture, p: Patch, z: number, lit: number) => {
    const k = SONAR.w / FRONT.w;
    const m = new Mesh(new PlaneGeometry(p.w * k, p.h * k), new MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: lit }));
    m.position.set((p.x + p.w / 2 - FRONT.w / 2) * k, (FRONT.h / 2 - p.y - p.h / 2) * k, z);
    papers.add(m);
  };
  patch(sonar.front.texture, { x: 0, y: 0, ...FRONT }, 0, 0.3);
  patch(sonar.fall.texture, FALL, 0.002, 0.42);
  patch(sonar.gram.texture, GRAM, 0.002, 0.42);

  // Schalttafel: rechts vor der Tür
  const breakers = new Breakers();
  scene.add(breakers.root);
  face('power', breakers.root, POWER.w, POWER.h, { y: 0, z: 0.012 }, 1.08);

  // Tür zum Raketenmagazin und Panzerschrank
  face('door', scene, 0.84, 1.8, { x: 2.46, y: 1.08, z: ROOM.back + 0.24 });
  face('safe', orders, SAFE.w, SAFE.h, { x: 0.12, y: SAFE.y, z: 0.34 });
  const sign = (text: string, w: number, h: number, parent: Object3D, x: number, y: number, z: number, tone = '#20262a') => {
    const canvas = document.createElement('canvas');
    canvas.height = 128;
    canvas.width = Math.round((128 * w) / h);
    const c = canvas.getContext('2d')!;
    c.fillStyle = tone;
    c.fillRect(0, 0, canvas.width, 128);
    c.strokeStyle = 'rgb(222 230 222 / 0.7)';
    c.lineWidth = 5;
    c.strokeRect(9, 9, canvas.width - 18, 110);
    c.fillStyle = 'rgb(228 234 226)';
    c.font = `400 74px ${LABEL}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, canvas.width / 2, 69, canvas.width - 40);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    const m = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map, roughness: 0.5 }));
    m.position.set(x, y, z);
    parent.add(m);
  };
  sign('MISSILE HOUSE', 0.52, 0.09, scene, 2.46, 2.06, ROOM.back + 0.12);
  sign('ORDERS OF THE DAY', 0.5, 0.055, orders, 0, ORDERS.y + ORDERS.h / 2 + 0.032, 0.03);
  sign('SURFACE PLOT', 0.34, 0.052, scene, PLOT.x, PLOT.y + PLOT.h / 2 + 0.019, PLOT.z + 0.028);
  sign('TRACK STATUS', 0.34, 0.052, scene, STATUS.x, STATUS.y + STATUS.h / 2 + 0.019, STATUS.z + 0.028);
  sign('RESEARCH', 0.2, 0.05, orders, 0.12, 0.72, 0.304);
  sign('SPA-9 SURFACE SEARCH', 0.3, 0.03, plate, -0.27, -0.372, 0.008);

  // Uhr: Zeiger als eigene Teile
  const clockFace = new Mesh(new PlaneGeometry(0.234, 0.234), new MeshStandardMaterial({ map: dialFace(), transparent: true, roughness: 0.6, emissive: 0xffffff, emissiveMap: dialFace(), emissiveIntensity: 0.1 }));
  clockFace.position.set(0.02, 1.72, ROOM.back + 0.152);
  scene.add(clockFace);
  const hands = ([[0.055, 0.008], [0.086, 0.005]] as const).map(([length, thick]) => {
    const g = new PlaneGeometry(thick, length);
    g.translate(0, length / 2 - 0.01, 0);
    const m = new Mesh(g, new MeshStandardMaterial({ color: 0x141414, roughness: 0.6 }));
    m.position.set(0.02, 1.72, ROOM.back + 0.156);
    scene.add(m);
    return m;
  });

  // ————— Kamera —————
  let at: Station = 'room';
  let size = { w: 1, h: 1 };
  let free: Free = { x: 0, y: 0, w: 1, h: 1 };
  interface Pose { pos: Vector3; quat: Quaternion; sx: number; sy: number }
  const pose = (): Pose => ({ pos: new Vector3(), quat: new Quaternion(), sx: 0, sy: 0 });
  const [from, to, now] = [pose(), pose(), pose()];
  let way = 1;
  let span = 0.6;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const m4 = new Matrix4();
  const target = (station: Station, out: Pose): Pose => {
    const f = Math.tan((camera.fov * Math.PI) / 360);
    out.sx = free.x + free.w / 2 - size.w / 2;
    out.sy = free.y + free.h / 2 - size.h / 2;
    const spot = spots.get(station);
    if (!spot || station === 'door' || station === 'safe') {
      out.pos.copy(EYE);
      out.quat.setFromRotationMatrix(m4.lookAt(EYE, LOOK, camera.up));
      out.sy *= 0.75;
      return out;
    }
    spot.mesh.updateWorldMatrix(true, false);
    const ppm = Math.min(free.w / (spot.w * spot.pad), free.h / (spot.h * spot.pad));
    const d = size.h / (2 * ppm * f);
    const p = new Vector3().setFromMatrixPosition(spot.mesh.matrixWorld);
    out.quat.setFromRotationMatrix(m4.extractRotation(spot.mesh.matrixWorld));
    out.pos.copy(p).addScaledVector(new Vector3(0, 0, 1).applyQuaternion(out.quat), d);
    return out;
  };
  const gaze = { x: 0, y: 0, tx: 0, ty: 0 };
  const ray = new Raycaster();
  const v2 = new Vector2();
  const cast = (x: number, y: number) => {
    v2.set((x / size.w) * 2 - 1, 1 - (y / size.h) * 2);
    ray.setFromCamera(v2, camera);
    return ray.intersectObjects(faces, false);
  };
  let hot: Station | null = null;
  let glow = 0;
  /** Lichtfarbe je nach Tageszeit */
  let out = false;
  let dim = false;
  let night = false;
  let battle = false;

  const room: CicRoom = {
    scene, camera, ppi, plot, status, firing, teletype, tv, sonar, breakers, order, intel, card, chart,
    get at() { return at; },
    get moving() { return way < 1; },
    go(station, quick = false, space = free) {
      free = space;
      const next = target(station, pose());
      const near = station === at;
      at = station;
      Object.assign(from, { pos: now.pos.clone(), quat: now.quat.clone(), sx: now.sx, sy: now.sy });
      Object.assign(to, next);
      way = quick || near || calm.matches ? 1 : 0;
      span = 0.34 + Math.min(0.5, from.pos.distanceTo(to.pos) * 0.2);
      if (way === 1) Object.assign(now, { pos: to.pos.clone(), quat: to.quat.clone(), sx: to.sx, sy: to.sy });
    },
    resize(w, h, f) {
      size = { w, h };
      free = f;
      camera.aspect = w / h;
      // waagrecht immer etwa gleich viel Raum
      camera.fov = Math.min(66, Math.max(38, (Math.atan(Math.tan((41 * Math.PI) / 180) / Math.max(1.2, camera.aspect)) * 360) / Math.PI));
      room.go(at, true);
    },
    light(dark) {
      night = dark;
      dark ||= battle;
      const color = battle ? 0xff4526 : dark ? 0xff5a3c : 0xffe6c4;
      for (const { light, bulb } of bulbs) {
        light.color.setHex(color);
        light.intensity = battle ? 1.45 : dark ? 1.15 : 2.5;
        bulb.color.setHex(dark ? 0xff6a48 : 0xfff1d8);
      }
      sky.intensity = dark ? 0.5 : 1.05;
      sky.color.setHex(dark ? 0xd0988a : 0xb8c8c0);
    },
    hit(x, y) {
      const list = cast(x, y);
      // Blätter liegen auf der Tafel: das vorderste zählt, aber im Raum zuerst die ganze Tafel
      let first = list[0];
      if (!first) return null;
      const name = first.object.userData.station as Station;
      if (at === 'room' && spots.get(name)!.parent === 'orders') first = list.find((e) => e.object.userData.station === 'orders') ?? first;
      return { station: first.object.userData.station as Station, u: first.uv!.x, v: 1 - first.uv!.y };
    },
    hover(station) {
      hot = station;
    },
    look(x, y) {
      gaze.tx = (x / size.w) * 2 - 1;
      gaze.ty = (y / size.h) * 2 - 1;
    },
    project(station, u, v) {
      const spot = spots.get(station)!;
      spot.mesh.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      const p = new Vector3((u - 0.5) * spot.w, (0.5 - v) * spot.h, 0).applyMatrix4(spot.mesh.matrixWorld).project(camera);
      return { x: ((p.x + 1) / 2) * size.w, y: ((1 - p.y) / 2) * size.h };
    },
    update(dt, s) {
      if (way < 1) {
        way = Math.min(1, way + dt / span);
        const k = way * way * (3 - 2 * way);
        now.pos.lerpVectors(from.pos, to.pos, k);
        now.quat.slerpQuaternions(from.quat, to.quat, k);
        now.sx = from.sx + (to.sx - from.sx) * k;
        now.sy = from.sy + (to.sy - from.sy) * k;
      }
      // im Raum folgt der Blick ein wenig der Maus; das Schiff rollt leise
      const wide = at === 'room' ? 1 : 0.12;
      const ease = 1 - Math.exp(-dt * 5);
      gaze.x += ((at === 'room' ? gaze.tx : 0) - gaze.x) * ease;
      gaze.y += ((at === 'room' ? gaze.ty : 0) - gaze.y) * ease;
      camera.position.copy(now.pos);
      camera.quaternion.copy(now.quat);
      if (!calm.matches) {
        camera.rotateY(-gaze.x * 0.11);
        camera.rotateX(-gaze.y * 0.05);
        camera.rotateZ(s.roll * 0.0035 * wide);
        const quake = Math.exp(-s.jolt * 2.6) * (s.jolt < 3 ? 1 : 0);
        if (quake > 0.01) {
          camera.rotateX(Math.sin(s.jolt * 47) * 0.02 * quake);
          camera.rotateZ(Math.sin(s.jolt * 39 + 1) * 0.028 * quake);
          camera.position.y -= Math.sin(s.jolt * 31) * 0.03 * quake;
        }
      }
      if (!calm.matches) swingers.update(dt, s.roll);
      camera.setViewOffset(size.w, size.h, -now.sx, -now.sy, size.w, size.h);
      camera.updateMatrixWorld();
      ppi.update(dt, s.watch, s.view);
      sonar.update(s.watch, s.view.chosen, at === 'sonar');
      breakers.update(dt, s.watch?.power ?? null, s.watch?.time ?? 0);
      const flicker = 0.9 + 0.1 * Math.sin(performance.now() * 0.0024 * Math.PI);
      tube.intensity = (s.watch?.radiating === false || (s.watch && !hasRadar(s.watch.power, s.watch.time)) ? 0.12 : 0.42) * flicker;
      const pen = (pane: { pen: { x: number; y: number } | null }, g: typeof PLOT | typeof STATUS) => (pane.pen ? { x: g.x + (pane.pen.x - 0.5) * g.w, y: g.y + (0.5 - pane.pen.y) * g.h, z: g.z - 0.02 } : null);
      sailors[0].update(dt, pen(plot.pane, PLOT));
      sailors[1].update(dt, pen(status.pane, STATUS));
      rowMark.visible = !!s.row;
      if (s.row) {
        rowMark.scale.y = s.row.h * STATUS.h;
        rowMark.position.set(STATUS.x, STATUS.y + STATUS.h * (0.5 - s.row.v - s.row.h / 2), STATUS.z + 0.001);
      }
      hands[0]!.rotation.z = -(s.minutes / 720) * Math.PI * 2;
      hands[1]!.rotation.z = -(s.minutes / 60) * Math.PI * 2;
      if (s.battle !== battle) {
        battle = s.battle;
        room.light(night);
      }
      // Alarm: die Lampen pulsen rot
      if (s.alarm > 0) for (const { light, bulb } of bulbs) {
        const beat = 0.5 + 0.5 * Math.sin(s.alarm * 16);
        light.color.setHex(0xff3a22);
        light.intensity = 0.8 + 2.6 * beat;
        bulb.color.setHex(0xff4a30);
      } else if (bulbs[0]!.light.color.getHex() === 0xff3a22) room.light(night);
      // Treffer: der Strom fällt aus, flackert und kommt zurück
      const dead = s.jolt < 0.45 || (s.jolt > 0.62 && s.jolt < 0.74) || (s.jolt > 0.9 && s.jolt < 0.96);
      if (dead) {
        out = true;
        sky.intensity = 0.12;
        tube.intensity *= 0.2;
        for (const { light, bulb } of bulbs) {
          light.intensity = 0;
          bulb.color.setHex(0x241410);
        }
      } else if (out) {
        out = false;
        room.light(night);
      }
      // Licht ausgefallen: nur noch die Notlampe hinten rechts und was selbst leuchtet
      const gloom = !dead && s.alarm <= 0 && !!s.watch && !hasLights(s.watch.power);
      if (gloom) {
        dim = true;
        sky.intensity = 0.16;
        bulbs.forEach(({ light, bulb }, i) => {
          light.color.setHex(0xff6a3a);
          light.intensity = i === 3 ? 1.5 : 0;
          bulb.color.setHex(i === 3 ? 0xff8a5a : 0x241a14);
        });
      } else if (dim && !dead) {
        dim = false;
        room.light(night);
      }
      const spot = hot && hot !== at ? spots.get(hot) : undefined;
      glow += ((spot ? 1 : 0) - glow) * (1 - Math.exp(-dt * 14));
      hoverMark.visible = glow > 0.02;
      (hoverMark.material as MeshBasicMaterial).opacity = glow * 0.11;
      if (spot) {
        spot.mesh.updateWorldMatrix(true, false);
        spot.mesh.matrixWorld.decompose(hoverMark.position, hoverMark.quaternion, hoverMark.scale);
        hoverMark.scale.set(spot.w, spot.h, 1);
        hoverMark.translateZ(0.012);
      }
    }
  };
  void renderer;
  void BufferGeometry;
  room.light(false);
  return room;
}

const texture = (size: number, draw: (c: CanvasRenderingContext2D) => void): Texture => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.translate(size / 2, size / 2);
  draw(c);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
/** Peilring: Striche und Gradzahlen, gedruckt auf das helle Metall */
function bearingRing(): Texture {
  const R = 1024;
  const [r0, r1] = [(SCOPE.r + 0.02) / (SCOPE.r + 0.075), 1];
  return texture(R * 2, (c) => {
    c.strokeStyle = c.fillStyle = 'rgb(18 22 22 / 0.92)';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `400 58px ${LABEL}`;
    for (let d = 0; d < 360; d++) {
      const a = (d * Math.PI) / 180;
      const big = d % 10 === 0;
      const from = (r0 + 0.008) * R;
      c.lineWidth = big ? 6 : 3;
      c.beginPath();
      c.moveTo(Math.sin(a) * from, -Math.cos(a) * from);
      c.lineTo(Math.sin(a) * (from + (big ? 40 : d % 5 ? 16 : 26)), -Math.cos(a) * (from + (big ? 40 : d % 5 ? 16 : 26)));
      c.stroke();
      if (d % 30 === 0) {
        c.save();
        c.rotate(a);
        c.translate(0, -(r0 + 0.105) * R);
        c.fillText(String(d).padStart(3, '0'), 0, 0);
        c.restore();
      }
    }
    void r1;
  });
}
const roundMask = (): Texture => texture(256, (c) => {
  c.fillStyle = '#000';
  c.fillRect(-128, -128, 256, 256);
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(0, 0, 126, 0, 7);
  c.fill();
});
let face24: Texture | null = null;
/** Zifferblatt mit 24-Stunden-Ring innen */
function dialFace(): Texture {
  return (face24 ??= texture(512, (c) => {
    c.fillStyle = '#d9d6c6';
    c.beginPath();
    c.arc(0, 0, 254, 0, 7);
    c.fill();
    c.fillStyle = c.strokeStyle = '#181818';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      c.lineWidth = i % 5 ? 3 : 8;
      c.beginPath();
      c.moveTo(Math.sin(a) * 240, -Math.cos(a) * 240);
      c.lineTo(Math.sin(a) * (i % 5 ? 228 : 216), -Math.cos(a) * (i % 5 ? 228 : 216));
      c.stroke();
      if (i % 5) continue;
      c.font = `400 58px ${LABEL}`;
      c.fillText(String(i / 5 || 12), Math.sin(a) * 178, -Math.cos(a) * 178 + 4);
      c.font = `400 28px ${LABEL}`;
      c.fillText(String(i / 5 + 12), Math.sin(a) * 126, -Math.cos(a) * 126 + 2);
    }
  }));
}
