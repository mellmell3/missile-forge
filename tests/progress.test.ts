import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { design as plan, ROCKETS } from '../src/core/blueprint.ts';
import { lengthOf, missing, balanceOf, partsIn, statsOf, type Design } from '../src/core/design.ts';
import { DUTIES, levelOf } from '../src/core/duties.ts';
import { jetFor, jetNeeded } from '../src/core/jets.ts';
import { applyHit, fire, hitsFor, newMission, payout } from '../src/core/mission.ts';
import { METALS, partById, PARTS, type Metal, type PartId } from '../src/core/parts.ts';
import {
  BASICS, eraOf, eraOpen, ERAS, gearOf, knows, newFirsts, jetsOf, sortieScience, stateOf, study, techById, techOf, techOfJet, TECHS, watchScience, withNeeds, yearOf, type Telemetry
} from '../src/core/research.ts';
import { buy, carryOut, isUnlocked, markOf, newSave, openTo, parseSave, type Save } from '../src/core/save.ts';
import { isLand, SHIPS, shipById, type ShipDef } from '../src/core/ships.ts';
import { CAMPAIGN } from '../src/core/campaign.ts';
import { punch } from '../src/core/damage.ts';
import { RULES } from '../src/core/orders.ts';
import { BASIC_GEAR, reachOf } from '../src/core/watch.ts';

test('Baum: jedes Teil und Material genau einmal, nichts im Kreis, nie vor den Vorgängern', () => {
  for (const { id, loot } of PARTS) assert.equal(TECHS.filter((x) => x.parts?.includes(id)).length, loot ? 0 : 1, id);
  for (const m of Object.keys(METALS) as Metal[]) assert.equal(TECHS.filter((x) => x.metals?.includes(m)).length, 1, m);
  assert.equal(new Set(TECHS.map((x) => x.id)).size, TECHS.length);
  for (const x of TECHS) for (const n of x.needs) assert.ok(techById(n)!.year <= x.year, `${x.id} vor ${n}`);
  // was am Anfang gekauft werden kann, ist auch erforscht
  for (const id of newSave().owned) assert.ok(BASICS.includes(techOf(id).id), id);
  const p = { tech: withNeeds(TECHS.map((x) => x.id)), science: 0, era: 8 };
  assert.ok(TECHS.every((x) => knows(p, x)));
  assert.equal(yearOf(p), 2021);
  assert.equal(yearOf(newSave()), 1944);
});
test('Ausrüstung wird durch Forschung nie schlechter', () => {
  assert.deepEqual(gearOf(newSave()), BASIC_GEAR);
  const g = gearOf({ tech: withNeeds(TECHS.map((x) => x.id)), science: 0, era: 8 });
  assert.ok(g.esm < BASIC_GEAR.esm);
  for (const k of ['burn', 'chaff', 'guns', 'helo', 'aim'] as const) assert.ok(g[k] > BASIC_GEAR[k], k);
  assert.ok(g.chaff <= 0.9 && g.guns <= 0.8, 'ein Rest Gefahr bleibt');
});
test('forschen kostet, braucht Vorgänger und eine Zeit, die begonnen hat', () => {
  const s = newSave();
  s.science = 500;
  assert.equal(stateOf(s, techById('w1')!), 'ready');
  assert.equal(stateOf(s, techById('e2')!), 'locked', '1950 ist noch nicht');
  s.era = 1;
  assert.ok(study(s, 'e2'));
  assert.equal(s.science, 500 - techById('e2')!.cost);
  assert.equal(study(s, 'e2'), false, 'nicht zweimal');
  assert.ok(eraOpen(s, 1) && !eraOpen(s, 2));
  assert.equal(stateOf(s, techById('e4')!), 'locked');
  s.era = 2;
  assert.ok(study(s, 'e4') && study(s, 'p1'));
  s.science = 0;
  assert.equal(stateOf(s, techById('w2')!), 'poor');
});
test('ein neues Flugzeug geht von selbst in Dienst, ein gewähltes älteres bleibt bis dahin', () => {
  const s = newSave();
  s.science = 500;
  s.era = 2;
  const flying = () => jetFor(jetsOf(s), s.plane).tier;
  assert.ok(study(s, 'p1'));
  assert.equal(flying(), 1);
  s.plane = 0;
  assert.ok(study(s, 'e2'));
  assert.equal(flying(), 0, 'anderes Projekt: die Wahl bleibt');
  assert.equal(study(s, 'p1'), false);
  assert.equal(flying(), 0, 'nichts Neues: die Wahl bleibt');
  assert.ok(study(s, 'p2'));
  assert.deepEqual([flying(), s.plane], [2, undefined], 'neues Flugzeug');
  s.plane = 1;
  assert.equal(flying(), 1, 'danach frei wählbar');
  // Laden stellt nichts um, auch nicht bei älteren Ständen ohne Zeitabschnitt
  const { era: _, missions: __, ...old } = { ...s, plane: 0 as const };
  const back = parseSave(JSON.stringify(old));
  assert.deepEqual([back.plane, jetFor(jetsOf(back), back.plane).tier, jetsOf(back).at(-1)], [0, 0, 2]);
});
test('Bestmarken zählen genau einmal', () => {
  const done: string[] = [];
  const f: Telemetry = { speed: 160, flown: 1900, stages: 1, boosts: 0, hit: true, damage: 60, sunk: true, homing: false };
  assert.deepEqual(newFirsts(done, f).map((x) => x.id), ['hit', 'stage', 'v300', 'r2000']);
  assert.deepEqual(newFirsts(done, f), []);
});

