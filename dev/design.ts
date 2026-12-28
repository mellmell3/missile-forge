import { fromCode, insert, mount, type Design } from '../src/core/design.ts';
import { cleanTrim, type FinId, type Metal, type PartId, type SectionId, type Trim } from '../src/core/parts.ts';

/** «body-3[s2,c4,w1,steel]» → Teil mit Länge, Farbe, Muster, Material */
function trimmed<T extends PartId>(text: string): { id: T } & Trim {
  const [id, list = ''] = text.replace(']', '').split('[') as [T, string?];
  const trim: Record<string, unknown> = {};
  for (const x of list.split(',').filter(Boolean)) {
    if (/^[scw]-?\d$/.test(x)) trim[{ s: 'size', c: 'color', w: 'wrap' }[x[0]!]!] = Number(x.slice(1));
    else trim.metal = x as Metal;
  }
  return { id, ...cleanTrim(id, trim) };
}

/** «4333» oder «nose-4 charge-1 body-3 engine-3 | fin-3@4.8 wing-3@2.7» (Flossen in Metern ab der Spitze) */
export function design(text: string): Design {
  if (/^\d{4}$/.test(text)) return fromCode(text);
  const [stack, fins = ''] = text.split('|');
  let d: Design = [];
  for (const id of stack!.trim().split(/\s+/)) d = insert(d, { ...trimmed<SectionId>(id), fins: [] }) ?? d;
  for (const f of fins.trim().split(/\s+/).filter(Boolean)) {
    const [id, z] = f.split('@');
    d = mount(d, trimmed<FinId>(id!), Number(z)) ?? d;
  }
  return d;
}
