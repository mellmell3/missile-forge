/** Leiste des Fotomodus und der Abzug: weisser Rand, unten zwei Zeilen Schreibmaschine */
import { TINTS, type Photo } from '../game/photo.ts';
import { h, icons } from './dom.ts';
import './photo.css';

export interface PhotoBar { root: HTMLElement; begin(): void; /** Abzug ablegen */ flash(name: string): void; clear(): void }

export function createPhotoBar(photo: Photo, hooks: { shoot(): void; back(): void }): PhotoBar {
  const tints = TINTS.map((t) => h('button', { type: 'button', 'data-tint': t.id, onclick: () => { photo.tint = t.id; mark(); } }, t.name));
  const mark = () => tints.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tint === photo.tint)));
  const note = h('p.saved', { role: 'status' });
  const white = h('div.blink');
  const root = h('div.darkroom', { hidden: true }, white, note,
    h('footer', null,
      h('button.round', { type: 'button', 'aria-label': 'Back to the flight', title: 'Back (F)', onclick: () => hooks.back() }, icons.left()),
      h('p.help', null, h('kbd', null, 'Drag'), 'turn', h('kbd', null, 'Wheel'), 'closer', h('kbd', null, 'W A S D'), 'move', h('kbd', null, 'Q E'), 'tilt'),
      h('div.tints', { role: 'group', 'aria-label': 'Film' }, ...tints),
      h('button.go', { type: 'button', 'data-primary': '', onclick: () => hooks.shoot() }, 'Take picture')));
  const again = (el: HTMLElement) => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); };
  return {
    root,
    begin() {
      root.hidden = false;
      note.classList.remove('on');
      mark();
    },
    flash(name) {
      note.textContent = `Saved as ${name}`;
      again(white);
      again(note);
    },
    clear() { root.hidden = true; }
  };
}

/** Abzug auf Fotopapier; muss direkt nach dem Zeichnen laufen, sonst ist die Leinwand leer */
export function print(from: HTMLCanvasElement, lines: readonly [string, string]): HTMLCanvasElement {
  const [w, t] = [from.width, from.height];
  const edge = Math.round(t * 0.035);
  const foot = Math.round(t * 0.085);
  const out = h('canvas') as HTMLCanvasElement;
  [out.width, out.height] = [w + edge * 2, t + edge + foot];
  const c = out.getContext('2d', { alpha: false })!;
  c.fillStyle = '#ece7d9';
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(from, edge, edge);
  const size = Math.round(foot * 0.3);
  c.fillStyle = '#24282a';
  c.font = `700 ${size}px 'Courier New', Courier, monospace`;
  c.textBaseline = 'middle';
  const y = t + edge + foot * 0.5;
  c.fillText(lines[0], edge, y);
  c.textAlign = 'right';
  c.fillText(lines[1], out.width - edge, y);
  return out;
}
/** «Paper Moon» 3 → paper-moon-3.png */
export const fileName = (title: string, n: number): string => `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'missile'}-${n}.png`;
