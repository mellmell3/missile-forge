/** Woran man ein Schiff mit eigenen Augen erkennt: Flagge, Geschütz, Netze, Antennen. Passt zu dem, was der Hubschrauber meldet. */
import type { Contact } from './watch.ts';
import type { ShipId } from './ships.ts';

/** stars = eigene Flagge, orange = Gegner, merchant = Handelsflagge */
export type Flag = 'stars' | 'orange' | 'merchant';
export interface Dress {
  flag: Flag | null;
  /** zusätzliches Deckgeschütz auf Booten und Fischern; tarp = unter einer Plane, das Rohr schaut heraus */
  gun: 'open' | 'tarp' | null;
  /** Fischernetz am Heck */
  nets: boolean;
  /** Antennenwald: Horchschiff */
  masts: boolean;
}
const PLAIN: Dress = { flag: 'merchant', gun: null, nets: false, masts: false };
/** Flaggschiff: grosse Kriegsflagge */
export const FLAGSHIP: Dress = { ...PLAIN, flag: 'orange' };
const SMALL: ReadonlySet<string> = new Set(['dinghy', 'speedboat', 'trawler']);

export function dressOf(c: Pick<Contact, 'side' | 'act' | 'ship'>): Dress {
  const small = SMALL.has(c.ship);
  if (c.act === 'decoy') return { ...PLAIN, flag: null };
  if (c.side === 'friend') return { ...PLAIN, flag: 'stars', gun: small ? 'open' : null };
  if (c.act === 'tattle') return { ...PLAIN, flag: null, masts: true };
  if (c.side === 'neutral') return { ...PLAIN, nets: c.act === 'fish' && c.ship === 'trawler' };
  // falsche Flagge, das Geschütz unter der Plane
  if (c.act === 'mask' || c.act === 'mayday' || c.ship === 'trawler') return { ...PLAIN, gun: small ? 'tarp' : null };
  return { ...PLAIN, flag: 'orange', gun: small ? 'open' : null };
}
/** was wirklich dort schwimmt: Die Attrappe ist nur ein Floss */
export const hullOf = (c: Pick<Contact, 'act' | 'ship'>): ShipId => (c.act === 'decoy' ? 'raft' : (c.ship as ShipId));
