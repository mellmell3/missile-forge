/** Das Innere an der Bruchstelle: Schott, Decks, Spanten, Rohre und aufgerissene Bleche. */
import type { BufferGeometry } from 'three';
import { Builder, clamp, mix, mix3, type V3 } from './ship-build.ts';
import type { ShipModel } from './ship-types.ts';

export function wreckGeometry(m: ShipModel, cut: number, dir: 1 | -1): BufferGeometry {
  const b = new Builder(dir > 0 ? 71 : 72);
  const { hull, look, floor } = m;
  const L = hull.spec.length;
  const j = look.tear;
  const depth = clamp(L * 0.055, 0.45, 7.5);
  const wall = cut + dir * depth;
  const open = cut - dir * j * 2.6;
  const far = cut + dir * 9999;
  const rnd = b.rnd;
  const small = L < 20;
  const mid = hull.station(cut, 0);
  const deckY = hull.deck(mid);
  const keelY = hull.keel(mid);
  const inside = small ? 0x4a4c49 : 0x7d8070;
  // rechts = Steuerbord, wenn man nach vorn schaut (dir = 1), sonst umgekehrt
  const across = (x: number, y0: number, y1: number, w0: number, w1: number, n = 4): void =>
    b.quad([x, y0, -w0 * dir], [x, y0, w0 * dir], [x, y1, w1 * dir], [x, y1, -w1 * dir], n, 1);
  /** waagrechte Platte von der Bruchkante bis zum Schott */
  const slab = (y: number, w: (x: number) => number): void => {
    const n = 6;
    const xs = Array.from({ length: n + 1 }, (_, i) => (dir > 0 ? mix(open, wall, i / n) : mix(wall, open, i / n)));
    b.surface([xs.map((x): V3 => [x, y, w(x)]), xs.map((x): V3 => [x, y, 0]), xs.map((x): V3 => [x, y, -w(x)])], { uv: (p) => [p[0], p[2]] });
    // Unterzüge
    for (let i = 0; i < (small ? 1 : 3); i++) {
      const z = (i - 1) * w(cut) * 0.55;
      b.quad([xs[0]!, y - floor * 0.1, z], [xs[n]!, y - floor * 0.1, z], [xs[n]!, y, z], [xs[0]!, y, z], 4, 1);
    }
  };
  const upright = (z: number, y0: number, y1: number, reach: number): void => {
    const [xa, xb] = dir > 0 ? [cut - reach, wall] : [wall, cut + reach];
    b.quad([xa, y0, z], [xb, y0, z], [xb, y1, z], [xa, y1, z], 4, 1);
  };

  // Rumpf: Schott
  b.paint(inside, { kind: 4, rough: 0.8, wear: 1, rust: 0.5, panel: 0.4 });
  const rows = hull.section(wall, 6).filter((p) => p[1] < deckY - 0.02);
  for (let i = 0; i < rows.length - 1; i++) across(wall, rows[i]![1], rows[i + 1]![1], rows[i]![2] * 0.99, rows[i + 1]![2] * 0.99);
  const last = rows[rows.length - 1]!;
  across(wall, last[1], deckY, last[2] * 0.99, last[2] * 0.99);
  // Aussteifungen am Schott
  const step = small ? 0.5 : 1.3;
  b.paint(0x55584e, { kind: 4, rough: 0.8, wear: 1, rust: 0.6 });
  for (let z = -Math.floor(last[2] / step) * step; z < last[2]; z += step) {
    const low = rows.find((p) => p[2] > Math.abs(z) + 0.1)?.[1] ?? 0;
    b.box(wall - dir * step * 0.09, low, z, step * 0.18, deckY - low, step * 0.07);
  }
  // Decks und Längswände
  const levels: number[] = [];
  for (let y = keelY + Math.max(0.3, floor * 0.55); y < deckY - floor * 0.55; y += floor) levels.push(y);
  for (const y of levels) {
    b.paint(0x4c4a42, { kind: 4, rough: 0.85, wear: 1, rust: 0.7, panel: 0.5 });
    slab(y, (x) => hull.half(hull.station(x, y), y) * 0.985);
  }
  const bays = [...levels, deckY];
  for (let i = 0; i < bays.length - 1; i++) {
    const w = hull.half(mid, bays[i]!);
    b.paint(i % 2 ? 0x8a8b7c : 0x737a70, { kind: 4, rough: 0.8, wear: 1, rust: 0.5 });
    for (const k of [-0.5, 0.08, 0.55]) if (rnd() < 0.72) upright(w * k + rnd() * 0.2, bays[i]!, bays[i + 1]!, j * (rnd() * 2 - 0.6));
  }
  // Spanten innen an der Bordwand
  b.paint(0x3d3b35, { kind: 4, rough: 0.85, wear: 1, rust: 0.8 });
  const rib = small ? 0.05 : 0.12 + L * 0.0018;
  const count = clamp(Math.round(depth / look.frame), 2, 9);
  for (let i = 0; i < count; i++) {
    const x = cut + (dir * depth * (i + 0.35)) / count;
    const line = hull.section(x, 5).filter((p) => p[1] < deckY);
    b.both((s) => {
      const inner = line.map((p): V3 => [p[0], p[1] + rib * 0.4, Math.max(0, p[2] - rib)]);
      if (dir * s > 0) b.surface([inner, line]);
      else b.surface([line, inner]);
    });
    for (const y of [...levels.slice(1), deckY]) across(x, y - rib * 1.2, y - 0.01, hull.half(mid, y) * 0.97, hull.half(mid, y) * 0.98, 1);
  }
  // Maschinen tief unten
  if (levels.length > 0) {
    const w = hull.half(mid, levels[0]!);
    b.paint(0x5a635c, { kind: 4, rough: 0.55, metal: 0.3, wear: 1, rust: 0.5 });
    for (const k of [-0.4, 0.4]) {
      {
        const s = Math.min(floor * 0.7, w * 0.35);
        b.soft(wall - dir * depth * 0.42, levels[0]!, k * w, depth * 0.6, s, s * 1.1, s * 0.12, 1);
        for (let i = 0; i < 4; i++) b.cyl([wall - dir * depth * (0.2 + i * 0.14), levels[0]! + s, k * w], [wall - dir * depth * (0.2 + i * 0.14), levels[0]! + s * 1.25, k * w], s * 0.2, s * 0.16, 8);
      }
    }
  }

  // Aufbauten an der Bruchstelle
  for (const r of m.build.rooms) {
    if (cut < r.min[0] + 0.2 || cut > r.max[0] - 0.2) continue;
    const end = dir > 0 ? Math.min(wall, r.max[0] - 0.05) : Math.max(wall, r.min[0] + 0.05);
    const w = r.max[2] * 0.97;
    b.paint(0x8f9084, { kind: 4, rough: 0.8, wear: 1, rust: 0.3, panel: 0.3 });
    across(end, r.min[1], r.max[1], w, w);
    b.paint(0x1d1f1e, { kind: 4, rough: 0.9 }).box(end - dir * 0.02, r.min[1] + 0.1, w * 0.3, 0.06, Math.min(1.9, (r.max[1] - r.min[1]) * 0.8), 0.8);
    for (let y = r.min[1]; y < r.max[1] - floor * 0.6; y += floor) {
      if (y > r.min[1] + 0.1) {
        b.paint(0x4c4a42, { kind: 4, rough: 0.85, wear: 1, rust: 0.5 });
        slab(y, () => w);
      }
      b.paint(rnd() < 0.5 ? 0x8a8b7c : 0x737a70, { kind: 4, rough: 0.8, wear: 1, rust: 0.3 });
      upright(w * (rnd() - 0.5), y, Math.min(r.max[1], y + floor), j * (rnd() * 1.6 - 0.4));
    }
  }

  // Rohre und Kabel ragen heraus
  const heights = bays.length > 1 ? bays.slice(1) : [deckY];
  for (let i = 0; i < (small ? 5 : 13); i++) {
    const y = heights[Math.floor(rnd() * heights.length)]! - floor * (0.1 + rnd() * 0.12);
    const z = (rnd() * 2 - 1) * hull.half(mid, y) * 0.85;
    const r = (small ? 0.012 : 0.05) + rnd() * L * 0.0009;
    const out = j * (0.1 + rnd() * 1.3);
    const drop = -out * (rnd() * 1.1 - 0.15);
    const tint = rnd();
    b.paint(tint < 0.3 ? 0x3a2a20 : tint < 0.6 ? 0x34383a : 0x171614, { rough: 0.6, metal: 0.4, wear: 1, rust: 0.6 });
    b.whole(() => b.tube([[wall, y, z], [cut + dir * j * 0.6, y, z], [cut - dir * out * 0.4, y + drop * 0.25, z + drop * 0.1], [cut - dir * out, y + drop, z + drop * 0.3]], r, 7, { caps: true }), far);
  }

  // Aufgerissene Bleche rund um den Rumpf
  const edge = hull.section(cut, 7).filter((p) => p[1] > -1.5);
  const shard = (p: V3, q: V3, outY: number, outZ: number): void => {
    const long = j * (0.35 + rnd() * rnd() * 1.7);
    const bend = j * (rnd() * 1.5 - 0.45);
    const base = cut + dir * j * 1.1;
    const at = (c: V3, t: number): V3 => [base - dir * (j * 1.1 + long) * t, c[1] + outY * bend * t * t, c[2] + outZ * bend * t * t];
    const c = mix3(p, q, 0.3 + rnd() * 0.4);
    const list: V3[][] = [];
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      const slim = 1 - t ** 2 * 0.9;
      list.push([at(mix3(c, p, slim), t), at(mix3(c, q, slim), t)]);
    }
    b.surface(dir > 0 ? list : list.map((row) => [...row].reverse()));
  };
  b.paint(0x201d1a, { rough: 0.85, wear: 1, rust: 0.5 });
  b.whole(() => b.both(() => {
    for (let i = 0; i < edge.length - 1; i++) {
      const [p, q] = [edge[i]!, edge[i + 1]!];
      const n = Math.max(1, Math.round(Math.hypot(q[1] - p[1], q[2] - p[2]) / (j * 0.8)));
      for (let k = 0; k < n; k++) if (rnd() < 0.8) shard(mix3(p, q, k / n), mix3(p, q, (k + 1.15) / n), 0, 1);
    }
    const w = hull.half(mid, deckY);
    const n = Math.max(2, Math.round(w / (j * 0.9)));
    for (let k = 0; k < n; k++) if (rnd() < 0.7) shard([cut, deckY, (w * (k + 1.1)) / n], [cut, deckY, (w * k) / n], 1, 0);
  }), far);

  b.shadeBy((x, y) => {
    const deep = clamp(((x - cut) * dir) / depth, 0, 1);
    return mix(0.62, 0.16, deep ** 0.7) * (y > deckY ? 1.15 : 0.95);
  });
  return b.build();
}
