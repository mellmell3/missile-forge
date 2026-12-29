/**
 * Prüfseite für die Schiffe. Alles über window.ships, Zeit steht still, Bilder sind wiederholbar:
 *   ships.show([{ id, view, sink, at, hits, t }])  ein oder mehrere Felder nebeneinander
 *   ships.lineup()                                  alle sechs in einer Reihe
 */
import {
  AdditiveBlending, BackSide, Box3, Box3Helper, BufferAttribute, BufferGeometry, Color, DirectionalLight, FogExp2, Mesh, MeshStandardMaterial,
  NormalBlending, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, Scene, ShaderMaterial, SphereGeometry, Vector3, type Blending, type Texture
} from 'three';
import type { CreateEnvironment, CreateFx, Emitter, Environment, Fx, Ship } from '../src/contracts.ts';
import { SHIPS, shipById, type ShipId } from '../src/core/ships.ts';
import { WAVES_GLSL } from '../src/core/waves.ts';
import { createRenderer } from '../src/game/renderer.ts';
import { createShip } from '../src/models/ships.ts';
import { dressOf } from '../src/core/dress.ts';
import type { Act, Side } from '../src/core/duties.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = createRenderer(canvas);
const SUN = new Vector3(-0.62, 0.3, -0.72).normalize();
const FOG = new Color(0.115, 0.13, 0.15);

const SKY = /* glsl */ `
vec3 sky(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(vec3(0.30, 0.335, 0.375), vec3(0.085, 0.10, 0.125), smoothstep(0.0, 0.5, h));
  float toSun = max(0.0, dot(normalize(d.xz), normalize(vec2(${SUN.x.toFixed(3)}, ${SUN.z.toFixed(3)}))));
  float band = exp(-pow((h - 0.045) / 0.045, 2.0));
  c += vec3(1.25, 0.62, 0.27) * band * (0.12 + 0.88 * pow(toSun, 3.0));
  c *= 0.93 + 0.14 * sin(d.x * 7.0 + d.y * 18.0) * sin(d.z * 5.0 - d.y * 9.0);
  if (d.y < 0.0) c = mix(c, vec3(0.035, 0.045, 0.053), smoothstep(0.0, -0.08, d.y));
  return c;
}`;

