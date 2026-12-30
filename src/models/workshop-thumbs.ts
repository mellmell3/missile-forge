/** Werkstatt: Vorschaubilder der Teile für das Regal */
import {
  BufferAttribute, Color, DirectionalLight, Group, HalfFloatType, HemisphereLight, InstancedMesh, Matrix4, Mesh, NoBlending, type Object3D,
  OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture, Vector3, type WebGLRenderer, WebGLRenderTarget
} from 'three';
import { type Part, type PartId, PARTS, type Shelf } from '../core/parts.ts';
import { createPart } from './missiles.ts';
import { PI } from './workshop-room.ts';

export const DEG = PI / 180;
// ───────────────────────────── Vorschaubilder ─────────────────────────────

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** Alle Eckpunkte im Weltraum (matrixWorld muss stimmen); p wird wiederverwendet */
export function eachVertex(root: Object3D, visit: (p: Vector3) => void): void {
  const p = new Vector3();
  const m = new Matrix4();
  root.traverse((o) => {
    if (!(o instanceof Mesh) || o.name === 'flame') return;
    const pos = o.geometry.attributes.position as BufferAttribute;
    const copies = o instanceof InstancedMesh ? o.count : 1;
    for (let k = 0; k < copies; k++) {
      m.copy(o.matrixWorld);
      if (o instanceof InstancedMesh) {
        o.getMatrixAt(k, m);
        m.premultiply(o.matrixWorld);
      }
      for (let i = 0; i < pos.count; i++) visit(p.fromBufferAttribute(pos, i).applyMatrix4(m));
    }
  });
}
/** Blick je Fach: [Drehung, Neigung, Kippen im Bild] */
const VIEWS: Record<Shelf, readonly [number, number, number]> = {
  nose: [2.35, 0.32, 0.12], body: [2.42, 0.3, 0.62], wings: [2.42, 0.42, 0.1], engine: [-0.72, 0.3, 0.1], stage: [2.42, 0.36, 0.3]
};
/** kleinere Teile füllen etwas weniger Platz */
const FILL: Partial<Record<PartId, number>> = {
  'nose-1': 0.84, 'nose-3': 0.95, 'body-1': 0.8, 'body-2': 0.9, 'charge-1': 0.66, 'charge-2': 0.78, 'charge-3': 0.92, 'ballast-1': 0.6, 'brain-1': 0.66, 'fin-1': 0.84, 'fin-2': 0.92, 'engine-1': 0.84, 'engine-2': 0.94, 'split-1': 0.6, 'split-2': 0.7,
  'body-4': 0.9, 'seek-1': 0.64, 'seek-2': 0.68, 'seek-3': 0.64, 'seek-4': 0.62, 'seek-5': 0.64, 'body-5': 0.82, 'jam-1': 0.68, 'fin-4': 0.84, 'engine-7': 0.9
};
export function renderThumbnails(renderer: WebGLRenderer, env: Texture, size: number): Record<PartId, string> {
  const edge = Math.max(16, Math.round(size));
  const cell = Math.min(640, edge * 2);
  const cols = 4;
  const rows = Math.ceil(PARTS.length / cols);
  const scene = new Scene();
  scene.environment = env;
  scene.environmentIntensity = 1.3;
  const light = (hex: number, power: number, x: number, y: number, z: number) => {
    const l = new DirectionalLight(hex, power);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(0xfff1dd, 3.7, -2, 6, 6);
  light(0xa9cdf2, 5.5, -6, 3, -3.5);
  light(0xbfd6ee, 4.2, 6, 1.5, -4);
  scene.add(new HemisphereLight(0xaebccb, 0x39414a, 0.55));

  const shot = new WebGLRenderTarget(cell, cell, { type: HalfFloatType, samples: 4 });
  const sheet = new WebGLRenderTarget(cols * cell, rows * cell, { depthBuffer: false });
  // Tonwerte und sRGB von Hand, weil three das nur auf der Leinwand macht
  const develop = new ShaderMaterial({
    blending: NoBlending, depthTest: false, depthWrite: false,
    uniforms: { uShot: { value: shot.texture }, toneMappingExposure: { value: renderer.toneMappingExposure } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D uShot;
varying vec2 vUv;
#include <tonemapping_pars_fragment>
void main() {
  vec4 c = texture2D(uShot, vUv);
  vec3 rgb = ACESFilmicToneMapping(c.rgb / max(c.a, 0.001));
  rgb = mix(1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, rgb * 12.92, vec3(lessThanEqual(rgb, vec3(0.0031308))));
  gl_FragColor = vec4(rgb, c.a);
}`
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), develop);
  quad.frustumCulled = false;
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const oldTarget = renderer.getRenderTarget();
  const oldFace = renderer.getActiveCubeFace();
  const oldMip = renderer.getActiveMipmapLevel();
  const oldColor = renderer.getClearColor(new Color());
  const oldAlpha = renderer.getClearAlpha();
  const oldAuto = renderer.autoClear;
  renderer.setClearColor(0x000000, 0);

  const camera = new PerspectiveCamera();
  const distance = 9;
  camera.position.set(0, 0, distance);
  camera.updateMatrixWorld();
  PARTS.forEach((part, i) => {
    const object = createPart(part.id);
    const [yaw, pitch, roll] = VIEWS[part.shelf];
    const pose = new Group();
    pose.rotation.set(0, 0, roll);
    const tilt = new Group();
    tilt.rotation.set(pitch, yaw, 0);
    tilt.add(object);
    pose.add(tilt);
    scene.add(pose);
    scene.updateMatrixWorld(true);
    // Ausschnitt genau um das Teil legen
    let [l, r, b, t] = [9, -9, 9, -9];
    eachVertex(object, (p) => {
      const w = distance - p.z;
      l = Math.min(l, p.x / w);
      r = Math.max(r, p.x / w);
      b = Math.min(b, p.y / w);
      t = Math.max(t, p.y / w);
    });
    const half = (Math.max(r - l, t - b) / 2) * (1.05 / (FILL[part.id] ?? 1));
    const cx = (l + r) / 2;
    const cy = (b + t) / 2;
    const near = 1;
    camera.projectionMatrix.makePerspective((cx - half) * near, (cx + half) * near, (cy + half) * near, (cy - half) * near, near, 30, renderer.coordinateSystem);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.autoClear = true;
    renderer.setRenderTarget(shot);
    renderer.render(scene, camera);
    sheet.viewport.set((i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
    renderer.autoClear = false;
    renderer.setRenderTarget(sheet);
    renderer.render(quad, lens);
    pose.removeFromParent();
    (object.userData.dispose as () => void)();
  });

  const pixels = new Uint8Array(cols * cell * rows * cell * 4);
  renderer.readRenderTargetPixels(sheet, 0, 0, cols * cell, rows * cell, pixels);
  renderer.setRenderTarget(oldTarget, oldFace, oldMip);
  renderer.setClearColor(oldColor, oldAlpha);
  renderer.autoClear = oldAuto;

  const big = document.createElement('canvas');
  big.width = big.height = cell;
  const small = document.createElement('canvas');
  small.width = small.height = edge;
  const from = big.getContext('2d')!;
  const to = small.getContext('2d')!;
  to.imageSmoothingQuality = 'high';
  const image = from.createImageData(cell, cell);
  const out = {} as Record<PartId, string>;
  PARTS.forEach((part: Part, i) => {
    const x = (i % cols) * cell * 4;
    const y0 = Math.floor(i / cols) * cell;
    // Zeile 0 liegt in WebGL unten
    for (let y = 0; y < cell; y++) {
      const start = (y0 + cell - 1 - y) * cols * cell * 4 + x;
      image.data.set(pixels.subarray(start, start + cell * 4), y * cell * 4);
    }
    from.putImageData(image, 0, 0);
    to.clearRect(0, 0, edge, edge);
    to.drawImage(big, 0, 0, edge, edge);
    out[part.id] = small.toDataURL('image/png');
  });
  shot.dispose();
  sheet.dispose();
  develop.dispose();
  quad.geometry.dispose();
  return out;
}
