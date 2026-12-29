/** Nur für Prüfungen: spielt selbst und startet jedes Schiff (window.game in der Konsole). */
import type { Battle } from '../src/game/battle.ts';
import type { Post } from '../src/game/post.ts';
import type { Input } from '../src/game/input.ts';
import type { Central } from '../src/ui/central.ts';
import { takeAim, type Save } from '../src/core/save.ts';
import { partsIn, statsOf, type Design } from '../src/core/design.ts';
import { jetNeeded } from '../src/core/jets.ts';
import { flagship, regionById, type RegionId } from '../src/core/regions.ts';
import { rankOf } from '../src/core/career.ts';
import { ERAS, techOf, techOfJet, TECHS, withNeeds } from '../src/core/research.ts';
import { FLAK_STOP, GUN_TYPES } from '../src/core/flak.ts';
import { PARTS, partById } from '../src/core/parts.ts';
import { isLand, SHIPS, shipById, type ShipDef, type TargetId } from '../src/core/ships.ts';
import { watchEra } from '../src/core/campaign.ts';
import { DUTIES, levelOf, type DutyId } from '../src/core/duties.ts';
import { easeOff } from '../src/core/flight.ts';
import { resetBreaker } from '../src/core/watch.ts';
import { waveHeight } from '../src/core/waves.ts';
import { design } from './design.ts';

interface Game { central: Central; resize?(): void; toCentral(): void; panel: { refresh(): void }; swapBench(bench: 'missiles' | 'rockets' | 'protos'): void; battle: Battle; input: Input; save: Save; renderer: { setAnimationLoop(f: null): void }; draw(now: number, dt: number): void; post: Post; startMission(def: ShipDef): Promise<void> }

