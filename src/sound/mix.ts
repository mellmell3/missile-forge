/** Lautstärken. Reine Rechnung, damit sie sich prüfen lässt. */
import type { ClipName } from './recipes.ts';
import type { Voice as Below } from '../core/sonar.ts';

/** Was gerade zu hören sein soll; wird jeden Frame neu gesetzt, darum bleibt nie etwas hängen. */
export interface Scene {
  place: 'workshop' | 'battle' | 'central' | 'launch';
  /** Meter vom Ohr zum Flugzeug, Infinity = weg */
  jet: number;
  /** 0 = Propeller, 1 = ältester, 4 = neuester Jet */
  tier: number;
  /** Schub der Rakete 0…1 und ihr Tempo in m/s, 0 = keine unterwegs */
  thrust: number;
  speed: number;
  /** 0 = Kamera dahinter … 1 = in der Nase */
  nose: number;
  /** unter Beschuss oder im Anflug */
  tense: boolean;
  /** Trägerrakete: Höhe in m; im Vakuum hört man sie nur noch durch die Hülle */
  height?: number;
  /** Kopfhörer am Horchgerät: was dort zu hören ist und wie stark 0…1 */
  phones?: { kind: Below['kind']; beat: number; loud: number } | null;
  /** in der Zentrale: Sturm draussen 0…1, durch den Rumpf gehört */
  storm?: number;
}
export type LoopName = 'jet' | 'prop' | 'engine' | 'wind' | 'sea' | 'room' | 'screw' | 'hum' | 'diesel' | 'whale' | 'music' | 'tension';
export const LOOPS: readonly LoopName[] = ['jet', 'prop', 'engine', 'wind', 'sea', 'room', 'screw', 'hum', 'diesel', 'whale', 'music', 'tension'];
export interface Level { gain: number; pitch: number }

type Phone = 'screw' | 'hum' | 'diesel' | 'whale';
/** Horchgerät: je nach Muster eine andere Schleife; die Schraube läuft im Takt des Kontakts, unser Netz brummt höher */
function phones(p: Scene['phones']): Record<Phone, Level> {
  const out: Record<Phone, Level> = { screw: { gain: 0, pitch: 1 }, hum: { gain: 0, pitch: 1 }, diesel: { gain: 0, pitch: 1 }, whale: { gain: 0, pitch: 1 } };
  if (!p || !(p.loud > 0)) return out;
  const gain = 0.07 + 0.2 * p.loud;
  if (p.kind === 'whale') out.whale.gain = gain;
  else if (p.kind === 'snorkel') out.diesel.gain = gain;
  else if (p.kind === 'battery' || p.kind === 'own') out.hum = { gain: gain * 0.8, pitch: p.kind === 'own' ? 1.2 : 1 };
  else out.screw = { gain, pitch: Math.max(0.6, Math.min(2.2, p.beat / 2)) };
  return out;
}
export function levels(s: Scene): Record<LoopName, Level> {
  const air = s.place === 'battle';
  const fast = Math.min(1.4, s.speed / 160);
  if (s.place === 'launch') {
    const dense = Math.exp(-(s.height ?? 0) / 16_000);
    const off = { gain: 0, pitch: 1 };
    return {
      jet: off, prop: off, room: off, tension: off, ...phones(null),
      // grosse Triebwerke dröhnen tief
      engine: { gain: 0.34 * s.thrust * (0.3 + 0.7 * dense), pitch: 0.5 + 0.12 * dense },
      wind: { gain: 0.09 * fast * dense, pitch: 0.7 + 0.25 * fast },
      sea: { gain: 0.15 * Math.max(0, 1 - (s.height ?? 0) / 500), pitch: 1 },
      music: { gain: s.thrust ? 0.05 : 0.11, pitch: 1 }
    };
  }
  const gale = s.place === 'central' && !s.phones ? (s.storm ?? 0) : 0;
  return {
    jet: { gain: air && s.tier > 0 && Number.isFinite(s.jet) ? 0.3 / (1 + (s.jet / 45) ** 1.5) : 0, pitch: 0.72 + 0.1 * s.tier },
    prop: { gain: air && s.tier === 0 && Number.isFinite(s.jet) ? 0.34 / (1 + (s.jet / 45) ** 1.5) : 0, pitch: 1 },
    engine: { gain: air ? 0.21 * s.thrust * (1 - 0.45 * s.nose) : s.place === 'workshop' ? 0.2 * s.thrust : 0, pitch: 0.86 + 0.16 * fast },
    // in der Werkstatt bläst nur der Windkanal
    wind: s.place === 'workshop' ? { gain: 0.075 * fast, pitch: 0.55 + 0.35 * fast } : { gain: air && s.speed > 0 ? 0.11 * fast * (0.35 + 0.9 * s.nose) : 0.035 * gale, pitch: air ? 0.8 + 0.3 * fast : 0.5 },
    sea: { gain: air ? (s.speed > 0 ? 0.04 : 0.17) : 0.09 * gale, pitch: air ? 1 : 0.55 },
    // in der Zentrale trägt der Raum, die Musik ist kaum mehr da
    room: { gain: s.place === 'central' ? (s.phones ? 0.02 : 0.05) : 0, pitch: 1 },
    ...phones(s.place === 'central' ? s.phones : null),
    music: { gain: air ? (s.tense ? 0 : 0.1) : s.place === 'central' ? 0.02 : 0.17, pitch: 1 },
    tension: { gain: air && s.tense ? 0.16 : 0, pitch: 1 }
  };
}

export interface Voice {
  clip: ClipName;
  gain: number;
  pitch: number;
  /** so nah klingt es voll; weiter weg leiser und dumpfer */
  near: number;
  /** kürzester Abstand zweier gleicher Klänge in s */
  gap: number;
}
/** Wie laut und dumpf ein Klang aus der Ferne ankommt */
export function distant(near: number, distance: number): { gain: number; cut: number } {
  const far = Math.max(0, distance - near);
  return { gain: 1 / (1 + (far / (near * 4)) ** 1.15), cut: Math.max(420, 15000 / (1 + far / (near * 2.2))) };
}
