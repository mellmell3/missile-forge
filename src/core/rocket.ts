/** Trägerrakete: aus dem Bauplan werden Stufen mit Schub und Treibstoff. Gebaut wird im Massstab 1:10. */
import {
  altitude, circle, circular, climb, dry, flanked, leanOf, loadOf, LOW_ORBIT, massOf, MAX_G, onPad, orbitOf, packsOf, reserve, SPACE, spansOf, speedFor, thrustOf,
  type Ascent, type Goal, type Side, type Span, type Stage, type Tank, type Vehicle
} from './ascent.ts';
import { podAdvice, podOf } from './crew.ts';
import { legAdvice } from './landing.ts';
import { kitAdvice, kitOf, rides } from './cargo.ts';
import { BRACE, isArm, stackOf } from './racks.ts';
import { balanceOf, crownAt, layout, stagesOf, type Design, type Fin, type Issue, type Section } from './design.ts';
import { isSat, SERVICE } from './satellites.ts';
import { siteById, spinOf, type Course, type Site } from './sites.ts';
import { angleOf, finOf, finPart, ringOf, sectionOf, sectionPart, type SectionId, type SectionPart, type Thrust } from './parts.ts';

const G0 = 9.80665;
const CAPE = siteById('cape');
/** Δv, das dieses Ziel samt Verlusten vom Boden aus braucht; spin = was die Erddrehung schenkt */
export const needFor = (goal: Goal, spin = spinOf(CAPE)): number => {
  const gift = spinOf(CAPE) - spin;
  if (goal.range) return Math.round((8_250 + gift) / 10) * 10;
  const km = goal.low / 1000;
  return Math.round((9_080 + (km - 200) * 5 + (goal.far > goal.low ? speedFor(goal.low, goal.far) - circular(goal.low) : 0) + gift) / 10) * 10;
};
/** Ziel der Nutzlast von diesem Startplatz aus */
export const goalOf = (load: SectionPart | null, site: Site = CAPE): Goal => {
  // ohne Nutzlast einfach so hoch wie möglich
  if (!load) return circle(200_000);
  const low = (load.orbit ?? 0) * 1000;
  return { low, far: load.far ? load.far * 1000 : low, range: load.range ? site.test.range : 0, ...(load.crew && { home: site.home }) };
};
/** Testflüge gehen in eine andere Richtung als Satelliten */
export const courseOf = (load: SectionPart | null, site: Site): Course => (load?.range ? site.test : site);

