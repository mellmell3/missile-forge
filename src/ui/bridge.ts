/** Kleines Pult der Brücke neben dem Radar: Kreiselkompass, Ruder und Gefechtsalarm */
import { BLIND, courseText, orderedText, QUARTERS, SHORE_CALL, type Watch } from '../core/watch.ts';
import { h, icons } from './dom.ts';

export interface Bridge { root: HTMLElement; /** hold = warum die Küstenbatterie nicht schiesst */ draw(s: Watch, hold?: string): void }
const NS = 'http://www.w3.org/2000/svg';
const node = (tag: string, props: Record<string, string | number>, ...children: Element[]): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v));
  e.append(...children);
  return e;
};
const at = (deg: number, r: number): string => `${(Math.sin((deg * Math.PI) / 180) * r).toFixed(1)} ${(-Math.cos((deg * Math.PI) / 180) * r).toFixed(1)}`;

/** Tochterkompass: Die Rose dreht sich, der Strich oben ist der Bug */
function gyro() {
  const rose = node('g', {});
  for (let d = 0; d < 360; d += 10) rose.append(node('path', { d: `M${at(d, 45)}L${at(d, d % 30 ? 41 : 37)}`, 'stroke-width': d % 30 ? 0.9 : 1.6 }));
  for (let d = 0; d < 360; d += 30) {
    const t = node('text', { transform: `rotate(${d}) translate(0 -27)`, 'text-anchor': 'middle', 'font-size': d % 90 ? 8 : 11 });
    t.textContent = d % 90 ? String(d / 10).padStart(2, '0') : 'NESW'[d / 90]!;
    rose.append(t);
  }
  const bug = node('path', { class: 'bug', d: 'M-4 -52L4 -52L0 -45Z' });
  rose.append(bug);
  const blind = (BLIND * 180) / Math.PI;
  const svg = node('svg', { viewBox: '-54 -54 108 108', 'aria-hidden': 'true' },
    node('circle', { r: 50, class: 'cic-glass' }), node('path', { class: 'blind', d: `M0 0L${at(-blind, 49)}A49 49 0 0 1 ${at(blind, 49)}Z` }), rose,
    node('path', { class: 'cic-ship', d: 'M0 -17Q5 -8 4.500 13H-4.500Q-5 -8 0 -17Z' }), node('path', { class: 'lubber', d: 'M0 -53V-36' }));
  return { svg, rose, bug };
}

export function createBridge(hooks: { helm(steps: number): void; quarters(): void; shore(): void }): Bridge {
  const { svg, rose, bug } = gyro();
  const course = h('strong');
  const order = h('small');
  const alarm = h('button.key', { type: 'button', 'data-bridge': 'quarters', onclick: hooks.quarters }, h('kbd', null, 'Q'), h('span', null, 'General quarters'), h('small'));
  const shore = h('button.key', { type: 'button', 'data-bridge': 'shore', title: SHORE_CALL, onclick: hooks.shore }, h('kbd', null, 'S'), h('span', null, 'Fort fire'), h('small'));
  const root = h('section.bridge', { 'aria-label': 'Bridge' },
    h('button.key', { type: 'button', 'data-bridge': 'left', 'aria-label': 'Come left', onclick: () => hooks.helm(-1) }, h('kbd', null, 'A'), icons.left()),
    h('div.gyro', null, svg, course, order),
    h('button.key', { type: 'button', 'data-bridge': 'right', 'aria-label': 'Come right', onclick: () => hooks.helm(1) }, h('kbd', null, 'D'), icons.right()),
    alarm, shore);
  let state = '';
  return {
    root,
    draw(s, hold = 'No target') {
      const q = s.quarters;
      const left = Math.max(0, Math.ceil(q.until - s.time));
      const now = [s.course.toFixed(3), s.ordered.toFixed(3), q.state, left, s.shore?.left, hold].join('|');
      if (now === state) return;
      state = now;
      shore.hidden = !s.shore;
      shore.disabled = !!hold;
      shore.children[2]!.textContent = !s.shore ? '' : `${s.shore.left} left${hold && s.shore.left ? ` · ${hold.toLowerCase()}` : ''}`;
      const deg = (s.course * 180) / Math.PI;
      rose.setAttribute('transform', `rotate(${(-deg).toFixed(1)})`);
      bug.setAttribute('transform', `rotate(${((s.ordered * 180) / Math.PI).toFixed(1)})`);
      course.textContent = courseText(s);
      const turning = Math.abs(s.ordered - s.course) > 1e-3;
      order.textContent = turning ? `to ${orderedText(s)}` : 'Course';
      root.toggleAttribute('data-turning', turning);
      alarm.toggleAttribute('data-on', q.state === 'set');
      alarm.toggleAttribute('data-wait', q.state === 'setting');
      alarm.disabled = q.state === 'setting' || q.state === 'tired';
      alarm.children[2]!.textContent = q.state === 'set' ? `Zebra set · ${left}s` : q.state === 'setting' ? 'Setting Zebra' : q.state === 'tired' ? `Crew resting · ${left}s` : `${QUARTERS.hold}s on station`;
    }
  };
}