export function attach(game: Game) {
  const human = game.input.read;
  let waved = 0;
  /** nach einem Treffer sofort einlegen, was geht */
  const mend = () => {
    const w = game.central.watch;
    w?.power?.open.forEach((open, i) => { if (open && i !== w.power!.short) resetBreaker(w, i); });
  };
  const pilot = { on: false, /** niemand legt gefallene Sicherungen ein */ careless: false, /** im tiefen Anflug schlängeln 0…1 */ weave: 1, /** Zielfehler in Metern */ missX: 0, missY: 0, /** Schlangenlinie 0…1, solange geschossen wird */ dodge: 0, /** Höhe in m bis kurz vor dem Ziel, 0 = direkter Weg */ low: 0, /** zieht so hart wie ein Anfänger, auch wenn etwas abreisst */ rough: false, /** Begleitschiff statt Ziel ansteuern, -1 = keines */ guard: -1 };
  game.input.read = (dt) => {
    const s = game.battle.state();
    if (!pilot.on || !s) return human(dt);
    if (game.battle.readout.run) return { x: pilot.weave * Math.sign(Math.sin((waved += dt * 1.7))), y: 0 };
    const { flight: f, stats, guards } = s;
    const other = guards[pilot.guard];
    const def = other?.def ?? s.def;
    const t = other ? { ...other.at, speed: s.track.speed, y: 0 } : { ...s.track, ...s.marked };
    const dist = Math.hypot(f.pos.x - t.x, f.pos.z - t.z);
    // ein Kopf ohne Antrieb fliegt, so schnell er eben noch ist
    const eta = dist / Math.max(60, stats.speed || f.speed);
    const x = t.x + Math.cos(t.heading) * t.speed * eta + pilot.missX - f.pos.x;
    const z = t.z - Math.sin(t.heading) * t.speed * eta - f.pos.z;
    const y = (t.y || waveHeight(t.x, t.z, 0)) + def.length * 0.03 + pilot.missY + eta * f.fall * 0.5 + (stats.speed ? 0 : eta * (f.fall * 0.5 + eta * 0.75)) - f.pos.y;
    const turn = pilot.dodge && dist < 2900 && dist > Math.max(460, f.speed * 2.9) ? pilot.dodge * 0.35 * ((stats.agility * Math.PI) / 180) : 0;
    let yaw = Math.atan2(-x, -z) - f.yaw;
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    yaw += turn * Math.sin(f.time * 2.6);
    // tief: hinunter, dann knapp über den Wellen, erst am Schluss auf das Ziel
    const aim = pilot.low && dist > 420 ? Math.max(-0.4, Math.min(0.25, (pilot.low - f.pos.y + f.fall * 0.4) * 0.011)) : Math.atan2(y, Math.hypot(x, z));
    const pitch = aim - f.pitch;
    const max = (stats.agility * Math.PI) / 180;
    const c = (v: number) => Math.max(-1, Math.min(1, v));
    const steer = { x: c((-yaw * 2.2) / max), y: c((pitch * 2.2) / max) };
    return pilot.rough ? steer : easeOff(steer, { x: 0, y: 0 }, f, stats);
  };
  let clock = 0;
  /** Rakete samt Forschung und Flugzeug, aber ohne bessere Ausrüstung im CIC */
  const grant = (d: Design) => {
    game.save.owned = PARTS.map((p) => p.id);
    game.save.design = d;
    game.save.tech = withNeeds([...partsIn(d).map((id) => techOf(id).id), techOfJet(jetNeeded(d).tier).id]);
  };
  return {
    pilot,
    /** Uhr anhalten und in festen Schritten weiterrechnen, bis until() stimmt (für schnelle, gleiche Bilder) */
    run(until: () => boolean, max = 60): number {
      game.renderer.setAnimationLoop(null);
      let t = 0;
      while (t < max && !until()) {
        game.battle.update(1 / 60);
        t += 1 / 60;
      }
      game.draw((clock += 16), 0);
      return t;
    },
    /** Bild der Welt von irgendwo; die Zeit steht */
    look(from: [number, number, number], at: [number, number, number], fov = 50) {
      const { camera, scene, stage } = game.battle;
      const { fov: was } = camera;
      camera.fov = fov;
      camera.position.set(...from);
      camera.lookAt(...at);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      stage.env.update(30, 0, camera);
      stage.fx.update(30, 0, camera);
      game.post.render(scene, camera, { ...game.battle.film(), tv: 0, color: 1 }, 1);
      camera.fov = was;
      camera.updateProjectionMatrix();
    },
    /** Rakete setzen: «4333» oder «nose-4 charge-1 body-3 engine-3 | fin-3@4.8»; alle Teile gehören dann dazu */
    build(text: string) {
      grant(design(text));
      game.panel.refresh();
    },
    /** Trägerrakete setzen und an ihre Werkbank gehen */
    rocket(text: string, name = 'Untitled') {
      const d = design(text);
      game.save.owned = PARTS.map((p) => p.id);
      game.save.rocket = d;
      game.save.rocketName = name;
      game.save.tech = withNeeds([...new Set([...game.save.tech, ...partsIn(d).map((id) => techOf(id).id)])]);
      game.swapBench('rockets');
      game.panel.refresh();
    },
    everything: () => {
      // auch die Zeit dafür öffnen
      game.save.era = ERAS.length;
      return TECHS.map((x) => x.id);
    },
    plan: design, guns: GUN_TYPES, flakStop: FLAK_STOP, part: partById,
    stats: () => statsOf(game.save.design),
    ship: shipById,
    /** Schicht i öffnen und beginnen; alle davor gelten als bestanden */
    watch(at: number | DutyId = 0) {
      const level = typeof at === 'number' ? at : levelOf(at);
      game.save.era = Math.max(game.save.era, watchEra(level));
      game.save.marks = Object.fromEntries(DUTIES.slice(0, level).map((d) => [d.id, 5]));
      game.toCentral();
      game.central.plan(level);
    },
    mend,
    /** Radaruhr von Hand weiterdrehen, bis until() stimmt */
    tick(until: () => boolean, max = 60, step = 1 / 30): number {
      game.renderer.setAnimationLoop(null);
      let t = 0;
      while (t < max && !until()) {
        game.central.update(step);
        if (!pilot.careless) mend();
        t += step;
      }
      return t;
    },
    /** Schiff starten, auch wenn es noch gesperrt ist; best = beste Rakete montieren */
    go(id: TargetId, best = false) {
      const i = SHIPS.findIndex((s) => s.id === (shipById(id).opens ?? id)) + (isLand(id) ? 1 : 0);
      for (const s of SHIPS.slice(0, i)) game.save.sunk[s.id] ??= 1;
      // geschenkte Siege geben keine Beförderung samt Geld
      game.save.rank = Math.max(game.save.rank, rankOf(game.save));
      if (best) {
        grant(design('4333'));
        game.panel.refresh();
      }
      void game.startMission(shipById(id));
    },
    /** Flaggschiff eines Seegebiets angreifen */
    boss(id: RegionId) {
      for (const t of regionById(id).targets) game.save.sunk[t] ??= 1;
      takeAim(game.save, flagship(id));
      void game.startMission(flagship(id));
    }
  };
}