function skyDome(): Mesh {
  const m = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; ${SKY} void main() { gl_FragColor = vec4(sky(normalize(d)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`
  });
  const mesh = new Mesh(new SphereGeometry(10, 48, 32), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

let envMap: Texture | null = null;
function environment(): Texture {
  if (envMap) return envMap;
  const s = new Scene();
  s.add(skyDome());
  const g = new PMREMGenerator(renderer);
  envMap = g.fromScene(s, 0, 0.1, 100).texture;
  g.dispose();
  return envMap;
}

function sea(time: { value: number }): Mesh {
  const g = new PlaneGeometry(1, 1, 340, 340).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // aussen gröber
    const f = (v: number): number => Math.sign(v) * (Math.abs(v * 2) ** 3.2 * 4200 + Math.abs(v) * 260);
    p.setXYZ(i, f(p.getX(i)), 0, f(p.getZ(i)));
  }
  const m = new MeshStandardMaterial({ color: 0x1b2a30, roughness: 0.16, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vSea;\n${WAVES_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 wv = waveAt(position.xz, uTime); vec3 objectNormal = normalize(vec3(-wv.y, 1.0, -wv.z));')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += wv.x; vSea = transformed;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vSea;')
      .replace('#include <normal_fragment_maps>', `
        float far = clamp(1.0 - length(vViewPosition) / 900.0, 0.0, 1.0);
        vec2 q = vSea.xz;
        vec2 r = vec2(sin(q.x * 1.3 + q.y * 0.7 + uTime * 2.1) + sin(q.x * 2.9 - q.y * 1.9 + uTime * 3.0) * 0.6 + sin(q.x * 0.53 + q.y * 0.31),
                      sin(q.y * 1.7 - q.x * 0.6 + uTime * 2.4) + sin(q.y * 3.3 + q.x * 1.4 + uTime * 3.3) * 0.6 + sin(q.y * 0.47 - q.x * 0.4));
        normal = normalize(normal + mat3(viewMatrix) * vec3(r.x, 0.0, r.y) * (0.03 + 0.05 * far));`);
  };
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Einfacher Ersatz für src/world/fx.ts: runde Teilchen, nur um Orte zu beurteilen */
function simpleFx(scene: Scene): Fx & { step(dt: number): void } {
  const MAX = 4000;
  interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; age: number; size: number; grow: number; kind: number; fall: number }
  const make = (blending: Blending): { list: P[]; points: Points } => {
    const g = new BufferGeometry();
    for (const [n, k] of [['position', 3], ['aLook', 3]] as const) g.setAttribute(n, new BufferAttribute(new Float32Array(MAX * k), k));
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending, uniforms: { h: { value: 800 } },
      vertexShader: 'attribute vec3 aLook; varying vec3 v; uniform float h; void main() { v = aLook; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(aLook.x * projectionMatrix[1][1] * h / max(0.1, -p.z), 1.0, 400.0); }',
      fragmentShader: `varying vec3 v; void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d);
        float t = v.y; int k = int(v.z + 0.5);
        vec3 c = k == 0 ? mix(vec3(2.6, 1.3, 0.3), vec3(0.8, 0.08, 0.0), t) : k == 1 ? vec3(0.028, 0.027, 0.027) : k == 2 ? vec3(0.42, 0.46, 0.5) : k == 3 ? vec3(3.0, 1.4, 0.4) : vec3(0.02);
        float o = k == 0 ? (1.0 - t) * 0.6 : k == 1 ? smoothstep(0.0, 0.15, t) * (1.0 - t) * 0.5 : k == 2 ? (1.0 - t) * 0.45 : 1.0 - t * t;
        gl_FragColor = vec4(c * (k == 0 || k == 3 ? a * o : 1.0), a * o);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    });
    const points = new Points(g, m);
    points.frustumCulled = false;
    points.renderOrder = blending === AdditiveBlending ? 6 : 5;
    scene.add(points);
    return { list: [], points };
  };
  const dark = make(NormalBlending);
  const light = make(AdditiveBlending);
  let seed = 1;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const add = (kind: number, at: Vector3, size: number, grow: number, life: number, v: number, up: number, fall = 0): void => {
    const layer = kind === 0 || kind === 3 ? light : dark;
    if (layer.list.length >= MAX) return;
    layer.list.push({
      x: at.x + (rnd() - 0.5) * size * 0.6, y: at.y + (rnd() - 0.5) * size * 0.4, z: at.z + (rnd() - 0.5) * size * 0.6,
      vx: (rnd() - 0.5) * 2 * v + 1.5, vy: up * (0.5 + rnd()), vz: (rnd() - 0.5) * 2 * v, life: life * (0.6 + rnd() * 0.8), age: 0, size, grow, kind, fall
    });
  };
  interface E { emitter: Emitter; kind: string; size: number; debt: number; on: boolean }
  const emitters: E[] = [];
  const step = (dt: number): void => {
    for (const e of emitters) {
      if (!e.on) continue;
      e.debt += dt * e.emitter.strength * (e.kind === 'fire' ? 26 : 12);
      while (e.debt > 1) {
        e.debt--;
        const at = e.emitter.position;
        if (e.kind === 'fire') add(0, at, e.size * 0.9, e.size * 0.2, 0.7, e.size * 0.4, e.size * 2.2);
        else if (e.kind === 'steam') add(2, at, e.size * 0.8, e.size * 0.9, 1.6, e.size * 0.6, e.size * 1.1);
        else add(1, at, e.size * 0.8, e.size * 0.9, 4, e.size * 0.35, e.size * 1.6);
      }
    }
    for (const layer of [dark, light]) {
      layer.list = layer.list.filter((p) => (p.age += dt) < p.life && p.y > -1);
      const [pos, look] = [layer.points.geometry.getAttribute('position'), layer.points.geometry.getAttribute('aLook')];
      layer.list.forEach((p, i) => {
        p.vy -= p.fall * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.size += p.grow * dt;
        pos.setXYZ(i, p.x, p.y, p.z);
        look.setXYZ(i, p.size, p.age / p.life, p.kind);
      });
      pos.needsUpdate = look.needsUpdate = true;
      layer.points.geometry.setDrawRange(0, layer.list.length);
    }
  };
  return {
    explosion(at, size) {
      for (let i = 0; i < 40; i++) add(0, at, size * 0.7, size, 0.9, size * 0.7, size * 0.5);
      for (let i = 0; i < 24; i++) add(1, at, size * 0.8, size * 0.6, 3, size * 0.35, size * 0.5);
    },
    chaff() {},
    splash(at, h) {
      for (let i = 0; i < 14; i++) add(2, at, h * 0.16, h * 0.2, 1, h * 0.3, h * 1.1, 9.8 * 0.6);
    },
    debris(at, count, size, spread) {
      for (let i = 0; i < count; i++) add(4, at, size, 0, 3, spread * 0.8, spread, 9.8);
    },
    tracer() {}, exhaust() {},
    muzzle() {}, flak() {},
    sparks(at, count, speed) {
      for (let i = 0; i < count; i++) add(3, at, 0.14, 0, 1.2, speed * 0.7, speed * 0.6, 9.8);
    },
    emitter(kind, size) {
      const e: E = { emitter: { position: new Vector3(0, -99, 0), strength: 1, soot: 0, stop: () => { e.on = false; } }, kind, size, debt: 0, on: true };
      emitters.push(e);
      return e.emitter;
    },
    step, update: (_t, dt) => step(dt), clear() {}, dispose() {}
  };
}

