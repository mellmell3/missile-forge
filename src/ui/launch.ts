/** Anzeige beim Raketenstart: Missionsuhr, Lageplan, Kurszeiger, Stufen, Durchsagen, Ergebnis */
import type { Launcher, LaunchReadout, StageLight } from '../game/launch.ts';
import type { MoonResult } from '../game/moonshot.ts';
import type { Touch } from '../core/landing.ts';
import { LOW_ORBIT, type End, type Orbit } from '../core/ascent.ts';
import { BESIDE } from '../core/crew.ts';
import { AREA, SPOT } from '../core/moon.ts';
import { miles } from './moon.ts';
import { partById } from '../core/parts.ts';
import type { Run } from '../core/cargo.ts';
import { BULLSEYE, IN_AREA, SERVICE, WORK, type Crew, type Launch, type Sat, type SpaceFirst } from '../core/satellites.ts';
import { nmi } from '../core/units.ts';
import { drawCoasts, drawLand } from '../world/land.ts';
import { h, icons, money } from './dom.ts';
import { carriedRow } from './honors.ts';

/** Überschrift nach einem verlorenen Flug */
const ENDS: Record<End, string> = { orbit: '', broke: 'Vehicle lost', crash: 'Crashed', reentry: 'Burned up', blast: 'Blew up', pad: 'Burned on the pad', dud: 'Nothing lit', snap: 'Came apart' };

/** erste Stufe zurück */
const BACK: Record<Touch, string> = { dot: 'First stage, right on the dot', pad: 'First stage, on the pad', rough: 'First stage, bent legs', beside: 'First stage, beside the pad', tipped: 'First stage tipped over', hard: 'First stage crashed', sea: 'First stage in the sea' };
/** Überschrift, wenn jemand an Bord war */
const crewed = ({ way, from, off }: Crew, top: number): string =>
  way === 'stranded' ? 'Stranded in orbit' : way === 'lost' ? 'Crew lost' : from === 'tower' ? 'Saved by the tower' : off !== null && off <= BESIDE ? 'Home, beside the ship' : from === 'orbit' ? 'Home from orbit' : top >= 100 ? 'Home from space' : 'Crew home';

export interface LaunchHud {
  root: HTMLElement;
  begin(name: string): void;
  frame(): void;
  call(text: string, big?: boolean): void;
  result(r: LaunchResult): void;
  clear(): void;
}
export interface LaunchResult {
  flown: Launch;
  orbit: Orbit;
  /** neuer Satellit im Dienst */
  sat: Sat | null;
  /** selbst gebaut: was davon funktioniert */
  run?: Run | null;
  /** Prämie für die geborgene erste Stufe */
  prize?: number;
  firsts: SpaceFirst[];
  science: number;
  orders: readonly { label: string; coins: number }[];
  /** Mondsonde: was sie gesendet hat */
  moon?: MoonResult;
  news: readonly HTMLElement[];
  /** Mission erfüllt: weiter zur nächsten */
  next?: { label: string; go: () => void } | null;
  again(): void;
  workshop(): void;
  central(): void;
  /** Filmkapsel wartet */
}
const [W, H] = [340, 170];
const comma = (n: number) => Math.round(n).toLocaleString('en-US');
/** kleine Höhen in Fuss, grosse in Seemeilen */
const tall = (m: number): string => (m < 18_000 ? `${comma(Math.round((m * 3.28084) / 100) * 100)} ft` : `${comma(nmi(m / 1000))} nmi`);
/** Seemeilen neben dem Ziel */
const aside = (m: number): string => (Math.abs(m) < 926 ? 'dead on' : `${comma(nmi(Math.abs(m) / 1000))} nmi ${m < 0 ? 'short' : 'long'}`);
const orbital = (m: number): string => (m === Infinity ? 'escape' : m < 0 ? '–' : tall(m));

