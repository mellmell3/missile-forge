/** Baupläne: Kurzschrift, mitgelieferte Entwürfe und Seitenansicht */
import { busOf } from './bus.ts';
import { isArm, rackLength, stackOf } from './racks.ts';
import { insertAt, layout, mount, fromCode, partsIn, piecesIn, type Design, type Loose, type Section } from './design.ts';
import type { SiteId } from './sites.ts';
import { cleanTrim, METALS, partById, sectionOf, sectionPart, type FinId, type Metal, type PartId, type SectionId, type Trim } from './parts.ts';

export interface Craft { name: string; design: Design }
export const NAME_MAX = 22;
export const cleanName = (text: unknown): string => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '');

/** Buchstaben für die Anpassungen */
export const SHORT: Record<string, keyof Trim> = { s: 'size', c: 'color', w: 'wrap', f: 'fill', l: 'limit', n: 'count', t: 'turn', e: 'cells', d: 'drop', g: 'go', k: 'cut', z: 'fuze', a: 'aim', i: 'tint', m: 'decal', o: 'serial', p: 'feed', b: 'brace', h: 'high', r: 'flip' };
/** «body-3[s2,c4,w1,steel]» → Teil mit Länge, Farbe, Muster, Material */
function trimmed<T extends PartId>(text: string): { id: T } & Trim {
  const [id, list = ''] = text.replace(']', '').split('[') as [T, string?];
  const trim: Record<string, unknown> = {};
  for (const x of list.split(',').filter(Boolean)) {
    if (/^[a-z]-?\d+$/.test(x)) trim[SHORT[x[0]!]!] = Number(x.slice(1));
    else trim.metal = x as Metal;
  }
  return { id, ...cleanTrim(id, trim) };
}
/** «4333» oder «nose-4 charge-1 body-3 engine-3 | fin-3@4.8 wing-3@2.7»: von vorn nach hinten, Kränze in Metern ab der Spitze */
export function design(text: string): Design {
  if (/^\d{4}$/.test(text)) return fromCode(text);
  const [stack, fins = ''] = text.split('|');
  let d: Design = [];
  // genau so, wie es dasteht, auch wenn es nicht fliegen kann
  for (const id of stack!.trim().split(/\s+/).filter(Boolean)) d = insertAt(d, [{ ...trimmed<SectionId>(id), fins: [] } as Section], d.length, true)?.design ?? d;
  for (const f of fins.trim().split(/\s+/).filter(Boolean)) {
    const [id, z] = f.split('@');
    // «arm-2[p1](nose-14+body-1+engine-1)@2.1»: in Klammern, was daran hängt
    const [arm, stack = ''] = id!.replace(')', '').split('(');
    const parts = stack.split('+').filter(Boolean).map((x): Section => ({ ...trimmed<SectionId>(x), fins: [] }));
    d = mount(d, { ...trimmed<FinId>(arm!), ...(parts.length && { stack: parts }) } as Loose, Number(z)) ?? d;
  }
  return d;
}

/** Name für eine Baugruppe: bei einer Stufe der Antrieb, sonst das Teil und seine Flossen */
export function kitName(chunk: Design, taken: readonly string[]): string {
  const name = (id: PartId) => partById(id)!.name;
  const last = chunk.at(-1)!;
  const [fin] = chunk.flatMap((s) => s.fins);
  const base = chunk.length > 1 ? `${name(last.id)} stage` : fin ? `${name(chunk[0]!.id)} + ${name(fin.id)}` : name(chunk[0]!.id);
  for (let n = 1; ; n++) {
    const tail = n > 1 ? ` ${n}` : '';
    const text = cleanName(base.slice(0, NAME_MAX - tail.length) + tail);
    if (!taken.some((t) => t.toLowerCase() === text.toLowerCase())) return text;
  }
}