/** Echtes Meer und echte Effekte, falls schon vorhanden: await ships.real() */
interface RealWorld { createEnvironment: CreateEnvironment; createFx: CreateFx }
const found = import.meta.glob(['../src/world/environment.ts', '../src/world/fx.ts']);
let world: RealWorld | null = null;

type View = 'watch' | 'bow' | 'stern' | 'side' | 'far' | 'top' | 'cut' | 'cut2' | 'close' | 'front';
interface Shot {
  id: ShipId;
  view?: View;
  /** Rolle: Flagge, Geschütz, Netze */
  act?: Act;
  side?: Side;
  /** Kamera im Schiffsraum [x, y, z] und Blickpunkt, in Schiffslängen */
  cam?: [number, number, number];
  look?: [number, number, number];
  fov?: number;
  heading?: number;
  /** Zeitpunkt vor dem Treffer */
  t?: number;
  hits?: [number, number, number, number][];
  /** Sekunden nach dem Treffer, Sekunden nach dem Bruch */
  after?: number;
  sink?: number;
  /** false = ohne den Feuerball, den im Spiel battle.ts macht */
  boom?: boolean;
  at?: [number, number, number];
  boxes?: boolean;
  /** Winkel der Zuschauerkamera */
  angle?: number;
  fx?: boolean;
  light?: boolean;
}
interface Tile { scene: Scene; camera: PerspectiveCamera; ship?: Ship; time: { value: number }; env?: Environment | undefined; fx?: Fx }
let tiles: Tile[] = [];
let columns = 1;

const VIEWS: Record<View, { cam: [number, number, number]; look?: [number, number, number]; fov?: number }> = {
  bow: { cam: [0.78, 0.13, 0.72], fov: 42 }, stern: { cam: [-0.8, 0.16, 0.66], fov: 42 }, side: { cam: [0, 0.09, 1.05], fov: 50 },
  far: { cam: [0, 0, 0], fov: 50 }, watch: { cam: [0, 0, 0], fov: 56 }, top: { cam: [0.35, 0.75, 0.75], fov: 42 }, front: { cam: [1.15, 0.12, 0.12], fov: 42 },
  cut: { cam: [-0.42, 0.13, 0.34], look: [0.1, 0.02, 0], fov: 50 }, cut2: { cam: [0.42, 0.13, 0.34], look: [-0.1, 0.02, 0], fov: 50 },
  close: { cam: [0.26, 0.12, 0.3], look: [0.05, 0.04, 0], fov: 50 }
};

function basics(time: { value: number }, center: Vector3, radius: number): { scene: Scene; env?: Environment } {
  const scene = new Scene();
  if (world) {
    const env = world.createEnvironment(renderer, scene);
    env.focusShadow(center, radius);
    return { scene, env };
  }
  scene.environment = environment();
  scene.fog = new FogExp2(FOG.getHex(), 0.00042);
  scene.add(skyDome(), sea(time));
  const sun = new DirectionalLight(0xffc890, 2.1);
  sun.position.copy(center).addScaledVector(SUN, radius * 3);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: radius * 6 });
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  return { scene };
}

