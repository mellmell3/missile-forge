/**
 * Prüfrunde. Alle Browserprüfungen stehen in tools/pruefungen.txt.
 *   node tools/runde.mjs kern          vor jedem Commit: Typen, Klassennamen, Kerntests und ein Querschnitt im Browser (unter 3 Minuten)
 *   node tools/runde.mjs ganz          vor einem neuen Stand: alles
 *   node tools/runde.mjs mis-.* tag1   einzelne, nach Namen oder Muster
 * LAEUFER=3 gleichzeitig (vier sättigen den Rechner: gleich schnell fertig, aber jede einzelne gerät an die Grenze). Baut vorher den Testbau (ORDNER gesetzt: nimmt diesen, ohne zu bauen). Protokolle: .shots/log/r-<name>.txt, zweiter Anlauf r-<name>-allein.txt
 * Was rot ist, läuft am Schluss einmal allein: Ist es dann grün, war der Rechner zu beschäftigt, und es steht als «wackelt» da.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
mkdirSync('.shots/log', { recursive: true });
const STANDS = '.shots/log/staende.json';
const want = process.argv.slice(2);
if (!want.length) { console.log('kern, ganz oder Namen angeben'); process.exit(1); }
const [core, full] = [want[0] === 'kern', want[0] === 'ganz'];
const all = readFileSync('tools/pruefungen.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  const [name, teil, ...cmd] = l.replace(/^\*/, '').split(' ');
  return { name, core: l.startsWith('*'), cmd: ['tools/ohne', ...cmd], env: { ...(teil !== '-' && { TEIL: teil }), STAENDE: STANDS, ZEIT: process.env.ZEIT ?? '2' } };
});
const picked = all.filter((j) => full || (core ? j.core : want.some((w) => new RegExp(`^(${w})$`).test(j.name))));

const start = Date.now();
const since = (t) => `${((Date.now() - t) / 1000).toFixed(0)} s`;
const tail = (file) => readFileSync(file, 'utf8').split('\n').filter((l) => /✖|FEHLER|Zeit um|ZU LANG|AssertionError|error|doppelt|trifft/.test(l)).slice(0, 3).join(' ').slice(0, 300);
const took = [];
const run = ({ name, cmd, env }, twice = '') => new Promise((ok) => {
  const from = Date.now();
  const file = `.shots/log/r-${name}${twice}.txt`;
  const out = openSync(file, 'w');
  spawn(cmd[0], cmd.slice(1), { env: { ...process.env, ...env }, stdio: ['ignore', out, out] }).on('exit', (code) => {
    took.push([name, Math.round((Date.now() - from) / 1000)]);
    ok({ code: code ?? 1, why: code ? tail(file) : '' });
  });
});
let red = 0;
const report = (name, { code, why }) => { if (code) { red++; console.log(`✖ ${name}: ${why || code}`); } };

if (!process.env.ORDNER) {
  const built = await run({ name: 'bau', cmd: ['sh', 'tools/bauen'] });
  if (built.code) { report('Testbau', built); process.exit(1); }
}
// ohne Browser: geht zuerst, da scheitert am schnellsten etwas. Die Kerntests legen auch die Spielstände für die Prüfung des Aufstiegs (auf-…) ab
if (core || full) {
  const plain = [['Typen', 'npx', 'tsc', '--noEmit'], ['Klassen', 'node', 'tools/klassen.mjs'], ['Kerntests', 'sh', 'tools/unit.sh']];
  await Promise.all(plain.map(async ([name, ...cmd]) => report(name, await run({ name, cmd, env: { SAVES: STANDS } }))));
  console.log(`Typen, Klassennamen, Kerntests: ${red} rot, ${since(start)}`);
}
if (!existsSync(STANDS) && picked.some((j) => j.name.startsWith('auf-'))) {
  report('Spielstände', await run({ name: 'stand', cmd: ['node', '--test', '--test-name-pattern=der ganze Aufstieg', 'tests/progress.test.ts'], env: { SAVES: STANDS } }));
}
const queue = [...picked];
const again = [];
await Promise.all(Array.from({ length: +(process.env.LAEUFER ?? 3) }, async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    const { code, why } = await run(j);
    if (code) again.push({ ...j, why });
  }
}));
for (const j of again) {
  const second = await run(j, '-allein');
  if (second.code) report(j.name, second);
  else console.log(`~ ${j.name}: wackelt, allein grün (vorher: ${j.why || 'kein Hinweis'})`);
}
console.log(`${core ? 'Kernrunde' : full ? 'Ganze Runde' : 'Auswahl'}: ${picked.length} Browserprüfungen, ${red} rot, ${again.length} im zweiten Anlauf, ${since(start)}`);
// Nach 30 Sekunden beendet sich der unsichtbare Chrome selbst: Was in die Nähe kommt, muss geteilt werden
const long = took.filter(([name, s]) => s > 22 && picked.some((j) => j.name === name)).sort((a, b) => b[1] - a[1]);
if (long.length) console.log(`über 22 s: ${long.map((x) => x.join(' ')).join(', ')}`);
process.exitCode = red ? 1 : 0;
