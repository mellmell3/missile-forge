import { Box3, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { isLand, LAND, SHIPS, TRAFFIC, type TargetId } from '../core/ships.ts';
import { levelOf } from '../core/shore.ts';
import { createFort } from '../models/land.ts';
import { createShip } from '../models/ships.ts';

/** Ausschnitt eines Bilds in Metern: linke Kante, Breite, untere Kante, Höhe */
export interface Frame { x: number; w: number; y: number; h: number }
export const frames: Partial<Record<TargetId, Frame>> = {};

/** Bild fürs grosse Zielblatt, erst wenn es jemand ansieht */
let portrait: ((id: TargetId) => string) | null = null;
const large = new Map<TargetId, string>();
export const shipPortrait = (id: TargetId): string | undefined => {
  if (!large.has(id) && portrait) large.set(id, portrait(id));
  return large.get(id);
};

/** Seitenansichten der Schiffe für die Zielwahl, durchsichtiger Grund. Entstehen eines nach dem anderen gleich nach dem Start, oder sofort, wenn jemand eines braucht. */
export function shipThumbs(renderer: WebGLRenderer, envMap: () => Texture): Partial<Record<TargetId, string>> {
  const scene = new Scene();
  scene.environmentIntensity = 1.5;
  const sun = new DirectionalLight(0xffe2c0, 3.2);
  sun.position.set(3, 4, 6);
  scene.add(sun, new HemisphereLight(0xbfd0da, 0x30383d, 1.6));
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  const box = new Box3();
  const crop = new Box3();
  const draw = (def: (typeof SHIPS | typeof TRAFFIC | typeof LAND)[number], k = 1): string => {
    const [W, H] = [600 * k, 180 * k];
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const pixels = new Uint8Array(W * H * 4);
    const image = ctx.createImageData(W, H);
    scene.environment = envMap();
    const [clear, before] = [renderer.getClearAlpha(), renderer.getRenderTarget()];
    const target = new WebGLRenderTarget(W, H, { samples: 4, colorSpace: SRGBColorSpace });
    const land = isLand(def.id);
    const ship = isLand(def.id) ? createFort(def.id) : createShip(def.id);
    box.setFromObject(ship.group);
    // von der Kaimauer nur das Stück vor den Gebäuden
    if (land) box.intersect(crop.set(new Vector3(-def.length * 0.56, -99, -999), new Vector3(def.length * 0.56, 999, 999)));
    const width = (box.max.x - box.min.x) * 1.03;
    const height = (width * H) / W;
    const mid = (box.max.x + box.min.x) / 2;
    // Unterwasserteil abschneiden, falls das Schiff hoch ist, sonst Wasserlinie unten
    const low = isLand(def.id) ? levelOf(def.id) - 0.4 : -def.length * 0.02 - 0.3;
    camera.left = -width / 2;
    camera.right = width / 2;
    const span = Math.max(height, (ship.height - low) * 1.03);
    camera.bottom = 0;
    camera.top = span;
    if (span > height) {
      camera.left *= span / height;
      camera.right *= span / height;
    }
    frames[def.id] = { x: mid + camera.left, w: camera.right - camera.left, y: low, h: span };
    camera.position.set(mid, low, 400);
    camera.updateProjectionMatrix();
    scene.add(ship.group);
    renderer.setRenderTarget(target);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
    for (let y = 0; y < H; y++) image.data.set(pixels.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    ctx.putImageData(image, 0, 0);
    scene.remove(ship.group);
    ship.dispose();
    renderer.setRenderTarget(before);
    renderer.setClearAlpha(clear);
    target.dispose();
    return canvas.toDataURL();
  };
  portrait = (id) => draw([...SHIPS, ...TRAFFIC, ...LAND].find((d) => d.id === id)!, 3);
  const result: Partial<Record<TargetId, string>> = {};
  const all = [...SHIPS, ...TRAFFIC, ...LAND];
  for (const def of all) {
    const keep = (value: string): string => {
      Object.defineProperty(result, def.id, { value, enumerable: true });
      return value;
    };
    Object.defineProperty(result, def.id, { get: () => keep(draw(def)), enumerable: true, configurable: true });
  }
  const next = (): void => {
    const def = all.shift();
    if (!def) return;
    void result[def.id];
    setTimeout(next, 90);
  };
  setTimeout(next, 900);
  return result;
}