function tile(s: Shot, aspect: number): Tile {
  const def = shipById(s.id);
  const L = def.length;
  const time = { value: s.t ?? 5 };
  const { scene, env } = basics(time, new Vector3(), L * 0.75);
  const v = VIEWS[s.view ?? 'bow'];
  const camera = new PerspectiveCamera(s.fov ?? v.fov ?? 45, aspect, 0.3, 14000);
  const start = performance.now();
  const ship = createShip(s.id, s.act ? dressOf({ ship: s.id, act: s.act, side: s.side ?? 'hostile' }) : undefined);
  const made = performance.now() - start;
  scene.add(ship.group);
  const fx = world && s.fx !== false ? world.createFx(scene) : simpleFx(scene);
  const heading = s.heading ?? 0.35;
  function aim(): void {
    const [c, k] = [Math.cos(heading), Math.sin(heading)];
    const spot = (p: readonly number[]): Vector3 => new Vector3(c * p[0]! + k * p[2]!, p[1]!, -k * p[0]! + c * p[2]!);
    if (s.view === 'far') {
      camera.position.copy(spot([150, 70, 575]));
      camera.lookAt(0, ship.height * 0.2, 0);
    } else if (s.view === 'watch') {
      // wie die Zuschauerkamera im Spiel
      const r = L * 1.05 + 12;
      camera.fov = aspect < 1 ? 74 : 56;
      camera.updateProjectionMatrix();
      camera.position.copy(spot([r * Math.sin(s.angle ?? 0.35), r * 0.24 + 3, r * Math.cos(s.angle ?? 0.35)]));
      camera.lookAt(0, Math.min(8, L * 0.06) + r * (aspect < 1 ? -0.12 : 0.1), 0);
    } else {
      const wide = aspect < 1 ? 1 / Math.max(0.5, aspect) : 1;
      camera.position.copy(spot((s.cam ?? v.cam).map((q) => q * L * wide)));
      camera.lookAt(spot((s.look ?? v.look ?? [0, ship.height / L * 0.3, 0]).map((q) => q * L)));
    }
  }
  const run = (seconds: number): void => {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      time.value += 1 / 60;
      ship.place(0, 0, heading, time.value);
      ship.update(time.value, 1 / 60, fx);
      env?.setWake(0, 0, heading, L, def.beam, ship.sunk > 0 ? 0 : 0.7);
      env?.update(time.value, 1 / 60, camera);
      fx.update(time.value, 1 / 60, camera);
    }
  };
  aim();
  run(1 / 60);
  for (const h of s.hits ?? []) {
    ship.hit(new Vector3(h[0], h[1], h[2]), h[3], fx);
    run(0.2);
  }
  run(s.after ?? 0);
  if (s.sink !== undefined) {
    const at = s.at ?? [L * 0.05, 1, def.beam / 2];
    const before = performance.now();
    // wie im Spiel: Treffer, Feuerball, Bruch
    const p = ship.group.localToWorld(new Vector3(...at));
    ship.hit(new Vector3(...at), 0.4, fx);
    if (s.boom !== false) fx.explosion(p, 3 + L * 0.16, { water: true });
    ship.sink(new Vector3(...at), fx);
    console.log(`${s.id} sink() ${(performance.now() - before).toFixed(1)} ms`);
    run(s.sink);
  }
  if (s.fx === false) scene.traverse((o) => { if (o instanceof Points && o.parent === scene) o.visible = false; });
  if (s.boxes) for (const b of ship.boxes) ship.group.add(new Box3Helper(new Box3(new Vector3(...b.min), new Vector3(...b.max)), 0xff3020));
  const g = (ship.group.children[0]!.children[0] as Mesh).geometry;
  console.log(`${s.id}: ${made.toFixed(0)} ms, ${(g.index!.count / 3).toFixed(0)} Dreiecke, ${g.getAttribute('position').count} Punkte, Höhe ${ship.height.toFixed(1)}, Kästen ${ship.boxes.length}, sunk ${ship.sunk.toFixed(2)}`);
  return { scene, camera, ship, time, env, fx };
}

function clear(): void {
  for (const t of tiles) {
    t.ship?.dispose();
    t.fx?.dispose();
    t.env?.dispose();
  }
  tiles = [];
}

