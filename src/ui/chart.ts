/** Seekarte: Papierkarte des Atlantiks mit den fünf Seegebieten. Gebiet anklicken, Ziel anklicken, schon steht es in der Werkstatt. */
import { ARMOR } from '../core/damage.ts';
import { lootOf } from '../core/parts.ts';
import { flagOpen, flagship, REGIONS, regionOf, type Region, type RegionId } from '../core/regions.ts';
import { PATROL, patrolOpen } from '../core/patrol.ts';
import { aimOf, isUnlocked, type Save } from '../core/save.ts';
import { shipById, SHIPS, type ShipDef, type TargetId } from '../core/ships.ts';
import { drawCoasts, drawLand } from '../world/land.ts';
import { h, icons, money } from './dom.ts';
import './chart.css';

export interface Chart { root: HTMLElement; readonly open: boolean; show(region?: RegionId): void; hide(): void; key(code: string): boolean; resize(): void }
interface Hooks {
  save: Save;
  picture(id: TargetId): { src: string } | null;
  /** dieses Ziel nehmen */
  take(ship: ShipDef): void;
  /** Endlosfahrt beginnen */
  patrol(): void;
  closed(): void;
  heard(kind: 'click' | 'type'): void;
}

const [NORTH, SOUTH, MID] = [83, -15, -26];
/** Grad Länge sind auf der Karte schmaler als Grad Breite */
const LEAN = 0.86;
const INK = '#2c3032';

