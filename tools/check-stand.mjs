// Prüfstand in der Werkstatt. TEIL=lauf,knall,halt,tempo
import { chromium } from 'playwright-core';
const parts = (process.env.TEIL ?? 'lauf,knall,halt,tempo').split(',');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage();
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const ok = (value, text) => { if (!value) throw new Error(text); };
await page.goto(process.env.MF ?? 'http://localhost:5183');
await page.waitForFunction('window.game');
await page.waitForSelector('#loading', { state: 'detached' });
await page.evaluate(() => {
  game.renderer.setAnimationLoop(null);
  window.C = 90000;
  window.go = (n) => { for (let i = 0; i < n; i++) game.draw(C += 16.7, 1 / 60); };
  // ohne Bild, nur der Ablauf
  window.until = (t) => { const s = game.workshop.stand; while (s && !s.done && s.time < t) { game.workshop.update(C / 1000, 1 / 60); C += 16.7; } go(1); return s?.time; };
});
const build = (text) => page.evaluate((t) => { game.build(t); go(30); }, text);
const seen = (sel) => page.locator(`.workshop:not([hidden]) ${sel}`);
const log = () => page.$$eval('.workshop:not([hidden]) .fire-log li', (l) => l.map((x) => x.textContent.replace(/^[\d.-]+/, '')));
const TWO = 'nose-2 ballast-1 body-1 engine-2 split-1 body-2 engine-1 | fin-1@1.98 fin-2@4.55';
const BAD = 'nose-2 ballast-1 body-1 engine-2[g1] split-1[k2] body-2 engine-1[g1] | fin-1@1.98 fin-2@4.55';
const all = {
  /** ganzer Lauf: Zeile leuchtet, Stufe liegt am Boden, danach ist alles wieder ganz */
  async lauf() {
    await build(TWO);
    const before = await page.evaluate(() => JSON.stringify(game.save.design));
    await seen('[data-hotfire]').click();
    ok(await seen('.firestand').isVisible(), 'Schreiber fehlt');
    await page.evaluate(() => until(3));
    ok(await seen('[data-live] .number').textContent() === '1', 'Schritt 1 leuchtet nicht');
    const flames = () => page.evaluate(() => { let n = 0; game.workshop.scene.traverseVisible((o) => { if (o.name === 'flame') n++; }); return n; });
    ok(await flames() === 1, `Flammen ${await flames()}`);
    await page.evaluate(() => until(13.5));
    ok(await seen('[data-live] .number').textContent() === '2', 'Schritt 2 leuchtet nicht');
    // Mitte des abgeworfenen Antriebs knapp über dem Boden
    const low = await page.evaluate(() => { let y = 9; game.workshop.scene.traverse((o) => { if (o.name === 'engine-1') y = Math.min(y, o.matrixWorld.elements[13]); }); return y; });
    ok(low > 0.05 && low < 0.6, `Stufe liegt auf ${low.toFixed(2)}`);
    await page.evaluate(() => { until(99); go(90); });
    ok((await log()).join() === 'Spark lit,Decoupler let go,Gale lit,Burned out', (await log()).join());
    ok(await seen('[data-again]').isVisible(), 'Fire again fehlt');
    const far = await page.evaluate(() => { const at = (id) => { let z; game.workshop.scene.traverse((o) => { if (o.name === id) z = o.position; }); return z; }; return Math.hypot(at('engine-1').x, at('engine-1').y); });
    ok(far < 0.01, `nicht zurück: ${far}`);
    ok(before === await page.evaluate(() => JSON.stringify(game.save.design)), 'Bauplan verändert');
    await seen('[data-again]').click();
    await page.evaluate(() => until(2));
    ok((await log()).length === 1, 'zweiter Lauf fängt nicht neu an');
    await seen('[data-close]').click();
    ok(!await seen('.firestand').isVisible(), 'geht nicht zu');
    return 'Stufe am Boden, wieder ganz, noch einmal';
  },
  async knall() {
    await build(BAD);
    await page.keyboard.press('f');
    await page.evaluate(() => until(1.7));
    ok((await seen('.toast').textContent()).includes('while the Decoupler still held on'), 'Grund fehlt');
    const hidden = await page.evaluate(() => { let n = 0; game.workshop.scene.traverse((o) => { if (/^(nose|body|engine|split|ballast)-/.test(o.name) && o.parent && !o.visible) n++; }); return n; });
    ok(hidden >= 1, 'nichts zerstört');
    await page.evaluate(() => { until(99); go(90); });
    const left = await page.evaluate(() => { let n = 0; game.workshop.scene.traverse((o) => { if (/^(nose|body|engine|split|ballast|fin)-/.test(o.name) && !o.visible) n++; }); return n; });
    ok(left === 0, `${left} Teile bleiben weg`);
    // Kränze zerfallen in einzelne Stücke und werden wieder ein Kranz
    await page.keyboard.press('f');
    await build('nose-4 charge-1 body-2 body-2 engine-2 | boost-1@2.6 fin-3@4');
    const rings = () => page.evaluate(() => { let n = 0; game.workshop.scene.traverseVisible((o) => { if (o.name === 'boost-1') n++; }); return n; });
    ok(await rings() === 1, 'Kranz');
    await page.keyboard.press('f');
    await page.evaluate(() => until(4.5));
    ok(await rings() === 2, `Stücke ${await rings()}`);
    await page.evaluate(() => { until(99); go(60); });
    ok(await rings() === 1, `wieder ein Kranz: ${await rings()}`);
    return 'Teile fliegen, alles kommt zurück';
  },
  /** alles, was dazwischenkommt, stellt ihn ab */
  async halt() {
    const lit = async (what) => {
      await page.evaluate(() => { if (!document.querySelector('.workshop:not([hidden]) .firestand:not([hidden])')) document.querySelector('.workshop:not([hidden]) [data-hotfire]').click(); until(2); });
      ok(await page.evaluate(() => game.workshop.stand?.thrust > 0.9), `${what}: brennt nicht`);
    };
    const off = async (what) => {
      await page.evaluate(() => go(3));
      ok(await page.evaluate(() => !game.workshop.stand), `${what}: läuft weiter`);
      ok(await page.evaluate(() => !document.querySelector('.firestand:not([hidden])')), `${what}: Schreiber bleibt`);
    };
    await build(TWO);
    await lit('Windkanal');
    await page.keyboard.press('w');
    await off('Windkanal');
    await lit('zurück');
    ok(await page.evaluate(() => !document.querySelector('.gale:not([hidden])')), 'beides zugleich');
    await page.keyboard.press('v');
    await off('auseinander');
    await page.keyboard.press('v');
    await lit('Umbau');
    await page.evaluate(() => game.build('nose-2 body-2 engine-2 | fin-2@1.9'));
    await off('Umbau');
    await build(TWO);
    await lit('Werkbank');
    await page.evaluate(() => game.swapBench('protos'));
    await off('Werkbank');
    await page.evaluate(() => { game.swapBench('missiles'); go(2); });
    await lit('Zentrale');
    await page.evaluate(() => { game.toCentral(); go(4); game.toWorkshop(); go(4); });
    await off('Zentrale');
    // Teil in die Hand nehmen
    await lit('Hand');
    const at = await page.evaluate(() => game.workshop.parts().find((p) => p.spot.section === 5 && p.spot.fin === undefined).at);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y + 60, { steps: 4 });
    await off('Hand');
    await page.mouse.up();
    ok(await page.evaluate(() => !!document.querySelector('.workshop:not([hidden]) [data-hotfire]:not([hidden])')), 'Knopf fehlt');
    return 'Kanal, auseinander, Umbau, Werkbank, Zentrale, Hand';
  },
  async tempo() {
    await build(BAD);
    const ms = await page.evaluate(async () => {
      const gl = game.renderer.getContext();
      const px = new Uint8Array(4);
      const one = () => { const t = performance.now(); go(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
      for (let i = 0; i < 20; i++) one();
      const calm = Array.from({ length: 30 }, one).sort((a, b) => a - b)[15];
      document.querySelector('.workshop:not([hidden]) [data-hotfire]').click();
      const first = one();
      const run = Array.from({ length: 150 }, one).sort((a, b) => a - b);
      return { calm, first, mid: run[75], worst: run[147] };
    });
    ok(ms.mid < ms.calm + 12, `zu langsam: ${JSON.stringify(ms)}`);
    return `ruhig ${ms.calm.toFixed(1)} ms, erstes Bild ${ms.first.toFixed(0)} ms, Lauf ${ms.mid.toFixed(1)} ms, schlechtestes ${ms.worst.toFixed(1)} ms`;
  }
};
for (const part of parts) {
  try {
    console.log(`✔ ${part} ${await all[part]()}`);
  } catch (e) {
    process.exitCode = 1;
    console.log(`✖ ${part} ${e.stack}`);
  }
}
console.log(errors.length ? errors.join('\n') : 'keine Seitenfehler');
if (errors.length) process.exitCode = 1;
await browser.close();
