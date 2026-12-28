/** App-Symbol zeichnen: node tools/icon.mjs (schreibt public/icon-*.png) */
import { chromium } from 'playwright-core';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10171c"/><stop offset=".52" stop-color="#36434a"/><stop offset=".66" stop-color="#e2a45c"/><stop offset=".67" stop-color="#1a2a31"/><stop offset="1" stop-color="#0a1115"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5d6a70"/><stop offset=".35" stop-color="#eef3f4"/><stop offset="1" stop-color="#39444a"/></linearGradient>
<linearGradient id="fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d6"/><stop offset=".35" stop-color="#ffb347"/><stop offset="1" stop-color="#e2502a" stop-opacity="0"/></linearGradient>
</defs>
<rect width="512" height="512" fill="url(#sky)"/>
<path d="M58 338h92l10-26h34v-26h18v26h26l12 26h70l-20 26H82z" fill="#070c0f"/>
<g transform="translate(300 214) rotate(-138) scale(1.12)">
<path d="M-26 118 Q0 268 26 118z" fill="url(#fire)"/>
<path d="M-30 40l-46 62v26l46-22zM30 40l46 62v26l-46-22z" fill="#46535a"/>
<path d="M0-168c26 32 32 62 32 96v192h-64V-72c0-34 6-64 32-96z" fill="url(#steel)"/>
<path d="M-32-52h64v18h-64z" fill="#c9482f"/><path d="M-26 118h52l-7 16h-38z" fill="#1d262b"/>
</g></svg>`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (const size of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: `public/icon-${size}.png` });
}
await browser.close();
