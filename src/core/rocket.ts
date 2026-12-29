/** Trägerrakete: aus dem Bauplan werden Stufen mit Schub und Treibstoff. Gebaut wird im Massstab 1:10. */
import { massOf, onPad, reserve, thrustOf, type Stage, type Tank, type Vehicle } from './ascent.ts';
import { layout, stagesOf, type Design, type Issue } from './design.ts';
import { finOf, finPart, sectionOf, sectionPart, type SectionId, type SectionPart, type Thrust } from './parts.ts';

const G0 = 9.80665;
/** geografische Breite des Startplatzes = Bahnneigung in rad */
export const PAD_LATITUDE = (28.5 * Math.PI) / 180;
/** Δv, das eine Bahn in dieser Höhe (km) samt Verlusten braucht */
export const needFor = (km: number): number => Math.round((9_080 + (km - 200) * 5) / 10) * 10;

export const payloadOf = (d: Design): SectionPart | null => {
  const first = d[0] && sectionPart(d[0].id);
  return first?.kind === 'nose' ? first : null;
};
const tank = (dry: number, fuel: number, t: Thrust): Tank => ({ dry, fuel, sea: t.sea, vac: t.vac, flow: t.isp * G0 });
/** null = es fehlt etwas, siehe Bericht */
export function vehicleOf(d: Design): Vehicle | null {
  const load = payloadOf(d);
  if (!load) return null;
  let drag = 0;
  let turn = 0.05;
  let tough = 4_300;
  const stages: Stage[] = [];
  for (const { from, to } of stagesOf(d)) {
    let dry = 0;
    let fuel = 0;
    let push: Thrust | null = null;
    let side: Tank | undefined;
    for (const s of d.slice(from, to + 1)) {
      const p = sectionOf(s);
      drag += p.drag;
      if (p.kind !== 'nose') dry += p.mass;
      fuel += p.fuel ?? 0;
      if (p.thrust) push = p.thrust;
      if (s.id === 'tank-3') tough -= 700;
      for (const f of s.fins) {
        const q = finOf(f);
        drag += q.drag;
        if (q.kind === 'boost') {
          const more = tank(q.mass, q.fuel!, q.thrust!);
          // verschiedene Booster an einer Stufe brennen zusammen aus
          side = side ? { dry: side.dry + more.dry, fuel: side.fuel + more.fuel, sea: side.sea + more.sea, vac: side.vac + more.vac, flow: (side.vac + more.vac) / (side.vac / side.flow + more.vac / more.flow) } : more;
        } else {
          dry += q.mass;
          tough += q.lift * 70;
          turn += q.turn * 0.0004;
        }
      }
    }
    if (!push || !fuel) return null;
    stages.push({ ...tank(dry, fuel * (push.thin ?? 1), push), ...(side && { side }) });
  }
  return { stages: stages.reverse(), payload: load.mass, drag, turn, tough: Math.max(1_600, tough) };
}

/** Eine Stufe in Zahlen; stage zählt wie im Bauplan von vorn */
export interface Burn { stage: number; dv: number; /** Schub durch Gewicht beim Zünden */ push: number; seconds: number; mass: number }
export interface Figures { mass: number; dv: number; need: number; push: number; payload: number; burns: Burn[] }
export function figuresOf(d: Design): Figures | null {
  const v = vehicleOf(d);
  if (!v) return null;
  const at = (stage: number) => ({ ...onPad(v, PAD_LATITUDE), burning: true, stage, strapped: !!v.stages[stage]!.side, side: v.stages[stage]!.side?.fuel ?? 0 });
  const burns = v.stages.map((s, i): Burn => {
    const a = at(i);
    const mass = massOf(v, a);
    // die unterste zündet am Meer, der Rest fast im Vakuum
    const { main, side } = thrustOf(v, a, i ? 60_000 : 0);
    return { stage: v.stages.length - 1 - i, dv: reserve(v, a) - (i + 1 < v.stages.length ? reserve(v, at(i + 1)) : 0), push: (main + side) / mass / G0, seconds: s.fuel / (s.vac / s.flow), mass };
  });
  return { mass: burns[0]!.mass, dv: reserve(v, at(0)), need: needFor(payloadOf(d)!.orbit!), push: burns[0]!.push, payload: v.payload, burns };
}
/** ohne diesen Schub hebt sie nicht ab */
export const LIFTOFF = 1.05;
export function rocketReport(d: Design): Issue[] {
  const out: Issue[] = [];
  const stages = stagesOf(d);
  const many = stages.length > 1;
  const at = (stage: number, text: string, level: Issue['level'] = 'stop') => out.push({ level, stage, text: many ? `Stage ${stages.length - stage}: ${text[0]!.toLowerCase()}${text.slice(1)}` : text });
  if (!payloadOf(d)) out.push({ level: 'stop', text: 'No payload' });
  for (let i = stages.length - 1; i >= 0; i--) {
    const has = (kind: string) => d.slice(stages[i]!.from, stages[i]!.to + 1).some((s) => sectionPart(s.id).kind === kind);
    if (!has('engine')) at(i, 'No engine');
    if (!has('tank')) at(i, 'No tank');
  }
  const f = out.length ? null : figuresOf(d);
  if (!f) return out;
  if (f.push < LIFTOFF) out.push({ level: 'stop', stage: stages.length - 1, text: 'Too heavy to lift off' });
  else if (f.push < 1.2) out.push({ level: 'warn', stage: stages.length - 1, text: 'Slow off the pad' });
  if (f.dv < f.need) out.push({ level: 'warn', text: 'Not enough delta-v for orbit' });
  for (const b of f.burns.slice(1)) if (b.push < 0.55) at(b.stage, 'Weak engine, will sag', 'warn');
  layout(d).fins.forEach(({ id, spot }) => {
    if (finPart(id).kind === 'fin' && spot.section < stages.at(-1)!.from) out.push({ level: 'warn', spot, text: 'Fins do nothing above the air' });
  });
  return out;
}
export const rocketMissing = (d: Design): string | null => rocketReport(d).find((i) => i.level === 'stop')?.text ?? null;
/** fliegt den Aufstieg allein */
export const hasAutopilot = (d: Design): boolean => d.some((s) => s.id === ('comp-1' satisfies SectionId));
/** Länge der echten Rakete in Metern */
export const SCALE = 10;
