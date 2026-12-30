// Bilder in voller Auflösung wie auf dem Mac (DPR 2): echt.mjs <szene> [zusatz]
import { chromium } from 'playwright-core';
const [scene, extra = ''] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: +(process.env.D ?? 2) })).newPage();
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
p.on('console', (m) => { if (m.type() === 'error') console.log('KONSOLE', m.text().slice(0, 600)); });
await p.goto(process.env.MF + (scene === 'basis' ? '?base' : '')); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
await p.addStyleTag({ content: '.flash, .hurt { display: none !important; }' });
const pic = async (n) => { await p.screenshot({ path: `.shots/z/e-${scene}-${process.env.N ?? ''}${n}.jpg`, type: 'jpeg', quality: 92 }); };
const js = (s) => p.evaluate(s);
const fight = async (id, mood) => {
  await js(`game.pilot.on = true; game.battle.peace = true; ${mood ? `game.save.sky = '${mood}';` : ''} game.go('${id}', true)`);
  await p.waitForFunction('game.battle.mission');
  await js("game.renderer.setAnimationLoop(null)");
};
const S = {
  async basis() { await p.waitForTimeout(1500); await pic(0); },
  async bank() { await p.waitForTimeout(1500); await pic(0); },
  async flug() {
    await fight(extra || 'frigate');
    await js('game.run(() => false, 1.2)'); await pic(0);
    await js("game.run(() => game.battle.phase === 'fly' && game.battle.missile, 20)"); await js('game.run(() => false, 1.5)'); await pic(1);
    await js('game.run(() => false, 5)'); await pic(2);
  },
  async schiff() {
    await fight(extra || 'frigate');
    const L = await js('game.battle.mission.ship.length ?? 100').catch(() => 100);
    await js(`game.look([${L * 0.45}, ${L * 0.1}, ${L * 0.55}], [0, ${L * 0.05}, 0], 42)`); await pic(0);
    await js(`game.look([${L * 0.12}, 4, ${L * 0.95}], [0, ${L * 0.06}, 0], 30)`); await pic(1);
    await js(`game.look([0, 30, 400], [0, 20, 0], 60)`); await pic(2);
  },
  async tag() { await fight(extra || 'frigate'); const R = { trawler: 'home', dinghy: 'home', speedboat: 'home', frigate: 'ice', cruiser: 'ice', carrier: 'reef', base: 'reef', battleship: 'ash' }[extra] ?? 'ocean'; await js(`game.battle.stage.light('${process.env.M ?? 'day'}', '${R}')`);
    await js('game.run(() => false, 1.2)'); await pic(0);
    await js("game.run(() => game.battle.phase === 'fly' && game.battle.missile, 20)"); await js('game.run(() => false, 1.5)'); await pic(1);
    await js('game.run(() => false, 5)'); await pic(2); await js('game.run(() => false, 3)'); await pic(3); },
  async sonne() { await fight('frigate'); await js("game.battle.stage.light('day')"); await js('game.look([-60, 24, 150], [0, 12, 0], 42)'); await pic('a');
    await js('game.look([40, 9, 62], [-6, 14, 0], 50)'); await pic('b'); await js("game.battle.stage.light('dawn')"); await js('game.look([-60, 24, 150], [0, 12, 0], 42)'); await pic('c'); await js("game.battle.stage.light('storm')"); await js('game.look([-60, 24, 150], [0, 12, 0], 42)'); await pic('d'); },
  async meer() { await fight('patrol');
    for (const [i, m] of ['dawn', 'day', 'dusk', 'night', 'storm'].entries()) {
      await js(`game.battle.stage.light('${m}')`).catch((e) => console.log(e.message));
      await js('game.look([0, 14, 60], [40, 10, -200], 60)'); await pic(m);
    }
  },
};
await S[scene]();
clearTimeout(stop); await b.close();
