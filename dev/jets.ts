/** Prüfseite: Trägerflugzeuge in der echten Umgebung auf 330 m Höhe. Steuerung über window.api. */
import { Group, Mesh, PerspectiveCamera, Scene, Vector3, type BufferGeometry } from 'three';
import type { Jet, Missile } from '../src/contracts.ts';
import type { JetTier } from '../src/core/jets.ts';
import { design as load } from './design.ts';
import { createRenderer } from '../src/game/renderer.ts';
import { createFlanker, createHauler, createJet as create } from '../src/models/jets.ts';
import { createMissile, RADIUS } from '../src/models/missiles.ts';
import { createEnvironment } from '../src/world/environment.ts';
/** 6 = Su-33 des Gegners, 7 = Transporter */
const createJet = (t: number) => (t === 6 ? createFlanker() : t === 7 ? createHauler() : create(t as JetTier));

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = createRenderer(canvas);
const scene = new Scene();
const camera = new PerspectiveCamera(56, 1, 0.1, 14000);
const env = createEnvironment(renderer, scene);
/** Flugzeug mit angehängter Rakete; dreht sich für andere Sonnenstände */
const plane = new Group();
plane.position.set(0, 330, 0);
scene.add(plane);
let jet: Jet | null = null;
let missile: Missile | null = null;
let tier: JetTier = 1;

/** Kameraorte im Raum des Flugzeugs: Ort, Blickpunkt, Bildwinkel */
const VIEWS: Record<string, [number[], number[], number?]> = {
  back: [[4.2, 2.4, 19], [0.4, -0.3, -4]],
  low: [[4.5, -2.6, 18], [0.6, -0.2, -4]],
  far: [[6, 3.5, 24], [0.5, 0, -6]],
  near: [[3.4, 0.6, 14], [0.8, -0.5, -4]],
  front: [[11, 3, -13], [0, 0, 0], 50],
  side: [[21, 1, 0], [0, 0.3, 0], 42],
  top: [[0.01, 24, 0], [0, 0, 0], 45],
  below: [[5, -16, 9], [0, 0, 0], 50],
  high: [[-9, 9, 13], [0, 0, 0], 48],
};
/** Nahaufnahmen je Flugzeug: Ort und Blickpunkt */
const CLOSE: Record<JetTier, Record<string, [number[], number[], number?]>> = {
  0: {
    cockpit: [[2.6, 2.3, -0.6], [0, 0.9, -1.2], 40], intake: [[2.4, 0.8, -8.2], [0, 0, -4.4], 40],
    nozzle: [[3.4, 1.6, 9.6], [0, 0.6, 5.4], 40], pylon: [[4.8, -1.2, 5.6], [1.9, -0.75, 0], 40]
  },
  1: {
    cockpit: [[2.3, 1.9, -0.1], [0, 0.85, -2.1], 40], intake: [[4.2, 0.9, -6.2], [0.9, -0.3, -1], 40],
    nozzle: [[2.8, -0.6, 7.4], [0, 0, 3.4], 40], pylon: [[4.6, -1.2, 5.4], [1.9, -0.75, 0], 40]
  },
  2: {
    cockpit: [[2.4, 2.1, -0.6], [0, 0.7, -2.9], 40], intake: [[3.2, 0.7, -5.6], [0.7, 0, -1.6], 40],
    nozzle: [[2.1, 1.1, 10.4], [0, 0.2, 6], 40], pylon: [[5.2, -1.0, 7], [2.1, -0.4, 1], 40]
  },
  3: {
    cockpit: [[2.6, 2.6, -2.0], [0, 0.8, -4.8], 40], intake: [[4.6, 0.3, -6.4], [1.2, -0.3, -2], 40],
    nozzle: [[2.6, 1.6, 12], [0.1, 0.1, 6.8], 40], pylon: [[6.4, -1.4, 8], [2.8, -0.6, 1.4], 40]
  },
  4: {
    cockpit: [[2.6, 2.6, -2.0], [0, 0.8, -4.8], 40], intake: [[4.6, 0.3, -6.4], [1.2, -0.3, -2], 40],
    nozzle: [[2.6, 1.6, 12], [0.1, 0.1, 6.8], 40], pylon: [[6.4, -1.4, 8], [2.8, -0.6, 1.4], 40]
  },
  5: {
    cockpit: [[2.6, 2.4, -1.6], [0, 0.8, -4.4], 40], intake: [[4.6, 0.6, -7.6], [1.3, 0, -3.2], 40],
    nozzle: [[2.8, 1.4, 11], [0, 0.1, 5.8], 40], pylon: [[3.6, -2.6, 5.4], [0, -0.9, 0.6], 44]
  }
};

