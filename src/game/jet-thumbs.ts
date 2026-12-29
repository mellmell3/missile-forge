import { Box3, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { jetByTier, type JetTier } from '../core/jets.ts';
import { createJet } from '../models/jets.ts';

/** Bild eines Trägerflugzeugs schräg von vorn, durchsichtiger Grund */
export function jetThumb(renderer: WebGLRenderer, envMap: Texture, tier: JetTier): string {
  const W = 640;
  const H = 320;
  const scene = new Scene();
  scene.environment = envMap;
  scene.environmentIntensity = 1.25;
  const sun = new DirectionalLight(0xfff0dc, 3);
  sun.position.set(-4, 7, -5);
  scene.add(sun, new HemisphereLight(0xcfdbe2, 0x3a4044, 1.5));
  const jet = createJet(jetByTier(tier).tier);
  jet.setThrottle(0.5, 1.21);
  jet.setBay(0);
  scene.add(jet.group);
  const box = new Box3().setFromObject(jet.group.getObjectByName('skin')!);
  const mid = box.getCenter(new Vector3());
  const camera = new PerspectiveCamera(16, W / H, 1, 200);
  const far = Math.max(jet.span, jet.length) * 2.55 * 0.8;
  camera.position.copy(mid).add(new Vector3(-0.62, 0.3, -0.74).normalize().multiplyScalar(far));
  camera.lookAt(mid);
  camera.updateMatrixWorld();
  const target = new WebGLRenderTarget(W, H, { samples: 4, colorSpace: SRGBColorSpace });
  const clear = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearAlpha(0);
  renderer.clear();
  renderer.render(scene, camera);
  const pixels = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(clear);
  target.dispose();
  scene.remove(jet.group);
  jet.dispose();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) image.data.set(pixels.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
