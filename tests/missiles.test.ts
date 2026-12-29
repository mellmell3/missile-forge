import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, finPart, hasMetal, isFin, METALS, PARTS, sectionOf, type Metal, type SectionId, type Trim } from '../src/core/parts.ts';
import { hasFlame, partShapes, RADIUS } from '../src/models/missiles.ts';

const sizes = (id: string): number[] => {
  const [lo, hi] = PARTS.find((p) => p.id === id)!.steps ?? [0, 0];
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
};

test('jedes Teil hat in jeder Grösse eine saubere Form', () => {
  for (const { id, kind } of PARTS) for (const size of sizes(id)) {
    const [body, ...rest] = partShapes(id, { size });
    for (const g of [body!, ...rest]) {
      const at = g.getAttribute('position');
      assert.ok(at.count > 60, id);
      for (const name of ['position', 'normal', 'color', 'pbr', 'uv', 'dye']) {
        const a = g.getAttribute(name);
        assert.equal(a.count, at.count, `${id} ${name}`);
        for (const v of a.array) if (!Number.isFinite(v)) assert.fail(`${id} ${size} ${name}: ${v}`);
      }
      const n = g.getAttribute('normal');
      for (let i = 0; i < n.count; i++) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.01, `${id}: Normale`);
      for (const i of g.getIndex()!.array) assert.ok(i < at.count);
    }
    const box = body!.boundingBox!;
    // eine Strebe ist nie allein am Rumpf und reicht über ihren Träger hinaus
    if (kind === 'strut') continue;
    if (isFin(id)) {
      const [a, b] = finPart(id).reach;
      assert.ok(box.min.z >= -a - 0.03 && box.max.z <= b + 0.03, `${id} ${size}: ${box.min.z} ${box.max.z}`);
      // nie breiter als der Kreuzflügel, sonst stösst er am Jet an
      if (!finPart(id).space) for (const g of [body!, ...rest]) assert.ok(Math.max(Math.hypot(g.boundingBox!.max.y, 0)) <= RADIUS + 0.82, `${id} ${size}: ${g.boundingBox!.max.y}`);
      continue;
    }
    const { length } = sectionOf({ id: id as SectionId, size });
    assert.ok(box.min.z > -0.02 && box.max.z < length + 0.02, `${id} ${size}: ${box.min.z} … ${box.max.z}, Länge ${length}`);
    if (kind !== 'nose') assert.ok(box.min.z < 0.001);
    if (kind === 'engine') assert.ok(hasFlame(id), `${id} ohne Flamme`);
  }
});

test('Lack: Werk bleibt gleich, Farbe und Muster landen auf der Hülle, Schrauben bleiben Metall', () => {
  for (const { id, kind } of PARTS) {
    // die Leitung ist nie ein eigenes Teil an der Rakete; an einem Pylon ist wenig Blech
    if (kind === 'line' || kind === 'strut' || !hasMetal(id)) continue;
    const least = kind === 'arm' || kind === 'rcs' ? 80 : 250;
    const sum = (trim: Trim) => {
      let painted = 0;
      let wrapped = 0;
      const shapes = partShapes(id, trim);
      const plain = partShapes(id);
      shapes.forEach((g, k) => {
        const [c, old, pbr, dye] = [g.getAttribute('color'), plain[k]!.getAttribute('color'), plain[k]!.getAttribute('pbr'), g.getAttribute('dye')];
        assert.equal(c.count, old.count, id);
        for (let i = 0; i < c.count; i++) {
          const moved = Math.abs(c.getX(i) - old.getX(i)) + Math.abs(c.getY(i) - old.getY(i)) + Math.abs(c.getZ(i) - old.getZ(i)) > 1e-4;
          if (moved && !['brain-1', 'ballast-1', 'fin-3', 'split-2', 'tank-3', 'body-8', 'truss-1', 'truss-2', 'gyro-2', 'ring-2'].includes(id)) assert.equal(pbr.getX(i), 0, `${id}: Metall umgefärbt`);
          painted += Number(moved);
          wrapped += Number(dye.getW(i) > 0);
        }
      });
      return { painted, wrapped };
    };
    assert.deepEqual(sum({}), { painted: 0, wrapped: 0 });
    const all = COLORS.slice(1).map((_, i) => sum({ color: i + 1 }).painted);
    for (const n of all) assert.ok(n > least, `${id}: nur ${n} Punkte lackiert`);
    assert.ok(sum({ wrap: 2 }).wrapped > least, id);
    for (const metal of Object.keys(METALS) as Metal[]) assert.ok(sum({ metal }).painted > least, `${id} ${metal}`);
  }
});
