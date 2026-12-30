/** After npm run build, run with node tools/check-bureau.mjs in a fresh Chrome context. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

process.env.ORDNER ??= 'dist';
await import('./ohne-server.mjs');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const hangar = page.locator('[data-place="hangar"] strong');
  await page.goto(process.env.MF + '?base&test');
  await hangar.click();
  await page.locator('[data-door="bureau"]').click();
  await page.locator('.b-tiles').waitFor();
  assert.ok(new URL(page.url()).searchParams.has('test'));
  await click('Fly');
  await page.locator('.l-controls').waitFor();
  await click('Pause');
  await click('V · Chase');
  await click('Abort');
  await click('Contracts');
  await click('Close');
  await click('Rocket motor');
  await page.getByLabel('Length', { exact: true }).fill('1.8');
  await click('Launch');
  await click('Skip');
  assert.equal(await page.locator('.b-result h1').innerText(), 'Contract fulfilled');
  await click('Improve it');
  await click('Base');
  await hangar.waitFor();
  assert.ok(new URL(page.url()).searchParams.has('test'));
  assert.ok(await page.evaluate(() => localStorage.getItem('test:missile-forge-bureau')));
  assert.equal(await page.evaluate(() => localStorage.getItem('missile-forge-bureau')), null);
  assert.deepEqual(errors, []);
  console.log('Design Bureau passed');
} finally {
  await browser.close();
}