// ───────────── Kommt man durch? ─────────────

const NOSE = ['nose-1', 'nose-2', 'nose-3', 'nose-4', 'nose-5', 'nose-6', 'nose-7', 'nose-8', 'nose-9', 'nose-10', 'nose-11', 'nose-12'];
const TANKS = ['body-1 body-1', 'body-1 body-1 body-1', 'body-2', 'body-2 body-1', 'body-2 body-2', 'body-3', 'body-3 body-1', 'body-4 body-4'];
const EXTRA = ['', 'charge-1', 'charge-2', 'charge-2 charge-1', 'charge-2 charge-2', 'charge-3'];
const ENGINES = ['engine-1', 'engine-2', 'engine-3', 'engine-4', 'engine-5', 'engine-6'];
interface Rocket { text: string; design: Design; range: number; damage: number; parts: PartId[]; techs: string[] }
const rockets: Rocket[] = NOSE.flatMap((n) => EXTRA.flatMap((x) => TANKS.flatMap((b) => ENGINES.flatMap((e) => ['fin-1', 'fin-2'].flatMap((f): Rocket[] => {
  const stack = `${n} ${x} ${b} ${e}`.replace(/\s+/g, ' ');
  const bare = plan(stack);
  const tail = lengthOf(bare) - partLength(e) - 0.3;
  const design = plan(`${stack} | ${f}@${tail.toFixed(2)}`);
  if (missing(design) || balanceOf(design).mood === 'wild') return [];
  const { range, damage } = statsOf(design);
  const parts = partsIn(design);
  return [{ text: stack, design, range, damage, parts, techs: withNeeds([...parts.map((id) => techOf(id).id), techOfJet(jetNeeded(design).tier).id]) }];
})))));
function partLength(id: string): number { const p = partById(id)!; return 'length' in p ? p.length : 0; }

/** Kosten bis zu dieser Rakete: erst Forschung (auch, um die Zeit zu öffnen), dann Geld */
const paths = new Map<string, { order: string[]; science: number }>();
function bill(save: Save, rocket: Rocket): { order: string[]; science: number; coins: number } {
  const key = `${save.era}|${save.tech.join()}|${rocket.techs.join()}`;
  let path = paths.get(key);
  if (!path) paths.set(key, (path = route(save, rocket)));
  return { ...path, coins: rocket.parts.filter((id) => !save.owned.includes(id)).reduce((n, id) => n + partById(id)!.price, 0) };
}
function route(save: Save, rocket: Rocket): { order: string[]; science: number } {
  const p = { tech: [...save.tech], science: Infinity, era: save.era };
  const order: string[] = [];
  for (let guard = 0; guard < 80; guard++) {
    const open = rocket.techs.filter((id) => !p.tech.includes(id));
    if (!open.length) break;
    const next = open.find((id) => stateOf(p, techById(id)!) === 'ready')!;
    study(p, next);
    p.science = Infinity;
    order.push(next);
  }
  return { order, science: order.reduce((n, id) => n + techById(id)!.cost, 0) };
}

