/** Täuschkörper der Schiffe: Leuchtfackeln gegen Hitzesucher, Metallstreifen gegen Radarsucher. Reine Rechnung. */
import type { TargetId } from './ships.ts';

export type Bait = 'flare' | 'chaff';
export interface Lure { kind: Bait; x: number; y: number; z: number; vx: number; vz: number; left: number }
/** Salven je anfliegender Rakete; kleine Boote haben nichts davon */
const LOAD: Partial<Record<TargetId, { salvos: number; kinds: readonly Bait[] }>> = {
  patrol: { salvos: 2, kinds: ['flare'] },
  corvette: { salvos: 2, kinds: ['flare', 'chaff'] },
  frigate: { salvos: 3, kinds: ['flare', 'chaff'] },
  cruiser: { salvos: 3, kinds: ['flare', 'chaff'] },
  carrier: { salvos: 4, kinds: ['flare', 'chaff'] },
  battleship: { salvos: 3, kinds: ['flare', 'chaff'] }
};
/** So nah muss die Rakete sein, in m */
export const LURE_RANGE = 820;
const BURN: Record<Bait, number> = { flare: 3.6, chaff: 4.6 };
const FALL: Record<Bait, number> = { flare: 3.2, chaff: 1.1 };

export interface Lures { salvos: number; kinds: readonly Bait[]; wait: number; side: number; out: Lure[] }
/** side = auf welcher Seite des Schiffs die Täuschkörper brennen */
export function newLures(ship: TargetId, side: 1 | -1 = 1): Lures {
  const { salvos = 0, kinds = [] } = LOAD[ship] ?? {};
  return { salvos, kinds, wait: 0, side, out: [] };
}
/** ein Schritt; missile = anfliegende Rakete oder null; launch meldet jeden neuen Täuschkörper */
export function stepLures(box: Lures, ship: { x: number; z: number; heading: number; speed: number; length: number }, missile: { x: number; z: number } | null, dt: number, launch: (lure: Lure) => void): void {
  for (const l of box.out) {
    l.left -= dt;
    l.x += l.vx * dt;
    l.z += l.vz * dt;
    l.y = Math.max(1, l.y - FALL[l.kind] * dt);
  }
  box.out = box.out.filter((l) => l.left > 0);
  box.wait -= dt;
  if (!missile || !box.salvos || box.wait > 0 || Math.hypot(missile.x - ship.x, missile.z - ship.z) > LURE_RANGE) return;
  box.salvos--;
  box.wait = 2.6;
  const [c, s] = [Math.cos(ship.heading), Math.sin(ship.heading)];
  // quer zum Schiff hinaus und etwas nach achtern, immer auf derselben Seite: so wandert der Suchkopf ganz weg
  const out = (34 + ship.length * 0.32) * box.side;
  for (const kind of box.kinds) {
    const lure: Lure = {
      kind, y: kind === 'flare' ? 20 : 24, left: BURN[kind],
      x: ship.x - c * ship.length * 0.35 + s * out, z: ship.z + s * ship.length * 0.35 + c * out,
      vx: c * ship.speed * 0.2 + s * box.side * 5, vz: -s * ship.speed * 0.2 + c * box.side * 5
    };
    box.out.push(lure);
    launch(lure);
  }
}
/** Täuschkörper, auf den ein Suchkopf hereinfällt; bait = seine Schwäche */
export const fooledBy = (box: Lures, bait: Bait | undefined): Lure | undefined => (bait ? box.out.findLast((l) => l.kind === bait) : undefined);
