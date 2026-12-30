/** Anzeige beim Kapselfang: Rahmen der Haken, Schirm, Ansagen; danach die Karte mit den Luftbildern */
import { PASSES, prizeOf, type Outcome } from '../core/midair.ts';
import { shipById } from '../core/ships.ts';
import { num } from '../core/units.ts';
import type { Print } from '../game/aerials.ts';
import type { SnatchReadout } from '../game/snatch.ts';
import { h, icons, money } from './dom.ts';
import './snatch.css';

export interface SnatchResult { out: Outcome; prints: readonly Print[]; coins: number; science: number; firsts: readonly { name: string; science: number }[]; news: readonly HTMLElement[]; /** Schiff auf dem Bild richtig benannt: neue Punktezahl */ named(): number; workshop(): void; central(): void }
export interface SnatchHud { root: HTMLElement; begin(): void; frame(): void; call(text: string, big?: boolean): void; result(r: SnatchResult): void; clear(): void }
const TITLE: Record<Outcome, string> = { clean: 'Clean catch', caught: 'Caught in the air', struck: 'Chute torn', high: 'Fished from the sea', low: 'Fished from the sea', wide: 'Fished from the sea' };

export function createSnatchHud(r: SnatchReadout, hooks: { skip(): void }): SnatchHud {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'gate');
  svg.innerHTML = '<g class="hooks"><path/></g><g class="silk"><circle/><path d="M-6 0L0 -7L6 0L0 7Z"/></g>';
  const hooks_ = svg.querySelector<SVGPathElement>('.hooks path')!;
  const silk = svg.querySelector<SVGGElement>('.silk')!;
  const ring = silk.querySelector('circle')!;
  const dot = silk.querySelector('path')!;
  const pass = h('strong');
  const high = h('b');
  const left = h('b');
  const call = h('p.winch', { role: 'status' });
  const big = h('p.word', { role: 'status' });
  const veil = h('div.veil');
  const sheet = h('div.sheet');
  const quit = h('button.quiet.quit', { type: 'button', onclick: () => hooks.skip() }, 'Break off');
  const root = h('div.snatch', { hidden: true }, veil, svg,
    h('header', null, pass, call),
    h('section.data', null, h('div', null, h('small', null, 'Capsule'), high), h('div', null, h('small', null, 'Hooks in'), left)),
    big, h('p.keys', null, h('kbd', null, 'W A S D'), 'keep the chute inside the frame'),
    quit, sheet);
  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const show = (el: HTMLElement, cls: string) => { el.className = cls; void el.offsetWidth; el.className = `${cls} on`; };
  return {
    root,
    begin() {
      root.hidden = false;
      root.dataset.phase = 'run';
      sheet.className = 'sheet';
      sheet.replaceChildren();
      call.textContent = '';
    },
    call(text, loud) {
      if (loud) { big.textContent = text; show(big, 'word'); }
      else { call.textContent = text; show(call, 'winch'); }
    },
    frame() {
      const [w, t] = [innerWidth, innerHeight];
      const half = t / 2;
      svg.setAttribute('viewBox', `${-w / 2} ${-half} ${w} ${t}`);
      if (root.dataset.phase === 'over') return;
      root.dataset.phase = r.phase;
      set(quit, r.phase === 'run' ? 'Break off' : 'Skip');
      set(pass, `Pass ${r.pass} of ${PASSES}`);
      set(high, `${num(Math.round((r.height * 3.28084) / 50) * 50)} ft`);
      set(left, `${Math.ceil(r.left)} s`);
      const { frame: f, chute: c } = r;
      const [x, y] = [f.x * half, -f.y * half];
      const [a, b] = [Math.max(17, f.w * half), Math.max(14, f.h * half)];
      const k = Math.min(26, a * 0.5);
      hooks_.setAttribute('d', `M${x - a} ${y - b + k}V${y - b}H${x - a + k}M${x + a - k} ${y - b}H${x + a}V${y - b + k}M${x + a} ${y + b - k}V${y + b}H${x + a - k}M${x - a + k} ${y + b}H${x - a}V${y + b - k}`);
      const [cx, cy] = [c.x * half, -c.y * half];
      // steckt er drin, werden beide hell
      const inside = Math.abs(cx - x) < a && Math.abs(cy - y) < b;
      svg.toggleAttribute('data-in', inside);
      // weit weg nur eine Raute, nah sieht man den Schirm selbst
      const near = c.r * half > 26;
      silk.style.display = near || c.behind ? 'none' : '';
      silk.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)})`);
      ring.setAttribute('r', '15');
      void dot;
    },
    result(o) {
      root.dataset.phase = 'over';
      const dry = o.out === 'clean' || o.out === 'caught';
      const { coins } = prizeOf(o.out);
      const points = h('b', null, `+${o.science}`);
      /** Bild auswerten: drei Namen, einmal tippen */
      const card = (p: Print) => {
        const buttons = p.names.map((id) => h('button', { type: 'button', onclick: () => {
          if (id === p.right) points.textContent = `+${o.named()}`;
          for (const [k, b] of buttons.entries()) {
            b.disabled = true;
            if (p.names[k] === p.right) b.dataset.state = 'right';
            else if (p.names[k] === id) b.dataset.state = 'wrong';
          }
        } }, shipById(id).name));
        return h('div', null, h('i', null, h('img', { src: p.src, alt: 'Aerial picture of a ship' })), ...(dry ? buttons : []));
      };
      sheet.className = 'sheet on card';
      sheet.replaceChildren(
        h('h2', null, TITLE[o.out]),
        h('div.darkroom-prints', { 'data-wet': dry ? undefined : '' }, ...o.prints.map(card)),
        ...(dry ? [h('p.ask', null, 'Name the ships')] : []),
        h('ul', null,
          h('li', null, h('span', null, dry ? 'Dry film' : 'Film with water damage'), h('b', null, `+${money(coins)}`)),
          ...o.firsts.map((x) => h('li.first', null, h('span', null, x.name), h('b', null, `+${x.science}`, icons.flask())))),
        h('p.sum', null, `+${money(o.coins)}`, h('span.gain', { title: 'Research points' }, points, icons.flask())),
        ...o.news,
        h('div.row', null, h('button.quiet', { type: 'button', onclick: o.workshop }, 'Workshop'), h('button.go', { type: 'button', 'data-primary': '', onclick: o.central }, 'CIC')));
    },
    clear() {
      root.hidden = true;
      sheet.className = 'sheet';
      sheet.replaceChildren();
    }
  };
}
