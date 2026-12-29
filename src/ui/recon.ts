/** Aufklärung vor einem Ziel an Land: erst fliegt die Drohne, dann liegen ihre Bilder auf dem Leuchttisch. Was echt ist, sagt niemand. */
import type { Battle } from '../game/battle.ts';
import { h } from './dom.ts';
import './recon.css';

export interface Recon {
  root: HTMLElement;
  /** neuer Einsatz: alte Bilder weg */
  begin(): void;
  /** Bild auslösen; aufgenommen wird es beim nächsten Zeichnen */
  shutter(): void;
  /** liegt ein Auslösen an? Dann gleich nach dem Zeichnen capture rufen */
  readonly due: boolean;
  capture(canvas: HTMLCanvasElement): void;
  frame(): void;
  /** Bilder auf den Tisch; go bekommt den gewählten Platz */
  table(go: (site: number) => void): void;
  readonly open: boolean;
  key(code: string): boolean;
  clear(): void;
}
const NAMES = 'ABC';
export function createRecon(battle: Battle, hooks: { heard(kind: 'click' | 'type'): void; chosen(site: number): void }): Recon {
  /** bestes Bild je Platz */
  let prints: ({ src: string; off: number } | null)[] = [];
  let due = false;
  let shown: ((site: number) => void) | null = null;
  let frames = -1;
  const film = h('span.film');
  const note = h('p.note', { role: 'status' });
  const shoot = h('button.go', { type: 'button', onclick: () => recon.shutter() }, 'Take photo');
  const flight = h('div.viewfinder', null, h('i'), h('i'), h('i'), h('i'), h('b'));
  const bar = h('div.dronebar', null, film, h('div.row', null, h('button.quiet', { type: 'button', onclick: () => battle.drone.finish() }, 'Done'), shoot));
  const table = h('div.lighttable', { hidden: true });
  const flash = h('div.shutter');
  const root = h('section.recon', { hidden: true, 'aria-label': 'Reconnaissance' }, flight, note, bar, flash, table);

  const choose = (i: number) => {
    const go = shown;
    if (!go || !battle.sites[i] || battle.sites[i].gone) return;
    shown = null;
    table.hidden = true;
    root.hidden = true;
    go(i);
  };
  const recon: Recon = {
    root,
    get due() { return due; },
    get open() { return !!shown; },
    begin() {
      prints = battle.sites.map(() => null);
      due = false;
      shown = null;
      frames = -1;
      table.hidden = true;
      note.textContent = 'A and D to steer. Space takes a photo';
      root.hidden = battle.phase !== 'recon';
    },
    shutter() {
      if (battle.phase === 'recon' && !shown && !battle.drone.done) due = true;
    },
    capture(canvas) {
      due = false;
      const got = battle.drone.snap();
      if (!got) return;
      hooks.heard('click');
      flash.classList.remove('on');
      void flash.offsetWidth;
      flash.classList.add('on');
      const { site, off } = got;
      note.textContent = site === null ? 'Nothing on this one' : off < 26 ? `Site ${NAMES[site]} on film` : `Site ${NAMES[site]} on film, off center`;
      if (site === null || off >= (prints[site]?.off ?? Infinity)) return;
      // Ausschnitt 4:3 aus der Mitte
      const [w, ht] = [480, 360];
      const tall = Math.min(canvas.height, (canvas.width * 3) / 4) * 0.78;
      const print = document.createElement('canvas');
      print.width = w;
      print.height = ht;
      print.getContext('2d')!.drawImage(canvas, (canvas.width - (tall * 4) / 3) / 2, (canvas.height - tall) / 2, (tall * 4) / 3, tall, 0, 0, w, ht);
      prints[site] = { src: print.toDataURL('image/jpeg', 0.86), off };
    },
    frame() {
      if (battle.phase !== 'recon' || shown) return;
      const left = battle.drone.frames;
      if (left !== frames) {
        frames = left;
        film.replaceChildren(...Array.from({ length: 5 }, (_, i) => h('i', { 'data-used': i >= left })), h('small', null, `${left} left`));
      }
      if (battle.drone.done && !due) recon.table((i) => battle.mark(i));
    },
    table(go) {
      shown = (i) => {
        go(i);
        hooks.chosen(i);
      };
      root.hidden = false;
      table.hidden = false;
      table.replaceChildren(h('div.glass', null,
        h('h2', null, 'Pick the real site'),
        h('div.prints', null, ...battle.sites.map((s, i) => h('button.print', { type: 'button', disabled: s.gone, 'data-marked': i === battle.marked && battle.phase !== 'recon', title: s.gone ? 'Plywood' : `Strike site ${NAMES[i]} (${i + 1})`, onclick: () => choose(i) },
          prints[i] ? h('img', { src: prints[i].src, alt: `Aerial photo of site ${NAMES[i]}`, draggable: 'false' }) : h('span.unexposed', null, 'No photo'),
          h('strong', null, `Site ${NAMES[i]}`), s.gone ? h('em', null, 'Decoy') : ''))),
        h('p', null, 'Two of the three are plywood. Real crews leave tracks')));
    },
    key(code) {
      if (root.hidden) return false;
      if (/^Digit[1-3]$/.test(code) && shown) return choose(Number(code[5]) - 1), true;
      // nur nochmals nachgeschaut: Esc legt die Bilder weg, die Wahl bleibt
      if (code === 'Escape' && shown && battle.phase !== 'recon' && !battle.sites[battle.marked]?.gone) return choose(battle.marked), true;
      if (shown || (code !== 'Space' && code !== 'Enter')) return false;
      if (code === 'Space') recon.shutter();
      else battle.drone.finish();
      return true;
    },
    clear() {
      shown = null;
      due = false;
      root.hidden = true;
      prints = [];
    }
  };
  return recon;
}
