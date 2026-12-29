import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUTIES, levelOf } from '../src/core/duties.ts';
import { CIRCUITS, CREW, hasLights, hasRadar, LIGHTS, mended, press, RADAR, trip, WARM } from '../src/core/power.ts';
import { exposedBy, KNOWN, newOverhead, NOTICE, SLACK, spotted, stepOverhead } from '../src/core/overhead.ts';
import { HUSH, newWatch, resetBreaker, review, seeing, setRadar, stepWatch, type Watch } from '../src/core/watch.ts';

const standoff = DUTIES[levelOf('standoff')]!;
const run = (s: Watch, until: number, each?: () => void) => { while (s.time < until && !s.over) { stepWatch(s, 1 / 20); each?.(); } };

test('Jeder Treffer wirft das Radar und noch etwas, genau einer hat einen Kurzschluss', () => {
  const seen = new Set<string>();
  for (let n = 1; n <= 8; n++) {
    const p = trip(n, 10);
    const open = CIRCUITS.map((_, i) => i).filter((i) => p.open[i]);
    assert.ok(p.open[RADAR] && open.length >= 3 && open.length <= 4, `Treffer ${n}: ${open.length} gefallen`);
    assert.ok(p.open[p.short] && p.short !== RADAR && p.short !== LIGHTS, 'der kaputte Kreis ist nie Radar oder Licht');
    seen.add(open.join());
  }
  assert.ok(seen.size >= 5, 'nicht jeder Treffer gleich');
});

test('Einlegen bringt das Radar nach dem Aufwärmen zurück, Rot wirft alles wieder', () => {
  const p = trip(1, 0);
  assert.equal(hasRadar(p, 0), false);
  assert.equal(hasLights(p), false);
  assert.equal(press(p, RADAR, 2), 'set');
  assert.equal(press(p, RADAR, 2), null, 'schon drin');
  assert.equal(hasRadar(p, 2 + WARM - 0.1), false, 'die Röhre heizt noch');
  assert.equal(hasRadar(p, 2 + WARM), true);
  assert.equal(press(p, p.short, 8), 'trip');
  assert.equal(hasRadar(p, 60), false, 'alles wieder draussen');
  for (const [i, open] of p.open.entries()) if (open && i !== p.short) press(p, i, 10);
  assert.ok(!mended(p, 10) && mended(p, 10 + WARM), 'ohne den kaputten Kreis ist alles gut');
});

test('Auch ohne Hilfe kommt der Strom wieder', () => {
  const p = trip(3, 5);
  assert.ok(!mended(p, 5 + CREW - 1) && mended(p, 5 + CREW));
  assert.ok(hasRadar(null, 0) && hasLights(null));
});

test('Ohne Strom sieht das Radar nichts, die Wache sagt es an', () => {
  const s = newWatch(standoff, 3);
  run(s, 5);
  s.power = trip(1, s.time);
  assert.ok(s.radiating && !seeing(s));
  const before = s.contacts.map((c) => c.mark?.at ?? 0);
  run(s, 12);
  assert.ok(s.contacts.every((c, i) => c.held > 0 || (c.mark?.at ?? 0) === (before[i] ?? 0)), 'keine frischen Echos');
  assert.ok(resetBreaker(s, RADAR));
  assert.equal(resetBreaker(s, RADAR), false);
  run(s, s.time + WARM + 0.2);
  assert.ok(seeing(s));
  assert.ok(s.lines.some((l) => l.code === 'power'));
  assert.equal(resetBreaker(newWatch(standoff, 3), RADAR), false, 'ohne Treffer gibt es nichts zu tun');
});

test('Der Satellit wird angesagt, hört nur Sender und verrät uns danach eine Weile', () => {
  assert.equal(newOverhead(undefined), null);
  const fly = (on: boolean) => {
    const o = newOverhead([20, 38])!;
    const said: string[] = [];
    for (let t = 0; t < 40; t += 0.1) { const now = stepOverhead(o, t, 0.1, on); if (now) said.push(`${now}@${Math.round(t)}`); }
    return { o, said };
  };
  const [loud, quiet] = [fly(true), fly(false)];
  assert.deepEqual(loud.said, [`near@${20 - NOTICE}`, 'over@20', 'gone@38']);
  assert.ok(spotted(loud.o) && !spotted(quiet.o) && loud.o.heard > SLACK);
  assert.ok(exposedBy(loud.o, 38 + KNOWN - 1) && !exposedBy(loud.o, 38 + KNOWN + 1) && !exposedBy(quiet.o, 40));
});

test('Schweigen zahlt sich aus, Senden kostet', () => {
  const flight = (hush: boolean) => {
    const s = newWatch(standoff, 11);
    const [rise, set] = standoff.bird!;
    run(s, set + 1, () => { if (hush) setRadar(s, s.time < rise - 1 || s.time > set); s.life = s.hull; s.power = null; });
    return { s, r: review(s) };
  };
  const [quiet, loud] = [flight(true), flight(false)];
  assert.equal(quiet.r.sky, 'silent');
  assert.equal(loud.r.sky, 'heard');
  assert.equal(quiet.s.lines.filter((l) => l.code === 'bird').length, 3);
  assert.ok(HUSH > 0);
  assert.equal(review(newWatch(DUTIES[0]!, 1)).sky, null, 'auf der ersten Wache kommt keiner');
});

test('Der Satellit kommt mitten in der Wache und nie in den ersten drei', () => {
  for (const [i, d] of DUTIES.entries()) {
    if (!d.bird) continue;
    const [rise, set] = d.bird;
    assert.ok(i >= 3 && rise > NOTICE + 20 && set < d.length - 20 && set - rise <= 22, d.name);
  }
  assert.ok(DUTIES.filter((d) => d.bird).length >= 4);
});
