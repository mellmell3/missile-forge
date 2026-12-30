/** Raketenstart, Mondsonde, Landung der ersten Stufe und Filmkapsel samt Abrechnung */
import type { Orbit } from './core/ascent.ts';
import { kitOf, ownSat, runKit } from './core/cargo.ts';
import { crownAt, lengthOf } from './core/design.ts';
import { homingOf, landingScience, salvage, type Touch } from './core/landing.ts';
import { holds, prizeOf } from './core/midair.ts';
import { aimAfter } from './core/moon.ts';
import { meetsSpace } from './core/orders.ts';
import { rocketMissing, SCALE } from './core/rocket.ts';
import { deploy, deployOwn, isSat, type Launch as Flown, launchScience, markCatch, newSpaceFirsts } from './core/satellites.ts';
import { type Carried, carryOut, honors, type Save } from './core/save.ts';
import { siteById } from './core/sites.ts';
import { aerials, choose, quiz } from './game/aerials.ts';
import type { createBattle } from './game/battle.ts';
import type { createHomecoming } from './game/homing.ts';
import type { createLauncher } from './game/launch.ts';
import type { createLookout } from './game/lookout.ts';
import type { createMoonshot, MoonResult } from './game/moonshot.ts';
import type { createPost } from './game/post.ts';
import type { createSnatch } from './game/snatch.ts';
import type { App, Haul } from './main-types.ts';
import type { createSound } from './sound/sound.ts';
import type { createCentral } from './ui/central.ts';
import type { createHomingHud } from './ui/homing.ts';
import { carriedText, eraNews, newsLines } from './ui/honors.ts';
import type { createLaunchHud } from './ui/launch.ts';
import type { createMoonHud } from './ui/moon.ts';
import type { createRecon } from './ui/recon.ts';
import type { createSnatchHud } from './ui/snatch.ts';

