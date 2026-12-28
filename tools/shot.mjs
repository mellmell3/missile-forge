/**
 * Bilder einer Seite mit unsichtbarem Chrome (leeres Profil). Der Server auf 5183 muss laufen.
 *   node tools/shot.mjs dev/x.html .shots/x.png [--size 1280x800] [--touch] [--dpr 1]
 *     [--do 'JS'] [--wait ms] [--do 'JS'] … [--snap datei.png] …
 * --do, --wait und --snap laufen in der angegebenen Reihenfolge; am Schluss entsteht das Hauptbild.
 * --do gibt sein Ergebnis aus. Konsole und Fehler der Seite werden angezeigt.
 */
import { chromium } from 'playwright-core';

const [path, out, ...rest] = process.argv.slice(2);
let size = [1280, 800];
let touch = false;
let dpr = 1;
const steps = [];
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a === '--size') size = rest[++i].split('x').map(Number);
  else if (a === '--touch') touch = true;
  else if (a === '--dpr') dpr = Number(rest[++i]);
  else if (['--do', '--wait', '--snap'].includes(a)) steps.push([a, rest[++i]]);
  else throw new Error(`Unbekannt: ${a}`);
}
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
});
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
  page.on('console', (m) => console.log(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => { failed = true; console.log(`[SEITENFEHLER] ${e.stack ?? e}`); });
  await page.goto(`${process.env.MF ?? 'http://localhost:5183/'}${path}`, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  for (const [kind, value] of steps) {
    if (kind === '--wait') await page.waitForTimeout(Number(value));
    else if (kind === '--snap') await page.screenshot({ path: value });
    else console.log('→', JSON.stringify(await page.evaluate(value)));
  }
  await page.screenshot({ path: out });
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
