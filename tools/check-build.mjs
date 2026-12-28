/** Prüft den fertigen Bau (dist/) in einem Unterordner, wie er später liegt, ohne Server: npm run build && node tools/check-build.mjs */
import { spawn } from 'node:child_process';
const env = { ...process.env, ORDNER: 'dist', MF: 'http://localhost:5199/spiel/' };
spawn(process.execPath, ['--import', './tools/ohne-server.mjs', 'tools/check.mjs'], { stdio: 'inherit', env }).on('exit', (code) => process.exit(code ?? 1));