test('der ganze Aufstieg geht auf: jede Mission mit der Technik ihrer Zeit, ohne lange zu wiederholen', () => {
  const save = newSave();
  let rocket = rockets.find((x) => x.parts.every((id) => save.owned.includes(id)) && x.text.startsWith('nose-1 body-1 body-1 body-1'))!;
  let rounds = 0;
  const log: string[] = [];
  if (process.env.LOG) process.on('exit', () => console.log(log.join('\n')));
  let snap = (): unknown => null;
  const fly = (i: number) => {
    snap();
    const ship = SHIPS[i]!;
    const shots = hitsFor(ship.hp, rocket.damage);
    const m = newMission(ship);
    // ein Schuss geht daneben
    fire(m);
    for (let k = 0; k < shots && m.left > 0; k++) { fire(m); applyHit(m, rocket.damage); }
    const part = m.dealt / ship.hp;
    save.coins += payout(m).total;
    save.science += sortieScience(ship.id, save.sunk[ship.id] ?? 0, part, ship.missiles - m.left);
    save.science += newFirsts(save.firsts, { speed: statsOf(rocket.design).speed, flown: ship.distance, stages: 0, boosts: 0, hit: true, damage: rocket.damage, sunk: part >= 1, homing: false }).reduce((n, f) => n + f.science, 0);
    if (part >= 1) save.sunk[ship.id] = (save.sunk[ship.id] ?? 0) + 1;
    rounds++;
    return part >= 1;
  };
  const stand = (i: number) => {
    snap();
    save.science += watchScience(i, 4, markOf(save, i));
    save.marks[DUTIES[i]!.id] = Math.max(markOf(save, i), 4);
    save.coins += 200 + 60 * i;
    rounds++;
  };
  /** Rakete besorgen, die reicht; fehlt etwas, das Letzte wiederholen */
  const ready = (name: string, fits: (x: Rocket) => boolean, repeat: () => void) => {
    let again = 0;
    while (!fits(rocket)) {
      const now = rockets.filter((x) => fits(x) && x.techs.every((id) => eraOf(techById(id)!.year) <= save.era));
      assert.ok(now.length, `${name}: ${ERAS[save.era]!.name} hat keine Rakete dafür`);
      const best = now.map((x) => ({ x, b: bill(save, x) })).sort((a, b) => a.b.science * 12 + a.b.coins - b.b.science * 12 - b.b.coins)[0]!;
      if (save.science >= best.b.science && save.coins >= best.b.coins) {
        for (const id of best.b.order) assert.ok(study(save, id), `${name}: ${id}`);
        for (const id of best.x.parts) if (!save.owned.includes(id)) assert.ok(buy(save, id), `${name}: ${id}`);
        rocket = best.x;
      } else {
        assert.ok(++again <= 9, `${name}: zu oft wiederholen, es fehlen ${best.b.science - save.science} Punkte, ${best.b.coins - save.coins} Coins für ${best.x.text}`);
        repeat();
      }
    }
    log.push(`${name}: ${again}× wiederholt, ${rocket.text}, ${yearOf(save)}, ${save.science} P, ${save.coins} $`);
  };
  const target = (s: ShipDef, repeat: () => void, few = s.missiles - 1) => ready(s.name, (x) => x.range > s.distance * 1.08 && hitsFor(s.hp, punch(statsOf(x.design), s)) <= few, repeat);
  const ship = (i: number) => {
    target(SHIPS[i]!, () => fly(Math.max(0, i - 1)));
    assert.ok(fly(i), SHIPS[i]!.name);
  };
  const duty = (i: number) => {
    const d = DUTIES[i]!;
    ready(d.name, (x) => reachOf(x.range) >= d.range && hitsFor(shipById(d.toughest).hp, x.damage) <= d.hits, () => (markOf(save, i ? i - 1 : 0) ? stand(i - 1) : fly(Math.max(0, top()))));
    assert.ok(i <= openTo(save), d.name);
    stand(i);
  };
  const top = () => SHIPS.findLastIndex((s) => save.sunk[s.id]);
  /** forschen und kaufen, was ein Flug ins All braucht */
  const orbit = (sat: string) => {
    const parts = partsIn(plan(ROCKETS.find((r) => r.text.startsWith(sat))!.text));
    const techs = withNeeds([...parts.map((id) => techOf(id).id)]);
    for (let again = 0; ; again++) {
      const open = techs.filter((id) => !save.tech.includes(id));
      for (const id of open) assert.ok(eraOf(techById(id)!.year) <= save.era, `${sat}: ${id} gibt es in dieser Zeit nicht`);
      const price = parts.filter((id) => !save.owned.includes(id)).reduce((n, id) => n + partById(id)!.price, 0);
      if (save.science >= open.reduce((n, id) => n + techById(id)!.cost, 0) && save.coins >= price) {
        for (const id of open) assert.ok(study(save, id), id);
        for (const id of parts) if (!save.owned.includes(id)) assert.ok(buy(save, id), id);
        break;
      }
      assert.ok(again < 9, `${sat}: zu oft wiederholen`);
      fly(top());
    }
    snap();
    save.science += 10;
    rounds++;
    log.push(`${sat}: ${yearOf(save)}, ${save.science} P, ${save.coins} $`);
  };
  const seen: number[] = [];
  // Spielstand vor dem letzten Einsatz jeder Mission, für tools/check-ascent.mjs
  const stands: Record<string, unknown> = {};
  let name = '';
  snap = () => (stands[name] = structuredClone({ ...save, design: rocket.design }));
  if (process.env.SAVES) process.on('exit', () => writeFileSync(process.env.SAVES!, JSON.stringify(stands)));
  CAMPAIGN.forEach((tasks, era) => {
    const before = rounds;
    for (const { name: title, order: o } of tasks) {
      name = title;
      assert.equal(save.era, era, name);
      log.push(`-- ${era} ${name}`);
      if (o.kind === 'space') orbit(o.sat);
      else if (o.kind === 'watch') duty(levelOf(o.duty));
      else if (isLand(o.ship)) {
        const s = shipById(o.ship);
        while (!isUnlocked(save, s.id)) ship(top() + 1);
        target(s, () => fly(top()));
        if (o.rule === 'few') target(s, () => fly(top()), o.n);
        snap();
        save.sunk[s.id] = 1;
        save.coins += s.reward;
        save.science += sortieScience(s.id, 0, 1, 3);
        rounds++;
      } else {
        const i = SHIPS.findIndex((s) => s.id === o.ship);
        while (top() < i) ship(top() + 1);
        if (o.rule === 'few') target(shipById(o.ship), () => fly(i), o.n);
        if (o.rule !== 'any') snap();
        if (o.rule === 'low') assert.ok(RULES.low.fits(o.ship, save) !== null);
        if (o.rule === 'engine') assert.ok(RULES.engine.fits(o.ship, save) !== null);
      }
      save.coins += carryOut(save, (x) => x === o).reduce((n, c) => n + c.coins, 0);
    }
    seen.push(rounds - before);
  });
  log.push(`Einsätze je Zeit: ${seen.join(' ')}`);
  assert.equal(save.era, CAMPAIGN.length, 'alles geschafft');
  assert.ok(seen[0]! <= 9 && Math.max(...seen) <= 24, `zu lang: ${seen.join(' ')}`);
});

test('Forschung ohne Bauteil hat ein Zeichen und sagt, was sie bringt', () => {
  const text = readFileSync(new URL('../src/ui/research.ts', import.meta.url), 'utf8');
  const signs = text.slice(text.indexOf('const GEAR'), text.indexOf('const EFFECT'));
  const effects = text.slice(text.indexOf('const EFFECT'), text.indexOf('export function createResearch'));
  for (const x of TECHS) {
    if (x.parts?.length || x.metals?.length || x.jet !== undefined) continue;
    assert.match(signs, new RegExp(`\\b${x.id}: '`), `Zeichen ${x.id}`);
    assert.match(effects, new RegExp(`\\b${x.id}: '`), `Wirkung ${x.id}`);
  }
});