function fit(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
}
function draw(): void {
  fit();
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  plane.updateMatrixWorld(true);
  env.focusShadow(plane.position, 13);
  env.update(40, 0, camera);
  renderer.render(scene, camera);
}
const v = new Vector3();
const api = {
  renderer, scene, camera, plane, env, VIEWS,
  get jet() { return jet; },
  /** Flugzeug wechseln; code = Raketenteile wie «4313», leer = ohne */
  set(t: JetTier, code = '1111', o: { throttle?: number; bay?: number; roll?: number; pitch?: number; yaw?: number; time?: number; bank?: number } = {}) {
    missile?.dispose();
    jet?.dispose();
    tier = t;
    jet = createJet(t);
    plane.add(jet.group);
    missile = null;
    if (code) {
      missile = createMissile(load(code));
      missile.group.position.copy(jet.hardpoint);
      missile.group.position.y -= RADIUS;
      plane.add(missile.group);
    }
    jet.setThrottle(o.throttle ?? 0.8, o.time ?? 1.234);
    jet.steer(o.roll ?? 0, o.pitch ?? 0);
    jet.setBay(o.bay ?? 1);
    plane.rotation.set(0, o.yaw ?? 0, o.bank ?? 0, 'YXZ');
  },
  /** Kamera: Name oder [Ort, Blickpunkt, Bildwinkel] im Raum des Flugzeugs */
  look(view: string | [number[], number[], number?]) {
    const [p, q, fov] = typeof view === 'string' ? CLOSE[tier]?.[view] ?? VIEWS[view]! : view;
    fit();
    camera.fov = fov ?? (camera.aspect < 1 ? 74 : 56);
    plane.updateMatrixWorld(true);
    camera.position.copy(plane.localToWorld(v.set(p[0]!, p[1]!, p[2]!)));
    camera.up.set(0, 1, 0);
    if (Math.abs(p[0]! - q[0]!) + Math.abs(p[2]! - q[2]!) < 0.1) camera.up.set(0, 0, -1);
    camera.lookAt(plane.localToWorld(v.set(q[0]!, q[1]!, q[2]!)));
    draw();
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  },
  /** Kacheln mehrerer Ansichten in einem Bild */
  tiles(list: (string | [number[], number[], number?])[], cols: number) {
    fit();
    const rows = Math.ceil(list.length / cols);
    const w = innerWidth / cols;
    const h = innerHeight / rows;
    renderer.setScissorTest(true);
    list.forEach((view, i) => {
      const x = (i % cols) * w;
      const y = innerHeight - (Math.floor(i / cols) + 1) * h;
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      const [p, q, fov] = typeof view === 'string' ? CLOSE[tier]?.[view] ?? VIEWS[view]! : view;
      camera.aspect = w / h;
      camera.fov = fov ?? 56;
      plane.updateMatrixWorld(true);
      camera.position.copy(plane.localToWorld(v.set(p[0]!, p[1]!, p[2]!)));
      camera.up.set(0, 1, 0);
      if (Math.abs(p[0]! - q[0]!) + Math.abs(p[2]! - q[2]!) < 0.1) camera.up.set(0, 0, -1);
      camera.lookAt(plane.localToWorld(v.set(q[0]!, q[1]!, q[2]!)));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      env.focusShadow(plane.position, 13);
      env.update(40, 0, camera);
      renderer.render(scene, camera);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
  },
  stats() {
    if (!jet) return null;
    const out: Record<string, unknown> = { tier, length: jet.length, span: jet.span, hardpoint: jet.hardpoint.toArray() };
    const box = { min: [9, 9, 9], max: [-9, -9, -9] };
    jet.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const g = o.geometry as BufferGeometry;
      out[o.name] = { tris: g.index!.count / 3, verts: g.attributes.position!.count };
      if (o.name !== 'skin') return;
      const p = g.attributes.position!;
      let bad = 0;
      for (let i = 0; i < p.count; i++) {
        const a = [p.getX(i), p.getY(i), p.getZ(i)];
        if (a.some((x) => !Number.isFinite(x))) bad++;
        for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k]!, a[k]!); box.max[k] = Math.max(box.max[k]!, a[k]!); }
      }
      out.bad = bad;
    });
    out.size = box.max.map((x, k) => +(x - box.min[k]!).toFixed(2));
    out.box = [box.min.map((x) => +x.toFixed(2)), box.max.map((x) => +x.toFixed(2))];
    return out;
  },
  /** Bauzeit; der erste Aufruf nach dem Laden zeigt den kalten Fall */
  time(t: JetTier) {
    const a = performance.now();
    const j = createJet(t);
    const b = performance.now();
    j.dispose();
    return +(b - a).toFixed(1);
  }
};
Object.assign(window, { api, renderer });
document.title = 'bereit';
