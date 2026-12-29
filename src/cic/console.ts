/** Waffenpult: beleuchtete Tasten, Lampen und Anzeigen auf einer Stahlplatte. Jede Taste ist ein Feld, das man anklicken kann. */
import { COAST_RELOAD, DIVE, PADS, RISE, stockFor, SUB_STOCK, TURNAROUND, type PadId } from '../core/pads.ts';
import { away, domain, holdFire, hitChance, holdShore, inAir, lureFor, padOpen, padStep, padStock, padView, padWait, STEP_NAMES, type Mode, type Profile, RELOAD, SAM_RELOAD, seeing, type Watch } from '../core/watch.ts';
import type { Stats } from '../core/parts.ts';
import { letter, num, range, yards } from '../core/units.ts';
import { LABEL } from './glass.ts';
import { Sheet } from './papers.ts';

export type Switch = 'manual' | 'auto' | 'salvo' | 'fire' | 'strike' | 'chaff' | 'radar' | 'profile' | 'shore' | PadId;
interface Zone { id: Switch; x: number; y: number; w: number; h: number }
export interface Battery { mode: Mode; salvo: number; /** Salve gegen Flugzeuge */ pair: number; profile: Profile; reach: number; stats: Stats; chosen: number | null }

const W = 1536;
const H = 992;
const ZONES: readonly Zone[] = [
  { id: 'manual', x: 58, y: 560, w: 184, h: 130 }, { id: 'auto', x: 261, y: 560, w: 184, h: 130 }, { id: 'salvo', x: 464, y: 560, w: 184, h: 130 }, { id: 'profile', x: 667, y: 560, w: 184, h: 130 },
  { id: 'chaff', x: 58, y: 770, w: 184, h: 130 }, { id: 'strike', x: 261, y: 770, w: 184, h: 130 }, { id: 'shore', x: 464, y: 770, w: 184, h: 130 }, { id: 'radar', x: 667, y: 770, w: 184, h: 130 },
  ...PADS.map((id, i): Zone => ({ id, x: 950 + i * 134, y: 382, w: 128, h: 76 })),
  { id: 'fire', x: 960, y: 560, w: 510, h: 340 }
];

export class Firing {
  readonly sheet = new Sheet(W, H);
  private state = '';
  private plate: HTMLCanvasElement | null = null;