/** Nutzlast an der Spitze, auch hinter Rettungsteilen; eine leere Nasenkappe zählt nicht */
export const payloadOf = (d: Design): SectionPart | null => {
  const top = d[crownAt(d)];
  const first = top && (top.high ? sectionOf(top) : sectionPart(top.id));
  return first?.kind === 'nose' && (first.orbit || first.range) ? first : null;
};
const tank = (dry: number, fuel: number, t: Thrust): Tank => ({ dry, fuel, sea: t.sea, vac: t.vac, flow: t.isp * G0 });
const kindIs = (s: Section, kind: SectionPart['kind']): boolean => sectionPart(s.id).kind === kind;
const nameOf = (s: Section): string => sectionPart(s.id).name;
/** flache Stirn ohne Spitze, cw · Fläche in m² */
const BLUNT = 14;
/** so schnell drückt ein Booster auf nur einer Seite die Nase weg, wenn sonst nichts schiebt, in rad/s */
const LEAN = 0.2;
/** flache Stirn eines Seitenstapels ohne Spitze, cw · Fläche in m² */
const BLUNT_SIDE = 5;
/** Was der Antrieb dieser Stufe über Tanks ohne Lücke erreicht, nach vorn und nach hinten; ein Gitterstück lässt keinen Treibstoff durch */
function feed(d: Design, motor: number): number {
  let fuel = 0;
  for (const way of [-1, 1]) for (let i = motor + way; d[i]; i += way) {
    const p = sectionOf(d[i]!);
    if (p.kind === 'frame' || p.kind === 'engine') break;
    if (p.kind === 'tank') fuel += p.fuel!;
  }
  return fuel;
}
/** Ein Seitenträger mit allen Kopien. core = Antrieb der Stufe, an der er hängt */
function flankOf(f: Fin, spot: { section: number; fin: number }, core: SectionPart | null): { side: Side; drag: number; turn: number; /** Richtung, wenn sie sich nicht aufheben */ pull: { x: number; y: number } } {
  const arm = finOf(f);
  const stack = stackOf(f);
  const n = ringOf(f);
  const first = stack.findIndex((s) => kindIs(s, 'engine'));
  const motor = stack.findLastIndex((s) => kindIs(s, 'engine'));
  const push = motor < 0 ? null : sectionOf(stack[motor]!);
  const parts = stack.map(sectionOf);
  const full = parts.reduce((m, p) => m + (p.fuel ?? 0), 0);
  // Kerosin und Wasserstoff passen nicht in die gleiche Leitung, und Feststoff fliesst nicht
  const line = !!f.feed && !!core?.thrust && !core.solid && !push?.solid && (!push || (push.thrust!.thin ?? 1) === (core.thrust.thin ?? 1));
  const own = push ? (push.solid ? push.fuel! : feed(stack, motor)) : line ? full : 0;
  const thin = (push ?? (line ? core : null))?.thrust?.thin ?? 1;
  const motored = !!push && (own > 0 || line);
  const dry = arm.mass + n * (parts.reduce((m, p) => m + p.mass, 0) + (full - own) + (f.brace ? 260 : 0) + (f.feed ? 140 : 0));
  const behind = first >= 0 ? stack[first + 1] : undefined;
  const wrong = stack.find((s) => s.flip && kindIs(s, 'engine'));
  const t = motored ? push.thrust! : { sea: 0, vac: 0, isp: 300 };
  const at = Array.from({ length: n }, (_, i) => angleOf(f) + (i / n) * 2 * Math.PI);
  return {
    side: {
      dry, fuel: n * own * thin, sea: n * t.sea, vac: n * t.vac, flow: t.isp * G0, name: arm.name, copies: n, drops: !!arm.drops, motor: motored, spot,
      hold: arm.hold! * (f.brace ? BRACE : 1), ...(f.brace && { braced: true as const }), ...(line && { line: true as const }), ...(push?.solid && { solid: true as const }),
      ...(wrong ? { blast: `${nameOf(wrong)} on the side was mounted upside down.` } : behind && { blast: `${nameOf(stack[first]!)} on the side fired straight into ${nameOf(behind)}.` })
    },
    drag: n * (parts.reduce((m, p) => m + p.drag, 0) + (kindIs(stack[0]!, 'nose') ? 0 : BLUNT_SIDE)),
    turn: n * parts.reduce((m, p) => m + (p.kind === 'gyro' ? p.turn! * 0.0004 : 0), 0),
    pull: { x: at.reduce((m, q) => m + Math.cos(q), 0) / n, y: at.reduce((m, q) => m + Math.sin(q), 0) / n }
  };
}
/** Startgewicht laut Bauplan */
const weigh = (d: Design): number => Math.max(1, balanceOf(d).mass);
/** Rakete zum Fliegen, auch wenn sie schlecht gebaut ist: Was nicht passt, zeigt sich im Flug. null = gar nichts da */
export function vehicleOf(d: Design): Vehicle | null {
  if (!d.length) return null;
  const tip = d[crownAt(d)]!;
  const crown = kindIs(tip, 'nose');
  // zur Kapsel gehört auch, was mit ihr geht
  const kit = kitOf(d);
  const pod = podOf(d) ?? kit;
  // Rettungsteile vor einer Kapsel gehören zu ihr, vor einem Satelliten zur Rakete
  const aboard = (i: number) => !!pod && i >= (kit?.frame ?? 0) && i <= pod.last;
  let drag = crown ? 0 : BLUNT;
  let turn = 0.05;
  let tough = 4_300;
  // Gewicht über jedem Teil, fürs Durchknicken
  let above = 0;
  let front = 0;
  const { fins } = layout(d);
  const { weight } = balanceOf(d);
  const stages: Stage[] = [];
  for (const { from, to } of stagesOf(d)) {
    let dry = 0;
    let full = 0;
    let side: Tank | undefined;
    const flanks: { fin: Fin; spot: { section: number; fin: number } }[] = [];
    let weak: Stage['weak'];
    const pull = { x: 0, y: 0 };
    const mine = d.slice(from, to + 1);
    // schieben kann nur der hinterste Antrieb; ein zweiter davor trifft ohnehin das Teil dahinter
    const first = mine.findIndex((s) => kindIs(s, 'engine'));
    const motor = mine.findLastIndex((s) => kindIs(s, 'engine'));
    const push = motor < 0 ? null : sectionOf(mine[motor]!);
    const thrust = push?.thrust ?? null;
    mine.forEach((s, section) => {
      const p = sectionOf(s);
      drag += p.drag;
      if (p.kind === 'frame' && (!weak || p.hold! / above < weak.hold / weak.above)) weak = { above, hold: p.hold!, name: p.name };
      if (p.kind !== 'nose' && !aboard(from + section)) dry += p.mass;
      if (p.fuel) full += p.fuel;
      if (p.kind === 'gyro') turn += p.turn! * 0.0004;
      above += p.mass + (p.fuel ?? 0);
      if (s.id === 'tank-3') tough -= 700;
      for (const [k, f] of s.fins.entries()) {
        const q = finOf(f);
        drag += q.drag;
        above += q.mass + (q.fuel ?? 0);
        if (isArm(f) && stackOf(f).length) {
          flanks.push({ fin: f, spot: { section: from + section, fin: k } });
          above += stackOf(f).reduce((n, x) => n + sectionOf(x).mass + (sectionOf(x).fuel ?? 0), 0) * ringOf(f);
        } else if (q.kind === 'boost') {
          const more = tank(q.mass, q.fuel!, q.thrust!);
          for (let i = 0, n = ringOf(f); i < n; i++) {
            pull.x += (Math.cos(angleOf(f) + (i / n) * 2 * Math.PI) * q.thrust!.sea) / n;
            pull.y += (Math.sin(angleOf(f) + (i / n) * 2 * Math.PI) * q.thrust!.sea) / n;
          }
          // verschiedene Booster an einer Stufe brennen zusammen aus
          side = side ? { dry: side.dry + more.dry, fuel: side.fuel + more.fuel, sea: side.sea + more.sea, vac: side.vac + more.vac, flow: (side.vac + more.vac) / (side.vac / side.flow + more.vac / more.flow) } : more;
        } else {
          if (!(aboard(from + section) && rides(q.kind))) dry += q.mass;
          tough += q.lift * 70;
          turn += q.turn * 0.0004;
        }
      }
    });
    const reach = !push ? 0 : push.solid ? sectionOf(mine[motor]!).fuel! : feed(mine, motor);
    // Treibstoff, den niemand erreicht, fliegt als Ballast mit
    const fuel = thrust ? reach * (thrust.thin ?? 1) : 0;
    dry += full - (thrust ? reach : 0);
    const wings = flanks.map(({ fin, spot }) => flankOf(fin, spot, push));
    for (const w of wings) {
      drag += w.drag;
      turn += w.turn;
    }
    // eine Leitung kann auch einen Antrieb ohne eigenen Tank füttern
    const fed = !!thrust && wings.some((w) => w.side.line && w.side.fuel);
    const dead = !push ? 'had no engine' : !fuel && !fed ? 'had no fuel for its engine' : undefined;
    const behind = first >= 0 ? mine[first + 1] : undefined;
    const wrong = mine.find((s) => s.flip && kindIs(s, 'engine'));
    const all = wings.reduce((n, w) => n + w.side.sea, (side?.sea ?? 0) + (fuel || fed ? thrust!.sea : 0));
    const tilt = (q: { x: number; y: number }, k: number) => (Math.hypot(q.x, q.y) * Math.abs(k) > 1e-6 ? { lean: { x: q.x * k, y: q.y * k } } : {});
    const sides: Side[] = side ? [{ ...side, name: 'booster', copies: 1, drops: true, motor: true, solid: true, ...tilt(pull, LEAN / all) }] : [];
    // ohne eigenen Schub zieht sein Gewicht sie auf die andere Seite
    for (const { side: x, pull: q } of wings) sides.push({ ...x, ...tilt(q, LEAN * (x.motor && all ? x.sea / all : (-0.5 * (x.dry + x.fuel)) / weigh(d))) });
    stages.push({
      ...(thrust && (fuel || fed) ? tank(dry, fuel, thrust) : { dry, fuel: 0, sea: 0, vac: 0, flow: 1 }), ...(sides.length && { sides }),
      ...(push?.solid && { solid: true as const }), ...(dead && { dead }), ...(weak && { weak }),
      ...(wrong ? { blast: `${nameOf(wrong)} was mounted upside down.` } : behind && { blast: `${nameOf(mine[first]!)} fired straight into ${nameOf(behind)}.` }),
      ...(d[to + 1] && sectionPart(d[to + 1]!.id).hot && { hot: true as const })
    });
  }
  // Flossen vor dem Schwerpunkt stellen sie quer, dahinter halten sie sie gerade
  for (const f of fins) if (finPart(f.id).kind === 'fin') front += finOf(f.item).lift * (weight - f.z);
  return { stages: stages.reverse(), payload: pod ? pod.mass : crown ? sectionOf(tip).mass : 0, drag, turn, tough: Math.max(1_600, tough), ...(front > 4 && { upset: front / 15 }) };
}
/** Ein Satz für danach: woran es lag. null = alles gut gegangen */
export function whyOf(v: Vehicle, a: Ascent): string | null {
  const s = v.stages[a.stage]!;
  const stage = (i: number) => (v.stages.length > 1 ? `Stage ${i + 1}` : 'It');
  if (a.cause) return a.cause;
  if (a.end === 'dud') return s.dead ? `${stage(a.stage)} ${s.dead}.` : 'Nothing pushed.';
  if (a.end === 'pad') return 'Too heavy for its thrust. The flame ate the pad.';
  if (v.upset && (a.end === 'broke' || a.end === 'crash')) return 'Fins ahead of the center of mass turned it around.';
  // zu schief zum Gegensteuern: dann lag es daran, auch wenn sie noch eine Weile geflogen ist
  const now = leanOf(s.sides, (_x, i) => a.packs[i]!.on) && (a.end === 'broke' || a.end === 'crash') ? s : undefined;
  const lopsided = now ?? (orbitOf(a).peri < LOW_ORBIT && (dry(a) || a.end) ? v.stages.slice(0, a.stage + 1).find((q) => Math.abs(leanOf(q.sides, () => true)) > v.turn) : undefined);
  const tilt = lopsided && worst(lopsided.sides!);
  if (tilt) return tilt.motor ? `The ${tilt.spot ? 'side stack' : 'booster'} pushed on one side only.` : 'The side stack hung on one side only.';
  if (s.dead) return `${stage(a.stage)} ${s.dead}.`;
  if (orbitOf(a).peri < LOW_ORBIT && (dry(a) || (a.end && altitude(a) < SPACE && climb(a).up < 0))) return dry(a) ? 'Ran out of fuel and fell back.' : 'Too little push. It sank back.';
  if (a.end === 'broke') return 'It turned too hard in thick air.';
  return null;
}

