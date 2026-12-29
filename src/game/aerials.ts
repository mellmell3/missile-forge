/** Luftbilder aus der Filmkapsel: Schiffe von oben, schwarzweiss, körnig, mit Messmarken am Rand */
import { PerspectiveCamera, Vector3 } from 'three';
import { SHIPS, type ShipId } from '../core/ships.ts';
import { createShip } from '../models/ships.ts';
import type { Fx } from '../contracts.ts';
import type { Battle } from './battle.ts';
import type { Post } from './post.ts';

const [W, H] = [400, 320];
/** weit weg von allem, was sonst in der Szene steht */
const SPOT = 5200;
const quiet = new Proxy({}, { get: () => () => ({ position: new Vector3(), strength: 0, soot: 0, stop() {} }) }) as unknown as Fx;

/** drei verschiedene grössere Schiffe */
export function choose(random: () => number, count = 3): ShipId[] {
  const pool = SHIPS.filter((s) => s.length > 45).map((s) => s.id);
  return Array.from({ length: Math.min(count, pool.length) }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]!);
}
/** Auswertung: der richtige Name und zwei falsche, gemischt */
export interface Print { src: string; right: ShipId; names: readonly ShipId[] }
export function quiz(ids: readonly ShipId[], pictures: readonly string[], random: () => number): Print[] {
  const all = SHIPS.filter((s) => s.length > 45).map((s) => s.id);
  return ids.map((right, i) => {
    const pool = all.filter((id) => id !== right);
    const names = [right, ...[0, 0].map(() => pool.splice(Math.floor(random() * pool.length), 1)[0]!)];
    for (let k = names.length - 1; k > 0; k--) {
      const j = Math.floor(random() * (k + 1));
      [names[k], names[j]] = [names[j]!, names[k]!];
    }
    return { src: pictures[i]!, right, names };
  });
}
export function aerials(post: Post, canvas: HTMLCanvasElement, battle: Battle, ids: readonly ShipId[], random: () => number): string[] {
  const { env, scene } = battle.stage;
  const camera = new PerspectiveCamera(12, canvas.width / canvas.height, 5, 15_000);
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [W, H];
  const c = sheet.getContext('2d', { alpha: false })!;
  const out = ids.map((id, i) => {
    const def = SHIPS.find((s) => s.id === id)!;
    const ship = createShip(id);
    const [x, z, heading, t] = [SPOT, SPOT + i * 900, random() * Math.PI * 2, 40 + random() * 60];
    ship.place(x, z, heading, t);
    ship.update(t, 0, quiet);
    ship.group.updateMatrixWorld(true);
    scene.add(ship.group);
    env.setWake(x, z, heading, def.length, def.beam, 0.9);
    // nicht ganz senkrecht und nie genau in der Mitte
    const high = 1500;
    camera.position.set(x + high * (0.1 + random() * 0.16), high, z + high * (0.1 + random() * 0.16));
    camera.up.set(0, 0, -1);
    camera.lookAt(x + (random() - 0.5) * def.length * 0.4, 0, z + (random() - 0.5) * def.length * 0.4);
    camera.fov = (2 * Math.atan((def.length * 0.62) / high) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    env.focusShadow(ship.group.position, def.length * 0.7 + 10);
    env.update(t, 0, camera);
    post.render(scene, camera, { exposure: env.weather.exposure * 1.15, color: 0, bloom: 0.05, edge: 0.25, grain: 1 }, t);
    const wide = Math.min(canvas.width, (canvas.height * W) / H);
    const tall = (wide * H) / W;
    c.drawImage(canvas, (canvas.width - wide) / 2, (canvas.height - tall) / 2, wide, tall, 0, 0, W, H);
    // Messmarken und Bildnummer
    c.fillStyle = '#f1eee2';
    for (const [mx, my] of [[W / 2, 7], [W / 2, H - 7], [7, H / 2], [W - 7, H / 2]] as const) c.fillRect(mx - 5, my - 5, 10, 10);
    c.font = "700 15px 'Courier New', monospace";
    c.fillText(`${100 + Math.floor(random() * 800)}-${i + 1}`, 10, H - 12);
    scene.remove(ship.group);
    ship.dispose();
    return sheet.toDataURL('image/jpeg', 0.85);
  });
  env.setWake(0, 0, 0, 1, 1, 0);
  return out;
}