  /** Grundplatte einmal malen: Lack, Rahmen, Gravuren */
  private base(): HTMLCanvasElement {
    if (this.plate) return this.plate;
    const s = new Sheet(W, H);
    const { c } = s;
    c.fillStyle = '#4a5351';
    c.fillRect(0, 0, W, H);
    let seed = 5;
    for (let i = 0; i < 26000; i++) {
      seed = (seed * 16807) % 2147483647;
      c.fillStyle = seed % 2 ? 'rgb(255 255 255 / 0.025)' : 'rgb(0 0 0 / 0.045)';
      c.fillRect(seed % W, (seed >> 11) % H, 2, 2);
    }
    const box = (x: number, y: number, w: number, h: number, name: string) => {
      c.strokeStyle = 'rgb(214 222 214 / 0.55)';
      c.lineWidth = 3;
      c.strokeRect(x, y, w, h);
      c.font = `400 34px ${LABEL}`;
      const tw = c.measureText(name).width;
      c.fillStyle = '#4a5351';
      c.fillRect(x + 24, y - 8, tw + 20, 16);
      c.fillStyle = 'rgb(222 230 222 / 0.9)';
      c.textBaseline = 'middle';
      c.fillText(name, x + 34, y + 1);
    };
    box(36, 44, 838, 190, 'MISSILE BATTERY');
    box(36, 284, 838, 190, 'TARGET');
    box(36, 520, 838, 200, 'GUIDANCE');
    box(36, 742, 838, 190, 'DEFENSE AND SUPPORT');
    box(930, 44, 570, 272, 'RANGE');
    box(930, 356, 570, 118, 'LAUNCH FROM');
    box(930, 520, 570, 412, 'LAUNCH');
    this.plate = s.canvas;
    return s.canvas;
  }
  private button(z: Zone, title: string, sub: string, lit: 'off' | 'on' | 'ready' | 'red', dead = false): void {
    const { c } = this.sheet;
    c.fillStyle = 'rgb(12 15 15)';
    c.fillRect(z.x - 6, z.y - 6, z.w + 12, z.h + 12);
    const g = c.createLinearGradient(0, z.y, 0, z.y + z.h);
    const [top, low] = lit === 'on' ? ['#f0d694', '#c99a45'] : lit === 'ready' ? ['#b8d8c2', '#6fa083'] : lit === 'red' ? ['#f08a6a', '#b03822'] : ['#5b6361', '#3f4745'];
    g.addColorStop(0, top!);
    g.addColorStop(1, low!);
    c.fillStyle = g;
    c.globalAlpha = dead ? 0.55 : 1;
    c.fillRect(z.x, z.y, z.w, z.h);
    c.fillStyle = 'rgb(255 255 255 / 0.16)';
    c.fillRect(z.x, z.y, z.w, 6);
    c.fillStyle = 'rgb(0 0 0 / 0.25)';
    c.fillRect(z.x, z.y + z.h - 7, z.w, 7);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = lit === 'off' ? 'rgb(222 230 222 / 0.85)' : '#16110a';
    // lange Namen etwas kleiner, damit sie auf die Taste passen
    const fit = (t: string, size: number) => {
      c.font = `400 ${size}px ${LABEL}`;
      const wide = c.measureText(t).width;
      if (wide > z.w - 18) c.font = `400 ${Math.floor((size * (z.w - 18)) / wide)}px ${LABEL}`;
    };
    const flat = z.h < 100;
    fit(title, z.id === 'fire' ? 104 : flat ? 38 : 50);
    c.fillText(title, z.x + z.w / 2, z.y + z.h / 2 - (sub ? (z.id === 'fire' ? 30 : flat ? 12 : 16) : 0) + 4);
    if (sub) {
      fit(sub, z.id === 'fire' ? 48 : flat ? 26 : 32);
      c.fillText(sub, z.x + z.w / 2, z.y + z.h / 2 + (z.id === 'fire' ? 56 : flat ? 21 : 32));
    }
    c.textAlign = 'left';
    c.globalAlpha = 1;
  }
  draw(w: Watch | null, b: Battery): void {
    const c = w && b.chosen !== null ? w.contacts.find((e) => e.id === b.chosen && !e.fate) : undefined;
    // Startort der eigenen Rakete: Von dort zählt die Entfernung
    const sea = !c || domain(c) === 'sea';
    const pad: PadId = w && sea ? w.pad : 'ship';
    const view = w && sea ? padView(w, b.reach) : { at: { x: 0, z: 0 }, reach: b.reach };
    const far = c?.mark ? Math.hypot(c.mark.x - view.at.x, c.mark.z - view.at.z) : null;
    // gegen Flugzeuge: andere Rakete, anderes Magazin, immer selbstlenkend
    const air = !!c && inAir(c);
    // unter Wasser: Raketentorpedo auf den gemeldeten Ort
    const deep = !!c && domain(c) === 'deep';
    const reach = air ? w!.sam.reach : deep ? w!.fish.reach : view.reach;
    const salvo = air ? b.pair : deep || pad === 'hangar' || pad === 'sub' ? 1 : b.salvo;
    const auto = air || deep || b.mode === 'auto';
    const lure = w ? lureFor(w) : 'chaff';
    const hold = w && c ? holdFire(w, c, air || deep ? reach : b.reach, b.mode, salvo) : 'No target';
    const shore = w && c ? holdShore(w, c) : 'No target';
    const step = w ? padStep(w, c) : 'fire';
    const wait = w ? padWait(w, pad) : 0;
    const boat = w && pad === 'sub' ? w.boat : null;
    const state = [pad, w?.hangar.left, w?.coast.left, w?.boat.left, w?.boat.state, w?.hangar.jet?.state, step, Math.ceil(wait * 4), deep, w?.torps, lure, w && w.noise > w.time, deep && c.mark && Math.floor(w!.time - c.mark.at), b.profile, w?.shore?.left, shore, air, w?.sams, w?.missiles, w?.chaff, w?.strikes, w && Math.ceil(w.reload * 4), w?.radiating, w && seeing(w), b.mode, salvo, Math.round(reach), c?.id, c?.tag, far && Math.round(far / 40), hold, w?.helo.state, w && w.cloud > w.time].join('|');
    if (state === this.state) return;
    this.state = state;
    const { c: x } = this.sheet;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(this.base(), 0, 0);
    // eine Lampe je Rakete
    const total = deep ? (w!.duty.torps ? w!.duty.torps + w!.gear.rounds / 2 : 0) : (air ? w!.duty.sams : w?.duty.missiles) ? (air ? w!.duty.sams! : w!.duty.missiles) + w!.gear.rounds : 0;
    const left = (deep ? w!.torps : air ? w!.sams : w && padStock(w)) ?? 0;
    for (let i = 0; i < Math.min(16, pad === 'ship' ? total : Math.max(left, pad === 'sub' ? SUB_STOCK : stockFor(w!.duty.missiles) + (pad === 'coast' ? w!.gear.shore : 0))); i++) {
      const [px, py] = [96 + i * 50, 132];
      const on = i < left;
      const g = x.createRadialGradient(px, py - 4, 2, px, py, 20);
      for (const [at, color] of on ? [[0, '#fff3cf'], [0.5, '#e4b659'], [1, '#6f4c14']] as const : [[0, '#5a5f5a'], [1, '#22282a']] as const) g.addColorStop(at, color);
      x.fillStyle = '#121616';
      x.beginPath();
      x.arc(px, py, 22, 0, 7);
      x.fill();
      x.fillStyle = g;
      x.beginPath();
      x.arc(px, py, 17, 0, 7);
      x.fill();
    }
    const text = (t: string, px: number, py: number, size: number, color = 'rgb(222 230 222 / 0.92)') => {
      x.font = `400 ${size}px ${LABEL}`;
      x.textBaseline = 'middle';
      x.fillStyle = color;
      x.fillText(t, px, py);
    };
    text(air ? `${left} INTERCEPTORS` : deep ? `${left} TORPEDOES` : pad === 'hangar' ? `${left} JET${left === 1 ? '' : 'S'}` : `${left} LEFT`, 72, 196, 38);
    const up = pad === 'hangar' ? w!.hangar.jet : null;
    const ready = !!w && wait <= 0 && left > 0 && !up && !boat?.jam;
    const idle = { ship: 'LAUNCHER READY', hangar: 'JET READY', coast: 'BATTERY READY', sub: boat?.state === 'up' ? 'BOAT IS UP' : 'BOAT SUBMERGED' } satisfies Record<PadId, string>;
    const busy = boat?.jam ? 'DOES NOT FIT' : boat?.state === 'rising' ? 'SURFACING' : boat?.state === 'diving' ? 'DIVING' : 'RELOADING';
    const span = air ? SAM_RELOAD : { ship: RELOAD, hangar: TURNAROUND, coast: COAST_RELOAD, sub: boat?.state === 'rising' ? RISE : DIVE }[pad];
    text(up ? (up.state === 'out' ? 'JET ON ITS WAY' : up.state === 'ready' ? 'JET ON STATION' : 'JET COMING HOME') : !w || !left ? 'EMPTY' : ready ? idle[pad] : busy, air || deep ? 340 : 300, 196, 38, ready || up?.state === 'ready' ? '#a9dcbb' : '#e4b659');
    if (w && !ready && !up && left && !boat?.jam) {
      x.fillStyle = '#1b2020';
      x.fillRect(560, 184, 280, 24);
      x.fillStyle = '#e4b659';
      x.fillRect(560, 184, 280 * (1 - Math.min(1, wait / span)), 24);
    }
    // Ziel
    if (c) {
      text(`${c.tag === 'unknown' ? (air ? 'BOGEY' : deep ? 'SIERRA' : 'SKUNK') : c.tag.toUpperCase()} ${letter(c.id)}`, 72, 350, 72, c.tag === 'hostile' ? '#f08a6a' : 'rgb(238 240 226)');
      text(far === null ? (deep ? 'BEARING ONLY' : 'NO RADAR TRACK') : `${range(far)} YD`, 72, 425, 44);
      if (deep) text(c.mark ? `POSITION ${Math.floor(w!.time - c.mark.at)} S OLD` : 'NEEDS A POSITION', 430, 425, 44);
      else text(`HIT CHANCE ${Math.round(hitChance(air ? w!.sam.stats : b.stats, c.ship, w!.gear.aim, c.emits === 'none') * 100)}%`, 430, 425, 44);
    } else text('NO TARGET', 72, 380, 72, 'rgb(222 230 222 / 0.45)');
    // Entfernung als Bandanzeige
    const top = Math.max(reach * 1.25, 4200);
    const at = (m: number) => 980 + (m / top) * 470;
    x.fillStyle = '#171c1c';
    x.fillRect(960, 80, 510, 218);
    x.fillStyle = 'rgb(111 160 131 / 0.38)';
    x.fillRect(980, 142, Math.max(0, Math.min(1462, at(reach)) - 980), 92);
    x.strokeStyle = 'rgb(222 230 222 / 0.75)';
    x.lineWidth = 3;
    for (let yd = 0; yd <= yards(top); yd += 500) {
      const px = at(yd / 1.09361);
      x.beginPath();
      x.moveTo(px, 142);
      x.lineTo(px, yd % 1000 ? 162 : 178);
      x.stroke();
      if (yd % 1000 === 0) text(String(yd / 1000), px - 7, 116, 32);
    }
    if (far !== null) {
      const px = Math.min(1450, at(far));
      x.fillStyle = far <= reach ? '#f3e0ae' : '#f08a6a';
      x.beginPath();
      x.moveTo(px, 176);
      x.lineTo(px + 16, 242);
      x.lineTo(px - 16, 242);
      x.fill();
    }
    text(pad === 'hangar' && reach ? 'JET CARRIES IT THERE' : `MAX ${range(reach)} YD`, 980, 268, 40, '#a9dcbb');
    text('X1000 YD', 1330, 268, 32, 'rgb(222 230 222 / 0.6)');
    const z = (id: Switch) => ZONES.find((e) => e.id === id)!;
    this.button(z('manual'), 'FLY IT IN', air || deep ? 'SHIPS ONLY' : 'BY HAND', auto ? 'off' : 'on', air || deep);
    this.button(z('auto'), air ? 'INTERCEPT' : deep ? 'TORPEDO' : 'BEAM RIDER', deep ? 'BY ROCKET' : 'AUTOMATIC', auto ? 'on' : 'off');
    this.button(z('salvo'), `SALVO ${salvo}`, auto ? 'BIRDS' : 'AUTO ONLY', salvo > 1 && auto ? 'on' : 'off', !auto || deep);
    this.button(z('profile'), b.profile === 'skim' ? 'SEA SKIM' : 'HIGH DIVE', !auto || air || deep ? 'BEAM ONLY' : b.profile === 'skim' ? 'SLIPS PAST GUNS' : 'HITS HARDER', auto && !air && !deep ? 'on' : 'off', !auto || air || deep);
    this.button(z('shore'), 'FORT FIRE', !w?.shore ? 'NOT BUILT' : w.shore.left && w.shore.reload > 0 ? 'RELOADING' : `${num(w.shore.left)} READY`, shore ? 'off' : 'ready', !w?.shore?.left);
    this.button(z('chaff'), lure === 'noise' ? 'NOISEMAKER' : w?.duty.torps ? 'DECOYS' : 'CHAFF', `${num(w?.chaff ?? 0)} LEFT`, w && (w.cloud > w.time || w.noise > w.time) ? 'on' : 'off', !w?.chaff);
    this.button(z('strike'), 'AIR STRIKE', `${num(w?.strikes ?? 0)} ON CALL`, c?.tag === 'hostile' && !air && !deep && w?.strikes ? 'ready' : 'off', !w?.strikes || air || deep);
    const dead = !!w && w.radiating && !seeing(w);
    this.button(z('radar'), 'RADAR', dead ? 'NO POWER' : w && !w.radiating ? 'SILENT' : 'RADIATING', dead ? 'red' : w && !w.radiating ? 'off' : 'on');
    for (const id of PADS) this.button(z(id), id.toUpperCase(), `${w ? padStock(w, id) : 0} ${id !== 'hangar' ? 'LEFT' : w && padStock(w, id) === 1 ? 'JET' : 'JETS'}`, w?.pad === id ? 'on' : 'off', !w || !padOpen(w, id));
    this.button(z('fire'), STEP_NAMES[step].toUpperCase(), hold ? hold.toUpperCase() : `${deep ? 'TORPEDO' : auto ? `${salvo} BIRD${salvo > 1 ? 'S' : ''}` : 'BY HAND'}`, hold ? 'off' : 'red', !!hold);
    this.sheet.done();
  }
  /** Taste unter 0…1 / 0…1 (von oben) */
  pick(u: number, v: number): Switch | null {
    const [x, y] = [u * W, v * H];
    return ZONES.find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)?.id ?? null;
  }
  spot(id: Switch): { u: number; v: number } {
    const z = ZONES.find((e) => e.id === id)!;
    return { u: (z.x + z.w / 2) / W, v: (z.y + z.h / 2) / H };
  }
}
export { away };
