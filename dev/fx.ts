/**
 * Prüfseite der Effekte. Ohne Knöpfe steht die Zeit; Bilder entstehen über die Haken an window.fxdev.
 * Mit #live läuft die Zeit und die Knöpfe lösen Effekte aus.
 */
import {
  BoxGeometry, BufferGeometry, Color, DirectionalLight, Fog, FogExp2, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, BackSide, Vector3, CylinderGeometry
} from 'three';
import { WAVES_GLSL } from '../src/core/waves.ts';
import { createRenderer } from '../src/game/renderer.ts';
import { createFx } from '../src/world/fx.ts';
import { Particles } from '../src/world/fx-particles.ts';
import type { Emitter, EmitterKind } from '../src/contracts.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = createRenderer(canvas);
renderer.shadowMap.enabled = false;
renderer.info.autoReset = false;
const scene = new Scene();
const camera = new PerspectiveCamera(50, 1, 0.3, 9000);
const fogColor = new Color(0x4f5a63);
scene.fog = new FogExp2(fogColor, 0.00028);

const SUN = new Vector3(-0.5, 0.12, -0.85).normalize();
const sky = new Mesh(new SphereGeometry(8000, 48, 32), new ShaderMaterial({
  side: BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN } },
  vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 sun; varying vec3 d;
  void main(){ vec3 n = normalize(d); float h = n.y;
    vec3 c = mix(vec3(0.115,0.145,0.175), vec3(0.045,0.06,0.08), smoothstep(0.0, 0.5, h));
    float az = max(0.0, dot(normalize(n.xz), normalize(sun.xz)));
    c += vec3(0.75,0.36,0.13) * exp(-pow((h - 0.035) / 0.02, 2.0)) * pow(az, 6.0) * 0.6;
    c += vec3(0.3,0.16,0.08) * exp(-abs(h) * 9.0) * pow(az, 2.0) * 0.5;
    if (h < 0.0) c = vec3(0.08,0.1,0.12);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
}));
sky.frustumCulled = false;
scene.add(sky);
const sun = new DirectionalLight(0xffb070, 0.45);
sun.position.copy(SUN).multiplyScalar(1000);
scene.add(sun, new HemisphereLight(0x8fa3b5, 0x20272c, 3));

