/**
 * Doppelte Klassennamen: CSS ist global, darum gehört jeder Name genau einem Bereich. Meldet
 *  - doppelt: ein Name, der in den Stilen zweier Bereiche steht (gemeinsame Bausteine aus style.css ausgenommen)
 *  - trifft:  eine Regel, die auch Elemente eines anderen Bereichs träfe, weil ihr ein eigener Name fehlt
 *  - fremd:   ein Element, dessen Name nur in den Stilen eines anderen Bereichs vorkommt (umbenannt und hier vergessen?)
 * node tools/klassen.mjs [name …] (mit Namen: zeigt, wo sie stehen)
 */
import { readFileSync, readdirSync } from 'node:fs';

/** Bereich: seine Stile und die Dateien, die seine Elemente bauen */
const AREAS = {
  style: ['style', 'dom', 'honors', 'hud'],
  bench: ['workshop', 'tunnel', 'stand', 'firing', 'panel', 'panel-*', 'builder', 'pencil'],
  flight: ['launch', 'homing', 'moon', 'snatch'],
  cic: ['cic', 'central', 'bridge', 'strip', 'cic/*'],
  base: ['base'], chart: ['chart'], ready: ['ready'], refit: ['refit'], lab: ['research'], hangar: ['hangar'], photo: ['photo'], recon: ['recon'], film: ['film'], volume: ['volume', 'rate']
};
const files = [...readdirSync('src/ui'), ...readdirSync('src/cic').map((f) => `cic/${f}`)].filter((f) => /\.(css|ts)$/.test(f));
const areaOf = (file) => {
  const name = file.replace(/\.\w+$/, '');
  const found = Object.entries(AREAS).find(([, list]) => list.some((x) => (x.endsWith('*') ? name.startsWith(x.slice(0, -1)) : x === name)));
  if (!found) throw new Error(`${file} gehört zu keinem Bereich: in tools/klassen.mjs eintragen`);
  return found[0];
};
const read = (f) => readFileSync(`src/${f.startsWith('cic/') ? '' : 'ui/'}${f}`, 'utf8');
/** an Kommas ausserhalb von Klammern trennen */
const split = (text, at = ',') => {
  const out = [''];
  let deep = 0;
  for (const c of text) {
    deep += c === '(' || c === '[' ? 1 : c === ')' || c === ']' ? -1 : 0;
    if (!deep && (at === ',' ? c === ',' : /[\s>+~]/.test(c))) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
};
const classes = (s) => [...s.replace(/"[^"]*"|'[^']*'/g, '').matchAll(/\.(-?[a-z_][\w-]*)/gi)].map((m) => m[1]);
/** Klassen, die das Element sicher hat (ohne :not und :is) */
const sure = (s) => classes(s.replace(/:(not|is|where|has)\([^)]*\)+/g, ''));

const rules = [];
for (const f of files.filter((x) => x.endsWith('.css'))) {
  const text = read(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  for (const m of text.matchAll(/([^{};]+)\{/g)) {
    const head = m[1].trim();
    if (!head || head.startsWith('@') || /^(from|to|[\d.]+%)/.test(head)) continue;
    const line = text.slice(0, m.index + m[1].search(/\S/)).split('\n').length;
    for (const sel of split(head)) rules.push({ f, line, area: areaOf(f), sel, parts: split(sel, ' ') });
  }
}
/** gebaute Elemente: h('div.a.b'), className und class in Zeichnungen */
const built = [];
for (const f of files.filter((x) => x.endsWith('.ts'))) {
  const text = read(f);
  text.split('\n').forEach((row, i) => {
    for (const m of row.matchAll(/\bh\(\s*(['"`])([a-z][\w-]*(?:\.[\w-]+)+)/g)) built.push({ f, line: i + 1, area: areaOf(f), has: m[2].split('.').slice(1) });
    for (const m of row.matchAll(/(?:className = |class: )'([^']+)'|class="([\w -]+)"/g)) built.push({ f, line: i + 1, area: areaOf(f), has: (m[1] ?? m[2]).split(' ') });
  });
}

const ask = process.argv.slice(2);
if (ask.length) {
  for (const n of ask) {
    console.log(`.${n}`);
    for (const r of rules.filter((x) => classes(x.sel).includes(n))) console.log(`  ${r.f}:${r.line}  ${r.sel}`);
    for (const e of built.filter((x) => x.has.includes(n))) console.log(`  ${e.f}:${e.line}  ${e.has.join('.')}`);
  }
  process.exit(0);
}

const common = new Set(rules.filter((r) => r.area === 'style').flatMap((r) => classes(r.sel)));
const homes = new Map();
for (const r of rules) for (const c of classes(r.sel)) homes.set(c, (homes.get(c) ?? new Set()).add(r.area));
const twice = [...homes].filter(([c, a]) => !common.has(c) && a.size > 1);
const hits = new Map();
for (const r of rules) {
  const need = r.parts.map(sure).filter((p) => p.length);
  // [data-…] allein stehend sitzt nur auf der Wurzel des eigenen Bereichs
  if (r.area === 'style' || !need.length || r.parts.some((p) => /^(\[data-[^\]]+\])+$/.test(p) && p !== r.parts.at(-1))) continue;
  for (const area of Object.keys(AREAS)) {
    if (area === r.area) continue;
    // gemeinsame Bausteine kann jeder Bereich in sich haben, allein treffen sie nur sich selbst
    const there = need.map((p) => built.find((e) => e.area === area && p.every((c) => e.has.includes(c))) ?? built.find((e) => e.area === 'style' && p.every((c) => e.has.includes(c))));
    const e = there.find((x) => x?.area === area);
    if (there.every(Boolean) && e) hits.set(`${r.f}:${r.line} ${r.sel}`, (hits.get(`${r.f}:${r.line} ${r.sel}`) ?? new Set()).add(`${e.f}:${e.line}`));
  }
}
const alien = built.flatMap((e) => e.has.filter((c) => e.area !== 'style' && homes.has(c) && !homes.get(c).has(e.area) && !common.has(c)).map((c) => `${e.f}:${e.line} .${c}  →  ${[...homes.get(c)].join(' ')}`));
for (const a of alien) console.log(`fremd    ${a}`);
for (const [c, a] of twice) console.log(`doppelt  .${c}  ${[...a].join(' ')}`);
for (const [k, e] of hits) console.log(`trifft   ${k}  →  ${[...e].slice(0, 4).join(' ')}${e.size > 4 ? ` und ${e.size - 4} weitere` : ''}`);
console.log(`Klassen: ${twice.length + hits.size + alien.length} doppelt (${homes.size} Namen, ${rules.length} Regeln)`);
process.exitCode = twice.length + hits.size + alien.length ? 1 : 0;
