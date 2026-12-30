/** Wache: Lage zu Beginn, aus dem Auftrag und einer Zufallszahl */
import type { Duty } from './duties.ts';
import { newOverhead } from './overhead.ts';
import { stockFor, SUB_STOCK } from './pads.ts';
import { type Interceptor, isPlane, NAVY_ISSUE, PLANES } from './planes.ts';
import { BATTERIES } from './refit.ts';
import { shipById, type ShipId } from './ships.ts';
import { type Fish, isDeep, NAVY_FISH } from './sonar.ts';
import { knots } from './units.ts';
import {
  ACROSS, angleOf, attackOf, BASIC_GEAR, type Contact, type Emitter, type Gear, headingTo, isSlow, OWN_CALL, polar, REACH, seeded, SHIP_LIFE, sideOf,
  type Spot, STATION, TRADE, typeName, typeOf, type Watch
} from './watch-base.ts';

const CALLS = ['COPPERHEAD', 'TOP HAT', 'MUSTANG', 'SILVER FOX', 'HIGH NOON', 'BULLDOG', 'LONGBOW', 'BLACK JACK', 'IRONWOOD', 'RED BARN'];
const NAMES = ['MARY ELLEN', 'NORTHERN STAR', 'SEA BREEZE', 'ANNA K', 'OCEAN GIFT', 'LADY LUCK', 'BLUE HERON', 'PROVIDER', 'KITTIWAKE', 'EVELYN MAY', 'WESTWIND', 'SAINT PETER'];
const FREIGHT = ['CAPE LORNE', 'GRANITE STATE', 'HARBOR PRIDE', 'PINE RIDGE', 'AMBER COAST', 'LONE EAGLE'];
const WORDS = ['TUNGSTEN', 'HARVEST', 'LANTERN', 'GRANITE', 'COMPASS', 'PRAIRIE', 'MIDNIGHT', 'ORCHARD', 'SADDLE', 'BEACON'];
const PORT = 'PORT STERLING';
const BLANK = {
  id: 0, alt: 0, squawk: false, answer: '', claim: '', slip: 0, esm: null, shown: null, sighted: '', tag: 'unknown', mark: null, held: 0, turned: false, halt: 0, inZone: false, struck: 0, warnedFirst: false, attacked: false, gunned: false,
  prey: false, wounds: 0, muted: false, spotted: false, flashed: false, hurt: null, nextShot: 0, up: 0, heard: 0, bubble: null, bubbles: 0, bow: 0, fate: null
} satisfies Partial<Contact>;
export function newWatch(duty: Duty, seed: number, gear: Gear = BASIC_GEAR, sam: Interceptor = NAVY_ISSUE, fish: Fish = NAVY_FISH, guest?: { ship: ShipId; hp: number; from: string }): Watch {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const between = (a: number, b: number) => a + (b - a) * random();
  const shuffled = <T>(list: readonly T[]): T[] => list.map((v) => ({ v, k: random() })).sort((a, b) => a.k - b.k).map((e) => e.v);

  // Hafen links oder rechts der Basis, die Fahrstrasse kommt von der anderen Seite
  const side = random() < 0.5 ? 1 : -1;
  const harbour = { x: side * 2700, z: 120 };
  const lane = [{ x: -side * 3500, z: -4700 }, { x: -side * 900, z: -3700 }, { x: side * 2000, z: -2200 }, harbour];
  // der Konvoi fährt näher an uns vorbei, damit unsere Raketen ihn decken
  const route = [{ x: -side * 3300, z: -2900 }, { x: -side * 700, z: -2300 }, { x: side * 1500, z: -1500 }, harbour];
  const [challenge, reply, stale] = shuffled(WORDS) as [string, string, string];
  const names = shuffled(NAMES);
  const calls = shuffled(CALLS);
  const freight = duty.cast.some((e) => e.act === 'charge') ? shuffled(FREIGHT) : [];
  const type = BATTERIES[gear.shore - 1];
  const watch: Watch = {
    duty, gear, time: 0, challenge, reply, stale, forces: [], harbour, lane, lamp: null, route: freight.length ? route : null, life: SHIP_LIFE + gear.hull, hull: SHIP_LIFE + gear.hull, convoy: 0, shore: type ? { type, left: type.shots, reload: 0 } : null,
    pad: 'ship', reach: 0, hangar: { left: duty.storm ? 0 : stockFor(duty.missiles), base: { x: -side * 1700, z: 1500 }, jet: null, reload: 0, heavy: false }, coast: { left: stockFor(duty.missiles) + gear.shore, at: { x: -side * 900, z: 900 }, reload: 0 },
    boat: { left: duty.storm ? 0 : SUB_STOCK, at: { x: side * 600, z: -1900 }, state: 'deep', until: 0, id: 0, auto: false, jam: '' },
    missiles: duty.missiles + gear.rounds, chaff: duty.chaff + gear.tubes, strikes: duty.storm ? 0 : duty.strikes + gear.strikes, sams: duty.sams ? duty.sams + gear.rounds : 0, sam, torps: duty.torps ? duty.torps + gear.rounds / 2 : 0, fish, reload: 0,
    radiating: true, power: null, overhead: newOverhead(duty.bird), cloud: 0, noise: 0, pinged: -99, course: (side * Math.PI) / 2, ordered: (side * Math.PI) / 2, helmAt: 0, quarters: { state: 'off', until: 0, since: 0 }, helo: { state: 'deck', id: 0, x: 0, z: 0 }, cap: { state: 'deck', id: 0, ...STATION },
    across: ACROSS, shell: null, guest: null, waiting: [], contacts: [], vampires: [], runners: [], birds: [], pending: [], lines: [], over: false, random
  };

  const cast = duty.cast.flatMap((e) => {
    const n = e.count[0] + Math.floor(random() * (e.count[1] - e.count[0] + 1));
    return Array.from({ length: n }, () => ({ act: e.act, ship: pick(e.ships), flank: e.flank, late: e.late, low: e.low, prey: e.prey ?? false }));
  });
  // Langsame früh, damit niemand am Ende der Wache noch halb unterwegs ist
  const order = shuffled(cast).sort((a, b) => Number(isSlow(b.act)) - Number(isSlow(a.act)));
  order.sort((a, b) => Number(b.act === 'charge') - Number(a.act === 'charge'));
  watch.convoy = order.filter((e) => e.act === 'charge').length;
  const slow = order.filter((e) => isSlow(e.act)).length;
  order.forEach((e, i) => {
    const type = typeOf(e.ship);
    const who = sideOf(e.act);
    const trade = (!isPlane(e.ship) && !isDeep(e.ship) && TRADE[e.ship]) || 'fishing vessel';
    const flight = isPlane(e.ship) ? `FLIGHT ${100 + Math.floor(random() * 800)}` : '';
    const name = e.act === 'charge' ? `SS ${freight.pop() ?? 'OLD FAITHFUL'}` : e.act === 'airliner' ? flight : e.act === 'stray' ? `N${10 + Math.floor(random() * 89)} ${pick(['KILO', 'DELTA', 'ROMEO', 'TANGO'])}` : who === 'neutral' ? names.pop() ?? 'WANDERER' : who === 'friend' ? calls.pop() ?? 'SHORT STOP' : '';
    if (who === 'friend' && e.act !== 'charge') watch.forces.push(name);
    const cover = names[i % Math.max(1, names.length)] ?? 'WANDERER';
    const merchant = `Navy warship, fishing vessel ${cover}, bound for ${PORT}. Over.`;
    const c: Contact = {
      id: 0, side: who, act: e.act, ship: e.ship, name, x: 0, z: 0, heading: 0, speed: type.speed, alt: 0, hp: type.hp, goals: [],
      // die Langsamen teilen sich den Anfang, der Rest kommt gleichmässig verteilt
      born: e.act === 'charge' ? i * 0.1 : e.late !== undefined ? e.late + between(0, 8) : i < slow ? Math.max(0, i - watch.convoy) * between(5, 9) : 7 + ((i - slow) + between(0, 0.6)) * ((duty.length - 50) / Math.max(1, order.length - slow)),
      squawk: false, answer: '', claim: '', tell: '', emits: 'none', slip: 0, esm: null, asked: {}, shown: null, sighted: '', tag: 'unknown', mark: null, held: 0,
      turned: false, halt: 0, inZone: false, struck: 0, warnedFirst: false, attacked: false, gunned: false, prey: e.prey, wounds: 0, muted: false, spotted: false, flashed: false, hurt: null, shots: 0, nextShot: 0, up: 0, heard: 0, bubble: null, bubbles: 0, back: false, bow: 0, fate: null
    };
    const from = e.flank === undefined ? between(-0.72, 0.72) : e.flank * between(0.5, 0.85);
    const start = polar(from, REACH - 60);
    const inwards = (spot: Spot, distance: number) => polar(angleOf(spot) + between(-0.12, 0.12), distance);
    const place = (spot: Spot, goals: Spot[]) => {
      Object.assign(c, spot);
      c.goals = goals;
      c.heading = headingTo(spot, goals[0]!);
    };
    const near = { x: between(-150, 150), z: -between(60, 160) };
    const onLane = lane.map((p) => ({ x: p.x + between(-220, 220), z: Math.min(0, p.z + between(-220, 220)) }));
    const military: Emitter = e.ship === 'dinghy' ? 'none' : 'search';
    const say = (text: string, claim: string) => { c.answer = text; c.claim = claim; };
    switch (e.act) {
      case 'raid':
        c.speed *= between(1, 1.2);
        c.emits = military;
        place(start, [inwards(start, 3200), near]);
        if (random() < 0.5) say(merchant, `F/V ${cover}`);
        c.tell = !c.answer ? 'No IFF, no answer, inbound' : e.ship === 'trawler' ? `Claimed ${PORT}, steered for us` : `No fishing vessel makes ${knots(c.speed)} knots`;
        break;
      case 'mask':
        // fährt brav auf der Fahrstrasse und biegt dann ab; verrät sich kurz mit einem Militärradar
        c.speed *= between(0.85, 1);
        c.emits = 'nav';
        c.slip = between(3300, 4300);
        place(onLane[0]!, [onLane[1]!, near]);
        say(merchant, `F/V ${cover}`);
        c.tell = 'Left the lane toward us and used a military radar';
        break;
      case 'spy':
        c.speed *= between(0.9, 1.05);
        c.emits = military;
        place(start, [inwards(start, 3000), near]);
        say(`${OWN_CALL}, this is ${pick(CALLS)}. I authenticate ${stale}. Over.`, `AUTH ${stale}`);
        c.tell = 'Wrong reply word';
        break;
      case 'creep':
        c.speed *= between(0.8, 1);
        place(start, [inwards(start, 3600), near]);
        if (random() < 0.6) say(merchant, `F/V ${cover}`);
        c.tell = 'Radar silent and held course after our advisory';
        break;
      case 'boat':
        c.speed *= between(0.8, 0.95);
        c.emits = 'search';
        c.shots = e.ship === 'patrol' ? 2 : 3;
        place(start, [inwards(start, 3300), polar(from + between(-0.4, 0.4), 1700), near]);
        c.tell = 'Military radar, no answer, launched missiles';
        break;
      case 'jam':
        c.speed *= between(0.7, 0.85);
        c.emits = 'jam';
        place(start, [inwards(start, 3000), near]);
        c.tell = 'Jammed our radar';
        break;
      case 'mayday':
        c.speed *= between(1, 1.15);
        c.emits = 'nav';
        c.slip = between(2700, 3600);
        place(start, [inwards(start, 3200), near]);
        say(`Mayday, mayday. ${cover}. Engine dead, adrift, taking water. Need assistance. Over.`, 'MAYDAY, ADRIFT');
        c.tell = `Claimed to be adrift at ${knots(c.speed)} knots`;
        break;
      case 'decoy':
        c.speed = between(1.6, 2.4);
        c.hp = 30;
        place(polar(from, between(3900, 4700)), [polar(from + between(-0.2, 0.2), 1900)]);
        c.tell = 'Raft with a radar reflector: big echo, no radar, no wake';
        break;
      case 'lane':
        c.speed *= between(0.8, 1);
        c.emits = random() < 0.85 ? 'nav' : 'none';
        place(onLane[0]!, [...onLane.slice(1, 3), harbour]);
        say(`Navy warship, ${trade} ${name}, bound for ${PORT}. Over.`, `${name}`);
        break;
      case 'fish': {
        const middle = polar(between(-0.6, 0.6), between(3700, 4600));
        const loop = Array.from({ length: 4 }, () => ({ x: middle.x + between(-800, 800), z: middle.z + between(-700, 700) }));
        c.speed *= between(0.5, 0.8);
        c.emits = random() < 0.6 ? 'nav' : 'none';
        place(polar(angleOf(middle), REACH - 60), [...loop, polar(angleOf(middle), REACH + 200)]);
        if (random() < 0.75) say(`Navy warship, ${trade} ${name}. Nets are out, we are fishing here. Over.`, `${name}, FISHING`);
        break;
      }
      case 'lost':
        c.speed *= between(0.8, 1);
        c.emits = random() < 0.4 ? 'nav' : 'none';
        place(start, [inwards(start, 3000), near]);
        say(`Navy warship, ${trade} ${name}. We lost our compass. Where are we? Over.`, `${name}, LOST`);
        break;
      case 'deaf':
        c.speed *= between(0.8, 1);
        place(start, [inwards(start, 3000), near]);
        break;
      case 'tattle': {
        c.emits = 'search';
        c.speed *= 1.1;
        const post = polar(between(-0.5, 0.5), 3600);
        place(polar(angleOf(post), REACH - 60), [post, ...Array.from({ length: 9 }, (_, n) => polar(angleOf(post) + (n % 2 ? 0.22 : -0.22), 3700))]);
        say('Navy warship, research vessel MERIDIAN. Ocean survey in international waters. Out.', 'R/V MERIDIAN, SURVEY');
        break;
      }
      case 'patrol': {
        const first = from < 0 ? -0.74 : 0.74;
        const loop = [1, 0.35, -0.35, -1].map((k) => polar(first * k, between(2900, 3500)));
        c.squawk = 'friend';
        c.emits = 'search';
        place(polar(first, REACH - 60), [...loop, polar(-first, REACH + 200)]);
        say(`${OWN_CALL}, this is ${name}. I authenticate ${reply}. Over.`, `AUTH ${reply}`);
        break;
      }
      case 'strafe': {
        // kommt schnell und sinkt; im Tiefflug hört man es, bevor man es sieht
        c.speed *= e.low ? 0.76 : between(0.94, 1.04);
        c.emits = e.low || random() < 0.6 ? 'search' : 'none';
        place(start, [inwards(start, 3400), near]);
        const lie = random();
        if (lie < 0.25) say(`Navy warship, this is ${flight}. Climbing out of ${PORT}. Over.`, flight);
        else if (lie < 0.5) say(`${OWN_CALL}, this is ${pick(CALLS)}. I authenticate ${stale}. Over.`, `AUTH ${stale}`);
        c.tell = e.low ? 'On the deck, fast, straight at us' : lie < 0.25 ? 'No airliner descends toward a warship' : lie < 0.5 ? 'Wrong reply word' : 'Fast, descending, no IFF, no answer';
        break;
      }
      case 'bomber':
        c.speed *= between(0.95, 1.05);
        c.emits = 'search';
        c.shots = 2;
        place(start, [inwards(start, 2600), polar(from + between(-0.3, 0.3), 1500)]);
        c.tell = 'Military radar, no answer, launched missiles';
        break;
      case 'airliner': {
        // Luftstrasse quer über den Schirm, in gleicher Höhe; bei manchen ist der Transponder tot
        const dead = random() < 0.25;
        const far = between(1500, 3600);
        c.speed *= between(0.95, 1.05);
        c.squawk = !dead && 'civil';
        c.emits = 'nav';
        const way = random() < 0.5 ? 1 : -1;
        const line = (x: number) => ({ x: x * way, z: -far + x * way * 0.12 });
        const wide = Math.sqrt((REACH - 60) ** 2 - far ** 2) * 0.9;
        place(line(-wide), [line(0), line(REACH * 1.3)]);
        say(`Navy warship, ${flight}, level at angels ${Math.round(PLANES.airliner.alt[0] / 1000)} plus.${dead ? ' Our transponder is out.' : ''} Over.`, flight);
        break;
      }
      case 'stray':
        c.speed *= between(0.9, 1.1);
        place(start, [inwards(start, 3000), near]);
        if (random() < 0.75) say(`Uh, Navy ship, this is ${name}. I think I'm lost. Low on fuel. Over.`, `${name}, LOST`);
        break;
      case 'cap':
      case 'lame':
        c.speed *= e.act === 'lame' ? 0.8 : between(0.95, 1.05);
        c.squawk = e.act === 'cap' && 'friend';
        c.emits = 'search';
        place(start, [inwards(start, 2800), { x: near.x, z: 100 }]);
        say(`${OWN_CALL}, this is ${name}, feet wet, inbound. I authenticate ${reply}. Over.`, `AUTH ${reply}`);
        break;
      case 'lurk': {
        // schleicht auf Batterie heran, schnorchelt einmal kurz; beim Konvoi liegt es schon auf der Lauer
        c.speed *= between(0.9, 1.1);
        c.shots = 2;
        c.bubbles = 1;
        if (e.prey) {
          const post = route[2]!;
          const wait = { x: post.x - side * between(300, 1000), z: post.z - between(850, 1250) };
          c.speed *= 0.5;
          // wartet, bis der Konvoi ganz da ist
          c.nextShot = e.late! + 40;
          place(wait, [{ x: wait.x - side * 500, z: wait.z }, wait]);
        } else {
          const begin = polar(from, between(3900, 4700));
          c.slip = between(3200, 3700);
          place(begin, [polar(from + between(-0.2, 0.2), 2600), near]);
          if (random() < 0.25) say(`${OWN_CALL}, this is ${pick(CALLS)}. I authenticate ${stale}. Out.`, `AUTH ${stale}`);
        }
        c.tell = c.answer ? 'Wrong reply word' : 'Hum at 50 hertz. Ours is 60';
        break;
      }
      case 'sister': {
        const begin = polar(from, between(3300, 4000));
        place(begin, [polar(-from * 0.6, 2700), polar(-from, 4200), begin]);
        say(`${OWN_CALL}, this is ${name}, deep. I authenticate ${reply}. Out.`, `AUTH ${reply}`);
        break;
      }
      case 'whale': {
        const middle = polar(from, between(2700, 3600));
        c.slip = between(8, 16);
        place(middle, Array.from({ length: 12 }, () => ({ x: middle.x + between(-700, 700), z: Math.min(-900, middle.z + between(-600, 600)) })));
        break;
      }
      case 'charge': {
        // in Kiellinie, der erste ist schon weit vorn
        const back = i * 520;
        const [a, b] = [route[0]!, route[1]!];
        const far = Math.hypot(b.x - a.x, b.z - a.z);
        const k = 0.42 - back / far;
        c.squawk = 'friend';
        c.emits = 'nav';
        c.tag = 'friend';
        c.shown = 'friend';
        place({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, route.slice(1));
        say(`${OWN_CALL}, this is ${name}. Glad to have you with us. Over.`, 'CONVOY');
        break;
      }
      case 'home':
      case 'mute':
        c.speed *= between(0.95, 1.15);
        c.squawk = e.act === 'home' && 'friend';
        c.emits = 'search';
        place(start, [inwards(start, 2800), near]);
        say(`${OWN_CALL}, this is ${name}. I authenticate ${reply}. Over.`, `AUTH ${reply}`);
        break;
    }
    if (isPlane(e.ship)) c.alt = e.low ? between(100, 250) : between(...PLANES[e.ship].alt);
    if (who === 'hostile') c.name = e.act === 'decoy' ? 'Decoy raft' : typeName('hostile', e.ship);
    watch.waiting.push(c);
  });
  if (guest) {
    // eigener Zufall, damit die Wache sonst gleich bleibt; diesmal kennt der Horcher das Radar
    const roll = seeded(seed ^ 0x51f15e);
    const type = shipById(guest.ship);
    const from = (roll() < 0.5 ? -1 : 1) * (0.25 + roll() * 0.5);
    const start = polar(from, REACH - 60);
    const goals = [polar(from * 0.8, 3300), { x: 0, z: -110 }];
    const missiles = attackOf(guest.ship).power > 1 ? 2 : 0;
    watch.guest = { ship: guest.ship, from: guest.from };
    watch.waiting.push({
      ...BLANK, asked: {}, side: 'hostile', act: missiles ? 'boat' : 'raid', ship: guest.ship, name: typeName('hostile', guest.ship), ...start, heading: headingTo(start, goals[0]!), goals,
      speed: type.speed * (missiles ? 0.9 : 1.1), hp: Math.max(guest.hp, type.hp * 0.5), born: duty.length * (0.4 + roll() * 0.2), emits: 'search', shots: missiles, back: true, tell: `Same radar as in “${guest.from}”`
    });
  }
  watch.waiting.sort((a, b) => a.born - b.born);
  watch.waiting.forEach((c, i) => { c.id = i + 1; });
  watch.forces.sort();
  return watch;
}
