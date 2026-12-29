/** Missile Forge als eigenes Programm: ein Fenster, die Spieldateien liegen daneben. Kein Server, kein offener Port, kein Internet. */
import { app, BrowserWindow, Menu, protocol } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const HOME = 'app://missile-forge/';
const root = join(import.meta.dirname, 'game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// eigener Ordner für den Spielstand, etwa beim Prüfen
if (process.env.MISSILE_FORGE_DATA) app.setPath('userData', process.env.MISSILE_FORGE_DATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
// Laptops mit zwei Grafikkarten: die starke nehmen
app.commandLine.appendSwitch('force_high_performance_gpu');

let window = null;
function open() {
  window = new BrowserWindow({
    width: 1440, height: 850, minWidth: 1024, minHeight: 640, title: 'Missile Forge', backgroundColor: '#0c1013', show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  window.once('ready-to-show', () => { window.maximize(); window.show(); });
  window.on('closed', () => (window = null));
  const { webContents: page } = window;
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('will-navigate', (e) => { if (!e.url.startsWith(HOME)) e.preventDefault(); });
  page.on('before-input-event', (e, key) => {
    if (key.type !== 'keyDown' || key.code !== 'F11') return;
    e.preventDefault();
    window.setFullScreen(!window.isFullScreen());
  });
  void window.loadURL(HOME);
}

// zweimal gestartet: das offene Fenster nach vorn, sonst stritten zwei um den Spielstand
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { window?.restore(); window?.focus(); });
  app.on('window-all-closed', () => app.quit());
  // nicht mit await: Electron ist erst bereit, wenn diese Datei fertig gelesen ist
  void app.whenReady().then(() => {
    // auf Windows kein Menü (Ctrl+R lüde mitten im Flug neu), auf dem Mac nur das Nötigste
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    protocol.handle('app', async ({ url }) => {
      const file = normalize(join(root, decodeURIComponent(new URL(url).pathname).replace(/^\/$/, '/index.html')));
      if (!file.startsWith(root + sep)) return new Response('', { status: 404 });
      try {
        return new Response(await readFile(file), { headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' } });
      } catch { return new Response('', { status: 404 }); }
    });
    open();
  });
}