/** Papier, Küsten, Gitter, Lotungen, Kompassrose; to = Ort auf der Karte in Bildpunkten */
function draw(canvas: HTMLCanvasElement, w: number, h_: number): (lon: number, lat: number) => [number, number] {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h_ * dpr);
  const py = h_ / (NORTH - SOUTH);
  const px = py * LEAN;
  const west = MID - w / px / 2;
  const to = (lon: number, lat: number): [number, number] => [(lon - west) * px, (NORTH - lat) * py];
  const g = canvas.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#d9d8c8';
  g.fillRect(0, 0, w, h_);
  const world = (paint: () => void): void => {
    g.save();
    g.translate(...to(-180, 90));
    paint();
    g.restore();
  };
  g.lineJoin = 'round';
  // Flachwasser: Tiefenlinien um jede Küste, von aussen nach innen
  for (const [wide, tone] of [[34, '#cdd3c9'], [18, '#bfcbc6']] as const) world(() => {
    g.strokeStyle = tone;
    g.lineWidth = wide;
    drawCoasts(g, 360 * px, 180 * py);
  });
  world(() => drawLand(g, 360 * px, 180 * py, '#cdbf98', '#bfcbc6'));
  world(() => {
    g.strokeStyle = INK;
    g.lineWidth = 1.3;
    drawCoasts(g, 360 * px, 180 * py);
  });
  // wo Wasser ist, stehen Tiefen
  const mask = document.createElement('canvas');
  [mask.width, mask.height] = [Math.ceil(w / 4), Math.ceil(h_ / 4)];
  const m = mask.getContext('2d', { willReadFrequently: true })!;
  m.scale(0.25, 0.25);
  m.translate(...to(-180, 90));
  drawLand(m, 360 * px, 180 * py, '#f00', '#000');
  m.strokeStyle = '#f00';
  m.lineWidth = 26;
  drawCoasts(m, 360 * px, 180 * py);
  const dry = m.getImageData(0, 0, mask.width, mask.height).data;
  const isDry = (x: number, y: number): boolean => dry[(Math.min(mask.height - 1, y >> 2) * mask.width + Math.min(mask.width - 1, x >> 2)) * 4]! > 90;
  // Gitter alle 20 Grad
  g.strokeStyle = 'rgb(44 48 50 / 0.26)';
  g.lineWidth = 0.8;
  g.fillStyle = 'rgb(44 48 50 / 0.72)';
  g.font = '700 11px "Courier New", monospace';
  for (let lon = -160; lon <= 120; lon += 20) {
    const [x] = to(lon, 0);
    if (x < 30 || x > w - 30) continue;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h_); g.stroke();
    g.fillText(`${Math.abs(lon)}°${lon < 0 ? 'W' : lon > 0 ? 'E' : ''}`, x + 4, h_ - 19);
  }
  for (let lat = 0; lat <= 80; lat += 20) {
    const [, y] = to(0, lat);
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    g.fillText(`${lat}°${lat ? 'N' : ''}`, 19, y - 4);
  }
  g.fillStyle = 'rgb(44 48 50 / 0.4)';
  g.font = 'italic 400 10.5px "Courier New", monospace';
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 40; y < h_ - 40; y += 31) for (let x = 40; x < w - 40; x += 46) {
    const [a, b] = [x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 20];
    const deep = String(Math.round(420 + rnd() * 2600));
    if (!isDry(a, b) && !isDry(a + 22, b)) g.fillText(deep, a, b);
  }
  // Kompassrose
  const [cx, cy] = to(19, 17);
  g.strokeStyle = 'rgb(44 48 50 / 0.62)';
  g.lineWidth = 1;
  for (const r of [52, 47]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = i % 6 ? 49 : 44;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52); g.stroke();
  }
  g.fillStyle = INK;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const [r, s] = [i % 2 ? 22 : 40, 0.36];
    const tip = [cx + Math.sin(a) * r, cy - Math.cos(a) * r] as const;
    const base = (d: number) => [cx + Math.sin(a + d) * 9, cy - Math.cos(a + d) * 9] as const;
    g.beginPath(); g.moveTo(...tip); g.lineTo(...base(s)); g.lineTo(cx, cy); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(...tip); g.lineTo(...base(-s)); g.lineTo(cx, cy); g.closePath(); g.stroke();
  }
  g.font = '700 13px "Courier New", monospace';
  g.textAlign = 'center';
  g.fillText('N', cx, cy - 57);
  g.textAlign = 'left';
  // Rahmen mit Gradteilung
  g.strokeStyle = INK;
  g.lineWidth = 1.4;
  g.strokeRect(6, 6, w - 12, h_ - 12);
  g.strokeRect(13, 13, w - 26, h_ - 26);
  g.lineWidth = 5;
  g.setLineDash([px * 5, px * 5]);
  g.beginPath(); g.moveTo(13, 9.5); g.lineTo(w - 13, 9.5); g.moveTo(13, h_ - 9.5); g.lineTo(w - 13, h_ - 9.5); g.stroke();
  g.setLineDash([py * 5, py * 5]);
  g.beginPath(); g.moveTo(9.5, 13); g.lineTo(9.5, h_ - 13); g.moveTo(w - 9.5, 13); g.lineTo(w - 9.5, h_ - 13); g.stroke();
  g.setLineDash([]);
  // Knicke vom Falten
  for (const at of [1 / 3, 2 / 3]) {
    const fold = g.createLinearGradient(w * at - 9, 0, w * at + 9, 0);
    fold.addColorStop(0, 'rgb(40 36 22 / 0)'); fold.addColorStop(0.48, 'rgb(40 36 22 / 0.13)'); fold.addColorStop(0.52, 'rgb(255 252 235 / 0.28)'); fold.addColorStop(1, 'rgb(255 252 235 / 0)');
    g.fillStyle = fold;
    g.fillRect(w * at - 9, 0, 18, h_);
  }
  const edge = g.createRadialGradient(w / 2, h_ / 2, h_ * 0.45, w / 2, h_ / 2, w * 0.72);
  edge.addColorStop(0, 'rgb(60 48 20 / 0)'); edge.addColorStop(1, 'rgb(60 48 20 / 0.2)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h_);
  return to;
}