const api = {
  /** Echtes Meer und echte Effekte verwenden */
  async real(): Promise<boolean> {
    try {
      const parts = await Promise.all(Object.values(found).map((load) => load()));
      const all = Object.assign({}, ...(parts as object[])) as Partial<RealWorld>;
      if (all.createEnvironment && all.createFx) world = all as RealWorld;
    } catch (e) {
      console.log('nur Ersatz', String(e));
    }
    return world !== null;
  },
  show(shots: Shot[], cols = shots.length > 3 ? 2 : shots.length): number {
    clear();
    columns = cols;
    const rows = Math.ceil(shots.length / cols);
    const aspect = innerWidth / cols / (innerHeight / rows);
    tiles = shots.map((s) => tile(s, aspect));
    draw();
    return renderer.info.programs?.length ?? 0;
  },
  /** Alle sechs hintereinander von der Seite, gleicher Abstand */
  lineup(heading = 0.12, distance = 620, up = 34): void {
    clear();
    columns = 1;
    const time = { value: 6 };
    const { scene, env } = basics(time, new Vector3(0, 0, 0), 230);
    const ships: Ship[] = [];
    const gap = 12;
    const total = SHIPS.reduce((n, d) => n + d.length + gap, -gap);
    let x = -total / 2;
    for (const d of SHIPS) {
      const ship = createShip(d.id);
      const at = x + d.length / 2;
      ship.place(at * Math.cos(heading), -at * Math.sin(heading), heading, time.value);
      ship.update(time.value, 1 / 60, simpleFx(scene));
      scene.add(ship.group);
      ships.push(ship);
      x += d.length + gap;
    }
    const aspect = innerWidth / innerHeight;
    const camera = new PerspectiveCamera((Math.atan((total * 0.53) / distance / aspect) * 360) / Math.PI, aspect, 1, 14000);
    camera.position.set(Math.sin(heading) * distance, up, Math.cos(heading) * distance);
    camera.lookAt(0, 9, 0);
    env?.update(time.value, 1 / 60, camera);
    tiles = [{ scene, camera, time, env, ship: { ...ships[0]!, dispose: () => ships.forEach((s) => s.dispose()) } as Ship }];
    draw();
  },
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs?.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
  /** Kosten je Schiff allein in der Szene: Zeichenaufrufe (mit Schatten), Rechenzeit, was nach dispose() übrig bleibt */
  cost() {
    api.clear();
    const memory = renderer.info.memory;
    const rows: string[] = [];
    for (const d of SHIPS) {
      const before = [memory.geometries, memory.textures];
      const scene = new Scene();
      const light = new DirectionalLight(0xffffff, 1);
      light.position.set(100, 80, 60);
      light.castShadow = true;
      const far = d.length;
      Object.assign(light.shadow.camera, { left: -far, right: far, top: far, bottom: -far, far: 600 });
      scene.add(light);
      const camera = new PerspectiveCamera(50, 1.5, 1, 5000);
      camera.position.set(d.length, d.length * 0.3, d.length);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera); // wie im Spiel: Szene läuft schon, bevor das Schiff kommt
      const ship = createShip(d.id);
      scene.add(ship.group);
      const quiet = { emitter: () => ({ position: new Vector3(), strength: 1, soot: 0, stop() {} }), explosion() {}, debris() {}, sparks() {}, splash() {} } as unknown as Fx;
      const run = (from: number, steps: number): number => {
        const start = performance.now();
        for (let i = 0; i < steps; i++) {
          ship.place(0, 0, 0.3, from + i / 60);
          ship.update(from + i / 60, 1 / 60, quiet);
        }
        return (performance.now() - start) / steps;
      };
      const count = (): string => {
        const start = performance.now();
        renderer.render(scene, camera);
        return `${renderer.info.render.calls} Aufrufe ${renderer.info.render.triangles} Dreiecke ${renderer.info.programs!.length} Programme ${(performance.now() - start).toFixed(1)} ms`;
      };
      const calm = run(0, 300);
      const whole = count();
      ship.hit(new Vector3(0, 1, d.beam / 2), 0.4, quiet);
      ship.sink(new Vector3(0, 1, d.beam / 2), quiet);
      const busy = run(5, 60);
      const broken = count();
      ship.dispose();
      light.shadow.map?.dispose();
      rows.push(`${d.id}: ganz ${whole} | bricht ${broken} | Schritt ${calm.toFixed(3)}/${busy.toFixed(3)} ms | übrig ${memory.geometries - before[0]!} Netze ${memory.textures - before[1]!} Texturen`);
    }
    console.log(rows.join('\n'));
  },
  clear
};
declare global { interface Window { ships: typeof api } }
window.ships = api;

function draw(): void {
  const [w, h] = [innerWidth, innerHeight];
  renderer.setSize(w, h, false);
  renderer.setScissorTest(true);
  const rows = Math.max(1, Math.ceil(tiles.length / columns));
  tiles.forEach((t, i) => {
    const [tw, th] = [w / columns, h / rows];
    const [x, y] = [(i % columns) * tw, h - (Math.floor(i / columns) + 1) * th];
    renderer.setViewport(x, y, tw - 2, th - 2);
    renderer.setScissor(x, y, tw - 2, th - 2);
    t.env?.update(t.time.value, 0, t.camera);
    renderer.render(t.scene, t.camera);
  });
}
renderer.setAnimationLoop(draw);
if (!location.search.includes('leer')) api.show([{ id: 'trawler' }]);