export function createLaunchHud(launcher: Launcher, hooks: { quit(): void; photo(): void }): LaunchHud {
  const { readout: r } = launcher;
  const cloud = h('i.cloud');
  const clock = h('b.clock');
  const craft = h('strong');
  const log = h('ol.calls');
  const map = h('canvas.plot', { width: W * 2, height: H * 2, 'aria-label': 'Ground track' });
  const cells = Object.fromEntries((['height', 'speed', 'apo', 'peri'] as const).map((k) => [k, h('b')])) as Record<'height' | 'speed' | 'apo' | 'peri', HTMLElement>;
  const cell = (name: string | HTMLElement, b: HTMLElement) => h('div', null, typeof name === 'string' ? h('small', null, name) : name, b);
  const first = h('small', null, 'Apogee');
  const last = h('small', null, 'Perigee');
  const goalText = h('small.aimed');
  const numbers = h('div.numbers', null, cell('Altitude', cells.height), cell('Speed', cells.speed), cell(first, cells.apo), cell(last, cells.peri), goalText);

  // Kurszeiger: Bogen von senkrecht (oben) bis unter den Horizont (rechts)
  const dial = h('div.dial');
  const R = 92;
  const tick = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = deg % 30 ? 5 : 10;
    return `<path d="M${(c * R).toFixed(1)} ${(-s * R).toFixed(1)}L${(c * (R - long)).toFixed(1)} ${(-s * (R - long)).toFixed(1)}"/>`;
  };
  dial.innerHTML = `<svg viewBox="-14 -112 134 158" aria-hidden="true"><path class="arc" d="M0 ${-R}A${R} ${R} 0 0 1 ${(Math.cos(-0.44) * R).toFixed(1)} ${(-Math.sin(-0.44) * R).toFixed(1)}"/>`
    + `<g class="ticks">${Array.from({ length: 12 }, (_, i) => tick(90 - i * 10)).join('')}</g><path class="level" d="M0 0H${R - 14}"/>`
    + `<text x="0" y="-100">90</text><text x="${R + 13}" y="4">0</text><text x="${(R + 11) * 0.72}" y="${-(R + 7) * 0.72}">45</text>`
    + `<g class="path"><circle cx="${R - 16}" cy="0" r="4.5"/></g><g class="want"><path d="M${R + 2} 0l12 -7v14z"/><path class="line" d="M24 0H${R - 2}"/></g>`
    + `<g class="nose"><path d="M0 0H${R - 6}"/><path class="tip" d="M${R - 4} 0l-13 -5v10z"/></g><circle class="hub" r="5"/></svg>`;
  const part = (name: string) => dial.querySelector<SVGGElement>(`.${name}`)!;
  const needles = { path: part('path'), want: part('want'), nose: part('nose') };
  const error = h('span.error');
  const hold = (way: number, name: string, icon: HTMLElement) => {
    const b = h('button.lean', { type: 'button', 'aria-label': name, title: name }, icon);
    b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); launcher.lean(way); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => launcher.lean(0);
    return b;
  };
  const go = h('button.go', { type: 'button', onclick: () => launcher.act() });
  const autoButton = h('button.flip', { type: 'button', title: 'Autopilot (P)', onclick: () => launcher.toggleAuto() }, 'Autopilot');
  const cutButton = h('button.flip', { type: 'button', title: 'Engine on or off (X)', onclick: () => launcher.toggleEngine() }, 'Engine');
  const flight = h('section.flight', null, h('div.turns', null, hold(1, 'Nose up (A)', icons.left()), dial, hold(-1, 'Nose over (D)', icons.right()), error), numbers);
  const helm = h('section.helm', null, h('div.row', null, h('span.flips', null, autoButton, cutButton), go));

  const stack = h('ol.stack');
  const pace = h('b');
  const push = h('b');
  const throttle = h('span.bar', null, push);
  const speedUp = h('div.pace', null, h('button.step', { type: 'button', 'aria-label': 'Slower', title: 'Slower (,)', onclick: () => launcher.setPace(-1) }, icons.left()), h('span', null, h('small', null, 'Time'), pace),
    h('button.step', { type: 'button', 'aria-label': 'Faster', title: 'Faster (.)', onclick: () => launcher.setPace(1) }, icons.right()));
  const view = h('button.quiet', { type: 'button', title: 'Next camera (C)', onclick: () => launcher.nextView() }, icons.camera(), h('span'));
  const burnbox = h('section.burns', null, stack, h('div.throttle', null, h('small', null, 'Throttle'), throttle), h('div.lower', null, speedUp, view));

  const banner = h('p.banner', { 'aria-live': 'polite' });
  const quit = h('button.quiet.quit', { type: 'button', onclick: () => hooks.quit() });
  const photo = h('button.quiet.snapshot', { type: 'button', 'aria-label': 'Photo mode', title: 'Photo mode (F)', onclick: () => hooks.photo() }, icons.photo());
  const hint = h('p.keys', null, ...[['A D', 'nose'], ['W S', 'throttle'], ['Space', 'next step'], ['C', 'camera'], ['F', 'photo']].flatMap(([k, t]) => [h('kbd', null, k!), t!]));
  const sheet = h('div.sheet');
  const root = h('div.ascent', { hidden: true }, cloud, h('section.mission', null, h('div', null, clock, craft), log), h('section.chart', null, map, h('div.tools', null, photo, quit)), flight, helm, burnbox, hint, banner, sheet);

  // ───────────── Lageplan ─────────────
  const base = document.createElement('canvas');
  base.width = W * 2;
  base.height = H * 2;
  {
    const g = base.getContext('2d')!;
    g.fillStyle = '#0c1215';
    g.fillRect(0, 0, W * 2, H * 2);
    g.strokeStyle = 'rgb(214 226 232 / 0.09)';
    g.lineWidth = 1;
    for (let i = 1; i < 12; i++) g.strokeRect((i * W * 2) / 12, -2, 0, H * 2 + 4);
    for (let i = 1; i < 6; i++) g.strokeRect(-2, (i * H * 2) / 6, W * 2 + 4, 0);
    drawLand(g, W * 2, H * 2, '#273136', '#0c1215');
    g.strokeStyle = 'rgb(214 226 232 / 0.4)';
    g.lineWidth = 1.2;
    drawCoasts(g, W * 2, H * 2);
  }
  const line = (g: CanvasRenderingContext2D, points: readonly [number, number][]) => {
    g.beginPath();
    let last = NaN;
    for (const [lon, lat] of points) {
      const x = ((lon + 180) / 360) * W * 2;
      const y = ((90 - lat) / 180) * H * 2;
      if (Math.abs(x - last) < W) g.lineTo(x, y);
      else g.moveTo(x, y);
      last = x;
    }
    g.stroke();
  };
  const drawMap = () => {
    const g = map.getContext('2d')!;
    g.drawImage(base, 0, 0);
    g.lineJoin = 'round';
    g.setLineDash([5, 7]);
    g.lineWidth = 2.4;
    g.strokeStyle = r.falls ? '#d5a24a' : '#dfe8ec';
    line(g, r.ahead);
    g.setLineDash([]);
    g.lineWidth = 4;
    g.strokeStyle = '#dfe8ec';
    line(g, r.track);
    const mark = (p: readonly [number, number] | undefined, color: string, cross: boolean) => {
      if (!p) return;
      const [x, y] = [((p[0] + 180) / 360) * W * 2, ((90 - p[1]) / 180) * H * 2];
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      if (cross) { g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); } else g.arc(x, y, 8, 0, 7);
      g.stroke();
    };
    if (r.aim) {
      mark(r.aim, '#dfe8ec', false);
      const [x, y] = [((r.aim[0] + 180) / 360) * W * 2, ((90 - r.aim[1]) / 180) * H * 2];
      g.fillStyle = '#dfe8ec';
      g.beginPath();
      g.arc(x, y, 2.4, 0, 7);
      g.fill();
    }
    if (r.lands) mark(r.lands, '#d5a24a', true);
    else if (r.falls && r.ahead.length > 3) mark(r.ahead.at(-1), '#d5a24a', true);
    mark(r.track.at(-1), '#ffffff', false);
  };

  let lastMap = 0;
  let lines: { li: HTMLElement; until: number }[] = [];
  let bannerTimer = 0;
  let rows: { li: HTMLElement; main: HTMLElement; side: HTMLElement; time: HTMLElement }[] = [];
  const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  const stamp = (t: number) => {
    const s = Math.floor(Math.abs(t));
    return `T${t < 0 ? '−' : '+'}${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  /** Liste rechts: Stufen, später die Rettungsteile der Kapsel */
  const list = (stages: readonly StageLight[], numbered: boolean) => {
    rows = stages.map((s, i) => {
      const main = h('b');
      const side = h('b');
      const time = h('span.left');
      const li = h('li', null, numbered && h('i.number', null, String(i + 1)), h('strong', null, s.name), time, h('span.bar', null, main), h('span.bar.strap', { hidden: s.side === null && !(numbered && launcher.state()?.v.stages[i]?.sides) }, side));
      return { li, main, side, time };
    });
    const all = rows.map((x) => x.li);
    stack.replaceChildren(...(numbered ? all.reverse() : all));
    root.toggleAttribute('data-crew', !numbered);
  };
  const turn = (g: SVGGElement, angle: number) => g.setAttribute('transform', `rotate(${((-angle * 180) / Math.PI).toFixed(1)})`);

  const api: LaunchHud = {
    root,
    begin(name) {
      root.hidden = false;
      root.removeAttribute('data-moon');
      root.dataset.phase = 'pad';
      root.removeAttribute('data-down');
      sheet.className = 'sheet';
      sheet.replaceChildren();
      banner.className = 'banner';
      log.replaceChildren();
      lines = [];
      craft.textContent = name;
      hint.hidden = false;
      autoButton.hidden = !r.canAuto;
      goalText.textContent = r.goal.range ? `Goal ${r.area}, ${comma(nmi((r.goal.range * 6371)))} nmi out` : r.goal.far > 3e8 ? 'Goal the moon' : r.area ? `Goal ${comma(nmi(r.goal.low / 1000))} nmi, ship in the ${r.area}` : `Goal ${comma(nmi(r.goal.low / 1000))} × ${comma(nmi(r.goal.far / 1000))} nmi`;
      first.textContent = 'Apogee';
      last.textContent = r.goal.range ? 'Lands' : 'Perigee';
      list(r.stages, true);
      lastMap = 0;
    },
    frame() {
      const now = performance.now();
      root.dataset.phase = r.phase;
      root.toggleAttribute('data-down', r.phase === 'splash' || (r.phase === 'over' && r.miss !== null));
      const { crew } = r;
      if (crew && !root.hasAttribute('data-crew')) {
        list(crew.rows, false);
        first.textContent = 'Load';
        last.textContent = 'Off the ship';
        goalText.textContent = `Ship in the ${r.area}`;
      }
      cloud.style.opacity = r.cloud.toFixed(3);
      set(clock, stamp(r.t));
      set(cells.height, tall(r.height));
      set(cells.speed, `${comma(Math.round((r.speed * 3.28084) / 10) * 10)} ft/s`);
      set(cells.apo, crew ? `${crew.g.toFixed(1)} g` : orbital(r.apo));
      if (crew) set(cells.peri, crew.off === null ? '–' : aside(crew.off));
      else if (r.goal.range) set(cells.peri, r.height < 2000 && r.phase !== 'splash' ? '–' : r.miss === null ? 'orbit' : aside(r.miss));
      else set(cells.peri, orbital(r.peri));
      cells.apo.toggleAttribute('data-on', !crew && !r.goal.range && r.apo >= r.goal.far * 0.95);
      cells.peri.toggleAttribute('data-on', crew ? crew.off !== null && Math.abs(crew.off) <= BESIDE * 1000 : r.goal.range ? r.miss !== null && Math.abs(r.miss) <= IN_AREA * 1000 : r.peri >= 140_000);
      turn(needles.nose, r.pitch);
      turn(needles.want, r.want);
      turn(needles.path, r.path);
      const off = Math.round(((r.want - r.pitch) * 180) / Math.PI);
      const steering = r.phase === 'climb' && r.burning && !r.auto;
      set(error, steering ? (Math.abs(off) < 3 ? 'on course' : off < 0 ? `${-off}° nose over` : `${off}° nose up`) : r.auto && r.phase === 'climb' ? 'autopilot' : '');
      error.toggleAttribute('data-off', steering && Math.abs(off) >= 6);
      const { next } = r;
      go.disabled = !next;
      set(go, next?.label ?? (r.phase === 'fall' ? (r.burning ? 'Retros firing' : 'Coming home') : r.phase !== 'climb' ? '–' : r.height < 2 ? 'Held down' : 'Climbing'));
      go.toggleAttribute('data-hot', !!next?.hot);
      autoButton.setAttribute('aria-pressed', String(r.auto));
      cutButton.setAttribute('aria-pressed', String(r.burning));
      set(pace, r.pace === 'auto' ? `auto ${r.rate}×` : `${r.rate}×`);
      set(view.querySelector('span:last-child')!, r.view);
      push.style.width = `${r.throttle * 100}%`;
      (crew?.rows ?? r.stages).forEach((s, i) => {
        const row = rows[i];
        if (!row) return;
        row.li.dataset.state = s.state;
        row.main.style.width = `${s.left * 100}%`;
        row.side.style.width = `${(s.side ?? 0) * 100}%`;
        set(row.time, s.note ?? (s.state === 'gone' ? 'dropped' : `${Math.ceil(s.seconds)} s`));
      });
      set(quit, r.phase === 'pad' || r.phase === 'count' ? 'Scrub' : r.phase === 'freed' || r.phase === 'splash' ? 'Done' : r.phase === 'fall' && r.falls ? 'Skip' : 'End flight');
      hint.hidden = r.t > 14 || r.phase === 'over';
      if (now - lastMap > 400) {
        lastMap = now;
        drawMap();
      }
      lines = lines.filter((l) => {
        if (now < l.until) return true;
        l.li.remove();
        return false;
      });
    },
    call(text, big = false) {
      const li = h('li', null, h('span', null, stamp(r.t)), text);
      log.append(li);
      lines.push({ li, until: performance.now() + 60_000 });
      while (lines.length > 4) lines.shift()!.li.remove();
      if (!big) return;
      banner.textContent = text;
      banner.className = 'banner';
      void banner.offsetWidth;
      banner.className = 'banner on';
      clearTimeout(bannerTimer);
      bannerTimer = window.setTimeout(() => (banner.className = 'banner'), 2600);
    },
    result({ prize, flown, orbit, sat, run, firsts, science, orders, news, moon, next, again, workshop, central }) {
      root.hidden = false;
      root.toggleAttribute('data-moon', !!moon);
      const name = sat?.name ?? (flown.id ? partById(flown.id)!.name : 'Nothing');
      const row = (a: string, b: string) => h('li', null, h('span', null, a), h('b', null, b));
      banner.className = 'banner';
      const { miss } = flown;
      const { crew } = flown;
      const title = crew ? crewed(crew, flown.top) : moon ? (moon.miss <= SPOT ? 'On the marked spot' : moon.miss <= AREA ? 'On the moon, in the area' : 'On the moon') : flown.id === 'moon-1' && !flown.end ? (orbit.apo > r.goal.far ? 'Flew past the moon' : 'Short of the moon') : miss !== null ? (miss <= BULLSEYE ? 'Dead center' : miss <= IN_AREA ? 'Splashdown in the area' : 'Splashdown, wide of the area') : run?.why ? 'In orbit, but silent' : sat ? `${name} in orbit` : flown.end ? ENDS[flown.end] : flown.orbit ? `${name} in orbit` : !flown.id && orbit.peri >= LOW_ORBIT ? 'In orbit with nothing aboard' : flown.top >= 100 ? 'Reached space, no orbit' : 'Fell short';
      sheet.className = 'sheet on card';
      sheet.replaceChildren(
        h('h2', null, title),
        ...(crew?.why || flown.why ? [h('p.why', null, (crew?.why ?? flown.why)!)] : []),
        ...(moon?.photos.length ? [h('div.contacts', null, ...moon.photos.map((p) => p.sheet))] : []),
        h('ul', null,
          moon && row('Pictures received', comma(moon.frames)),
          moon && row('Last one from', miles(moon.last)),
          moon && row('Off target', miles(moon.miss)),
          miss !== null && row('From the center', `${nmi(miss)} nmi`),
          sat ? row('Orbit', `${nmi(orbit.peri / 1000)} × ${nmi(orbit.apo / 1000)} nmi`) : !moon && row('Highest point', tall(flown.top * 1000)),
          crew && crew.off !== null && row('Off the ship', `${nmi(crew.off)} nmi`),
          sat && row('In service', `${sat.left} watch${sat.left > 1 ? 'es' : ''}${flown.orbit === 'off' ? ', off target' : ''}`),
          sat && sat.id !== 'sat-1' && sat.id !== 'sat-8' && row('CIC', SERVICE[sat.id].does),
          ...(sat?.does ?? []).map((x) => row(WORK[x]![0]!.toUpperCase() + WORK[x]!.slice(1), SERVICE[x]!.does)),
          ...(run?.why ? [] : run?.idle ?? []).map((x) => row(x.name, x.why)),
          sat?.naps && row('Night side', 'dark, works every other watch'),
          sat?.film && row('Film capsule', 'after your next watch'),
          flown.back && row(BACK[flown.back], prize ? `+${money(prize)}` : '–'),
          flown.g > 0 && row('Peak load', `${flown.g.toFixed(1)} g`),
          ...orders.map((o) => carriedRow(o.label, `+${money(o.coins)}`)),
          ...firsts.map((f) => h('li.first', null, h('span', null, f.name), h('b', null, `+${f.science}`, icons.flask())))),
        h('p.sum', null, h('span.gain', { title: 'Research points' }, `+${science}`, icons.flask())),
        ...news,
        h('div.row', null, h('button.quiet', { type: 'button', onclick: workshop }, 'Workshop'), h('button.go', { type: 'button', 'data-primary': '', onclick: next ? next.go : sat ? central : again }, next ? next.label : sat ? 'To the CIC' : 'Fly again')));
    },
    clear() {
      root.hidden = true;
      sheet.className = 'sheet';
      sheet.replaceChildren();
      clearTimeout(bannerTimer);
    }
  };
  return api;
}
export type { LaunchReadout };
