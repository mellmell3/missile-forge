/** Papierräume in schmalen Fenstern: Ready room, Forschung, Aufstieg geschafft. TEIL=1024x768 tools/ohne tools/check-papier.mjs */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { ruhe } from './warten.mjs';
const [w, h] = (process.env.TEIL ?? '1024x768').split('x').map(Number);
const errors = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); process.exitCode = 1; void b.close(); }, 27000);
const p = await b.newPage({ viewport: { width: w, height: h } });
p.setDefaultTimeout(6000);
p.on('pageerror', (e) => errors.push(e.stack));
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
/** eigenes Fach «test» in diesem Zeitabschnitt, dann durch die Tür */
const enter = (era, door) => p.evaluate(([n, id]) => { game.save.era = n; game.save.missions = []; game.toBase(); if (id) game.enterDoor(id); }, [era, door]);
try {
  await p.goto(`${process.env.MF ?? 'http://localhost:5183/'}?base&test`);
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });

  // Aufträge: jede Zeile ganz zu lesen, in jeder Zeit. Zettel mit langen Wachnamen: Text und Lohn liegen nicht aufeinander
  await p.evaluate("game.save.orders = ['watch:word:5', 'ship:dinghy:any:0', 'watch:quarters:5.5']");
  for (let era = 0; era <= 7; era++) {
    await enter(era, 'orders');
    const bad = await p.evaluate(() => {
      const card = document.querySelector('.missions').getBoundingClientRect(), desk = document.querySelector('.readydesk').getBoundingClientRect(), slips = [...document.querySelectorAll('.slip')];
      const lines = [...document.querySelectorAll('.missions .task > :is(strong, span:not(.icon))')];
      return [
        lines.length < 6 && 'keine Aufträge',
        ...lines.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > card.right).map((e) => `abgeschnitten: ${e.textContent}`),
        slips.length !== 4 && `${slips.length} Zettel`,
        ...slips.filter((s) => s.querySelector('em').getBoundingClientRect().top < s.querySelector('.rule').getBoundingClientRect().bottom - 4).map((s) => `Lohn auf dem Text: ${s.querySelector('strong').textContent}`),
        slips.at(-1).getBoundingClientRect().bottom > desk.bottom - 4 && 'Zettel ragen vom Tisch'
      ].filter(Boolean);
    });
    assert.deepEqual(bad, [], `Ready room, Zeit ${era}`);
    await p.keyboard.press('Escape');
  }

  // Erkennungsbuch, alles versenkt: Die Bilder füllen das Blatt, sind ganz und bleiben beim Blättern stehen
  await p.evaluate(() => { for (const k of Object.keys(game.save.kills)) game.save.kills[k] = 37; });
  await enter(3, 'orders'); await ruhe(p);
  await p.waitForFunction(() => document.querySelectorAll('.gallery img').length >= 12);
  const pages = await p.evaluate(() => [...document.querySelectorAll('.gallery button')].map((_, i) => {
    document.querySelectorAll('.gallery button')[i].click();
    const all = [...document.querySelectorAll('.gallery button')].map((e) => e.getBoundingClientRect()), sheet = document.querySelector('.manual').getBoundingClientRect(), above = document.querySelector('.ready-count').getBoundingClientRect(), data = document.querySelector('.ready-data').getBoundingClientRect();
    const cut = [...document.querySelectorAll('.gallery button > *')].filter((e) => { const a = e.getBoundingClientRect(), r = e.parentElement.getBoundingClientRect(); return a.top < r.top - 0.5 || a.bottom > r.bottom + 0.5 || a.left < r.left - 0.5 || a.right > r.right + 0.5; }).length;
    return { name: document.querySelector('.manual h2').textContent, top: Math.round(all[0].top), gap: all[0].top - above.bottom, end: sheet.bottom - all.at(-1).bottom, cut, over: [...document.querySelector('.ready-data').children].some((e) => e.getBoundingClientRect().bottom > data.bottom + 0.5) };
  }));
  assert.equal(pages.length, 16);
  assert.equal(new Set(pages.map((x) => x.top)).size, 1, `Bilder springen: ${pages.map((x) => `${x.name} ${x.top}`).join(', ')}`);
  assert.ok(pages.every((x) => x.gap < 32 && x.end > 0 && x.end < 32), `leere Fläche: ${pages[0].gap.toFixed(0)} px über, ${pages[0].end.toFixed(0)} px unter den Bildern`);
  assert.ok(pages.every((x) => !x.cut && !x.over), 'Bild oder Angaben abgeschnitten');
  await p.keyboard.press('Escape');

  // Forschung: Was für die nächste Zeit fehlt, steht ganz in seiner Spalte und beim Öffnen 1944 frei neben der Akte
  await p.evaluate(() => { game.save.tech = []; });
  for (let era = 0; era <= 6; era++) {
    await enter(era, 'lab');
    const at = await p.evaluate((n) => {
      const col = document.querySelectorAll('.era')[n + 1], line = col.querySelector('small'), range = document.createRange();
      range.selectNodeContents(line);
      const t = range.getBoundingClientRect(), c = col.getBoundingClientRect(), name = col.querySelector('b').getBoundingClientRect();
      return { text: line.textContent, right: t.right, col: c.right, low: c.bottom - t.bottom, under: t.top - name.bottom, file: document.querySelector('.dossier').getBoundingClientRect().left, others: document.querySelectorAll('.era small').length };
    }, era);
    assert.match(at.text, /^0 of \d missions of \d{4}$/);
    assert.ok(at.right <= at.col && at.low >= 0 && at.under > -4, `Kopfzeile abgeschnitten, Zeit ${era}: ${JSON.stringify(at)}`);
    if (!era) assert.ok(at.right < at.file, `Kopfzeile unter der Akte: ${at.right.toFixed(0)} > ${at.file}`);
    assert.equal(at.others, 1);
    await p.keyboard.press('Escape');
  }

  // Aufstieg geschafft: der eine Satz steht in der Mitte
  await enter(8, null); await ruhe(p);
  const [text, off] = await p.evaluate(() => { const box = document.querySelector('.mission').getBoundingClientRect(), t = document.querySelector('.mission b').getBoundingClientRect(); return [document.querySelector('.mission').textContent, Math.abs((box.left + box.right) / 2 - (t.left + t.right) / 2)]; });
  assert.equal(text, 'Campaign complete');
  assert.ok(off < 1.5, `Campaign complete ${off.toFixed(0)} px neben der Mitte`);
  console.log(`ok ${w}×${h}: Aufträge, Zettel, Erkennungsbuch, Forschungskopf, Campaign complete`);
} catch (e) {
  console.log('FEHLER', `${w}×${h}`, e.message.slice(0, 700));
  process.exitCode = 1;
} finally {
  clearTimeout(stop);
  await b.close();
}
console.log(errors.length ? errors.slice(0, 4).join('\n') : 'keine Seitenfehler');
if (errors.length) process.exitCode = 1;