/** Eine Stufe in Zahlen; stage zählt wie im Bauplan von vorn */
export interface Burn { stage: number; dv: number; /** Schub durch Gewicht beim Zünden */ push: number; seconds: number; mass: number }
export interface Figures { mass: number; dv: number; need: number; push: number; payload: number; burns: Burn[] }
export function figuresOf(d: Design, site: Site = CAPE): Figures | null {
  const v = vehicleOf(d);
  if (!v) return null;
  const load = payloadOf(d);
  const spin = spinOf(site, courseOf(load, site));
  const at = (stage: number) => ({ ...onPad(v, spin), burning: true, stage, packs: packsOf(v.stages[stage]) });
  const burns = v.stages.map((s, i): Burn => {
    const a = at(i);
    const mass = massOf(v, a);
    // die unterste zündet am Meer, der Rest fast im Vakuum
    const { main, side } = thrustOf(v, a, i ? 60_000 : 0);
    const [x] = s.sides ?? [];
    const seconds = flanked(s) ? spansOf(s, s.fuel, a.packs, 0).reduce((n, p) => n + p.time, 0) : s.fuel ? s.fuel / (s.vac / s.flow) : x ? x.fuel / (x.vac / x.flow) : 0;
    return { stage: v.stages.length - 1 - i, dv: reserve(v, a) - (i + 1 < v.stages.length ? reserve(v, at(i + 1)) : 0), push: (main + side) / mass / G0, seconds, mass };
  });
  return { mass: burns[0]!.mass, dv: reserve(v, at(0)), need: needFor(goalOf(load, site), spin), push: burns[0]!.push, payload: load ? v.payload : 0, burns };
}
/** So brennt Stufe j ab, mit allem darüber */
const spansIn = (v: Vehicle, j: number): Span[] => {
  const s = v.stages[j]!;
  return spansOf(s, s.fuel, packsOf(s), v.payload + v.stages.slice(j + 1).reduce((n, q) => n + q.dry + q.fuel + (q.sides ?? []).reduce((m, x) => m + x.dry + x.fuel, 0), 0));
};
/** Beschleunigung dabei in m/s², wenn sie mass wiegt: Flüssige Triebwerke im Rumpf drosseln bei zu viel */
const pullOf = (s: Stage, p: Span, mass: number): number => Math.min(p.push / mass, s.solid ? Infinity : Math.max(MAX_G * G0, p.each.reduce((n, q) => n + q, 0) / mass));
/** Gruppe, die am stärksten zur Seite zieht */
const worst = (sides: readonly Side[]): Side => sides.reduce((a, b) => (Math.hypot(b.lean?.x ?? 0, b.lean?.y ?? 0) > Math.hypot(a.lean?.x ?? 0, a.lean?.y ?? 0) ? b : a));
/** ohne diesen Schub hebt sie nicht ab */
export const LIFTOFF = 1.05;
/** Bericht von nachher als Warnung vorher */
const soon = (text: string): string => text.replace('fired', 'fires').replace('was mounted', 'is mounted').replace(/\.$/, '');
/** Rat des Startleiters: stop = daran scheitert sie, geflogen werden darf sie trotzdem */
export function rocketReport(d: Design, site: Site = CAPE): Issue[] {
  const out: Issue[] = [];
  const stages = stagesOf(d);
  const many = stages.length > 1;
  const at = (stage: number, text: string, level: Issue['level'] = 'stop') => out.push({ level, stage, text: many ? `Stage ${stages.length - stage}: ${text[0]!.toLowerCase()}${text.slice(1)}` : text });
  const v = vehicleOf(d);
  const f = figuresOf(d, site);
  if (!v || !f) return [{ level: 'stop', text: 'Nothing on the bench' }];
  const load = payloadOf(d);
  if (!load) out.push({ level: 'warn', text: 'No payload' });
  if (load) out.push(...kitAdvice(d, { peri: goalOf(load, site).low / 1000, apo: goalOf(load, site).far / 1000 }, site.id));
  out.push(...legAdvice(d));
  for (const { level, section, text } of podAdvice(d)) out.push({ level, spot: { section }, text });
  if (!podOf(d)) d.forEach((s, section) => { if (kindIs(s, 'rescue')) out.push({ level: 'warn', spot: { section }, text: `${nameOf(s)} without a capsule on top` }); });
  for (let i = stages.length - 1; i >= 0; i--) {
    const s = v.stages[stages.length - 1 - i]!;
    // die unterste Stufe darf auch nur aus Boostern bestehen
    const alone = !s.sides?.some((x) => x.motor && x.fuel);
    if (s.dead && alone) at(i, s.dead.includes('no engine') ? 'No engine' : 'No fuel for the engine');
    if (s.blast) out.push({ level: 'stop', stage: i, text: `${many ? `Stage ${stages.length - i}: ` : ''}${soon(s.blast)}` });
    for (const x of s.sides ?? []) {
      const put = (text: string, level: Issue['level'] = 'warn') => out.push({ level, stage: i, ...(x.spot && { spot: x.spot }), text });
      if (x.blast && x.motor) put(soon(x.blast), 'stop');
      if (!x.spot) continue;
      const fin = d[x.spot.section]!.fins[x.spot.fin]!;
      if (stackOf(fin).some((q) => kindIs(q, 'engine')) && !x.motor) put('Side engine has no fuel');
      if (stackOf(fin).some((q) => kindIs(q, 'tank')) && !x.motor && !x.line) put('Side tanks need a fuel line');
      if (fin.feed && !x.line) put('That line carries nothing the core can burn');
    }
    const spans = spansIn(v, stages.length - 1 - i);
    // auch wenn sie sich am Anfang aufheben: Brennt eine Seite früher aus, zieht die andere allein
    const lean = Math.max(0, ...spans.map((p) => Math.abs(leanOf(s.sides, (x, k) => p.packs[k]!.on && (!!p.each[k] || !x.motor)))));
    if (lean > 0.02) at(i, worst(s.sides!).spot ? 'Side stack on one side only' : 'Booster on one side only', lean > v.turn ? 'stop' : 'warn');
    // was an der Seite hängt, zerrt am stärksten, wenn es fast leer mitschiebt oder voll mitgezogen wird
    if (flanked(s)) {
      s.sides!.forEach((x, k) => {
        // solange die Stufen darunter brennen, hängt sie voll daran
        const below = Math.max(0, ...v.stages.slice(0, stages.length - 1 - i).flatMap((_q, j) => spansIn(v, j).map((p) => loadOf(x, x.fuel, 0, pullOf(v.stages[j]!, p, p.to)))));
        const most = Math.max(below, ...spans.flatMap((p) => (p.packs[k]!.on ? [p.from, p.to].map((m, late) => {
          const next = spans[spans.indexOf(p) + 1];
          return loadOf(x, late ? (next?.packs[k]!.on ? next.packs[k]!.left : 0) : p.packs[k]!.left, p.each[k]!, pullOf(s, p, m));
        }) : [])));
        if (x.hold && most > x.hold) out.push({ level: 'warn', stage: i, spot: x.spot!, text: x.braced ? 'Side stack tears off under load' : 'Side stack tears off, it needs a strut' });
      });
    }
  }
  const lock = rocketMissing(d, site);
  if (lock) out.push({ level: 'stop', text: lock });
  const bottom = stages.length - 1;
  if (!v.stages[0]!.dead || v.stages[0]!.sides?.some((x) => x.motor && x.fuel)) {
    if (f.push < LIFTOFF) out.push({ level: 'stop', stage: bottom, text: 'Too heavy to lift off' });
    else if (f.push < 1.2) out.push({ level: 'warn', stage: bottom, text: 'Slow off the pad' });
  }
  if (v.upset) out.push({ level: 'stop', text: 'Fins too far forward, it will flip' });
  for (const [i, s] of v.stages.entries()) if (s.weak) {
    // schwerste Stelle: kurz vor Brennschluss
    const most = Math.max(...v.stages.slice(0, i + 1).map((x, k) => (x.fuel ? Math.min(x.solid ? 99 : MAX_G, x.vac / (f.burns[k]!.mass - x.fuel - (x.sides ?? []).reduce((n, y) => n + y.fuel + y.dry, 0)) / G0) : 0)));
    if (s.weak.above * most * G0 > s.weak.hold) out.push({ level: 'warn', stage: stages.length - 1 - i, text: `${s.weak.name} folds under that weight` });
  }
  if (f.dv < f.need) out.push({ level: 'warn', text: load?.range ? 'Not enough delta-v for the range' : 'Not enough delta-v for orbit' });
  for (const b of f.burns.slice(1)) if (b.push < 0.55 && b.push > 0) at(b.stage, 'Weak engine, will sag', 'warn');
  layout(d).fins.forEach(({ id, spot }) => {
    if (finPart(id).kind === 'fin' && spot.section < stages.at(-1)!.from) out.push({ level: 'warn', spot, text: 'Fins do nothing above the air' });
  });
  return out;
}
/** Was den Start wirklich verhindert: Regeln des Startplatzes, keine Baufehler. null = darf aufs Pult */
export function rocketMissing(d: Design, site: Site = CAPE): string | null {
  const f = figuresOf(d, site);
  if (!f) return 'Nothing on the bench';
  const load = payloadOf(d)?.id;
  const only = isSat(load) && SERVICE[load].only;
  if (only && only !== site.id) return `Only from ${siteById(only).name}`;
  return f.mass > site.most ? 'Too heavy for the site' : null;
}
/** fliegt den Aufstieg allein */
export const hasAutopilot = (d: Design): boolean => d.some((s) => s.id === ('comp-1' satisfies SectionId));
/** Länge der echten Rakete in Metern */
export const SCALE = 10;
