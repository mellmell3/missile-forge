import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrived, autopilot, ignite, onPad, orbitOf, stepAscent, STEP } from '../src/core/ascent.ts';
import { design, ROCKETS } from '../src/core/blueprint.ts';
import { aimAfter, AREA, framesOf, missOf, newApproach, project, speedAt, SPOT, START, stepApproach, timeLeft, warpAt } from '../src/core/moon.ts';
import { figuresOf, goalOf, payloadOf, rocketReport, vehicleOf } from '../src/core/rocket.ts';
import { launchScience, newSpaceFirsts } from '../src/core/satellites.ts';
import { siteById, spinOf } from '../src/core/sites.ts';

const roll = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const PLAN = ROCKETS.find((r) => r.name === 'Paper Moon')!.text;

test('Mondrakete: ohne Mängel, der Autopilot bringt sie auf die Mondbahn', () => {
  const cape = siteById('cape');
  assert.deepEqual(rocketReport(design(PLAN), cape), []);
  const f = figuresOf(design(PLAN), cape)!;
  assert.ok(f.need > 11_900 && f.need < 12_400 && f.dv > f.need, `${f.dv} von ${f.need}`);
  const v = vehicleOf(design(PLAN))!;
  const goal = goalOf(payloadOf(design(PLAN))!, cape);
  const a = onPad(v, spinOf(cape));
  ignite(a);
  for (let i = 0; !a.end && (a.held || a.burning) && i < 2000 / STEP; i++) stepAscent(a, v, autopilot(a, v, goal));
  assert.ok(arrived(a, goal));
  const at = aimAfter(orbitOf(a).apo, goal.far, true, roll(3))!;
  assert.ok(at && Math.hypot(at.x, at.y) < 320);
});

test('Wer zu kurz oder viel zu schnell ist, trifft den Mond nicht', () => {
  assert.equal(aimAfter(2e7, 3.78e8, true, roll(1)), null);
  assert.equal(aimAfter(Infinity, 3.78e8, true, roll(1)), null);
  assert.ok(aimAfter(3.78e8, 3.78e8, false, roll(1)));
  const far = (apo: number) => { const p = aimAfter(apo, 3.78e8, false, roll(4))!; return Math.hypot(p.x, p.y); };
  assert.ok(far(4.4e8) > far(3.8e8));
});

test('Sturz: rund 2.6 km/s beim Aufschlag, 40 bis 55 gespielte Sekunden, über 4000 Bilder wie 1964', () => {
  assert.ok(Math.abs(speedAt(0) - 2.62) < 0.02);
  const a = newApproach({ x: 0, y: 0 });
  const left = timeLeft(START);
  while (!a.down) stepApproach(a, { x: 0, y: 0 }, 1 / 60);
  assert.ok(a.t > 38 && a.t < 55, String(a.t));
  assert.ok(Math.abs(a.real - left) < left * 0.02, `${a.real} ${left}`);
  assert.ok(framesOf(a.real) > 3800 && framesOf(a.real) < 5200, String(framesOf(a.real)));
  assert.equal(warpAt(3), 1);
});

test('Steuern: früh trifft man den Punkt, spät reicht das Gas nicht mehr', () => {
  const fly = (from: number) => {
    const a = newApproach({ x: 330, y: -140 });
    while (!a.down) {
      const go = a.t > from && missOf(a) > 1.5;
      stepApproach(a, go ? { x: -Math.sign(a.x) * Math.min(1, Math.abs(a.x) / (a.h * 0.01)), y: -Math.sign(a.y) * Math.min(1, Math.abs(a.y) / (a.h * 0.01)) } : { x: 0, y: 0 }, 1 / 60);
    }
    return a;
  };
  const early = fly(1);
  assert.ok(missOf(early) <= SPOT && early.gas > 0.3, `${missOf(early)} ${early.gas}`);
  assert.ok(missOf(fly(16)) > AREA, String(missOf(fly(16))));
});

test('Bild: das Ziel wandert beim Fallen nach aussen, hinter dem Rand ist es verdeckt', () => {
  const tan = Math.tan((18 * Math.PI) / 180);
  assert.deepEqual(project(0, 0, 100, tan), { x: 0, y: 0, behind: false });
  const [high, low] = [project(50, 0, 2000, tan), project(50, 0, 200, tan)];
  assert.ok(low.x > high.x * 8 && high.x > 0);
  assert.ok(project(2600, 0, 300, tan).behind);
});

test('Forschung: erstes Mal auf dem Mond zählt viel, danach wenig', () => {
  const flown = { top: 200, apo: 378_000, end: null, orbit: null, id: 'moon-1', site: 'cape', g: 5, hand: false, miss: null, moon: 6 } as const;
  const done = ['x-pad', 'x-space', 'x-high', 'x-orbit'];
  assert.deepEqual(newSpaceFirsts(done, flown).map((f) => f.id), ['x-moon', 'x-spot']);
  assert.deepEqual(newSpaceFirsts(done, flown), []);
  assert.equal(launchScience(flown), 20);
  assert.deepEqual(newSpaceFirsts(['x-pad', 'x-space'], { ...flown, moon: null }), []);
});
