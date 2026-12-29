/** Verpackt dist/ als Programm: node desktop/pack.mjs [win32|darwin] [x64|arm64]. Vorher: npx vite build. Ergebnis in desktop/out/ */
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const here = import.meta.dirname;
const [platform = process.platform, arch = platform === 'win32' ? 'x64' : 'arm64'] = process.argv.slice(2);
const { version } = JSON.parse(await readFile(join(here, '../package.json'), 'utf8'));
const { version: electronVersion } = JSON.parse(await readFile(join(here, 'node_modules/electron/package.json'), 'utf8'));
// nur das Spiel und das Startprogramm kommen hinein
const stage = join(here, 'stage');
const out = join(here, 'out', `${platform}-${arch}`);
await rm(stage, { recursive: true, force: true });
await rm(out, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await cp(join(here, '../dist'), join(stage, 'game'), { recursive: true });
await cp(join(here, 'main.mjs'), join(stage, 'main.mjs'));
await writeFile(join(stage, 'package.json'), JSON.stringify({ name: 'missile-forge', productName: 'Missile Forge', version, type: 'module', main: 'main.mjs' }));
const [made] = await packager({
  dir: stage, out, platform, arch, electronVersion, name: 'Missile Forge', appVersion: version, appBundleId: 'game.missile-forge',
  icon: join(here, 'icon'), asar: true, prune: false, win32metadata: { CompanyName: 'Missile Forge', FileDescription: 'Missile Forge' }
});
const folder = join(out, 'Missile Forge');
await rename(made, folder);
if (platform === 'darwin' && process.platform === 'darwin') execFileSync('codesign', ['--force', '--deep', '--sign', '-', join(folder, 'Missile Forge.app')], { stdio: 'inherit' });
console.log(folder);
