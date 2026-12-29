/** Bedienung des Windkanals: Windregler, Stoss, Schreiber für den Winkel und wer den Widerstand macht. Kein Urteil: Zuschauen genügt. */
import type { Air, Workshop } from '../contracts.ts';
import { SOUND, STOP, WIND } from '../core/tunnel.ts';
import { knots } from '../core/units.ts';
import { coins, h } from './dom.ts';

const [W, H] = [306, 64];
/** so viele Messpunkte passen aufs Papier, alle 1/30 s einer */
const ROW = 204;

export interface TunnelHud {
  readonly root: HTMLElement;
  readonly on: boolean;
  toggle(on?: boolean): void;
  nudge(): void;
  /** einmal je Bild */
  frame(): void;
}
interface Hooks { workshop: Workshop; heard(kind: 'mount' | 'click' | 'breaker'): void; note(text: string): void; changed(): void }

export function createTunnelHud({ workshop, heard, note, changed }: Hooks): TunnelHud {
  let on = false;
  /** selbst eingestellt: bleibt, auch wenn die Rakete sich ändert */
  let chosen: number | null = null;
  const speed = h('b');
  const slider = h('input', { type: 'range', min: WIND.min, max: WIND.max, step: WIND.step, 'aria-label': 'Wind speed' });
  slider.oninput = () => { chosen = Number(slider.value); workshop.blow(chosen); };
  // die Pfeiltasten gehören sonst dem Teil auf der Werkbank
  slider.onkeydown = (e) => e.stopPropagation();
  slider.onpointerup = () => slider.blur();
  const own = h('button.chip', { type: 'button', title: 'As fast as this missile flies', onclick: () => { chosen = null; heard('click'); } }, 'Own speed');
  const kick = h('button.chip', { type: 'button', title: 'Knock the nose off course (G)', onclick: () => hud.nudge() }, 'Nudge');
  const paper = h('canvas', { width: W * 2, height: H * 2, role: 'img', 'aria-label': 'Pen recorder: pitch angle' });
  const pull = h('b');
  const list = h('ol');
  const root = h('section.gale', { hidden: true, 'aria-label': 'Wind tunnel' },
    h('div.recorder', null, paper, h('div.blow', null, h('span', null, 'Wind'), slider, speed), h('div.row', null, own, kick)),
    h('div.pulls', null, h('p', null, h('span', null, 'Drag'), pull), list));
  const pen = paper.getContext('2d')!;
  const row = new Float32Array(ROW);
  let owed = 0;
  let last = performance.now();
  let shares = '';

  const draw = () => {
    pen.setTransform(2, 0, 0, 2, 0, 0);
    pen.fillStyle = '#d3cab1';
    pen.fillRect(0, 0, W, H);
    const y = (angle: number) => H / 2 - (angle / STOP) * (H / 2 - 5);
    pen.lineWidth = 1;
    for (let i = -5; i <= 5; i++) {
      pen.strokeStyle = i ? 'rgb(74 92 96 / 0.2)' : 'rgb(44 60 66 / 0.55)';
      pen.beginPath();
      pen.moveTo(0, Math.round(y((i / 5) * STOP)) + 0.5);
      pen.lineTo(W, Math.round(y((i / 5) * STOP)) + 0.5);
      pen.stroke();
    }
    // das Papier läuft: senkrechte Linien wandern mit
    pen.strokeStyle = 'rgb(74 92 96 / 0.2)';
    for (let x = W - ((drawn % 30) / ROW) * W; x > 0; x -= (30 / ROW) * W) {
      pen.beginPath();
      pen.moveTo(x, 0);
      pen.lineTo(x, H);
      pen.stroke();
    }
    pen.strokeStyle = '#a8301f';
    pen.lineWidth = 1.4;
    pen.lineJoin = 'round';
    pen.beginPath();
    row.forEach((a, i) => pen[i ? 'lineTo' : 'moveTo']((i / (ROW - 1)) * (W - 9), y(a)));
    pen.stroke();
    pen.fillStyle = '#2c3032';
    pen.beginPath();
    pen.moveTo(W - 9, y(row[ROW - 1]!));
    pen.lineTo(W, y(row[ROW - 1]!) - 3.5);
    pen.lineTo(W, y(row[ROW - 1]!) + 3.5);
    pen.fill();
  };
  let drawn = 0;
  const show = (a: Air) => {
    speed.textContent = `${coins(knots(a.goal))} kn${a.goal >= SOUND * 0.8 ? ` · Mach ${(a.goal / SOUND).toFixed(1)}` : ''}`;
    if (document.activeElement !== slider || chosen === null) slider.value = String(a.goal);
    own.toggleAttribute('data-on', a.goal === a.model.cruise);
    pull.textContent = `${coins(Math.round((a.drag * 0.2248) / 10) * 10)} lb`;
    const top = a.model.shares.slice(0, 4).filter((s) => s.share > 0.03);
    const key = top.map((s) => `${s.name}${Math.round(s.share * 100)}`).join();
    if (key === shares) return;
    shares = key;
    list.replaceChildren(...top.map((s) => h('li', null, h('span', null, s.name), h('b', null, `${Math.round(s.share * 100)}%`), h('i', { style: `--n:${Math.round(s.share * 100)}%` }))));
  };
  const hud: TunnelHud = {
    root,
    get on() { return on; },
    toggle(want = !on) {
      if (want === on) return;
      on = want;
      if (on) {
        chosen = null;
        row.fill(0);
        shares = '';
        last = performance.now();
        workshop.blow(WIND.min);
        const a = workshop.air;
        if (a) workshop.blow(a.model.cruise);
        else {
          on = false;
          workshop.blow(null);
          note('Nothing on the bench');
        }
      } else workshop.blow(null);
      root.hidden = !on;
      if (on) hud.frame();
      changed();
    },
    nudge() {
      if (!on) return;
      heard('mount');
      workshop.nudge();
    },
    frame() {
      if (!on) return;
      const a = workshop.air;
      // auseinandergezogen oder leer: aus
      if (!a) return hud.toggle(false);
      const want = chosen ?? a.model.cruise;
      if (want !== a.goal) workshop.blow(want);
      const what = a.take();
      if (what === 'bang') heard('mount');
      if (what === 'snap') {
        heard('breaker');
        note(`Tore off sideways to the wind`);
      }
      const now = performance.now();
      owed = Math.min(12, owed + ((now - last) / 1000) * 30);
      last = now;
      while (owed >= 1) {
        owed -= 1;
        drawn++;
        row.copyWithin(0, 1);
        row[ROW - 1] = a.angle;
      }
      draw();
      show(a);
    }
  };
  return hud;
}
