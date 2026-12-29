/** Seitenriss des eigenen Schiffs als Tuschezeichnung: Kanten aus dem echten 3D-Modell, durchsichtiger Grund */
import { DoubleSide, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { Refits } from '../core/refit.ts';
import { createOwnShip } from '../models/own-ship.ts';

/** Ausschnitt in Metern: Bug rechts, Wasserlinie auf 0 */
export const FRAME = { left: -64, right: 64, low: -8, high: 38 } as const;
const W = 2304;
const H = Math.round((W * (FRAME.high - FRAME.low)) / (FRAME.right - FRAME.left));

/** Ein Blick von der Seite: rgb = Richtung der Fläche, a = Tiefe */
function shoot(renderer: WebGLRenderer, refits: Refits): Uint8Array {
  const ship = createOwnShip(refits);
  // Startgerät und Feuerleitradare schauen nach achtern
  ship.aim(Math.PI / 2, -Math.PI);
  const scene = new Scene();
  scene.add(ship.group);
  // Lampen sind keine Kanten
  ship.group.traverse((o) => { if ((o as { isPoints?: boolean }).isPoints) o.visible = false; });
  const ink = new ShaderMaterial({
    side: DoubleSide,
    vertexShader: 'varying vec3 vN; varying float vZ; void main() { vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vZ = p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN; varying float vZ; void main() { gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, clamp((vZ + 60.0) / 60.0, 0.02, 1.0)); }'
  });
  scene.overrideMaterial = ink;
  // Weltursprung ist das Startgerät: der Schiffsraum liegt 42 m daneben
  const shift = 42;
  const camera = new OrthographicCamera(FRAME.left + shift, FRAME.right + shift, FRAME.high, FRAME.low, 1, 120);
  camera.position.z = 40;
  const target = new WebGLRenderTarget(W, H);
  const pixels = new Uint8Array(W * H * 4);
  const clear = renderer.getClearAlpha();
  const auto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(target);
  renderer.setClearAlpha(0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(clear);
  renderer.shadowMap.autoUpdate = auto;
  target.dispose();
  ink.dispose();
  ship.dispose();
  return pixels;
}
const NEAR = [4, W * 4, W * 4 + 4, -4, -W * 4] as const;
/** Strichstärke 0…1 an diesem Punkt */
function edge(px: Uint8Array, i: number): number {
  const a = px[i + 3]!;
  let ink = 0;
  for (const d of NEAR) {
    const j = i + d;
    const b = px[j + 3]!;
    if (!a !== !b) return 1;
    if (!a) continue;
    const bend = Math.abs(px[i]! - px[j]!) + Math.abs(px[i + 1]! - px[j + 1]!) + Math.abs(px[i + 2]! - px[j + 2]!);
    ink = Math.max(ink, Math.min(0.8, (bend - 46) / 120), Math.min(0.9, (Math.abs(a - b) - 2) / 5));
  }
  return ink;
}

/** das Schiff ab Werft, einmal gerechnet */
let plain: Uint8Array | null = null;
/** Seitenriss; was die Werft geändert hat, steht wie auf alten Umbauplänen in Rot */
export function shipLines(renderer: WebGLRenderer, refits: Refits = {}): HTMLCanvasElement {
  plain ??= shoot(renderer, {});
  const now = Object.keys(refits).length ? shoot(renderer, refits) : plain;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(W, H);
  const out = image.data;
  for (let y = 1; y < H - 1; y++) {
    const water = FRAME.high - (y / H) * (FRAME.high - FRAME.low) < 0;
    for (let x = 1; x < W - 1; x++) {
      const i = ((H - 1 - y) * W + x) * 4;
      const a = now[i + 3]!;
      const ink = edge(now, i);
      if (!a && !ink) continue;
      const o = (y * W + x) * 4;
      const fresh = now !== plain && (Math.abs(a - plain[i + 3]!) > 1 || Math.abs(now[i]! - plain[i]!) + Math.abs(now[i + 1]! - plain[i + 1]!) + Math.abs(now[i + 2]! - plain[i + 2]!) > 12);
      // Flächen leicht getönt, damit das Schiff auf dem Papier steht; unter Wasser dunkler
      const tone = a ? (water ? 0.2 : 0.07 + 0.1 * (1 - now[i + 1]! / 255)) : 0;
      out[o] = fresh ? 168 : 40;
      out[o + 1] = fresh ? 48 : 45;
      out[o + 2] = fresh ? 31 : 48;
      out[o + 3] = 255 * Math.min(1, tone + Math.max(0, ink) * 0.86);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
