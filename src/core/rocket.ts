/** Trägerrakete: aus dem Bauplan werden Stufen mit Schub und Treibstoff. Gebaut wird im Massstab 1:10. */
import { altitude, circle, circular, climb, dry, LOW_ORBIT, massOf, MAX_G, orbitOf, SPACE, onPad, reserve, speedFor, thrustOf, type Ascent, type Goal, type Stage, type Tank, type Vehicle } from './ascent.ts';
import { balanceOf, layout, stagesOf, type Design, type Issue, type Section } from './design.ts';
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
  return { low, far: load.far ? load.far * 1000 : low, range: load.range ? site.test.range : 0 };
};
/** Testflüge gehen in eine andere Richtung als Satelliten */
export const courseOf = (load: SectionPart | null, site: Site): Course => (load?.range ? site.test : site);

/** Nutzlast an der Spitze; eine leere Nasenkappe zählt nicht */
export const payloadOf = (d: Design): SectionPart | null => {
  const first = d[0] && sectionPart(d[0].id);
  return first?.kind === 'nose' && (first.orbit || first.range) ? first : null;
};
const tank = (dry: number, fuel: number, t: Thrust): Tank => ({ dry, fuel, sea: t.sea, vac: t.vac, flow: t.isp * G0 });
const kindIs = (s: Section, kind: SectionPart['kind']): boolean => sectionPart(s.id).kind === kind;
const nameOf = (s: Section): string => sectionPart(s.id).name;
/** flache Stirn ohne Spitze, cw · Fläche in m² */
const BLUNT = 14;
/** so schnell drückt ein Booster auf nur einer Seite die Nase weg, wenn sonst nichts schiebt, in rad/s */
const LEAN = 0.2;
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
/** Rakete zum Fliegen, auch wenn sie schlecht gebaut ist: Was nicht passt, zeigt sich im Flug. null = gar nichts da */
export function vehicleOf(d: Design): Vehicle | null {
  if (!d.length) return null;
  const crown = kindIs(d[0]!, 'nose');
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
    let weak: Stage['weak'];
    const pull = { x: 0, y: 0 };
    const mine = d.slice(from, to + 1);
    // schieben kann nur der hinterste Antrieb; ein zweiter davor trifft ohnehin das Teil dahinter
    const first = mine.findIndex((s) => kindIs(s, 'engine'));
    const motor = mine.findLastIndex((s) => kindIs(s, 'engine'));
    const push = motor < 0 ? null : sectionPart(mine[motor]!.id);
    const thrust = push?.thrust ?? null;
    mine.forEach((s) => {
      const p = sectionOf(s);
      drag += p.drag;
      if (p.kind === 'frame' && (!weak || p.hold! / above < weak.hold / weak.above)) weak = { above, hold: p.hold!, name: p.name };
      if (p.kind !== 'nose') dry += p.mass;
      if (p.fuel) full += p.fuel;
      if (p.kind === 'gyro') turn += p.turn! * 0.0004;
      above += p.mass + (p.fuel ?? 0);
      if (s.id === 'tank-3') tough -= 700;
      for (const f of s.fins) {
        const q = finOf(f);
        drag += q.drag;
        above += q.mass + (q.fuel ?? 0);
        if (q.kind === 'boost') {
          const more = tank(q.mass, q.fuel!, q.thrust!);
          for (let i = 0, n = ringOf(f); i < n; i++) {
            pull.x += (Math.cos(angleOf(f) + (i / n) * 2 * Math.PI) * q.thrust!.sea) / n;
            pull.y += (Math.sin(angleOf(f) + (i / n) * 2 * Math.PI) * q.thrust!.sea) / n;
          }
          // verschiedene Booster an einer Stufe brennen zusammen aus
          side = side ? { dry: side.dry + more.dry, fuel: side.fuel + more.fuel, sea: side.sea + more.sea, vac: side.vac + more.vac, flow: (side.vac + more.vac) / (side.vac / side.flow + more.vac / more.flow) } : more;
        } else {
          dry += q.mass;
          tough += q.lift * 70;
          turn += q.turn * 0.0004;
        }
      }
    });
    const reach = !push ? 0 : push.solid ? sectionOf(mine[motor]!).fuel! : feed(mine, motor);
    // Treibstoff, den niemand erreicht, fliegt als Ballast mit
    const fuel = thrust ? reach * (thrust.thin ?? 1) : 0;
    dry += full - (thrust ? reach : 0);
    const dead = !push ? 'had no engine' : !fuel ? 'had no fuel for its engine' : undefined;
    const behind = first >= 0 ? mine[first + 1] : undefined;
    const net = Math.hypot(pull.x, pull.y);
    const lean = side && net > 1 ? ((pull.x < -1 ? -1 : 1) * LEAN * net) / (side.sea + (fuel ? thrust!.sea : 0)) : 0;
    stages.push({
      ...(thrust && fuel ? tank(dry, fuel, thrust) : { dry, fuel: 0, sea: 0, vac: 0, flow: 1 }), ...(side && { side }),
      ...(push?.solid && { solid: true as const }), ...(dead && { dead }), ...(lean && { lean }), ...(weak && { weak }),
      ...(behind && { blast: `${nameOf(mine[first]!)} fired straight into ${nameOf(behind)}.` }),
      ...(d[to + 1] && sectionPart(d[to + 1]!.id).hot && { hot: true as const })
    });
  }
  // Flossen vor dem Schwerpunkt stellen sie quer, dahinter halten sie sie gerade
  for (const f of fins) if (finPart(f.id).kind === 'fin') front += finOf(f.item).lift * (weight - f.z);
  return { stages: stages.reverse(), payload: crown ? sectionOf(d[0]!).mass : 0, drag, turn, tough: Math.max(1_600, tough), ...(front > 4 && { upset: front / 15 }) };
}
/** Ein Satz für danach: woran es lag. null = alles gut gegangen */
export function whyOf(v: Vehicle, a: Ascent): string | null {
  const s = v.stages[a.stage]!;
  const stage = (i: number) => (v.stages.length > 1 ? `Stage ${i + 1}` : 'It');
  if (a.end === 'blast') return s.blast!;
  if (a.end === 'dud') return s.dead ? `${stage(a.stage)} ${s.dead}.` : 'Nothing pushed.';
  if (a.end === 'pad') return 'Too heavy for its thrust. The flame ate the pad.';
  if (a.end === 'snap') return `The ${v.stages.slice(a.stage).find((x) => x.weak && x.weak.above * a.g * G0 > x.weak.hold * 0.98)?.weak?.name ?? 'frame'} folded under the weight above it.`;
  if (v.upset && (a.end === 'broke' || a.end === 'crash')) return 'Fins ahead of the center of mass turned it around.';
  if (s.lean && a.strapped && (a.end === 'broke' || a.end === 'crash')) return 'The booster pushed on one side only.';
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
  const at = (stage: number) => ({ ...onPad(v, spin), burning: true, stage, strapped: !!v.stages[stage]!.side, side: v.stages[stage]!.side?.fuel ?? 0 });
  const burns = v.stages.map((s, i): Burn => {
    const a = at(i);
    const mass = massOf(v, a);
    // die unterste zündet am Meer, der Rest fast im Vakuum
    const { main, side } = thrustOf(v, a, i ? 60_000 : 0);
    return { stage: v.stages.length - 1 - i, dv: reserve(v, a) - (i + 1 < v.stages.length ? reserve(v, at(i + 1)) : 0), push: (main + side) / mass / G0, seconds: s.fuel ? s.fuel / (s.vac / s.flow) : s.side ? s.side.fuel / (s.side.vac / s.side.flow) : 0, mass };
  });
  return { mass: burns[0]!.mass, dv: reserve(v, at(0)), need: needFor(goalOf(load, site), spin), push: burns[0]!.push, payload: load ? v.payload : 0, burns };
}
/** ohne diesen Schub hebt sie nicht ab */
export const LIFTOFF = 1.05;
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
  for (let i = stages.length - 1; i >= 0; i--) {
    const s = v.stages[stages.length - 1 - i]!;
    // die unterste Stufe darf auch nur aus Boostern bestehen
    if (s.dead && !s.side) at(i, s.dead.includes('no engine') ? 'No engine' : 'No fuel for the engine');
    if (s.blast) out.push({ level: 'stop', stage: i, text: `${many ? `Stage ${stages.length - i}: ` : ''}${s.blast.replace('fired', 'fires').replace(/\.$/, '')}` });
    if (s.lean && Math.abs(s.lean) > 0.02) at(i, 'Booster on one side only', Math.abs(s.lean) > v.turn ? 'stop' : 'warn');
  }
  const lock = rocketMissing(d, site);
  if (lock) out.push({ level: 'stop', text: lock });
  const bottom = stages.length - 1;
  if (!v.stages[0]!.dead || v.stages[0]!.side) {
    if (f.push < LIFTOFF) out.push({ level: 'stop', stage: bottom, text: 'Too heavy to lift off' });
    else if (f.push < 1.2) out.push({ level: 'warn', stage: bottom, text: 'Slow off the pad' });
  }
  if (v.upset) out.push({ level: 'stop', text: 'Fins too far forward, it will flip' });
  for (const [i, s] of v.stages.entries()) if (s.weak) {
    // schwerste Stelle: kurz vor Brennschluss
    const most = Math.max(...v.stages.slice(0, i + 1).map((x, k) => (x.fuel ? Math.min(x.solid ? 99 : MAX_G, x.vac / (f.burns[k]!.mass - x.fuel - (x.side ? x.side.fuel + x.side.dry : 0)) / G0) : 0)));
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
  return f.mass > site.most ? `Too heavy for ${site.name}` : null;
}
/** fliegt den Aufstieg allein */
export const hasAutopilot = (d: Design): boolean => d.some((s) => s.id === ('comp-1' satisfies SectionId));
/** Länge der echten Rakete in Metern */
export const SCALE = 10;