/** Mitgelieferte Entwürfe, vom einfachsten zum aufwendigsten */
export const STOCK: readonly { name: string; note: string; text: string }[] = [
  { name: 'Trainer', note: 'Where everyone starts', text: '1111' },
  { name: 'Pike', note: 'Longer legs, better aim', text: 'nose-2 body-2 body-2 engine-2 | fin-2@3.9 wing-2@2.98' },
  { name: 'Two-Step', note: 'Slow cruise, fast finish', text: 'nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55' },
  { name: 'Mule', note: 'Drop tanks for the long way', text: 'nose-3 body-2 body-2 engine-4 | pod-1@2.2 fin-2@3.7' },
  { name: 'Sledge', note: 'Heavy hitter with boosters', text: 'nose-4 charge-1 body-2 body-2 engine-2 | boost-1@2.6 fin-3@4.4' },
  { name: 'Triad', note: 'Side stacks feed the core', text: 'nose-2 body-2 body-2 engine-2 | arm-2[p1](nose-14+body-2+engine-1)@2.2 fin-2@3.9' },
  { name: 'Sea Lance', note: 'Turbojet cruise, ramjet sprint', text: 'nose-6 brain-1 body-1 engine-3 split-1 body-2 engine-4 | fin-2@2.3 fin-1@5.1' }
];
/** Mitgelieferte Trägerraketen */
/** site = von dort gedacht, sonst Cape Marlin */
export const ROCKETS: readonly { name: string; note: string; text: string; site?: SiteId }[] = [
  { name: 'Pathfinder', note: 'Small, simple, beeps', text: 'sat-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1' },
  { name: 'Tradewind', note: 'Puts an eye on the weather', text: 'sat-2 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.5' },
  { name: 'Longshot', note: 'Lifts the big camera', text: 'sat-3 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2' },
  { name: 'Magpie', note: 'Our own satellite, part by part', text: 'sat-8 unit-1 unit-1 unit-3 unit-4 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2 | sun-2@0.42' },
  { name: 'Long Drop', note: 'Across the ocean, no orbit', text: 'cap-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1' },
  { name: 'Longbow', note: 'All solid, ready in a minute', text: 'cap-1 can-2 ring-1 can-1' },
  { name: 'Homecoming', note: 'One man up, one man back', text: 'tow-1 chute-1 cap-2 heat-1 retro-1 comp-1 tank-1[s-2] bell-4 ring-1 tank-1[s6] bell-6' },
  { name: 'Lodestar', note: 'A lighthouse for missiles', text: 'sat-4 tank-1[s-2] bell-4 ring-1 tank-1[s2] bell-1 | strap-1@2.5' },
  { name: 'Nightjar', note: 'South over the pole', text: 'sat-7 tank-1[s-1] bell-4 ring-1 tank-2 tank-1 bell-2', site: 'west' },
  { name: 'Skyhook', note: 'Hydrogen for a high orbit', text: 'sat-5 tank-2 bell-5 ring-1 tank-2 tank-1 bell-2', site: 'sea' },
  { name: 'Three Sisters', note: 'Side cores feed the middle, then let go', text: 'sat-5 tank-1 bell-4 ring-1 tank-2 bell-2 | arm-4[p1,b1](cone-1+tank-2+bell-1)@2.6' },
  { name: 'Paper Moon', note: 'Three stages, all the way to the moon', text: 'moon-1 comp-1 tank-1[s-3] bell-4 ring-1 tank-1 bell-1 ring-1 tank-2 tank-1 bell-2 | strap-1@4.5' },
  { name: 'Overwatch', note: 'The biggest one we have', text: 'sat-6 tank-2 bell-5 ring-1 tank-2 tank-2 bell-3', site: 'sea' }
];
/** Teile und Materialien, die für diesen Entwurf noch fehlen */
export function lacking(d: Design, { owned, metals }: { readonly owned: readonly PartId[]; readonly metals: readonly Metal[] }): (PartId | Metal)[] {
  const used = new Set(piecesIn(d).flatMap((x) => x.metal ?? []));
  return [...partsIn(d).filter((id) => !owned.includes(id)), ...[...used].filter((m) => !metals.includes(m))];
}
export const wareName = (id: PartId | Metal): string => (id in METALS ? METALS[id as Metal].name : partById(id)!.name);

