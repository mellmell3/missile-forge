// Rechenzeit beim Start (CPU-Profil)
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 25000);
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const c = await p.context().newCDPSession(p);
await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await c.send('Profiler.start');
await p.goto(process.env.MF + (process.argv[2] ?? '?base&test')); await p.waitForSelector('#loading', { state: 'detached' });
const { profile } = await c.send('Profiler.stop');
const by = new Map(profile.nodes.map((n) => [n.id, n])); const parent = new Map(); for (const n of profile.nodes) for (const k of n.children ?? []) parent.set(k, n.id);
const own = new Map(), all = new Map();
profile.samples.forEach((id, i) => { const dt = profile.timeDeltas[i] / 1000; const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`; own.set(name(by.get(id)), (own.get(name(by.get(id))) ?? 0) + dt); const seen = new Set(); for (let x = id; x !== undefined; x = parent.get(x)) { const s = name(by.get(x)); if (!seen.has(s)) { seen.add(s); all.set(s, (all.get(s) ?? 0) + dt); } } });
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${Math.round(v)} ${k}`).join('\n');
console.log('EIGEN\n' + top(own, 14) + '\nGESAMT\n' + top(all, 45));
clearTimeout(stop); await b.close();
