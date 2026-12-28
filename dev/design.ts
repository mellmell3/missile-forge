import { fromCode, insert, mount, type Design } from '../src/core/design.ts';
import type { FinId, SectionId } from '../src/core/parts.ts';

/** «4333» oder «nose-4 charge-1 body-3 engine-3 | fin-3@4.8 wing-3@2.7» (Flossen in Metern ab der Spitze) */
export function design(text: string): Design {
  if (/^\d{4}$/.test(text)) return fromCode(text);
  const [stack, fins = ''] = text.split('|');
  let d: Design = [];
  for (const id of stack!.trim().split(/\s+/)) d = insert(d, id as SectionId) ?? d;
  for (const f of fins.trim().split(/\s+/).filter(Boolean)) {
    const [id, z] = f.split('@');
    d = mount(d, id as FinId, Number(z)) ?? d;
  }
  return d;
}