/** Seitenansicht als SVG-Pfad in Zentimetern: Rumpf und Flossen, Spitze links. Mitte bei y = 0 */
export function silhouette(d: Design): { body: string; fins: string; length: number } {
  const { starts, length, fins } = layout(d);
  const R = 22.5;
  const n = (v: number) => (v * 100).toFixed(1);
  let body = '';
  let out = '';
  const hull = (list: readonly Section[], from: number, y0: number, draw: (path: string) => void) => {
    let a = from;
    for (const s of list) {
      const { length: long } = sectionOf(s);
      draw(s.flip ? shapeOf(s, a + long, a, y0) : shapeOf(s, a, a + long, y0));
      a += long;
    }
  };
  /** Teil von a bis b um die Achse bei y0 */
  const shapeOf = (s: Section, a: number, b: number, y0: number): string => {
    const { kind } = sectionPart(s.id);
    const [up, low, mid] = [y0 - R, y0 + R, y0];
    if (s.id === 'sat-8') return `M${n(a)} ${mid - 2}L${n(a + 0.26)} ${up}H${n(b)}V${low}H${n(a + 0.26)}L${n(a)} ${mid + 2}ZM${n(a + 0.1)} ${mid - 4}L${n(a + 0.24)} ${up + 8}V${low - 8}L${n(a + 0.1)} ${mid + 4}Z`;
    if (kind === 'nose') return `M${n(a)} ${mid}Q${n(a + (b - a) * 0.45)} ${up} ${n(b)} ${up}V${low}Q${n(a + (b - a) * 0.45)} ${low} ${n(a)} ${mid}Z`;
    if (kind === 'engine') return `M${n(a)} ${up}H${n(a + (b - a) * 0.35)}L${n(a + (b - a) * 0.55)} ${mid - 12}L${n(b)} ${mid - 19}V${mid + 19}L${n(a + (b - a) * 0.55)} ${mid + 12}L${n(a + (b - a) * 0.35)} ${low}H${n(a)}Z`;
    if (kind === 'tail') return `M${n(a)} ${up}Q${n(a + (b - a) * 0.7)} ${up + 4} ${n(b)} ${mid - 5}V${mid + 5}Q${n(a + (b - a) * 0.7)} ${low - 4} ${n(a)} ${low}Z`;
    if (kind === 'bus') return `M${n(a)} ${up - 8}L${n(b)} ${up}V${low}L${n(a)} ${low + 8}Z`;
    if (kind === 'mount') return `M${n(a)} ${up}L${n(b)} ${up - 9}V${low + 9}L${n(a)} ${low}Z`;
    if (kind === 'shield') return `M${n(a)} ${up}L${n(a + (b - a) * 0.5)} ${up - 14}V${low + 14}L${n(a)} ${low}Z`;
    if (kind === 'frame') return [up, low - 7].map((y) => `M${n(a)} ${y}H${n(b)}V${y + 7}H${n(a)}Z`).join('') + `M${n(a)} ${up + 7}L${n(b)} ${low - 11}V${low - 7}L${n(a)} ${up + 11}Z`;
    if (s.id === 'joint-1') return [0, 1, 2, 3].map((i) => `M${n(a + 0.03 + (i * (b - a - 0.06)) / 4)} ${up + (i % 2 ? 4 : 0)}H${n(a + 0.01 + ((i + 1) * (b - a - 0.06)) / 4)}V${low - (i % 2 ? 4 : 0)}H${n(a + 0.03 + (i * (b - a - 0.06)) / 4)}Z`).join('');
    if (kind === 'split') return `M${n(a + 0.02)} ${up - 3}H${n(b - 0.02)}V${low + 3}H${n(a + 0.02)}Z`;
    return `M${n(a + 0.012)} ${up}H${n(b - 0.012)}V${low}H${n(a + 0.012)}Z`;
  };
  const bus = busOf(d);
  // mehrere Köpfe: von der Seite sieht man zwei übereinander
  const heads = bus && [bus.n === 2 ? -17 : -19, bus.n === 2 ? 17 : 9].map((y) => { const b = sectionOf(d[0]!).length; const r = bus.n === 2 ? 15 : 13.5; const a = b * 0.18; return `M${n(a)} ${y}Q${n(a + (b - a) * 0.45)} ${y - r} ${n(b)} ${y - r}V${y + r}Q${n(a + (b - a) * 0.45)} ${y + r} ${n(a)} ${y}Z`; }).join('');
  let first = true;
  hull(d, starts[0] ?? 0, 0, (path) => { body += first && heads ? heads : path; first = false; });
  for (const f of fins) {
    if (isArm(f)) {
      const stack = stackOf(f.item);
      for (const s of [-1, 1]) {
        out += `M${n(f.z - 0.17)} ${s * R}H${n(f.z + 0.17)}V${s * (R + 7)}H${n(f.z - 0.17)}Z`;
        hull(stack, f.z - rackLength(stack) / 2, s * (2 * R + 7), (path) => { out += path; });
      }
      continue;
    }
    const span = 1 + (f.item.size ?? 0) * 0.12;
    for (const s of [-1, 1]) {
      const y = (v: number) => (s * (R + v * span)).toFixed(1);
      if (f.id.startsWith('boost') || f.id.startsWith('strap') || f.id === 'pod-1') {
        const half = f.id === 'boost-3' ? 0.27 : f.id === 'strap-2' ? 0.92 : f.id === 'strap-1' ? 0.38 : f.id === 'strap-3' ? 0.22 : f.id === 'boost-2' ? 0.66 : 0.45;
        out += `M${n(f.z - half)} ${y(16)}Q${n(f.z - half * 0.6)} ${y(3)} ${n(f.z - half * 0.4)} ${y(3)}H${n(f.z + half)}V${y(28)}H${n(f.z - half * 0.4)}Q${n(f.z - half * 0.6)} ${y(28)} ${n(f.z - half)} ${y(16)}Z`;
      } else if (f.id === 'rcs-1' || f.id === 'spin-1') out += `M${n(f.z - 0.07)} ${y(0)}H${n(f.z + 0.07)}V${y(9)}H${n(f.z - 0.07)}Z`;
      else if (f.id === 'leg-1') out += `M${n(f.z - 0.8)} ${y(0)}V${y(6)}H${n(f.z)}L${n(f.z + 0.1)} ${y(0)}Z`;
      else if (f.id === 'wing-4') out += `M${n(f.z - 0.18)} ${y(33)}H${n(f.z + 0.18)}V${y(37)}H${n(f.z - 0.18)}Z`;
      else {
        const long = f.id === 'wing-1' ? 0.6 : f.id === 'wing-2' ? 0.72 : f.id === 'wing-3' ? 0.4 : f.id === 'wing-5' ? 0.1 : f.id === 'vane-2' ? 0.32 : 0.18;
        const tall = f.id === 'wing-1' ? 13 : f.id === 'wing-3' ? 56 : f.id === 'wing-5' ? 56 : f.id === 'wing-2' ? 37 : 28;
        out += `M${n(f.z - long)} ${y(0)}L${n(f.z + long * 0.35)} ${y(tall)}H${n(f.z + long * 0.95)}L${n(f.z + long)} ${y(0)}Z`;
      }
    }
  }
  return { body, fins: out, length };
}
