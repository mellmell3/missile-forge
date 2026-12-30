/** Anzeige bei der Rückkehr der ersten Stufe: Höhenband mit der Marke fürs Zünden, Platz und Auftreffpunkt, Schub */
import { num } from '../core/units.ts';
import type { HomingReadout } from '../game/homing.ts';
import { h } from './dom.ts';
import './homing.css';

export interface HomingHud { root: HTMLElement; begin(name: string): void; frame(): void; call(text: string, big?: boolean): void; clear(): void }
/** Höhenband: oben eng, unten weit, damit man die letzten Meter sieht. 0 = Boden, 1 = oben */
const TOP = 2300;
const band = (m: number): number => Math.min(1, Math.max(0, m / TOP)) ** 0.55;
const feet = (m: number): string => {
  const f = m * 3.28084;
  return num(f > 1000 ? Math.round(f / 50) * 50 : f > 100 ? Math.round(f / 10) * 10 : Math.round(f));
};

export function createHomingHud(r: HomingReadout, hooks: { skip(): void; ignite(): void; auto(): void }): HomingHud {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'gate');
  svg.innerHTML = '<path class="tie"/><g class="spot"><path d="M-13 0L0 -8L13 0L0 8Z"/></g><g class="fallsat"><path d="M-8 -8L8 8M8 -8L-8 8"/></g>';
  const spot = svg.querySelector<SVGGElement>('.spot')!;
  const cross = svg.querySelector<SVGGElement>('.fallsat')!;
  const tie = svg.querySelector<SVGPathElement>('.tie')!;
  const name = h('strong');
  const call = h('p.winch', { role: 'status' });
  const big = h('p.word', { role: 'status' });
  const [high, sink, fuel] = [h('b'), h('b'), h('b')];
  const now = h('i.here');
  const fire = h('i.ignition', null, h('span', null, 'Ignite'));
  const tape = h('div.tape', { 'aria-hidden': 'true' }, ...[7000, 4000, 2000, 1000, 500, 100].map((f) => h('s', { style: `bottom:${(band(f / 3.28084) * 100).toFixed(1)}%` }, h('span', null, num(f)))), fire, now);
  const lever = h('b');
  const throttle = h('div.lever', null, h('small', null, 'Throttle'), h('span.bar', null, lever));
  const go = h('button.go', { type: 'button', onclick: () => hooks.ignite() }, 'Ignite');
  const auto = h('button.quiet.auto', { type: 'button', title: 'Autopilot (P)', onclick: () => hooks.auto() }, 'Autopilot');
  const quit = h('button.quiet.quit', { type: 'button', onclick: () => hooks.skip() }, 'Skip');
  const cloud = h('div.veil');
  const keys = h('p.keys', null, ...[['A D', 'sideways'], ['Space', 'ignite'], ['W S', 'throttle'], ['P', 'autopilot']].flatMap(([k, t]) => [h('kbd', null, k!), t!]));
  const root = h('div.snatch.homing', { hidden: true }, cloud, svg, h('header', null, name, call),
    h('section.data', null, h('div', null, h('small', null, 'Altitude'), high), h('div', null, h('small', null, 'Sink rate'), sink), h('div', null, h('small', null, 'Fuel'), fuel)),
    tape, h('section.helm', null, throttle, go, auto), big, keys, quit);
  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const show = (el: HTMLElement, cls: string) => { el.className = cls; void el.offsetWidth; el.className = `${cls} on`; };
  return {
    root,
    begin(craft) {
      root.hidden = false;
      root.dataset.phase = 'run';
      name.textContent = `${craft}, first stage`;
      call.textContent = '';
      auto.hidden = !r.canAuto;
    },
    call(text, loud) {
      if (loud) { big.textContent = text; show(big, 'word'); }
      else { call.textContent = text; show(call, 'winch'); }
    },
    frame() {
      const [w, t] = [innerWidth, innerHeight];
      const half = t / 2;
      svg.setAttribute('viewBox', `${-w / 2} ${-half} ${w} ${t}`);
      root.dataset.phase = r.down ? 'down' : 'run';
      cloud.style.opacity = r.cloud.toFixed(3);
      set(high, `${feet(r.height)} ft`);
      set(sink, `${feet(Math.max(0, r.sink))} ft/s`);
      set(fuel, `${Math.round(r.fuel * 100)} %`);
      sink.toggleAttribute('data-warn', r.height < 60 && r.sink > 9);
      fuel.toggleAttribute('data-warn', r.fuel < 0.25);
      now.style.bottom = `${band(r.height) * 100}%`;
      fire.style.bottom = `${band(r.burnAt) * 100}%`;
      fire.hidden = r.lit || r.down;
      lever.style.width = `${r.gas * 100}%`;
      set(go, r.lit ? 'Burning' : r.fuel <= 0 ? 'Out of fuel' : 'Ignite');
      go.disabled = r.lit || r.fuel <= 0 || r.down;
      root.toggleAttribute('data-hot', r.hot);
      auto.setAttribute('aria-pressed', String(r.auto));
      const [px, py] = [r.pad.x * half, -r.pad.y * half];
      const [lx, ly] = [r.lands.x * half, -r.lands.y * half];
      spot.style.display = r.pad.behind || r.height < 120 ? 'none' : '';
      cross.style.display = r.lands.behind || r.height < 40 ? 'none' : '';
      tie.style.display = spot.style.display;
      spot.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
      cross.setAttribute('transform', `translate(${lx.toFixed(1)} ${ly.toFixed(1)})`);
      tie.setAttribute('d', `M${px.toFixed(1)} ${py.toFixed(1)}L${lx.toFixed(1)} ${ly.toFixed(1)}`);
      svg.toggleAttribute('data-in', Math.hypot(px - lx, py - ly) < 16);
    },
    clear() { root.hidden = true; }
  };
}