export function createChart(hooks: Hooks): Chart {
  const { save } = hooks;
  let shown = false;
  let page: RegionId = 'home';
  let size = '';
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const pins = h('div.pins');
  const track = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const sea = h('div.sea', null, canvas, h('p.cartouche', null, h('b', null, 'Atlantic Ocean'), 'Operating areas', h('small', null, 'Soundings in fathoms')), track, pins);
  const card = h('article.area', { 'aria-live': 'polite' });
  const back = h('button.round', { type: 'button', 'aria-label': 'Back', onclick: () => chart.hide() }, icons.left());
  const root = h('section.seachart', { hidden: true, 'aria-label': 'Sea chart' }, h('header.top', null, back, h('h1', null, 'Sea chart')), sea, card);
  let to: (lon: number, lat: number) => [number, number] = () => [0, 0];

  const pick = (id: RegionId) => {
    page = id;
    hooks.heard('click');
    drawPins();
    drawCard();
  };
  const reached = (r: Region): boolean => r.targets.some((t) => isUnlocked(save, t));
  const drawPins = () => {
    const goal = regionOf(aimOf(save)).id;
    pins.replaceChildren(...REGIONS.map((r, i) => {
      const [x, y] = to(...r.at);
      const beaten = !!save.flags[r.id];
      return h('button.pin', { type: 'button', style: `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`, 'aria-pressed': String(r.id === page), 'data-dark': !reached(r), 'data-done': beaten, onclick: () => pick(r.id) },
        h('i', null, String(i + 1)), h('b', null, r.name), h('small', { 'data-flag': flagOpen(r.id, save.sunk) }, flagOpen(r.id, save.sunk) ? r.boss.name : `${r.targets.filter((t) => save.sunk[t]).length} of ${r.targets.length}`),
        r.id === goal && h('em', null, 'Target'));
    }));
    // Kurs mit Bleistift: von zu Hause bis ins gewählte Gebiet
    const [[x0, y0], [x1, y1]] = [to(...REGIONS[0]!.at), to(...REGIONS.find((r) => r.id === page)!.at)];
    track.innerHTML = page === 'home' ? '' : `<path d="M${x0} ${y0}Q${(x0 + x1) / 2 + (y1 - y0) * 0.14} ${(y0 + y1) / 2 - (x1 - x0) * 0.14} ${x1} ${y1}"/>`;
  };
  const row = (ship: ShipDef): HTMLElement => {
    const flag = !!ship.flag;
    const open = ship.flag ? flagOpen(ship.flag, save.sunk) : isUnlocked(save, ship.id);
    const n = (ship.flag ? save.flags[ship.flag] : save.sunk[ship.id]) ?? 0;
    const now = aimOf(save);
    const at = SHIPS.findIndex((s) => s.id === ship.id);
    const src = hooks.picture(ship.id)?.src;
    return h('button.foe-row', { type: 'button', disabled: !open, 'data-flag': flag, 'data-now': now.id === ship.id && now.flag === ship.flag, onclick: () => { hooks.take(ship); } },
      src ? h('img', { src, alt: '', draggable: 'false' }) : h('span'),
      h('strong', null, ship.name, flag ? h('em', null, 'Flagship') : ARMOR[ship.id] ? h('em', null, 'Armored') : null),
      h('small', null, !open ? (flag ? 'Sink every ship here first' : `First: ${ship.opens ? shipById(ship.opens).name : SHIPS[at - 1]!.name}`) : n ? `${ship.opens ? 'Destroyed' : 'Sunk'} ${n}×` : ship.opens ? 'Still standing' : 'Not sunk yet'),
      open && h('span.pay', null, money(ship.reward)),
      ship.flag && h('small.loot', null, icons.anchor(), `${n ? 'Captured' : 'Carries'}: ${lootOf(ship.flag).name}`));
  };
  const drawCard = () => {
    const r = REGIONS.find((x) => x.id === page)!;
    card.replaceChildren(
      h('header', null, h('small', null, `Area ${REGIONS.indexOf(r) + 1}`), h('h2', null, r.name), h('p', null, r.note)),
      h('div.foes', null, ...r.targets.map((t) => row(shipById(t))), row(flagship(r.id))),
      h('button.endless', { type: 'button', disabled: !patrolOpen(save.sunk), onclick: () => hooks.patrol() }, h('strong', null, 'Endless patrol'),
        h('small', null, patrolOpen(save.sunk) ? `Ship after ship, until the ${PATROL.missiles} missiles are gone. Each ship sunk brings some back.` : 'First: sink three kinds of ships'), save.patrol ? h('em', null, `Best ${save.patrol}`) : null));
  };
  const fit = () => {
    const { clientWidth: w, clientHeight: tall } = sea;
    if (!w || size === `${w} ${tall}`) return;
    size = `${w} ${tall}`;
    to = draw(canvas, w, tall);
    track.setAttribute('viewBox', `0 0 ${w} ${tall}`);
    drawPins();
  };

  const chart: Chart = {
    root,
    get open() { return shown; },
    show(region) {
      shown = true;
      root.hidden = false;
      page = region ?? regionOf(aimOf(save)).id;
      fit();
      drawPins();
      drawCard();
      hooks.heard('click');
    },
    hide() {
      if (!shown) return;
      shown = false;
      root.hidden = true;
      hooks.closed();
    },
    key(code) {
      if (code === 'Escape' || code === 'KeyN') return chart.hide(), true;
      const at = REGIONS.findIndex((r) => r.id === page);
      const next = code === 'ArrowRight' ? at + 1 : code === 'ArrowLeft' ? at - 1 : /^Digit[1-5]$/.test(code) ? +code.slice(5) - 1 : -1;
      if (!REGIONS[next]) return code.startsWith('Arrow');
      pick(REGIONS[next].id);
      return true;
    },
    resize() { if (shown) fit(); }
  };
  return chart;
}
