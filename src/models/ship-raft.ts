/** Attrappe: Ponton mit Fässern und einem Winkelspiegel am Mast. Auf dem Radar so gross wie ein Kriegsschiff. */
import { Builder, type V3 } from './ship-build.ts';
import { Hull, taper } from './ship-hull.ts';
import { ring } from './ship-kit.ts';
import { WHITE, type ShipModel } from './ship-types.ts';

export function raft(): ShipModel {
  const b = new Builder(71);
  const hull = new Hull({
    length: 7, stations: 16,
    nodes: [
      { y: () => -0.3, w: (s) => 1.1 * taper(0.5, 2)(s) },
      { y: () => 0.3, w: (s) => 1.4 * taper(0.5, 2)(s), rows: 4 }
    ],
    stem: () => -0.4, stern: () => 0.4,
    decks: [{ s0: 0, s1: 1, y: () => 0.3, edge: 0.03, cells: 6 }]
  });
  hull.build(b, { side: () => b.paint(0x5c4a36, { rough: 0.9, wear: 1, rust: 0.4 }), deck: () => b.paint(0x75654c, { rough: 0.95, wear: 1 }) });
  b.addHit([-3.4, -0.6, -1.55], [3.4, 0.5, 1.55]);
  b.addHit([-0.8, 0.4, -0.8], [0.8, 4.4, 0.8]);
  b.addHit([-3.2, 0.4, -1.3], [-1.4, 1.1, 1.3]);
  // Ponton aus Balken
  b.paint(0x5c4a36, { rough: 0.9, wear: 1 });
  for (const z of [-1.3, -0.45, 0.45, 1.3]) b.soft(0, -0.35, z, 7, 0.76, 0.5, 0.05, 2);
  b.paint(0x6f5b40, { rough: 0.95, wear: 1 });
  for (let i = 0; i < 11; i++) b.box(-3.1 + i * 0.62, 0.4, 0, 0.5, 0.07, 3.1);
  b.paint(0x3f4a4c, { rough: 0.6, wear: 1, rust: 0.6 });
  for (const x of [-2.7, 2.6]) b.both(() => b.cyl([x - 0.5, 0.72, 1.0], [x + 0.5, 0.72, 1.0], 0.3, 0.3, 18));
  b.whole(() => {
    b.paint(0x6c7477, { rough: 0.5, metal: 0.4 }).cyl([0, 0.4, 0], [0, 3.2, 0], 0.07, 0.06, 10);
    for (const [x, z] of [[1.6, 1.2], [1.6, -1.2], [-1.6, 1.2], [-1.6, -1.2]] as const) b.cyl([x, 0.45, z], [0, 2.6, 0], 0.015, 0.015, 4);
    // Winkelspiegel: drei Platten durch dieselbe Mitte
    const y = 3.9;
    b.paint(0xc9ced0, { rough: 0.25, metal: 0.8, wear: 0.3 });
    const r = 0.8;
    const plate = (p: V3, q: V3): void => { b.quad([p[0], y + p[1], p[2]], [q[0], y + q[1], q[2]], [-p[0], y - p[1], -p[2]], [-q[0], y - q[1], -q[2]]); b.quad([-q[0], y - q[1], -q[2]], [-p[0], y - p[1], -p[2]], [q[0], y + q[1], q[2]], [p[0], y + p[1], p[2]]); };
    plate([r, 0, 0], [0, r, 0]);
    plate([0, r, 0], [0, 0, r]);
    plate([0, 0, r], [r, 0, 0]);
  });
  ring(b, [3.52, 0.2, 0.9], 0.24, 0.07, 0x1a1c1d);
  return { build: b, hull, look: { bottom: 0x3d3226, bootTop: 0.2, frame: 1.2, tear: 1 }, lamps: [{ x: 0, y: 3.1, z: 0.12, color: WHITE, size: 0.3 }], floor: 1, skin: 0x5c4a36, shade: 0.5 };
}
