/** Zustand, den sich die Teile von main.ts teilen */
import type { First } from './core/research.ts';
import type { Honors } from './core/save.ts';

/** Was gerade auf dem Schirm ist */
export interface App {
  screen: 'base' | 'workshop' | 'battle' | 'central' | 'launch' | 'hangar' | 'moon' | 'air' | 'home';
  paused: boolean;
  /** beim nächsten Bild fotografieren */
  snap: boolean;
}
/** Ausbeute eines Einsatzes, für die Ergebniskarte */
export interface Haul {
  /** schon verbucht */
  booked: boolean;
  /** neu frei nach dem ersten Versenken */
  news: string;
  /** Forschungspunkte und neue Bestmarken */
  gain: number;
  marks: First[];
  /** Beförderung und Bänder */
  up: Honors;
  /** nächste Mission des Aufstiegs */
  ahead: { label: string; go: () => void } | null;
}
