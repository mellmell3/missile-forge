import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { design as plan } from '../src/core/blueprint.ts';
import { lengthOf, missing, balanceOf, partsIn, statsOf, type Design } from '../src/core/design.ts';
import { DUTIES } from '../src/core/duties.ts';
import { jetNeeded } from '../src/core/jets.ts';
import { applyHit, fire, hitsFor, newMission, payout } from '../src/core/mission.ts';
import { METALS, partById, PARTS, type Metal, type PartId } from '../src/core/parts.ts';
import {
  BASICS, eraOf, eraOpen, FIRSTS, gearOf, knows, newFirsts, sortieScience, stateOf, study, techById, techOf, techOfJet, TECHS, watchScience, withNeeds, yearOf, type Telemetry
} from '../src/core/research.ts';
import { buy, markOf, newSave, type Save } from '../src/core/save.ts';
import { SHIPS, shipById } from '../src/core/ships.ts';
import { BASIC_GEAR, reachOf } from '../src/core/watch.ts';

test('Baum: jedes Teil und Material genau einmal, nichts im Kreis, nie vor den Vorgängern', () => {
  for (const { id, loot } of PARTS) assert.equal(TECHS.filter((x) => x.parts?.includes(id)).length, loot ? 0 : 1, id);
  for (const m of Object.keys(METALS) as Metal[]) assert.equal(TECHS.filter((x) => x.metals?.includes(m)).length, 1, m);
  assert.equal(new Set(TECHS.map((x) => x.id)).size, TECHS.length);
  for (const x of TECHS) for (const n of x.needs) assert.ok(techById(n)!.year <= x.year, `${x.id} vor ${n}`);
  // was am Anfang gekauft werden kann, ist auch erforscht
  for (const id of newSave().owned) assert.ok(BASICS.includes(techOf(id).id), id);
  const p = { tech: withNeeds(TECHS.map((x) => x.id)), science: 0 };
  assert.ok(TECHS.every((x) => knows(p, x)));
  assert.equal(yearOf(p), 2021);
  assert.equal(yearOf(newSave()), 1944);
});
test('Ausrüstung wird durch Forschung nie schlechter', () => {
  assert.deepEqual(gearOf(newSave()), BASIC_GEAR);
  const g = gearOf({ tech: withNeeds(TECHS.map((x) => x.id)), science: 0 });
  assert.ok(g.esm < BASIC_GEAR.esm);
  for (const k of ['burn', 'chaff', 'guns', 'helo', 'aim'] as const) assert.ok(g[k] > BASIC_GEAR[k], k);
  assert.ok(g.chaff <= 0.9 && g.guns <= 0.8, 'ein Rest Gefahr bleibt');
});
test('forschen kostet, braucht Vorgänger und offene Zeit', () => {
  const s = newSave();
  s.science = 500;
  assert.equal(stateOf(s, techById('e4')!), 'locked');
  assert.ok(study(s, 'e2'));
  assert.equal(s.science, 500 - techById('e2')!.cost);
  assert.equal(study(s, 'e2'), false, 'nicht zweimal');
  assert.equal(stateOf(s, techById('e4')!), 'locked', 'erst drei Projekte aus der Zeit davor');
  assert.ok(study(s, 'p1') && study(s, 'f1'));
  assert.ok(eraOpen(s, 2) && !eraOpen(s, 3));
  assert.ok(study(s, 'e4'));
  s.science = 0;
  assert.equal(stateOf(s, techById('w2')!), 'poor');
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
  const key = `${save.tech.join()}|${rocket.techs.join()}`;
  let path = paths.get(key);
  if (!path) paths.set(key, (path = route(save, rocket)));
  return { ...path, coins: rocket.parts.filter((id) => !save.owned.includes(id)).reduce((n, id) => n + partById(id)!.price, 0) };
}
function route(save: Save, rocket: Rocket): { order: string[]; science: number } {
  const p = { tech: [...save.tech], science: Infinity };
  const order: string[] = [];
  for (let guard = 0; guard < 80; guard++) {
    const open = rocket.techs.filter((id) => !p.tech.includes(id));
    if (!open.length) break;
    const next = open.find((id) => stateOf(p, techById(id)!) === 'ready')
      ?? TECHS.filter((x) => stateOf(p, x) === 'ready').sort((a, b) => a.cost - b.cost).find((x) => eraOf(x.year) < Math.max(...open.map((id) => eraOf(techById(id)!.year))))!.id;
    study(p, next);
    p.science = Infinity;
    order.push(next);
  }
  return { order, science: order.reduce((n, id) => n + techById(id)!.cost, 0) };
}

test('alle Schiffe und Wachen gehen der Reihe nach, ohne lange zu wiederholen', () => {
  const save = newSave();
  let rocket = rockets.find((x) => x.parts.every((id) => save.owned.includes(id)) && x.text.startsWith('nose-1 body-1 body-1 body-1'))!;
  let rounds = 0;
  const log: string[] = [];
  const fly = (i: number) => {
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
    save.science += watchScience(i, 4, markOf(save, i));
    save.marks[DUTIES[i]!.id] = Math.max(markOf(save, i), 4);
    save.coins += 200 + 60 * i;
    rounds++;
  };
  /** Rakete besorgen, die reicht; fehlt etwas, das Letzte wiederholen */
  const ready = (name: string, fits: (x: Rocket) => boolean, repeat: () => void) => {
    let again = 0;
    while (!fits(rocket)) {
      const best = rockets.filter(fits).map((x) => ({ x, b: bill(save, x) })).sort((a, b) => a.b.science * 12 + a.b.coins - b.b.science * 12 - b.b.coins)[0]!;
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
  const ship = (i: number) => {
    const s = SHIPS[i]!;
    ready(s.name, (x) => x.range > s.distance * 1.08 && hitsFor(s.hp, x.damage) < s.missiles, () => fly(Math.max(0, i - 1)));
    assert.ok(fly(i), s.name);
  };
  const duty = (i: number) => {
    const d = DUTIES[i]!;
    ready(d.name, (x) => reachOf(x.range) >= d.range && hitsFor(shipById(d.toughest).hp, x.damage) <= d.hits, () => (i ? stand(i - 1) : fly(1)));
    stand(i);
  };
  ship(0); ship(1); duty(0); ship(2); duty(1); duty(2); ship(3); duty(3); duty(4); duty(5); ship(4);
  for (let i = 6; i < 11; i++) duty(i);
  ship(5); duty(11);
  const before = rounds;
  ship(6); ship(7);
  if (process.env.LOG) console.log(log.join('\n'), `\n${rounds} Einsätze`);
  assert.ok(before <= 44, `${before} Einsätze`);
  assert.ok(rounds - before <= 20, `${rounds - before} für Kreuzer und Träger`);
  // danach bleibt etwas zu erforschen, aber keine Ewigkeit
  const rest = TECHS.filter((x) => !knows(save, x)).reduce((n, x) => n + x.cost, 0) - save.science;
  const perRound = (sortieScience('frigate', 1, 1, 2) + watchScience(11, 5, 5)) / 2;
  if (process.env.LOG) console.log(`Rest ${rest} P, ${perRound} je Einsatz, Bestmarken offen ${FIRSTS.filter((f) => !save.firsts.includes(f.id)).reduce((n, f) => n + f.science, 0)}`);
  assert.ok(rest > 300 && rest / perRound < 70, `${rest / perRound} Einsätze bis heute`);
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
