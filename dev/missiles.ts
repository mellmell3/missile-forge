/** Prüfseite: Teile und Raketen in einfachem Studiolicht, Flug mit Flamme, Blick aus der Spitze. */
import {
  BackSide, Color, DirectionalLight, FogExp2, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, type Object3D
} from 'three';
import type { Missile } from '../src/contracts.ts';
import { PARTS, SLOTS, partsOf, type Loadout, type PartId } from '../src/core/parts.ts';
import { createRenderer } from '../src/game/renderer.ts';
import { createMissile, createPart } from '../src/models/missiles.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = createRenderer(canvas);
const scene = new Scene();
const camera = new PerspectiveCamera(30, 1, 0.1, 5000);

// Abendhimmel als Ersatz für die echte Umgebung
const sky = new Mesh(new SphereGeometry(2000, 48, 32), new ShaderMaterial({
  side: BackSide, depthWrite: false,
  vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d); float h = n.y;
    vec3 c = mix(vec3(0.20,0.25,0.31), vec3(0.075,0.095,0.12), smoothstep(0.0, 0.6, h));
    c = c * 0.6 + vec3(0.34,0.15,0.06) * exp(-pow((h-0.02)*22.0, 2.0)) * (0.35 + 0.65*smoothstep(-0.2,1.0,-n.z));
    c = mix(c, vec3(0.035,0.047,0.058), smoothstep(0.0,-0.02,h));
    gl_FragColor = vec4(c,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
}));
const skyScene = new Scene();
skyScene.add(sky);
const box = (x: number, y: number, z: number, w: number, h: number, power: number, hex: number) => {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(power), side: 2 }));
  m.position.set(x, y, z);
  m.lookAt(0, 0, 0);
  skyScene.add(m);
};
box(0, 40, 10, 40, 14, 5, 0xdfe8f2);
box(-45, 8, -20, 10, 30, 4, 0x9fc0e0);
const pmrem = new PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(skyScene, 0.02, 0.1, 4000).texture;
const key = new DirectionalLight(0xfff0dc, 2.6);
key.position.set(4, 8, 6);
const rim = new DirectionalLight(0x9cc0e8, 2.2);
rim.position.set(-6, 3, -7);
scene.add(key, rim, new HemisphereLight(0x8fa0b0, 0x20242a, 0.4));

