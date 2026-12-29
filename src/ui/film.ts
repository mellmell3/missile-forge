/** Vorführraum: der beste Treffer als Schwarzweissfilm der Bordkamera, um den Einschlag herum in Zeitlupe. */
import { clockAt, FRAME, lengthOfShow, type Film } from '../game/film.ts';
import { h, icons } from './dom.ts';
import './film.css';

export interface Projector { root: HTMLElement; readonly open: boolean; show(film: Film): void; hide(): void; key(code: string): boolean }
interface Hooks { closed(): void; heard(kind: 'click' | 'type'): void }
/** Startband: 3, 2, 1 */
const LEADER = 1.5;
const [W, H] = [FRAME.w * 2, FRAME.h * 2];

export function createProjector(hooks: Hooks): Projector {
  let film: Film | null = null;
  /** Sekunden seit Beginn, samt Startband */
  let clock = 0;
  let still = false;
  let last = 0;
  let loop = 0;
  let recorder: MediaRecorder | null = null;
  const screen = h('canvas', { width: W, height: H });
  const bar = h('div.reel', { role: 'slider', tabindex: 0, 'aria-label': 'Film', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i'), h('b'));
  const stop = h('button.quiet', { type: 'button', onclick: () => pause(!still) });
  const saver = h('button.quiet', { type: 'button', title: 'Save this film as a video file', onclick: () => record() }, 'Save');
  const root = h('section.movie', { hidden: true, 'aria-label': 'Gun camera film' },
    h('div.perf', null, screen), h('div.row', null, stop, bar, saver, h('button.round', { type: 'button', 'aria-label': 'Close', onclick: () => api.hide() }, icons.close())));

  // Korn einmal rechnen, jedes Bild verschoben auflegen
  let grain: HTMLCanvasElement | null = null;
  const noise = (): HTMLCanvasElement => {
    if (grain) return grain;
    grain = h('canvas', { width: 256, height: 256 });
    const g = grain.getContext('2d')!;
    const data = g.createImageData(256, 256);
    for (let i = 0; i < data.data.length; i += 4) {
      const v = 128 + (Math.random() + Math.random() - 1) * 150;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
      data.data[i + 3] = 255;
    }
    g.putImageData(data, 0, 0);
    return grain;
  };
  const span = (): [number, number] => [film!.frames[0]!.t, film!.frames.at(-1)!.t];
  const total = (): number => LEADER + lengthOfShow(...span());

  const paint = (): void => {
    if (!film) return;
    const g = screen.getContext('2d', { alpha: false })!;
    const shake = (k: number) => (Math.random() - 0.5) * k;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    if (clock < LEADER) {
      const part = (clock / LEADER) * 3;
      g.fillStyle = '#8f8f8b';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#6c6c69';
      g.beginPath();
      g.moveTo(W / 2, H / 2);
      g.arc(W / 2, H / 2, W, -Math.PI / 2, -Math.PI / 2 + (part % 1) * 2 * Math.PI);
      g.fill();
      g.strokeStyle = '#1b1b1a';
      g.lineWidth = 3;
      for (const r of [130, 148]) {
        g.beginPath();
        g.arc(W / 2, H / 2, r, 0, 2 * Math.PI);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.moveTo(W / 2, 0); g.lineTo(W / 2, H);
      g.stroke();
      g.fillStyle = '#161615';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = "400 200px 'DIN Condensed', 'Bahnschrift', 'Arial Narrow', sans-serif";
      g.fillText(String(3 - Math.floor(part)), W / 2 + shake(2), H / 2 + 18 + shake(2));
    } else {
      const { frames, sheet } = film;
      const t = clockAt(...span(), clock - LEADER);
      const i = Math.max(0, frames.findLastIndex((f) => f.t <= t));
      const [a, b] = [frames[i]!, frames[Math.min(frames.length - 1, i + 1)]!];
      const [ox, oy] = [shake(1.2), shake(1.6)];
      const put = (f: typeof a) => g.drawImage(sheet, f.x, f.y, FRAME.w, FRAME.h, ox - 3, oy - 3, W + 6, H + 6);
      put(a);
      // in der Zeitlupe zwischen zwei Bildern überblenden
      if (b.t > a.t) {
        g.globalAlpha = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
        put(b);
      }
      // Farbe weg, Kontrast hoch
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'saturation';
      g.fillStyle = '#808080';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'overlay';
      g.globalAlpha = 0.42;
      g.drawImage(screen, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      sight(g);
      print(g, t, i);
    }
    // Korn, Laufschrammen, Staub, Flackern
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = 0.27;
    const [nx, ny] = [Math.random() * 256, Math.random() * 256];
    for (let x = -nx; x < W; x += 256) for (let y = -ny; y < H; y += 256) g.drawImage(noise(), x, y);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.16;
    g.fillStyle = '#f2f0e6';
    if (Math.random() < 0.7) g.fillRect(W * 0.31 + shake(8), 0, 1, H);
    if (Math.random() < 0.25) g.fillRect(Math.random() * W, 0, 1.4, H);
    g.globalAlpha = 0.5;
    g.fillStyle = '#0c0c0b';
    if (Math.random() < 0.3) {
      g.beginPath();
      g.ellipse(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1 + Math.random() * 6, Math.random() * 3, 0, 2 * Math.PI);
      g.fill();
    }
    g.globalAlpha = Math.random() * 0.07;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
    const edge = g.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, W * 0.62);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = edge;
    g.fillRect(0, 0, W, H);
    const k = Math.min(1, clock / total());
    bar.style.setProperty('--at', `${k * 100}%`);
    bar.setAttribute('aria-valuenow', String(Math.round(k * 100)));
  };
  /** eingeritzte Zielmarken der Schusskamera */
  const sight = (g: CanvasRenderingContext2D): void => {
    g.strokeStyle = 'rgba(16,16,15,0.7)';
    g.lineWidth = 1.6;
    g.beginPath();
    for (const [x, y, dx, dy] of [[W / 2, 0, 0, 26], [W / 2, H, 0, -26], [0, H / 2, 26, 0], [W, H / 2, -26, 0]] as const) {
      g.moveTo(x, y);
      g.lineTo(x + dx, y + dy);
    }
    g.moveTo(W / 2 - 12, H / 2); g.lineTo(W / 2 - 4, H / 2); g.moveTo(W / 2 + 4, H / 2); g.lineTo(W / 2 + 12, H / 2);
    g.moveTo(W / 2, H / 2 - 12); g.lineTo(W / 2, H / 2 - 4); g.moveTo(W / 2, H / 2 + 4); g.lineTo(W / 2, H / 2 + 12);
    g.stroke();
  };
  const print = (g: CanvasRenderingContext2D, t: number, i: number): void => {
    g.font = "700 17px 'Courier New', Courier, monospace";
    g.textBaseline = 'alphabetic';
    // dunkler Rand, sonst verschwindet die Schrift im Rauch
    g.fillStyle = 'rgba(240,238,228,0.92)';
    g.strokeStyle = 'rgba(12,12,11,0.75)';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    for (const [text, x, side] of [
      [`USS MARLOWE  ${film!.target.toUpperCase()}`, 22, 'left'],
      [`${t < 0 ? '-' : '+'}${Math.abs(t).toFixed(1)} S  FRAME ${String(i + 1).padStart(3, '0')}`, W - 22, 'right']
    ] as const) {
      g.textAlign = side;
      g.strokeText(text, x, H - 20);
      g.fillText(text, x, H - 20);
    }
  };

  const pause = (on: boolean): void => {
    still = on;
    stop.textContent = on ? 'Play' : 'Pause';
  };
  const turn = (now: number): void => {
    loop = requestAnimationFrame(turn);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!still) clock += dt;
    if (clock > total() + 0.5) {
      if (recorder) return finish();
      clock = 0;
    }
    paint();
  };
  /** ein Durchlauf als Videodatei, bleibt auf diesem Computer */
  const record = (): void => {
    if (recorder || !film) return;
    const type = ['video/mp4', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x));
    if (!type) return;
    const parts: Blob[] = [];
    recorder = new MediaRecorder(screen.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 });
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = () => {
      const url = URL.createObjectURL(new Blob(parts, { type }));
      h('a', { href: url, download: `gun-camera.${type.endsWith('mp4') ? 'mp4' : 'webm'}` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    saver.disabled = stop.disabled = true;
    saver.textContent = 'Copying…';
    pause(false);
    clock = 0;
    recorder.start();
  };
  const finish = (save = true): void => {
    if (recorder) {
      if (!save) recorder.onstop = null;
      recorder.stop();
    }
    recorder = null;
    saver.disabled = stop.disabled = false;
    saver.textContent = 'Save';
    clock = 0;
  };
  const seek = (e: PointerEvent): void => {
    if (recorder) return;
    const box = bar.getBoundingClientRect();
    clock = Math.min(0.999, Math.max(0, (e.clientX - box.left) / box.width)) * total();
    paint();
  };
  bar.addEventListener('pointerdown', (e) => {
    bar.setPointerCapture(e.pointerId);
    seek(e);
  });
  bar.addEventListener('pointermove', (e) => { if (bar.hasPointerCapture(e.pointerId)) seek(e); });

  const api: Projector = {
    root,
    get open() { return !root.hidden; },
    show(next) {
      film = next;
      clock = 0;
      pause(false);
      root.hidden = false;
      // Strich im Balken: hier schlägt sie ein
      const [from] = span();
      const slow = Math.min(0, Math.max(from, -0.55));
      bar.style.setProperty('--hit', `${((LEADER + slow - from - slow / 0.32) / total()) * 100}%`);
      last = performance.now();
      cancelAnimationFrame(loop);
      loop = requestAnimationFrame(turn);
      hooks.heard('type');
    },
    hide() {
      if (root.hidden) return;
      finish(false);
      cancelAnimationFrame(loop);
      root.hidden = true;
      film = null;
      hooks.closed();
    },
    key(code) {
      if (code === 'Escape') api.hide();
      else if (code === 'Space' && !recorder) pause(!still);
      else if ((code === 'ArrowLeft' || code === 'ArrowRight') && !recorder) {
        clock = Math.min(total() - 0.01, Math.max(0, clock + (code === 'ArrowLeft' ? -0.4 : 0.4)));
        paint();
      } else return false;
      return true;
    }
  };
  return api;
}
