/**
 * Zündfolge von Hand, wie die Stufenliste bei Kerbal: Was in welchem Schritt zündet und was sich löst.
 * Ohne eigene Folge läuft alles von selbst: hinterste Stufe zuerst, abwerfen, nächste zünden. Wer sie ändert, kann sich auch verrechnen.
 * Der nächste Schritt kommt, sobald alles leer ist, was brennt.
 */
import { cleanTrim, DROPS, finPart, partById, sectionPart, type SectionId } from './parts.ts';
import { balanceOf, corePool, layout, measure, stagesOf, strip, type Design, type Fin, type Leg, type Section, type Spot } from './design.ts';
import { clusterOf, isArm, racksOf, stackOf, type Rack } from './racks.ts';
import { plumbing, rushOf, tooSlow } from './faults.ts';

const nameOf = (design: Design, i: number) => partById(design[i]!.id)!.name;

/** So viele Schritte gibt es höchstens */
export const MOST = 9;
export const NEVER = 10;
/** light = Antrieb zündet, cut = Trennring löst sich und nimmt alles dahinter mit */
export interface Act { readonly what: 'light' | 'cut'; readonly spot: Spot }
/** Was in einem Schritt gleichzeitig passiert */
export type Step = readonly Act[];
const EPS = 1e-6;
const kindOf = (id: SectionId) => sectionPart(id).kind;
const same = (a: Spot, b: Spot) => a.section === b.section && a.fin === b.fin;
/** Seitenstapel mit einem Antrieb drin */
const motored = (f: Fin): boolean => isArm(f) && stackOf(f).some((s) => kindOf(s.id) === 'engine');

/** Alles, was man einreihen kann, von vorn nach hinten */
export function actsOf(design: Design): Act[] {
  // Zusatzraketen zünden mit dem Antrieb ihrer Stufe; ohne Antrieb zünden sie für sich
  const alone = stagesOf(design).flatMap(({ from, to }): Spot[] => {
    const mine = design.slice(from, to + 1);
    if (mine.some((s) => kindOf(s.id) === 'engine' || s.fins.some(motored))) return [];
    const at = mine.findIndex((s) => s.fins.some((f) => finPart(f.id).kind === 'boost'));
    return at < 0 ? [] : [{ section: from + at, fin: mine[at]!.fins.findIndex((f) => finPart(f.id).kind === 'boost') }];
  });
  return design.flatMap((s, section): Act[] => [
    ...(kindOf(s.id) === 'split' && section ? [{ what: 'cut' as const, spot: { section } }] : []),
    ...(kindOf(s.id) === 'engine' ? [{ what: 'light' as const, spot: { section } }] : []),
    ...s.fins.flatMap((f, fin): Act[] => (motored(f) || alone.some((a) => same(a, { section, fin })) ? [{ what: 'light', spot: { section, fin } }] : []))
  ]);
}
/** Schritt, der an diesem Teil eingestellt ist: 0 = noch nichts, NEVER = mit Absicht nie */
const stepAt = (design: Design, { what, spot }: Act): number => {
  const s = design[spot.section]!;
  return (what === 'cut' ? s.cut : spot.fin === undefined ? s.go : s.fins[spot.fin]!.go) ?? 0;
};
/** Folge von Hand gesetzt? */
export const isManual = (design: Design): boolean => design.some((s) => s.go || s.cut || s.fins.some((f) => f.go)) && actsOf(design).some((a) => stepAt(design, a));
/** Folge, die ohne Zutun gilt */
export function autoSteps(design: Design): Step[] {
  const acts = actsOf(design);
  return stagesOf(design).map(({ from, to }) => acts.filter(({ what, spot: { section } }) => (what === 'cut' ? section === to + 1 : section >= from && section <= to))).reverse();
}
/** Schritte der Reihe nach, und was nie drankommt. Neu angesteckte Teile reihen sich dort ein, wo sie von selbst hinkämen */
export function stepsOf(design: Design): { steps: Step[]; idle: Act[] } {
  if (!isManual(design)) return { steps: autoSteps(design), idle: [] };
  const acts = actsOf(design);
  const at = new Map(acts.map((a) => [a, stepAt(design, a)]));
  const used = [...new Set(at.values())].filter((k) => k && k < NEVER).sort((a, b) => a - b);
  const steps: Act[][] = used.map((k) => acts.filter((a) => at.get(a) === k));
  const fresh = acts.filter((a) => !at.get(a));
  if (fresh.length) {
    const step = (test: (a: Act) => boolean) => steps.findIndex((s) => s.some(test));
    stagesOf(design).forEach(({ from, to }) => {
      const mate = (a: Act) => a.what === 'light' && a.spot.section >= from && a.spot.section <= to;
      const behind = (a: Act) => a.what === 'cut' && a.spot.section === to + 1;
      const own = fresh.filter(mate);
      if (own.length) {
        const k = [step(mate), step(behind)].find((n) => n >= 0) ?? -1;
        const ahead = step((a) => a.what === 'cut' && a.spot.section === from);
        if (k >= 0) steps[k]!.push(...own);
        // eine neue Stufe hinten kommt vor dem Schritt dran, in dem sie abfällt
        else steps.splice(ahead < 0 ? steps.length : ahead, 0, own);
      }
      const ring = fresh.find(behind);
      if (!ring) return;
      const k = step(mate);
      if (k >= 0) steps[k]!.push(ring);
      else steps.push([ring]);
    });
    steps.forEach((s) => s.sort((a, b) => acts.indexOf(a) - acts.indexOf(b)));
  }
  return { steps, idle: acts.filter((a) => at.get(a) === NEVER) };
}
const bareTrim = <T extends { go?: number; cut?: number }>({ go: _, cut: __, ...x }: T) => x;
/** zurück zur Folge von selbst */
export const autoOrder = (design: Design): Design =>
  (design.some((s) => s.go || s.cut || s.fins.some((f) => f.go)) ? design.map((s) => ({ ...bareTrim(s), fins: s.fins.some((f) => f.go) ? s.fins.map((f) => bareTrim(f) as Fin) : s.fins })) as Design : design);
