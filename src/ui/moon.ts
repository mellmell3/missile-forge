/** Anzeige beim Sturz auf den Mond: Zielkreis, Höhe, Gas, Fotostreifen */
import { AREA, SPOT } from '../core/moon.ts';
import type { MoonReadout, Photo } from '../game/moonshot.ts';
import { num } from '../core/units.ts';
import { h } from './dom.ts';
import './moon.css';

const MILE = 1.609344;
export const miles = (km: number): string => (km < 1.6 ? `${num(Math.round((km * 3280.84) / 10) * 10)} ft` : km < 16 ? `${(km / MILE).toFixed(1)} mi` : `${num(km / MILE)} mi`);
export interface MoonHud { root: HTMLElement; begin(name: string): void; frame(): void; photo(p: Photo): void; clear(): void }

export function createMoonHud(r: MoonReadout, hooks: { skip(): void }): MoonHud {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'sight');
  svg.innerHTML = '<g class="moon-marks"></g><g class="cross"><path d="M-22 0H-7M7 0H22M0 -22V-7M0 7V22"/></g><g class="aim"><circle class="moon-area"/><circle class="spot"/><path d="M-5 0H5M0 -5V5"/></g><path class="way" d="M0 -9L16 0L0 9Z"/>';
  const at = (name: string) => svg.querySelector<SVGElement>(`.${name}`)!;
  const [marks, cross, aim, area, spot, way] = [at('moon-marks'), at('cross'), at('aim'), at('moon-area'), at('spot'), at('way')];
  const cell = (name: string) => { const b = h('b'); return { b, el: h('div', null, h('small', null, name), b) }; };
  const [height, speed, left, off] = [cell('Altitude'), cell('Speed'), cell('Impact in'), cell('Off target')];
  const gas = h('b');
  const frame = h('b.count');
  const title = h('strong');
  const strip = h('ol.moon-shots', { 'aria-label': 'Pictures received' });
  const note = h('p.word', { role: 'status' });
  const root = h('div.lunar', { hidden: true }, svg,
    h('header', null, title, frame),
    h('section.data', null, height.el, speed.el, left.el, off.el, h('div.gas', null, h('small', null, 'Gas'), h('span.bar', null, gas))),
    strip, note, h('p.keys', null, h('kbd', null, 'W A S D'), 'move the impact point. Early is cheap'),
    h('button.quiet.quit', { type: 'button', onclick: () => hooks.skip() }, 'Skip'));
  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  let drawn = '';
  const lay = () => {
    // Messkreuze auf dem Glas der Kamera
    const [w, t] = [innerWidth, innerHeight];
    if (drawn === `${w} ${t}`) return;
    drawn = `${w} ${t}`;
    svg.setAttribute('viewBox', `${-w / 2} ${-t / 2} ${w} ${t}`);
    const step = t * 0.235;
    let d = '';
    for (let i = -2; i <= 2; i++) for (let k = -1; k <= 1; k++) if (i || k) d += `M${(i * step - 6).toFixed(1)} ${(k * step).toFixed(1)}h12m-6 -6v12`;
    marks.innerHTML = `<path d="${d}"/>`;
  };
  return {
    root,
    begin(name) {
      root.hidden = false;
      root.removeAttribute('data-down');
      strip.replaceChildren();
      title.textContent = name;
      note.textContent = 'Three days later';
      note.className = 'word';
      void note.offsetWidth;
      note.className = 'word on';
      lay();
    },
    frame() {
      lay();
      const half = innerHeight / 2;
      const wide = innerWidth / 2;
      const [x, y] = [r.aim.x * half, -r.aim.y * half];
      const outside = r.aim.behind || Math.abs(x) > wide - 30 || Math.abs(y) > half - 30;
      aim.toggleAttribute('hidden', outside);
      aim.style.display = outside ? 'none' : '';
      way.style.display = outside && !r.down ? '' : 'none';
      if (outside) {
        const k = Math.min((wide - 46) / Math.max(1, Math.abs(x)), (half - 46) / Math.max(1, Math.abs(y)));
        way.setAttribute('transform', `translate(${(x * k).toFixed(1)} ${(y * k).toFixed(1)}) rotate(${((Math.atan2(y, x) * 180) / Math.PI).toFixed(1)})`);
      } else {
        aim.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        area.setAttribute('r', (r.aim.ring * half * AREA).toFixed(1));
        spot.setAttribute('r', Math.max(9, r.aim.ring * half * SPOT).toFixed(1));
      }
      cross.toggleAttribute('data-on', r.miss <= SPOT);
      set(height.b, miles(r.h));
      set(speed.b, `${num(Math.round((r.speed * 3280.84) / 10) * 10)} ft/s`);
      const s = Math.ceil(r.left);
      set(left.b, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
      set(off.b, miles(r.miss));
      off.b.toggleAttribute('data-on', r.miss <= AREA);
      gas.style.width = `${(r.gas * 100).toFixed(1)}%`;
      set(frame, `FRAME ${String(r.frame).padStart(4, '0')}`);
      if (r.down && !root.hasAttribute('data-down')) {
        root.setAttribute('data-down', '');
        note.textContent = 'Signal lost';
        note.className = 'word stay';
      }
    },
    photo(p) {
      if (strip.children.length === 6) strip.lastElementChild!.remove();
      strip.append(h('li', null, p.sheet, h('small', null, miles(p.h))));
    },
    clear() {
      root.hidden = true;
      strip.replaceChildren();
    }
  };
}
