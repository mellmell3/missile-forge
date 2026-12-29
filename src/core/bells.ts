/** Schiffsglocke: jede halbe Stunde ein Schlag mehr, immer paarweise; acht Glasen beenden die Wache. */
/** so viele Schläge gelten nach diesem Teil der Wache (0…1) */
export const bellsAt = (part: number): number => Math.min(8, Math.floor(Math.max(0, part) * 8 + 1e-6));
/** Sekunden der einzelnen Schläge */
export const strokes = (n: number): number[] => Array.from({ length: n }, (_, i) => Math.floor(i / 2) * 1.35 + (i % 2) * 0.46);
/** Wer uns ablöst, je Wache ein anderer */
const RELIEF = ['LT PARKER', 'LTJG COLBY', 'ENS WHITLOCK', 'LT DUVALL', 'LTJG REYES', 'ENS HARGROVE', 'LT MERCER'];
export const reliefOf = (level: number): string => RELIEF[level % RELIEF.length]!;
