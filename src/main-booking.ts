/** Einsatz im Spielstand verbuchen */
import { award, bonuses, type Mission, payout, streakOver } from './core/mission.ts';
import { meets } from './core/orders.ts';
import { flagOpen, regionOf } from './core/regions.ts';
import { newFirsts, sortieScience } from './core/research.ts';
import { capture, type Carried, carryOut, countKill, deliver, honors, isUnlocked, type Save } from './core/save.ts';
import { isLand, LAND, SHIPS } from './core/ships.ts';
import type { createBattle, Outcome } from './game/battle.ts';
import type { Escort } from './game/guards.ts';
import type { Haul } from './main-types.ts';
import { carriedText, eraNews } from './ui/honors.ts';

/** Verbucht einen Einsatz im Spielstand */
export function createBooking({
  save, haul, battle, persist, onward, practice
}: {
  save: Save; haul: Haul; battle: ReturnType<typeof createBattle>;
  persist(): void; onward(carried: readonly Carried[]): Haul['ahead'];
  /** Testflug oder Endlosfahrt: wird nicht so verbucht */
  practice(): boolean;
}) {
  /** Coins und Fortschritt genau einmal gutschreiben, sobald der Einsatz entschieden ist */
  function book(mission: Mission): void {
    if (haul.booked || practice()) return;
    haul.booked = true;
    const { id, flag } = mission.ship;
    for (const e of bonuses(mission, save.streak)) award(mission, e.label, e.coins);
    const row = streakOver(mission.shots, save.streak);
    save.streak = row.now;
    save.best = Math.max(save.best, row.best);
    const carried = carryOut(save, (o) => meets(o, mission));
    haul.ahead = onward(carried);
    for (const c of carried) {
      award(mission, carriedText(c), c.coins, true);
      haul.gain += c.science;
    }
    const built = deliver(save, mission);
    if (built) {
      award(mission, `Contract: Project ${built.word}`, built.coins, true);
      haul.gain += built.science;
    }
    save.coins += payout(mission).total;
    const points = sortieScience(id, (flag ? save.flags[flag] : save.sunk[id]) ?? 0, 1 - mission.hp / mission.ship.hp, mission.issued - mission.left);
    save.science += points;
    haul.gain += points;
    if (mission.hp <= 0 && flag) {
      if (!save.flags[flag]) haul.news = `Area clear: ${regionOf(mission.ship).name}`;
      save.flags[flag] = (save.flags[flag] ?? 0) + 1;
      for (const part of capture(save)) haul.news = [haul.news, `Captured: ${part.name}`].filter(Boolean).join('. ');
      countKill(save, id);
    } else if (mission.hp <= 0) {
      const place = SHIPS.findIndex((s) => s.id === id);
      const next = place < 0 ? undefined : SHIPS[place + 1];
      const fresh = [next, LAND.find((s) => s.opens === id)].flatMap((s) => (s && !isUnlocked(save, s.id) ? [s.name] : []));
      if (fresh.length) haul.news = `New target${fresh.length > 1 ? 's' : ''}: ${fresh.join(', ')}`;
      save.sunk[id] = (save.sunk[id] ?? 0) + 1;
      countKill(save, id);
      if (next && !save.sunk[next.id]) save.target = next.id;
      // letztes Schiff im Gebiet: das Flaggschiff läuft aus
      const area = regionOf(mission.ship);
      if (save.sunk[id] === 1 && !isLand(id) && flagOpen(area.id, save.sunk)) haul.news = [haul.news, `Flagship on the chart: ${area.boss.name}`].filter(Boolean).join('. ');
    }
    haul.news = [eraNews(carried), haul.news].filter(Boolean).join('. ');
    haul.up = honors(save, mission);
    persist();
  }
  /** Bestmarken und Begleitschiffe zählen auch mitten in der Salve */
  function tallyShot(outcome: Outcome, guard?: Escort): void {
    if (guard?.sunk) countKill(save, guard.def.id);
    const fresh = outcome === 'abort' ? [] : newFirsts(save.firsts, battle.telemetry);
    for (const f of fresh) {
      save.science += f.science;
      haul.gain += f.science;
    }
    haul.marks.push(...fresh);
    if (fresh.length) persist();
  }
  return { book, tallyShot };
}