const time = { value: 0 };
const sea = new MeshStandardMaterial({ color: 0x1a242b, roughness: 0.62, metalness: 0 });
sea.onBeforeCompile = (s) => {
  s.uniforms.uT = time;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float uT;\n${WAVES_GLSL}\nvec3 wv;`)
    .replace('#include <beginnormal_vertex>', 'wv = waveAt(position.xz, uT); vec3 objectNormal = normalize(vec3(-wv.y, 1.0, -wv.z));')
    .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += wv.x;');
};
const plane = new PlaneGeometry(1600, 1600, 420, 420).rotateX(-Math.PI / 2);
const water = new Mesh(plane, sea);
water.frustumCulled = false;
scene.add(water);
const far = new Mesh(new PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x1c252b }));
far.position.y = -2.4;
scene.add(far);

const grey = new MeshStandardMaterial({ color: 0x4b545b, roughness: 0.8, metalness: 0.1 });
const ships: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
function ship(length: number, x = 0, z = 0): void {
  const b = length * 0.13;
  const box = (l: number, h: number, w: number, px: number, py: number): void => {
    const m = new Mesh(new BoxGeometry(l, h, w), grey);
    m.position.set(x + px, py, z);
    ships.push(m);
    scene.add(m);
  };
  box(length, length * 0.07 + 0.5, b, 0, length * 0.025);
  if (length > 20) {
    box(length * 0.3, length * 0.07, b * 0.75, 0, length * 0.09);
    box(length * 0.1, length * 0.06, b * 0.5, length * 0.05, length * 0.15);
    box(length * 0.008, length * 0.14, length * 0.008, length * 0.02, length * 0.22);
  }
}
const fx = createFx(scene);
let now = 0;
const DT = 1 / 60;
let each: ((t: number, dt: number) => void) | null = null;

function step(dt = DT): void {
  now += dt;
  each?.(now, dt);
  fx.update(now, dt, camera);
}
/** bis Zeit t rechnen */
function run(t: number): void {
  while (now < t - 1e-6) step(Math.min(DT, t - now));
}
function look(from: number[], to: number[], fov = 50): void {
  camera.fov = fov;
  camera.position.set(from[0]!, from[1]!, from[2]!);
  camera.lookAt(to[0]!, to[1]!, to[2]!);
  camera.updateMatrixWorld();
}
function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
function draw(): void {
  camera.updateProjectionMatrix();
  time.value = now;
  water.position.set(0, 0, 0);
  fx.update(now, 0, camera);
  renderer.render(scene, camera);
}
/** Kontaktbogen: zu jeder Zeit ein Feld */
function sheet(cols: number, rows: number, times: number[], aim?: (t: number) => void): void {
  const w = innerWidth / cols, h = innerHeight / rows;
  renderer.autoClear = true;
  renderer.setScissorTest(true);
  camera.aspect = w / h;
  times.forEach((t, i) => {
    run(t);
    aim?.(t);
    const x = (i % cols) * w, y = innerHeight - h - Math.floor(i / cols) * h;
    renderer.setViewport(x, y, w - 2, h - 2);
    renderer.setScissor(x, y, w - 2, h - 2);
    draw();
  });
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
}
/** Explosion der Grösse s, Blick auf Abstand dist · s gegen die Abendsonne */
function boom(s: number, water: boolean, opts: { dist?: number; y?: number; ship?: number; angle?: number; high?: number; times?: number[]; cols?: number } = {}): void {
  const { dist = 8, y = s * 0.3, angle = 0.35, high = 0.9 } = opts;
  if (opts.ship) ship(opts.ship);
  const at = new Vector3(0, y, 0);
  const d = dist * s;
  look([Math.sin(angle) * d, s * high + 2, Math.cos(angle) * d], [0, s * 1.15, 0]);
  now = 2;
  fx.update(now, 0, camera);
  fx.explosion(at, s, { water });
  const times = (opts.times ?? [0.05, 0.2, 0.6, 1.5, 4, 8]).map((t) => 2 + t);
  sheet(opts.cols ?? 3, Math.ceil(times.length / (opts.cols ?? 3)), times);
}

/** Wassersäule */
function drop(h: number, times = [0.1, 0.3, 0.6, 1, 1.6, 2.4], dist = 5): void {
  look([dist * h * 0.35, h * 0.35 + 2, dist * h], [0, h * 0.5, 0]);
  now = 2;
  fx.update(now, 0, camera);
  fx.splash(new Vector3(0, 0, 0), h);
  sheet(3, Math.ceil(times.length / 3), times.map((t) => 2 + t));
}
/** Rakete auf gerader Bahn; back/up/side = Platz der Kamera hinter ihr */
function fly(speed: number, seconds: number, back: number, up: number, side: number, fov = 60, ahead = 40): void {
  const body = new Mesh(new CylinderGeometry(0.28, 0.28, 4.5, 24).rotateX(Math.PI / 2), grey);
  scene.add(body);
  now = 2;
  const e = fx.emitter('trail', 1);
  const z0 = speed * seconds;
  each = (t, dt) => {
    const z = z0 - speed * (t - 2);
    const y = 60 + Math.sin(t * 0.9) * 6;
    void dt;
    body.position.set(0, y, z);
    e.position.set(0, y, z + 2.4);
    look([side, y + up, z + back], [0, y, z - ahead], fov);
  };
  run(2 + seconds);
}
const held: Emitter[] = [];
function burn(kind: EmitterKind, size: number, x: number, y: number, z: number, strength = 1): Emitter {
  const e = fx.emitter(kind, size);
  e.position.set(x, y, z);
  e.strength = strength;
  held.push(e);
  return e;
}
/** Unterschied im Bild mit und ohne Weglassen verdeckter Ballen: grösste Abweichung und Anteil > 8/255 */
function cullError(sabotage = false): object {
  const count = (): number => (scene.getObjectByName('fx-particles') as unknown as { geometry: { instanceCount: number } }).geometry.instanceCount;
  const gl = renderer.getContext();
  const w = canvas.width, h = canvas.height;
  const shoot = (): Uint8Array => {
    const px = new Uint8Array(w * h * 4);
    draw();
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px;
  };
  const a = shoot();
  const drawn = count();
  const proto = Particles.prototype as unknown as { cull: () => number };
  const old = proto.cull;
  // sabotage: lässt absichtlich 40 sichtbare weg, die Prüfung muss dann anschlagen
  proto.cull = () => (sabotage ? 40 : 0);
  const b = shoot();
  const all = count();
  let light = 0;
  for (let i = 0; i < a.length; i++) light += a[i]!;
  proto.cull = old;
  let worst = 0, many = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i]! - b[i]!);
    if (d > worst) worst = d;
    if (d > 8) many++;
  }
  return { worst, share: many / a.length, drawn, all, mean: light / a.length };
}
function stats(): object {
  renderer.info.reset();
  draw();
  const mesh = scene.getObjectByName('fx-particles') as unknown as { geometry: { instanceCount: number } };
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, particles: mesh.geometry.instanceCount };
}
/** CPU-Zeit von update() und Zeit bis die Grafikkarte fertig ist */
function measure(frames = 120): object {
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  let cpu = 0;
  let worst = 0;
  for (let i = 0; i < frames; i++) {
    const a = performance.now();
    step();
    const b = performance.now() - a;
    cpu += b;
    worst = Math.max(worst, b);
  }
  const wait = (on: boolean): number => {
    scene.getObjectByName('fx-particles')!.visible = on;
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const a = performance.now();
    for (let i = 0; i < 20; i++) renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return (performance.now() - a) / 20;
  };
  return { cpuMean: cpu / frames, cpuWorst: worst, frameWith: wait(true), frameWithout: wait(false), again: wait(true) };
}
Object.assign(window, {
  fxdev: {
    fx, drop, fly, scene, camera, renderer, look, run, draw, sheet, boom, burn, ship, stats, cullError, measure, step, resize, Vector3, Fog, held, CylinderGeometry, MeshStandardMaterial, Mesh,
    setNow: (t: number) => { now = t; }, now: () => now,
    onStep: (f: typeof each) => { each = f; }
  }
});
addEventListener('resize', () => { resize(); draw(); });
resize();
look([0, 12, 90], [0, 10, 0]);
draw();

if (location.hash === '#live') {
  ship(142);
  look([120, 34, 210], [0, 25, 0]);
  const bar = document.querySelector<HTMLElement>('#bar')!;
  bar.hidden = false;
  const button = (text: string, act: () => void): void => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = act;
    bar.append(b);
  };
  button('Explosion 4', () => fx.explosion(new Vector3(40, 1, 60), 4, { water: true }));
  button('Explosion 12', () => fx.explosion(new Vector3(0, 9, 8), 12));
  button('Explosion 28', () => fx.explosion(new Vector3(-20, 8, 4), 28, { water: true }));
  button('Wassersäule', () => fx.splash(new Vector3(50, 0, 70), 20));
  button('Brand', () => { burn('fire', 5, 20, 14, 4); burn('smoke', 5, 20, 17, 4); });
  button('Alles weg', () => fx.clear());
  let last = performance.now();
  renderer.setAnimationLoop((t) => {
    step(Math.min(0.1, Math.max(0, (t - last) / 1000)));
    last = t;
    time.value = now;
    renderer.render(scene, camera);
  });
}