/** Diese Schritte einstellen; was nicht vorkommt, zündet nie */
export function withSteps(design: Design, steps: readonly Step[]): Design {
  const full = steps.filter((s) => s.length);
  const at = (what: Act['what'], spot: Spot) => Math.min(MOST, full.findIndex((s) => s.some((a) => a.what === what && same(a.spot, spot))) + 1) || NEVER;
  const plain = autoOrder(design);
  const acts = actsOf(plain);
  const has = (what: Act['what'], spot: Spot) => acts.some((a) => a.what === what && same(a.spot, spot));
  // Angaben immer in der gleichen Reihenfolge, damit gespeicherte Baupläne vergleichbar bleiben
  return plain.map((s, section): Section => ({
    id: s.id, ...cleanTrim(s.id, { ...s, ...(has('light', { section }) && { go: at('light', { section }) }), ...(has('cut', { section }) && { cut: at('cut', { section }) }) }),
    fins: s.fins.map((f, fin): Fin => (has('light', { section, fin }) ? { id: f.id, ...cleanTrim(f.id, { ...f, go: at('light', { section, fin }) }), at: f.at, ...(f.stack && { stack: f.stack }) } : f))
  }));
}
/** Ein Ereignis in einen anderen Schritt; to = Nummer ab 0, ein halber Wert ist ein neuer Schritt dazwischen, null = nie */
export function moveAct(design: Design, act: Act, to: number | null): Design {
  const { steps } = stepsOf(design);
  const rest = steps.map((s) => s.filter((a) => a.what !== act.what || !same(a.spot, act.spot)));
  const next = to === null ? rest : Number.isInteger(to) ? rest.map((s, i) => (i === to ? [...s, act] : s)) : [...rest.slice(0, Math.ceil(to)), [act], ...rest.slice(Math.ceil(to))];
  const now = withSteps(design, next);
  // wieder so, wie es von selbst käme: Dann braucht es keine eigene Folge
  return JSON.stringify(stepsOf(now)) === JSON.stringify({ steps: autoSteps(design), idle: [] }) ? autoOrder(design) : now;
}