let show: Object3D[] = [];
let missiles: Missile[] = [];
function clear(): void {
  for (const o of show) { o.removeFromParent(); (o.userData.dispose as (() => void) | undefined)?.(); }
  for (const m of missiles) m.dispose();
  show = [];
  missiles = [];
}
const holder = (o: Object3D, x: number, y: number, yaw: number, pitch: number): Group => {
  const g = new Group();
  g.rotation.set(pitch, yaw, 0, 'XYZ');
  g.position.set(x, y, 0);
  g.add(o);
  scene.add(g);
  show.push(g);
  g.userData.dispose = o.userData.dispose;
  return g;
};
function draw(): void {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
const load = (n: string): Loadout => ({
  nose: `nose-${n[0]}` as PartId, body: `body-${n[1]}` as PartId, wings: `wings-${n[2]}` as PartId, engine: `engine-${n[3]}` as PartId
});

const api = {
  renderer, scene, camera,
  /** ein Teil gross */
  part(id: PartId, yaw = -0.7, pitch = 0.35, dist = 6) {
    clear();
    scene.background = new Color(0x11161b);
    holder(createPart(id), 0, 0, yaw, pitch);
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    draw();
  },
  /** Kacheln: [Teil oder Code, yaw, pitch, Abstand, x, y] */
  tiles(list: [string, number, number, number, number?, number?][], cols: number) {
    clear();
    scene.background = new Color(0x171d23);
    const rows = Math.ceil(list.length / cols);
    const w = innerWidth / cols;
    const h = innerHeight / rows;
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.setScissorTest(true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    list.forEach(([name, yaw, pitch, dist, x = 0, y = 0], i) => {
      let o: Object3D;
      let m: Missile | null = null;
      if (/^\d/.test(name)) { m = createMissile(load(name)); o = m.group; } else o = createPart(name as PartId);
      const g = holder(o, 0, 0, yaw, pitch);
      camera.position.set(x, y, dist);
      camera.lookAt(x, y, 0);
      const vx = (i % cols) * w;
      const vy = innerHeight - (Math.floor(i / cols) + 1) * h;
      renderer.setViewport(vx, vy, w, h);
      renderer.setScissor(vx, vy, w, h);
      renderer.render(scene, camera);
      g.removeFromParent();
      m?.dispose();
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
  },
  row(slot: 'nose' | 'body' | 'wings' | 'engine', yaw = -0.7, pitch = 0.35, gap = 1.6, dist = 11) {
    clear();
    scene.background = new Color(0x11161b);
    const list = partsOf(slot);
    list.forEach((p, i) => holder(createPart(p.id), (i - (list.length - 1) / 2) * gap, 0, yaw, pitch));
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    draw();
  },
  missile(code: string, yaw = 1.1, pitch = 0.15, dist = 12, x = 0, y = 0) {
    clear();
    scene.background = new Color(0x1d242b);
    const m = createMissile(load(code));
    missiles.push(m);
    holder(m.group, 0, 0, yaw, pitch);
    camera.position.set(0, 0, dist);
    camera.lookAt(x, y, 0);
    draw();
    return { length: m.length, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  },
  six(codes = ['1111', '2221', '3232', '4333', '2313', '4122'], yaw = 1.15, pitch = 0.2) {
    clear();
    scene.background = new Color(0x1d242b);
    codes.forEach((c, i) => {
      const m = createMissile(load(c));
      missiles.push(m);
      holder(m.group, (i % 2 ? 1 : -1) * 3.2, 2.6 - Math.floor(i / 2) * 2.6, yaw, pitch);
    });
    camera.position.set(0, 0, 17);
    camera.lookAt(0, 0, 0);
    draw();
  },
  /** Flug von hinten; at = Kameraort relativ zur Rakete */
  flight(code: string, thrust = 1, time = 1.234, at = [0.9, 1.5, 9.5], fov = 45, steer = [0, 0], look = [0, 0, -6]) {
    clear();
    scene.background = null;
    scene.add(sky);
    scene.fog = new FogExp2(0x39444e, 0.0004);
    const m = createMissile(load(code));
    missiles.push(m);
    m.setThrust(thrust, time);
    m.steer(steer[0]!, steer[1]!);
    scene.add(m.group);
    camera.fov = fov;
    camera.position.set(at[0]!, at[1]!, at[2]!);
    camera.lookAt(new Vector3(look[0], look[1], look[2]));
    draw();
    scene.fog = null;
    camera.fov = 30;
    sky.removeFromParent();
  },
  noseView(code: string) {
    clear();
    scene.background = null;
    scene.add(sky);
    const m = createMissile(load(code));
    missiles.push(m);
    scene.add(m.group);
    camera.position.copy(m.noseCamera);
    camera.rotation.set(0, 0, 0);
    draw();
    sky.removeFromParent();
  },
  /** Alle 108 Kombinationen: Länge, Kamera, Anschlüsse; Speicher vor/nach */
  check() {
    clear();
    draw();
    const before = { ...renderer.info.memory };
    const bad: string[] = [];
    let min = 99;
    let max = 0;
    let ms = 0;
    for (const n of partsOf('nose')) for (const b of partsOf('body')) for (const w of partsOf('wings')) for (const e of partsOf('engine')) {
      const t = performance.now();
      const m = createMissile({ nose: n.id, body: b.id, wings: w.id, engine: e.id });
      ms = Math.max(ms, performance.now() - t);
      min = Math.min(min, m.length);
      max = Math.max(max, m.length);
      scene.add(m.group);
      m.group.updateMatrixWorld(true);
      let front = 99;
      let back = -99;
      const p = new Vector3();
      m.group.traverse((o) => {
        if (!(o instanceof Mesh) || o.name === 'flame') return;
        const pos = o.geometry.attributes.position!;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i);
          if (o.name !== 'fins') p.applyMatrix4(o.matrixWorld);
          else p.z += o.getWorldPosition(new Vector3()).z;
          front = Math.min(front, p.z);
          back = Math.max(back, p.z);
        }
      });
      const code = [n.id, b.id, w.id, e.id].join(' ');
      if (front <= m.noseCamera.z + 0.05) bad.push(`${code}: vor der Kamera ${front}`);
      if (Math.abs(front + m.length / 2) > 0.002 || Math.abs(back - m.length / 2) > 0.01) bad.push(`${code}: Länge ${front} ${back} ${m.length}`);
      renderer.render(scene, camera);
      m.dispose();
      m.dispose();
    }
    draw();
    return { bad: bad.slice(0, 6), badCount: bad.length, min, max, slowest: ms, before, after: { ...renderer.info.memory } };
  },
  /** Zündet eine zweite Rakete ohne neu zu übersetzen? Eine andere bleibt dabei am Leben. */
  ignite() {
    clear();
    const keep = createMissile(load('1111'));
    const gl = renderer.getContext();
    const one = new Uint8Array(4);
    const log = [];
    for (let i = 0; i < 3; i++) {
      const m = createMissile(load('4333'));
      scene.add(m.group);
      m.setThrust(1, 1);
      const t = performance.now();
      renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
      log.push(+(performance.now() - t).toFixed(1));
      m.dispose();
    }
    const flames = renderer.info.programs!.filter((p) => p.name === 'flame').length;
    keep.dispose();
    return { firstRenderMs: log, flamePrograms: flames };
  },
  time() {
    const t = performance.now();
    const m = createMissile(load('4333'));
    const a = performance.now() - t;
    m.dispose();
    return a;
  }
};
Object.assign(window, { api, PARTS, SLOTS });
api.missile('1111');
document.title = 'bereit';
