/** Anordnung der Projekte auf dem Planungsbogen: Jahre nach rechts, Reihen nach unten, Linien ohne Durchqueren von Karten. */
import { ERAS, eraOf, LANES, TECHS, type Tech } from './research.ts';

export interface Place { tech: Tech; col: number; row: number }
export interface Column { from: number; count: number }
/** Verbindung: Punkte in Spalten und Reihen, 0.5 = Mitte */
export interface Wire { from: string; to: string; /** Gasse unter der Karte statt gerade durch */ detour: boolean }

export const PLACES: readonly Place[] = (() => {
  const out: Place[] = [];
  let start = 0;
  ERAS.forEach((_, era) => {
    const local = new Map<string, number>();
    const last = new Map<number, number>();
    for (const tech of TECHS.filter((t) => eraOf(t.year) === era).sort((a, b) => a.year - b.year)) {
      const row = LANES.findIndex((l) => l.id === tech.lane);
      const col = Math.max((last.get(row) ?? -1) + 1, ...tech.needs.map((id) => (local.has(id) ? local.get(id)! + 1 : 0)));
      local.set(tech.id, col);
      last.set(row, col);
      out.push({ tech, col: start + col, row });
    }
    start += Math.max(...local.values()) + 1;
  });
  return out;
})();
export const placeOf = (id: string): Place => PLACES.find((p) => p.tech.id === id)!;
export const COLUMNS: readonly Column[] = ERAS.map((_, era) => {
  const cols = PLACES.filter((p) => eraOf(p.tech.year) === era).map((p) => p.col);
  return { from: Math.min(...cols), count: Math.max(...cols) - Math.min(...cols) + 1 };
});
export const WIDTH = COLUMNS.reduce((n, c) => n + c.count, 0);
export const WIRES: readonly Wire[] = PLACES.flatMap(({ tech, col }) => tech.needs.map((id) => {
  const a = placeOf(id);
  return { from: id, to: tech.id, detour: PLACES.some((p) => p.row === a.row && p.col > a.col && p.col < col) };
}));