/** Flug nach der Folge von Hand */
export function manualLegs(design: Design): Leg[] {
  const { steps } = stepsOf(design);
  const stages = stagesOf(design);
  const stageOf = (section: number) => stages.findIndex((s) => section >= s.from && section <= s.to);
  const all = racksOf(design, layout(design).starts);
  const arms: Fin[] = all.map((r) => r.fin);
  const left = all.map((r) => r.fuel * r.n);
  const alive = all.map(() => true);
  /** Treibstoff im Rumpf je Stufe */
  const own = stages.map(({ from, to }) => corePool(strip(design.slice(0, to + 1), from, ['boost', 'pod']), from).fuel);
  const wet = design.map((_, i) => stages.some(({ from, to }) => i >= from && i <= to && plumbing(design.slice(0, to + 1), from).lit.includes(i)));
  const core = new Set<number>();
  const side = new Set<number>();
  let end = design.length;
  let now: Design = design;
  const out: Leg[] = [];
  const leg = (step: number, burn: { span: number; core: number[]; lit: number[] }, extra?: 'boost' | 'pod'): Leg => {
    const stage = stages.findLastIndex((s) => s.from < end);
    // was weiter vorn brennt, gehört auch dazu
    const from = extra || !burn.core.length ? stages[stage]!.from : Math.min(stages[stage]!.from, ...burn.core.map((i) => stages[stageOf(i)]!.from));
    const next = steps[step + 1]?.find((a) => a.what === 'cut' && a.spot.section < end);
    const drop = DROPS[(next && design[next.spot.section]!.drop) || 0]!;
    const l: Leg = {
      ...measure(now, from, extra, { span: burn.span, core: burn.core, lit: burn.lit.map((i) => all[i]!) }), stage, step, cut: null, ...(extra && { side: extra }), ...(drop && { drop }),
      lit: burn.core, racks: { lit: burn.lit.map((i) => all[i]!.spot), gone: [], last: false }, balance: balanceOf(now)
    };
    const weak = l.snap?.spot;
    const at = weak?.fin === undefined ? -1 : arms.indexOf(now[weak.section]!.fins[weak.fin]!);
    if (at >= 0) l.snap = { ...l.snap!, spot: all[at]!.spot };
    out.push(l);
    return l;
  };
  const swap = (was: Fin, to: Fin | null) => { now = now.map((s) => (s.fins.includes(was) ? { ...s, fins: s.fins.flatMap((f) => (f === was ? (to ? [to] : []) : [f])) } : s)); };
  const loose = (r: Rack, i: number) => alive[i] && r.spot.section < end;
  /** abwerfen, und beim Abschnitt davor vermerken */
  const cutAt = (step: number, section: number) => {
    if (!out.length) leg(step, { span: 0, core: [], lit: [] });
    const l = out.at(-1)!;
    Object.assign(l, { cut: section, ...(design[section]!.id === 'split-2' && { hot: true as const }) });
    end = section;
    now = now.slice(0, end);
    for (const i of core) if (i >= end) core.delete(i);
  };
  steps.forEach((acts, step) => {
    const cuts = acts.filter((a) => a.what === 'cut' && a.spot.section < end).map((a) => a.spot.section);
    if (cuts.length) cutAt(step, Math.min(...cuts));
    const fresh = acts.filter((a) => a.what === 'light' && a.spot.section < end);
    for (const { spot } of fresh) if (spot.fin === undefined) core.add(spot.section);
    all.forEach((r, i) => { if (fresh.some((a) => same(a.spot, r.spot))) side.add(i); });
    const count = out.length;
    /** was in diesem Augenblick brennt */
    const state = () => {
      const feeders = all.flatMap((r, i) => (loose(r, i) && r.line && left[i]! > EPS ? [i] : []));
      const fast = out.at(-1)?.speed ?? 0;
      const main = [...core].filter((i) => { const s = stageOf(i); if (rushOf(design[i]) > fast) return false; return (wet[i] && own[s]! > EPS) || feeders.some((k) => stageOf(all[k]!.spot.section) === s); }).sort((a, b) => a - b);
      const lit = [...side].filter((i) => loose(all[i]!, i) && all[i]!.motors.length && (left[i]! > EPS || (all[i]!.line && own[stageOf(all[i]!.spot.section)]! > EPS))).sort((a, b) => a - b);
      return { feeders, main, lit };
    };
    // Zusatzraketen und Abwurftanks laufen mit dem Antrieb ihrer Stufe
    for (const { spot } of fresh) for (const kind of ['boost', 'pod'] as const) {
      const { from, to } = stages[stageOf(spot.section)]!;
      const mine = now.slice(from, to + 1).flatMap((s) => s.fins).filter((f) => finPart(f.id).kind === kind);
      if (!mine.length) continue;
      const { main, lit } = state();
      leg(step, { span: 0, core: main, lit }, kind);
      for (const f of mine) swap(f, null);
      // danach schiebt nichts mehr
      const then = kind === 'boost' ? state() : null;
      if (then && !then.main.length && !then.lit.length) leg(step, { span: 0, core: [], lit: [] });
    }
    /** Stufen, deren Rumpftank in diesem Schritt leer wird */
    const spent = new Set<number>();
    for (let guard = 0; guard < 40; guard++) {
      const { feeders, main, lit } = state();
      if (!main.length && !lit.length) break;
      const ownDrain = own.map(() => 0);
      const drain = all.map(() => 0);
      for (const i of main) {
        const s = stageOf(i);
        const rate = clusterOf(design, i) / (sectionPart(design[i]!.id).thrift ?? 1);
        const from = feeders.filter((k) => stageOf(all[k]!.spot.section) === s);
        if (from.length) for (const k of from) drain[k]! += rate / from.length;
        else ownDrain[s]! += rate;
      }
      for (const i of lit) {
        const r = all[i]!;
        const rate = (r.n * r.motors.length) / r.thrift;
        if (left[i]! > EPS) drain[i]! += rate;
        else ownDrain[stageOf(r.spot.section)]! += rate;
      }
      const span = Math.min(...ownDrain.map((d, s) => (d ? own[s]! / d : Infinity)), ...drain.map((d, i) => (d ? left[i]! / d : Infinity)));
      const l = leg(step, { span, core: main, lit });
      ownDrain.forEach((d, s) => {
        if (!d) return;
        own[s]! -= d * span;
        if (own[s]! > EPS) return;
        own[s] = 0;
        spent.add(s);
      });
      const gone: Spot[] = [];
      drain.forEach((d, i) => {
        if (!d) return;
        left[i]! -= d * span;
        if (left[i]! > EPS) return;
        left[i] = 0;
        const [was, r] = [arms[i]!, all[i]!];
        if (r.drops) {
          alive[i] = false;
          gone.push(r.spot);
          swap(was, null);
        } else swap(was, arms[i] = { ...was, spent: true });
      });
      l.racks = { ...l.racks!, gone };
    }
    // leere Tanks wiegen in den nächsten Schritten weniger, wenn sie noch mitfliegen
    now = now.map((x, i) => (spent.has(stageOf(i)) && kindOf(x.id) === 'tank' ? { ...x, fill: 4 } : x));
    // ein Schritt, der nur zünden sollte und nichts zu brennen hat
    if (out.length === count && fresh.length) leg(step, { span: 0, core: [], lit: [] });
    if (out.length > count) out.at(-1)!.racks!.last = true;
  });
  if (!out.length) leg(0, { span: 0, core: [], lit: [] });
  // was am Schluss noch abfällt, braucht einen Abschnitt danach
  if (out.at(-1)!.cut !== null) leg(Math.max(0, steps.length - 1), { span: 0, core: [], lit: [] });
  out.at(-1)!.racks!.last = true;
  // nichts brennt: unterwegs nur ein leerer Schritt, am Schluss eine Panne, und zwar mit dem wahren Grund
  const burnt = new Set(out.flatMap((l) => l.lit));
  out.forEach((l, i) => {
    if (l.range || l.side || !l.fault) return;
    if (out[i + 1]) {
      delete l.fault;
      return;
    }
    const motor = now.findIndex((s, k) => kindOf(s.id) === 'engine' && !burnt.has(k));
    if (motor < 0 || !['dry', 'none'].includes(l.fault.cause)) return;
    const asked = core.has(motor);
    if (asked && rushOf(design[motor]) && wet[motor]) {
      l.fault = tooSlow(design, motor);
      return;
    }
    if (!asked || wet[motor]) l.fault = { cause: 'dry', after: 0, section: motor, text: asked ? `${nameOf(design, motor)} lit too late. The tanks were empty.` : `${nameOf(design, motor)} was never told to light.` };
  });
  return out;
}
/** Was an der Folge auffällt: Das Teil, und in wenigen Worten warum */
export function qualms(design: Design): { spot: Spot; text: string }[] {
  if (!isManual(design)) return [];
  const { steps, idle } = stepsOf(design);
  const name = ({ spot: { section, fin } }: Act) => {
    const f = fin === undefined ? null : design[section]!.fins[fin]!;
    return !f ? nameOf(design, section) : isArm(f) ? 'Side stack' : finPart(f.id).name;
  };
  const out = idle.map((a) => ({ spot: a.spot, text: a.what === 'cut' ? `${name(a)} never lets go` : `${name(a)} never lights` }));
  let end = design.length;
  for (const acts of steps) {
    for (const a of acts) if (a.what === 'cut' && a.spot.section < end) end = a.spot.section;
    for (const a of acts) if (a.what === 'light' && a.spot.section >= end) out.push({ spot: a.spot, text: `${name(a)} drops off before it lights` });
  }
  return out;
}
