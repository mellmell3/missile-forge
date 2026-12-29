/** Bauplan als eine Zeile Text, zum Verschicken. Von aussen kommt nur herein, was auch ein Spielstand enthalten dürfte. */
import { cleanName, SHORT, type Craft } from './blueprint.ts';
import { parseDesign, type Design, type Section } from './design.ts';
import { METALS, PARTS, type Metal, type PartId, type Trim } from './parts.ts';

const HEAD = 'MF1';
/** so lang wird kein echter Bauplan */
const LONGEST = 4000;
const LETTER = Object.fromEntries(Object.entries(SHORT).map(([k, v]) => [v, k])) as Record<string, string>;

const piece = ({ id, stack, fins: _, ...trim }: { readonly id: PartId; readonly stack?: readonly Section[]; readonly fins?: unknown } & Trim): string => {
  const beside = stack?.length ? `(${stack.map(piece).join('+')})` : '';
  const list = Object.entries(trim).flatMap(([k, v]) => (k === 'metal' ? [String(v)] : LETTER[k] ? [`${LETTER[k]}${v}`] : []));
  return `${id}${list.length ? `[${list.join(',')}]` : ''}${beside}`;
};
/** «MF1 missile nose-3 body-2[s2,steel] engine-2 | fin-2@1:0.45 # Name»; die Zahl vor dem Doppelpunkt ist das Teil, an dem die Flosse hängt */
export function shareText({ name, design }: Craft, space = false): string {
  const stack = design.map(({ fins: _, ...s }) => piece(s)).join(' ');
  const fins = design.flatMap((s, i) => s.fins.map(({ at, ...f }) => `${piece(f)}@${i}:${+at.toFixed(2)}`)).join(' ');
  return `${HEAD} ${space ? 'rocket' : 'missile'} ${stack}${fins ? ` | ${fins}` : ''} # ${cleanName(name) || 'Untitled'}`;
}

function read(text: string): Record<string, unknown> | null {
  const m = /^([a-z]+-\d+)(?:\[([a-z0-9,-]*)\])?(?:\(([^()]*)\))?$/.exec(text);
  if (!m) return null;
  const out: Record<string, unknown> = { id: m[1] };
  if (m[3] !== undefined) {
    const stack = m[3].split('+').map(read);
    if (stack.includes(null)) return null;
    out.stack = stack;
  }
  for (const x of (m[2] ?? '').split(',').filter(Boolean)) {
    const key = SHORT[x[0]!];
    if (key && /^[a-z]-?\d{1,3}$/.test(x)) out[key] = Number(x.slice(1));
    else if (Object.hasOwn(METALS, x)) out.metal = x;
    else return null;
  }
  return out;
}
/** Bauplan aus fremdem Text; null = kein gültiger Code. Was uns davon noch fehlt, sagt lacking(). */
export function readShared(raw: string): (Craft & { space: boolean }) | null {
  if (raw.length > LONGEST) return null;
  // Nachrichten brechen um und hängen Text davor
  const m = /\bMF1 (missile|rocket) ([^#|]+)(?:\|([^#]*))?#(.*)$/.exec(raw.replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const space = m[1] === 'rocket';
  const words = (s = '') => s.trim().split(' ').filter(Boolean);
  const stack = words(m[2]).map(read);
  if (stack.includes(null)) return null;
  const list = stack.map((s) => ({ ...s, fins: [] as unknown[] }));
  for (const word of words(m[3])) {
    const f = /^(.+)@(\d{1,2}):(\d{1,2}(?:\.\d{1,2})?)$/.exec(word);
    const fin = f && read(f[1]!);
    const host = f && list[Number(f[2])];
    if (!fin || !host) return null;
    host.fins.push({ ...fin, at: Number(f[3]) });
  }
  const design: Design | null = parseDesign(list, PARTS.map((p) => p.id), Object.keys(METALS) as Metal[], space);
  return design?.length ? { name: cleanName(m[4]) || 'Untitled', design, space } : null;
}