/** Raketenstart, Mondsonde, Landung der ersten Stufe und Filmkapsel samt Abrechnung */
export function createFlights({
  app, save, canvas, post, battle, launcher, launchHud, moonshot, moonHud, homing, homingHud, snatch, snatchHud, central,
  panel, lookout, recon, sound, cancel, leaveBase, resize, persist, toWorkshop, toCentral, onward
}: {
  app: App; save: Save; canvas: HTMLCanvasElement; post: ReturnType<typeof createPost>; battle: ReturnType<typeof createBattle>;
  launcher: ReturnType<typeof createLauncher>; launchHud: ReturnType<typeof createLaunchHud>; moonshot: ReturnType<typeof createMoonshot>;
  moonHud: ReturnType<typeof createMoonHud>; homing: ReturnType<typeof createHomecoming>; homingHud: ReturnType<typeof createHomingHud>;
  snatch: ReturnType<typeof createSnatch>; snatchHud: ReturnType<typeof createSnatchHud>; central: ReturnType<typeof createCentral>;
  panel: { root: HTMLElement }; lookout: ReturnType<typeof createLookout>; recon: ReturnType<typeof createRecon>; sound: ReturnType<typeof createSound>;
  cancel(): void; leaveBase(): void; resize(): void; persist(): void; toWorkshop(): void; toCentral(): void; onward(carried: readonly Carried[]): Haul['ahead'];
}) {
  // ───────────── Raketenstart ─────────────
  /** jeder Start zu einer anderen Tageszeit, nie im Dunkeln */
  let mornings = 0;
  const morning = (n: number) => (['dawn', 'day', 'dusk'] as const)[Math.max(0, n) % 3]!;
  function startLaunch(): void {
    const site = siteById(save.site);
    if (rocketMissing(save.rocket, site)) return;
    cancel();
    sound.hush();
    lookout.clear();
    recon.clear();
    battle.leave();
    homing.leave();
    launcher.leave();
    if (!launcher.begin(save.rocket, morning(mornings++), site)) return;
    app.screen = 'launch';
    leaveBase();
    app.paused = false;
    panel.root.hidden = true;
    central.hide();
    launchHud.begin(save.rocketName);
    resize();
  }
  launcher.onCall = (text, big) => {
    launchHud.call(text, big);
    sound.tap('radio');
  };
  launcher.onNoise = (kind, distance, power) => sound.noise(kind, distance, 0, power);
  /** Mondsonde ausgesetzt und die Bahn stimmt: drei Tage später gehen die Kameras an */
  const aimOfMoon = (flown: Flown, orbit: Orbit) => (flown.id === 'moon-1' && !flown.end ? aimAfter(orbit.apo, launcher.readout.goal.far, launcher.readout.canAuto, Math.random) : null);
  function toMoon(flown: Flown, orbit: Orbit, at: ReturnType<typeof aimOfMoon>): boolean {
    if (!at) return false;
    homing.leave();
    launcher.leave();
    launchHud.clear();
    sound.hush();
    app.screen = 'moon';
    moonshot.begin(at);
    moonHud.begin(save.rocketName);
    moonshot.onEnd = (moon) => {
      moonshot.leave();
      moonHud.clear();
      landed({ ...flown, moon: Math.round(moon.miss * 10) / 10 }, orbit, moon);
    };
    resize();
    return true;
  }
  moonshot.onPhoto = (photo) => {
    moonHud.photo(photo);
    sound.tap('type');
  };
  launcher.onEnd = (flown, orbit) => {
    // noch gar nicht abgehoben: einfach zurück
    if (flown.top <= 0 && !flown.end) return toWorkshop();
    const far = aimOfMoon(flown, orbit);
    const on = (x: Flown) => { if (!toMoon(x, orbit, far)) landed(x, orbit); };
    if (!bringHome(flown, on)) on(flown);
  };
  homing.onCall = (text, big) => {
    homingHud.call(text, big);
    sound.tap('radio');
  };
  homing.onNoise = (kind, distance, power) => sound.noise(kind, distance, 0, power);
  /** erste Stufe mit Beinen abgeworfen: Sie kommt auf den Platz zurück, bevor abgerechnet wird */
  function bringHome(flown: Flown, on: (x: Flown) => void): boolean {
    const back = homingOf(save.rocket);
    const { canAuto, auto } = launcher.readout;
    if (!back || !launcher.dropped) return false;
    launcher.leave();
    launchHud.clear();
    sound.hush();
    app.screen = 'home';
    homing.begin({ ...back, tall: lengthOf(save.rocket) * SCALE, site: siteById(flown.site), mood: morning(mornings - 1), canAuto, auto });
    homingHud.begin(save.rocketName);
    homing.onEnd = (out: Touch) => {
      // sie bleibt hinter der Abrechnung stehen
      homingHud.clear();
      sound.hush();
      on({ ...flown, back: out });
    };
    resize();
    return true;
  }
  function landed(raw: Flown, orbit: Orbit, moon?: MoonResult): void {
    // selbst gebaut: Erst hier zeigt sich, ob er dort oben etwas taugt; ein stummer zählt nicht als Satellit
    const kit = raw.orbit && raw.id === 'sat-8' ? kitOf(save.rocket) : null;
    const run = kit && runKit(kit, { apo: orbit.apo / 1000, peri: orbit.peri / 1000 }, raw.site);
    const flown: Flown = run?.why ? { ...raw, orbit: null, why: run.why } : raw;
    const firsts = newSpaceFirsts(save.firsts, flown);
    const prize = flown.back ? salvage(flown.back, homingOf(save.rocket)?.price ?? 0) : 0;
    save.coins += prize;
    const science = launchScience(flown) + (flown.back ? landingScience(flown.back) : 0) + firsts.reduce((n, f) => n + f.science, 0);
    save.science += science;
    const own = run && !run.why ? ownSat(run, orbit, save.rocketName) : null;
    if (own) deployOwn(save.sats, own);
    const sat = own ?? (flown.orbit && isSat(flown.id) && flown.id !== 'sat-8' ? deploy(save.sats, flown.id, orbit, flown.site, save.rocket[crownAt(save.rocket)]?.cells) : null);
    const load = sat?.id ?? (moon ? 'moon-1' : flown.crew?.way === 'home' && flown.crew.from === 'orbit' ? 'cap-2' : null);
    const carried = load ? carryOut(save, (o) => meetsSpace(o, load)) : [];
    for (const c of carried) save.coins += c.coins;
    const news = newsLines(eraNews(carried), honors(save));
    persist();
    sound.tap(sat || moon || flown.crew?.way === 'home' ? 'win' : 'type');
    launchHud.result({ prize, moon, flown, orbit, sat, run, firsts, science: science + carried.reduce((n, c) => n + c.science, 0), orders: carried.map((c) => ({ label: carriedText(c), coins: c.coins })), news, next: onward(carried), again: () => startLaunch(), workshop: toWorkshop, central: () => { closeLaunch(); toCentral(); } });
  };

  // ───────────── Filmkapsel fangen ─────────────
  let sorties = 0;
  /** Punkte je richtig benanntem Schiff auf den Luftbildern */
  const NAMED = 6;
  function toFilm(): void {
    if (!save.film) return;
    closeLaunch();
    lookout.clear();
    recon.clear();
    battle.leave();
    central.hide();
    panel.root.hidden = true;
    app.screen = 'air';
    app.paused = false;
    snatchHud.begin();
    snatch.begin((['dawn', 'dusk', 'day'] as const)[sorties++ % 3]!);
    resize();
  }
  snatch.onCall = (text, big) => {
    snatchHud.call(text, big);
    sound.tap('radio');
  };
  snatch.onNoise = (kind, distance, power) => sound.noise(kind, distance, 0, power);
  snatch.onEnd = (out) => {
    save.film = false;
    const { coins, science } = prizeOf(out);
    const firsts = holds(out) ? markCatch(save.firsts) : [];
    const all = science + firsts.reduce((n, f) => n + f.science, 0);
    save.coins += coins;
    save.science += all;
    const news = newsLines('', honors(save));
    persist();
    sound.tap(holds(out) ? 'win' : 'type');
    const ids = choose(Math.random);
    const prints = quiz(ids, aerials(post, canvas, battle, ids, Math.random), Math.random);
    let sum = all;
    const named = () => {
      save.science += NAMED;
      persist();
      sound.tap('stamp');
      return (sum += NAMED);
    };
    snatchHud.result({ out, prints, coins, science: all, firsts, news, named, workshop: toWorkshop, central: () => { snatch.leave(); snatchHud.clear(); sound.hush(); toCentral(); } });
  };
  function closeLaunch(): void {
    homing.leave();
    launcher.leave();
    launchHud.clear();
    cancel();
    sound.hush();
  }
  return { startLaunch, toMoon, bringHome, toFilm };
}
