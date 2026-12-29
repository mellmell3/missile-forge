/** Prüfstand: Schreiber für Schub je Gewicht und ein Protokoll, was wann gezündet hat. Kein Urteil: Man sieht es ja. */
import type { Stand, Workshop } from '../contracts.ts';
import type { Design } from '../core/design.ts';
import { blazeAt, clockAt, COUNT, hotFire, logOf, pushAt, type Entry, type HotFire } from '../core/hotfire.ts';
import { h } from './dom.ts';
import './stand.css';

const [W, H] = [366, 92];
/** Platz links für die Skala und rechts für den Rand */
const [LEFT, RIGHT, FOOT] = [26, 8, 15];
type Cue = ReturnType<Stand['take']>[number];

export interface StandHud {
  readonly root: HTMLElement;
  readonly on: boolean;
  /** Schritt und Stufe, die gerade brennen */
  readonly live: { step: number; stage: number } | null;
  /** zünden, oder abbrechen und schliessen */
  toggle(on?: boolean): void;
  frame(): void;
}
interface Hooks { workshop: Workshop; design(): Design; hear(cue: Cue): void; note(text: string): void; changed(): void }

export function createStandHud({ workshop, design, hear, note, changed }: Hooks): StandHud {
  let on = false;
  let run: HotFire | null = null;
  let tested: Design | null = null;
  let entries: Entry[] = [];
  let told = 0;
  let said = false;
  let live: StandHud['live'] = null;
  const clock = h('b.fire-clock');
  const force = h('b.force');
  const paper = h('canvas', { width: W * 2, height: H * 2, role: 'img', 'aria-label': 'Pen recorder: thrust over weight' });
  const log = h('ol.fire-log');
  const again = h('button.chip', { type: 'button', 'data-again': '', onclick: () => start() }, 'Fire again');
  const close = h('button.chip', { type: 'button', 'data-close': '', onclick: () => hud.toggle(false) }, 'Stop');
  const root = h('section.firestand', { hidden: true, 'aria-label': 'Static fire' },
    h('div.thrust-pen', null, h('div.fire-dials', null, clock, h('span', null, 'Thrust / weight'), force), paper),
    h('div.fire-notes', null, log, h('div.row', null, again, close)));
  const pen = paper.getContext('2d')!;

  const draw = (now: number) => {
    if (!run) return;
    const span = Math.max(1.5, run.end - COUNT + 0.8);
    const top = Math.max(2, ...run.blazes.map((b) => b.push)) * 1.12;
    const x = (t: number) => LEFT + ((t - COUNT + 0.3) / (span + 0.3)) * (W - LEFT - RIGHT);
    const y = (p: number) => H - FOOT - (p / top) * (H - FOOT - 6);
    pen.setTransform(2, 0, 0, 2, 0, 0);
    pen.fillStyle = '#d3cab1';
    pen.fillRect(0, 0, W, H);
    pen.lineWidth = 1;
    pen.font = '11px "SF Mono", Menlo, monospace';
    pen.textBaseline = 'middle';
    const every = top > 9 ? 4 : top > 4.5 ? 2 : 1;
    for (let p = 0; p <= top; p += every) {
      pen.strokeStyle = p ? 'rgb(74 92 96 / 0.2)' : 'rgb(44 60 66 / 0.55)';
      pen.beginPath();
      pen.moveTo(LEFT, Math.round(y(p)) + 0.5);
      pen.lineTo(W - RIGHT, Math.round(y(p)) + 0.5);
      pen.stroke();
      pen.fillStyle = '#4a5554';
      pen.textAlign = 'right';
      pen.fillText(String(p), LEFT - 6, y(p));
    }
    // bei 1 trägt der Schub gerade das Gewicht
    pen.strokeStyle = 'rgb(44 60 66 / 0.75)';
    pen.setLineDash([5, 3]);
    pen.beginPath();
    pen.moveTo(LEFT, Math.round(y(1)) + 0.5);
    pen.lineTo(W - RIGHT, Math.round(y(1)) + 0.5);
    pen.stroke();
    pen.setLineDash([]);
    let step = -1;
    pen.textAlign = 'left';
    for (const b of run.blazes) if (b.step !== step && b.start <= now) {
      step = b.step;
      pen.strokeStyle = 'rgb(44 60 66 / 0.4)';
      pen.beginPath();
      pen.moveTo(Math.round(x(b.start)) + 0.5, 4);
      pen.lineTo(Math.round(x(b.start)) + 0.5, H - 3);
      pen.stroke();
      pen.fillStyle = '#4a5554';
      pen.fillText(`${b.step + 1}`, x(b.start) + 4, H - 7);
    }
    pen.strokeStyle = '#a8301f';
    pen.lineWidth = 1.5;
    pen.lineJoin = 'round';
    pen.beginPath();
    pen.moveTo(LEFT, y(0));
    const until = Math.min(now, run.end + 0.5);
    for (let t = COUNT - 0.3; t <= until; t += 0.02) pen.lineTo(x(t), y(Math.max(0, pushAt(run, t) * (1 + 0.012 * Math.sin(t * 61) + 0.01 * Math.sin(t * 97)))));
    pen.stroke();
    if (run.bang && now >= run.end) {
      // die Feder schlägt aus und reisst ab
      pen.beginPath();
      pen.moveTo(x(run.end), y(run.blazes.at(-1)!.push));
      pen.lineTo(x(run.end) + 2, 3);
      pen.lineTo(x(run.end) + 5, y(0) + 3);
      pen.stroke();
    }
  };
  const start = () => {
    const d = design();
    const next = hotFire(d);
    if (!next) return false;
    run = next;
    tested = d;
    entries = logOf(next, d);
    told = 0;
    said = false;
    log.replaceChildren();
    workshop.burn(next);
    return !!workshop.stand;
  };
  const hud: StandHud = {
    root,
    get on() { return on; },
    get live() { return live; },
    toggle(want = !on) {
      if (want === on) return;
      on = want;
      root.hidden = !on;
      if (on) {
        if (!start()) {
          on = false;
          root.hidden = true;
        }
      } else {
        workshop.burn(null);
        live = null;
        run = null;
      }
      changed();
    },
    frame() {
      const s = workshop.stand;
      if (!on || !run) return;
      // umgebaut oder auseinandergezogen: Der Versuch gilt nicht mehr
      if (!s || design() !== tested) return hud.toggle(false);
      for (const cue of s.take()) hear(cue);
      const now = s.done ? run.end + 1 : s.time;
      const t = clockAt(run, now);
      clock.textContent = `T${t < 0 ? '−' : '+'}${Math.abs(t).toFixed(1)}`;
      const push = s.done ? 0 : pushAt(run, now);
      force.textContent = push.toFixed(1);
      force.toggleAttribute('data-low', push > 0.05 && push < 1 && !!blazeAt(run, now) && now - blazeAt(run, now)!.start > 0.4);
      while (told < entries.length && entries[told]!.at <= now) {
        const e = entries[told++]!;
        log.append(h('li', { 'data-bad': e.bad ? '' : undefined }, h('i', null, clockAt(run, e.at).toFixed(1)), e.text));
        log.scrollTop = log.scrollHeight;
      }
      const cause = run.bang?.fault.text ?? run.scorch?.text ?? run.dud?.text;
      if (!said && cause && now >= (run.bang || run.dud ? run.end : run.scorch!.at)) {
        said = true;
        note(cause);
      }
      const b = s.done ? null : blazeAt(run, now);
      live = b && { step: b.step, stage: b.stage };
      again.hidden = !s.done;
      close.textContent = s.done ? 'Close' : 'Stop';
      draw(now);
    }
  };
  return hud;
}
