/** Unter Wasser: U-Boote und Wale, was das Horchgerät hört und wie es klingt. Alles erfundene Spielwerte. */
import type { Contact, Watch } from './watch.ts';

export type DeepId = 'sub' | 'whale';
export interface DeepDef { id: DeepId; name: string; length: number; /** m/s */ speed: number; hp: number; reward: number }
export const DEEPS: Record<DeepId, DeepDef> = {
  sub: { id: 'sub', name: 'Submarine', length: 74, speed: 3.1, hp: 100, reward: 900 },
  whale: { id: 'whale', name: 'Whale', length: 16, speed: 2.2, hp: 100, reward: 0 }
};
export const isDeep = (id: string): id is DeepId => id in DEEPS;

/** Raketentorpedo: fliegt zum gemeldeten Ort, dort sucht der Torpedo selbst */
export interface Fish { name: string; /** m/s auf dem Plot */ speed: number; /** m */ reach: number }
export const NAVY_FISH: Fish = { name: 'Navy issue', speed: 560, reach: 4200 };
/** so nah am Boot muss er eintauchen: innen sicher, bis aussen immer seltener */
export const SEARCH = { sure: 300, most: 520 } as const;
/** älter darf eine Ortung zum Schiessen nicht sein, in s */
export const COLD = 14;
/** So lange blubbert ein Täuschkörper, ob ihrer oder unserer */
export const BUBBLES = 9;
/** Nach einem Ping wissen sie so lange, wo wir sind, und schiessen von weiter weg */
export const ALERT = 14;
export const TORPEDO = { quiet: 2100, told: 3200 } as const;

/** taucht gerade auf oder schnorchelt: kurz auf dem Radar */
export const exposed = (s: Pick<Watch, 'time'>, c: Pick<Contact, 'up'>): boolean => c.up > s.time;
type Heard = Pick<Contact, 'ship' | 'side' | 'act' | 'up' | 'speed' | 'halt'>;

/** So weit hört man es bei ruhiger See, in m */
export function carry(s: Pick<Watch, 'time' | 'duty' | 'gear'>, c: Heard): number {
  const loud = c.ship === 'whale' ? 4300 : c.ship === 'sub' ? (exposed(s, c) ? 7000 : 3500 + c.speed * 60) : 7600;
  return loud * (isDeep(c.ship) ? s.gear.ears : 1) * (s.duty.rough ? 0.8 : 1);
}

/** Klangbild: Linien im Tonspektrum, dazu Rauschen; so liest man, was da fährt */
export interface Voice {
  /** Name des Musters; steht nur auf der Karte, nie beim Kontakt */
  kind: 'merchant' | 'small' | 'warship' | 'battery' | 'own' | 'snorkel' | 'whale';
  /** Hz 0…120 und Stärke 0…1 */
  lines: readonly (readonly [number, number])[];
  /** Rauschen der Schraube 0…1 und Schläge pro Sekunde */
  hiss: number;
  beat: number;
  /** singt: Töne gleiten statt zu stehen */
  song: boolean;
}
export const VOICES: Record<Voice['kind'], Omit<Voice, 'kind'>> = {
  // grosser langsamer Diesel, tiefe Linien
  merchant: { lines: [[8, 1], [16, 0.7], [24, 0.45], [32, 0.25]], hiss: 0.55, beat: 1.6, song: false },
  // kleine schnelle Schraube
  small: { lines: [[36, 0.65], [72, 0.6], [108, 0.4]], hiss: 0.7, beat: 5.5, song: false },
  // Turbinen: viele feine Linien über das ganze Bild
  warship: { lines: [[12, 0.5], [27, 0.6], [41, 0.5], [58, 0.55], [77, 0.6], [94, 0.5], [111, 0.4]], hiss: 0.6, beat: 3.2, song: false },
  // Auf Batterie bleibt das Netzbrummen: 50 Hz bei ihnen, 60 Hz bei uns
  battery: { lines: [[50, 0.85], [100, 0.3]], hiss: 0.08, beat: 0.9, song: false },
  own: { lines: [[60, 0.85], [120, 0.3]], hiss: 0.08, beat: 0.9, song: false },
  // Schnorchel: Der Diesel läuft, das Brummen bleibt
  snorkel: { lines: [[13, 0.9], [26, 0.8], [39, 0.65], [50, 0.8], [52, 0.5], [65, 0.4]], hiss: 0.4, beat: 2.6, song: false },
  whale: { lines: [], hiss: 0.03, beat: 0, song: true }
};
export function kindOf(s: Pick<Watch, 'time'>, c: Heard): Voice['kind'] {
  if (c.ship === 'whale') return 'whale';
  if (c.ship === 'sub') return exposed(s, c) ? 'snorkel' : c.side === 'friend' ? 'own' : 'battery';
  if (c.ship === 'freighter' || c.ship === 'trawler') return 'merchant';
  return c.ship === 'dinghy' || c.ship === 'speedboat' ? 'small' : 'warship';
}
export const voice = (s: Pick<Watch, 'time'>, c: Heard): Voice => {
  const kind = kindOf(s, c);
  return { kind, ...VOICES[kind] };
};
/** Stärke der Spur 0…1 aus der Entfernung; 0 = nicht zu hören. Flöss und Flugzeuge machen kein Geräusch. */
export function level(s: Pick<Watch, 'time' | 'duty' | 'gear'>, c: Contact): number {
  if (c.fate || c.alt || c.act === 'decoy' || c.halt > 0) return 0;
  const far = carry(s, c);
  const d = Math.hypot(c.x, c.z);
  return d > far ? 0 : Math.min(1, 0.3 + 0.7 * (1 - d / far)) * (isDeep(c.ship) && !exposed(s, c) ? 0.72 : 1);
}
