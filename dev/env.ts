/** Prüfseite für src/world/environment.ts. Steuerung über window.dev, damit Bilder wiederholbar sind. */
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Shape, Vector3 } from 'three';
import { waveHeight } from '../src/core/waves.ts';
import { createRenderer } from '../src/game/renderer.ts';
import { createEnvironment } from '../src/world/environment.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = createRenderer(canvas);
const scene = new Scene();
const camera = new PerspectiveCamera(60, 1, 0.3, 12000);

const gl = renderer.getContext();
const pixel = new Uint8Array(4);
/** wartet, bis die Grafikkarte wirklich fertig ist */
const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
finish();
const t0 = performance.now();
const env = createEnvironment(renderer, scene);
const t1 = performance.now();
finish();
const startMs = [Math.round(t1 - t0), Math.round(performance.now() - t0)];

/** Schiff-Ersatz: Kasten mit einfachem Aufbau */
const ship = new Group();
const material = new MeshStandardMaterial({ color: 0x7d858c, roughness: 0.62, metalness: 0.15 });
const add = (w: number, h: number, d: number, x: number, y: number) => {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, 0);
  mesh.castShadow = mesh.receiveShadow = true;
  ship.add(mesh);
};
scene.add(ship);

const state = { time: 40, x: 0, z: 0, heading: 0, length: 142, beam: 17, strength: 1, speed: 10, turn: 0, running: false };

/** Rumpf mit spitzem Bug statt Kasten */
function hull(length: number, beam: number, height: number): void {
  const shape = new Shape();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const bow = Math.max(0, (t * 2 - 1 - 0.25) / 0.75);
    if (i === 0) shape.moveTo(-0.5 * length, 0.5 * beam);
    else shape.lineTo((t - 0.5) * length, 0.5 * beam * (1 - bow * bow));
  }
  for (let i = 24; i >= 0; i--) {
    const t = i / 24;
    const bow = Math.max(0, (t * 2 - 1 - 0.25) / 0.75);
    shape.lineTo((t - 0.5) * length, -0.5 * beam * (1 - bow * bow));
  }
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -height * 0.32, 0);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  ship.add(mesh);
}

let pointed = false;
function build(length: number, beam: number, height: number): void {
  for (const child of [...ship.children]) {
    ship.remove(child);
    (child as Mesh).geometry.dispose();
  }
  state.length = length;
  state.beam = beam;
  if (pointed) hull(length, beam, height);
  else add(length, height, beam, 0, height * 0.18);
  if (length > 20) {
    add(length * 0.2, height * 0.9, beam * 0.7, length * 0.08, height * 1.1);
    add(length * 0.1, height * 0.6, beam * 0.6, -length * 0.2, height * 0.95);
    const mast = new Mesh(new CylinderGeometry(0.4, 0.9, height * 1.6, 12), material);
    mast.position.set(length * 0.06, height * 2.2, 0);
    mast.castShadow = true;
    ship.add(mast);
  }
}

function step(dt: number): void {
  state.time += dt;
  state.heading += state.turn * dt;
  state.x += Math.cos(state.heading) * state.speed * dt;
  state.z -= Math.sin(state.heading) * state.speed * dt;
  ship.position.set(state.x, waveHeight(state.x, state.z, state.time) * 0.5, state.z);
  ship.rotation.y = state.heading;
  env.setWake(state.x, state.z, state.heading, state.length, state.beam, state.strength);
  env.focusShadow(ship.position, state.length * 0.75 + 5);
  env.update(state.time, dt, camera);
}

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function render(): void {
  camera.updateMatrixWorld();
  env.update(state.time, 0, camera);
  renderer.render(scene, camera);
}

const at = new Vector3();
const dev = {
  env, state, camera, renderer, scene, startMs, build, step, render,
  /** Kamera hinstellen und auf einen Punkt richten */
  look(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 60) {
    camera.position.set(x, y, z);
    camera.up.set(0, 1, 0);
    if (Math.hypot(x - tx, z - tz) < 0.01) camera.up.set(0, 0, -1);
    camera.lookAt(at.set(tx, ty, tz));
    camera.fov = fov;
    camera.updateProjectionMatrix();
    render();
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  },
  /** Schiff eine Weile fahren lassen */
  sail(seconds: number, dt = 1 / 30) {
    for (let t = 0; t < seconds; t += dt) step(dt);
    render();
  },
  ship(length: number, beam: number, height: number, speed: number, bow = false) {
    pointed = bow;
    build(length, beam, height);
    Object.assign(state, { x: 0, z: 0, heading: 0, speed, turn: 0, strength: 1 });
    dev.sail(6);
  },
  /** mittlere Millisekunden pro Bild, Grafikkarte eingerechnet */
  bench(frames = 120) {
    const start = performance.now();
    for (let i = 0; i < frames; i++) {
      env.update(state.time + i / 60, 1 / 60, camera);
      renderer.render(scene, camera);
      finish();
    }
    return (performance.now() - start) / frames;
  }
};
Object.assign(window, { dev });

resize();
dev.ship(142, 17, 12, 10);
dev.look(0, 330, 1100, 0, 150, 0);
renderer.setAnimationLoop(() => {
  if (state.running) step(1 / 60);
  render();
});
