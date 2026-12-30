/**
 * Getrennte Spielstände über die Adresse: ohne Zusatz der eigene, ?test mit allem offen, ?career ein frischer Anfang.
 * Jeder liegt unter eigenem Namen im Speicher; keiner fasst einen anderen an.
 */
import { CAMPAIGN } from './campaign.ts';
import { DUTIES } from './duties.ts';
import { newRibbons, rankOf } from './career.ts';
import { METALS, PARTS, type Metal } from './parts.ts';
import { REFITS } from './refit.ts';
import { REGIONS } from './regions.ts';
import { capture, TROPHIES, type Save } from './save.ts';
import { TECHS } from './research.ts';
import { TARGETS } from './ships.ts';
import { SITES } from './sites.ts';

export type Slot = 'own' | 'test' | 'career';
export const SLOT_NAMES: Record<Slot, string> = { own: '', test: 'Test account', career: 'New career' };
export function slotOf(search: string): Slot {
  const q = new URLSearchParams(search);
  return q.has('test') ? 'test' : q.has('career') ? 'career' : 'own';
}
type Store = Pick<Storage, 'getItem' | 'setItem'>;
/** Speicher, der nur die Fächer dieses Spielstands sieht */
export function slotStore(store: Store, slot: Slot): Store {
  if (slot === 'own') return store;
  return { getItem: (key) => store.getItem(`${slot}:${key}`), setItem: (key, text) => store.setItem(`${slot}:${key}`, text) };
}

const FULL = 900_000;
/** Alles öffnen, was es gibt. Eigene Baupläne und Einstellungen bleiben; geht beliebig oft. */
export function unlockAll(save: Save): Save {
  save.coins = Math.max(save.coins, FULL);
  save.science = Math.max(save.science, 9999);
  save.era = CAMPAIGN.length;
  save.missions = [];
  save.guided = true;
  save.tech = TECHS.filter((t) => t.cost).map((t) => t.id);
  for (const { id } of TARGETS) save.sunk[id] ||= 1;
  for (const { id } of REGIONS) save.flags[id] ||= 1;
  for (const { id } of DUTIES) save.marks[id] ||= 5;
  for (const id of TROPHIES) save.kills[id] ||= 1;
  capture(save);
  save.owned = PARTS.map((p) => p.id);
  save.metals = Object.keys(METALS) as Metal[];
  save.sites = SITES.map((s) => s.id);
  for (const { id, costs } of REFITS) save.refits[id] = costs.length;
  // ohne Feier: Bänder und Dienstgrad sind schon verliehen
  newRibbons(save.ribbons, save);
  save.rank = Math.max(save.rank, rankOf(save));
  return save;
}
