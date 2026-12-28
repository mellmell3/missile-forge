/**
 * Der Radarschirm nach dem Vorbild alter Röhren: blauweisser Blitz unter dem Strahl, gelbes Nachleuchten,
 * Peilring am Rand, Fettstift auf dem Glas. Kontakte zeigen sich nur, wenn der Strahl sie trifft.
 * Beim Planen liegt an der gleichen Stelle eine Seekarte aus Papier.
 */
import { echo, live, REACH, seeded, ZONE, type Contact, type Shift } from '../core/shift.ts';
import { PENS, ring, script, stroke, trace, wax, type Ink, type Rgb } from './pencil.ts';

/** Eine Umdrehung des Strahls in s */
export const SWEEP = 2.6;
export interface Scope {
  canvas: HTMLCanvasElement;
  /** neue Schicht: alles Alte weg */
  clear(): void;
  resize(): void;
  /** plan = Seekarte ohne Strahl */
  draw(shift: Shift, view: { range: number; need?: number; chosen: number | null; plan: boolean; time: number }): void;
  /** Kontakt unter dem Finger, x/y in CSS-Pixeln der Fläche; mehrfaches Tippen wechselt zwischen nahen */
  pick(shift: Shift, x: number, y: number, chosen: number | null): number | null;
  /** Röhre mit Peilring: Mitte und Aussenrand in CSS-Pixeln der Fläche */
  dial(): { x: number; y: number; r: number };
  /** zuletzt gesehener Ort */
  seen(c: Contact): Mark | undefined;
  /** Ort auf dem Schirm in Pixeln; null = noch nie überstrichen */
  at(c: Contact): { x: number; y: number } | null;
}
export interface Mark { x: number; z: number; heading: number; at: number; trail: { x: number; z: number }[] }

const GLOW = '226 210 122';
const LABEL = "'DIN Condensed', 'DIN Alternate', 'Bahnschrift', 'Arial Narrow', sans-serif";
const TAU = Math.PI * 2;

export function createScope(): Scope {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  /** alles Feste: Röhre mit Ring oder Karte, nur neu gezeichnet, wenn sich etwas ändert */
  const back = document.createElement('canvas');
  const still = back.getContext('2d')!;
  let kept = '';
  let w = 1;
  let h = 1;
  let ratio = 1;
  /** Bildpunkte je Meter, Ort der Basis, Breite des Peilrings */
  let k = 0.05;
  let ox = 0;
  let oy = 0;
  let rim = 20;
  let marks = new Map<number, Mark>();
  let last = 0;
  const sprites = new Map<string, HTMLCanvasElement>();

  const X = (x: number) => ox + x * k;
  const Y = (z: number) => oy + z * k;
  /** Küste: feste Zacken, damit sie jedes Mal gleich aussieht */
  const coast = (x: number): number => 190 + 130 * Math.sin(x * 0.0011 + 1) + 60 * Math.sin(x * 0.0037) + 28 * Math.sin(x * 0.011 + 2);
  const shore = (c: CanvasRenderingContext2D, off = 0) => {
    c.beginPath();
    for (let px = 0; px <= w + 4; px += 3) c.lineTo(px, Y(coast((px - ox) / k) - off));
  };
  const draw = (c: CanvasRenderingContext2D, ink: Ink, x: number, y: number, color: Rgb, alpha = 1) => {
    c.globalAlpha = alpha;
    c.strokeStyle = wax(c, color, ratio);
    trace(c, ink, x, y);
    c.globalAlpha = 1;
  };
  const write = (c: CanvasRenderingContext2D, text: string, size: number, x: number, y: number, color: Rgb, alpha = 1) => {
    const ink = script(text, size, text.length);
    draw(c, ink, Math.max(6, Math.min(w - ink.width - 6, x - ink.width / 2)), y - size / 2, color, alpha);
  };

  const tube = (c: CanvasRenderingContext2D, shift: Shift, range: number) => {
    const R = REACH * k;
    const rnd = seeded(77);
    c.save();
    c.beginPath();
    c.arc(ox, oy, R + 4, 0, TAU);
    c.clip();
    const face = c.createRadialGradient(ox, oy, 0, ox, oy, R);
    face.addColorStop(0, '#24261a');
    face.addColorStop(0.55, '#171a12');
    face.addColorStop(1, '#0b0d0a');
    c.fillStyle = face;
    c.fillRect(0, 0, w, h);
    // Grieseln: Wellen nahe der Basis, viel feiner als jedes Schiff
    const speck = (r: number, a: number, half: number, thick: number, alpha: number) => {
      c.beginPath();
      c.arc(ox, oy, Math.max(0.5, r), a - half, a + half);
      c.lineWidth = thick;
      c.strokeStyle = `rgb(${GLOW} / ${alpha})`;
      c.stroke();
    };
    for (let i = 0; i < 620; i++) speck((120 + 1250 * rnd() ** 1.6) * k, -Math.PI * rnd(), 0.012 + 0.01 * rnd(), 0.9, 0.05 + 0.13 * rnd());
    for (let i = 0; i < 240; i++) speck(R * Math.sqrt(rnd()), -Math.PI * rnd(), 0.004, 0.8, 0.05 + 0.08 * rnd());
    // Land: hell an der Küste, dahinter im Schatten
    for (let i = 0; i < 2600; i++) {
      const x = (rnd() * 2 - 1) * Math.min(REACH, (w / 2 + 20) / k);
      const deep = -Math.log(1 - rnd()) * 105;
      const z = coast(x) + deep;
      speck(Math.hypot(x, z) * k, Math.atan2(z, x), Math.min(0.09, 1.9 / (Math.hypot(x, z) * k)), 1.5, (0.2 + 0.5 * rnd()) * Math.exp(-deep / 260));
    }
    // elektronische Ringe und Peillinien
    c.lineWidth = 1;
    for (const r of [2000, 4000, 6000]) {
      c.beginPath();
      c.arc(ox, oy, r * k, 0, TAU);
      c.strokeStyle = `rgb(${GLOW} / 0.2)`;
      c.stroke();
    }
    for (let a = -90; a <= 90; a += 30) {
      c.beginPath();
      c.moveTo(X(Math.sin((a * Math.PI) / 180) * 500), Y(-Math.cos((a * Math.PI) / 180) * 500));
      c.lineTo(X(Math.sin((a * Math.PI) / 180) * REACH), Y(-Math.cos((a * Math.PI) / 180) * REACH));
      c.strokeStyle = `rgb(${GLOW} / 0.07)`;
      c.stroke();
    }
    // Zahlen am Ring dort, wo die Fahrstrasse nicht durchgeht
    const to = Math.sign(shift.harbour.x);
    c.font = `400 12px ${LABEL}`;
    c.textAlign = 'center';
    c.fillStyle = `rgb(${GLOW} / 0.62)`;
    for (const [r, a] of [[2000, -0.92], [4000, -0.92], [6000, 0.36]] as const) c.fillText(`${r / 1000} km`, X(Math.sin(a) * to * (r - 200)), Y(-Math.cos(a) * (r - 200)) + 4);
    // Fettstift auf dem Glas: Fahrstrasse, Sperrzone, Reichweite, Hafen
    c.setLineDash([9, 8]);
    for (const side of [-1, 1]) {
      let from = { x: shift.lane[0]!.x * 1.5, z: shift.lane[0]!.z - 660 };
      for (const p of shift.lane.slice(1, 3)) {
        const long = Math.hypot(p.x - from.x, p.z - from.z);
        const off = { x: (-(p.z - from.z) / long) * 270 * side, z: ((p.x - from.x) / long) * 270 * side };
        draw(c, stroke((p.x - from.x) * k, (p.z - from.z) * k, 3, 1.5), X(from.x + off.x), Y(from.z + off.z), PENS.white, 0.32);
        from = p;
      }
    }
    c.setLineDash([13, 9]);
    draw(c, ring(range * k, 5, 2, 1), ox, oy, PENS.yellow, 0.85);
    c.setLineDash([]);
    draw(c, ring(ZONE * k, 11, 2.1, 1.02), ox, oy, PENS.red, 0.9);
    const hx = X(shift.harbour.x);
    const hy = Y(shift.harbour.z);
    draw(c, ring(5, 3, 1.8), hx, hy, PENS.white, 0.85);
    write(c, 'Hafen', 9, hx, hy + 17, PENS.white, 0.8);
    // Basis: heller Punkt in der Mitte
    const hub = c.createRadialGradient(ox, oy, 0, ox, oy, 15);
    hub.addColorStop(0, shift.life > 0 ? 'rgb(255 246 200 / 0.95)' : 'rgb(255 120 84 / 0.95)');
    hub.addColorStop(0.3, `rgb(${GLOW} / 0.5)`);
    hub.addColorStop(1, `rgb(${GLOW} / 0)`);
    c.fillStyle = hub;
    c.fillRect(ox - 15, oy - 15, 30, 30);
    // gewölbtes Glas: zum Rand hin dunkel
    const edge = c.createRadialGradient(ox, oy, R * 0.86, ox, oy, R + 4);
    edge.addColorStop(0, 'rgb(0 0 0 / 0)');
    edge.addColorStop(1, 'rgb(0 0 0 / 0.6)');
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
    c.restore();
    // Peilring aus Stahl, wirft einen Schatten auf das Blech
    c.beginPath();
    c.arc(ox, oy, R + rim + 7, 0, TAU);
    c.lineWidth = 14;
    c.strokeStyle = 'rgb(0 0 0 / 0.22)';
    c.stroke();
    const mid = R + 4 + rim / 2;
    const steel = c.createRadialGradient(ox, oy, R + 4, ox, oy, R + 4 + rim);
    for (const [at, color] of [[0, '#050706'], [0.12, '#1c211f'], [0.8, '#2c3330'], [0.93, '#4c5650'], [1, '#171b19']] as const) steel.addColorStop(at, color);
    c.beginPath();
    c.arc(ox, oy, mid, 0, TAU);
    c.lineWidth = rim;
    c.strokeStyle = steel;
    c.stroke();
    c.fillStyle = c.strokeStyle = 'rgb(232 226 204 / 0.8)';
    c.font = `400 ${rim > 20 ? 13 : 11}px ${LABEL}`;
    c.textBaseline = 'middle';
    for (let a = -120; a <= 120; a += 2) {
      const [s, q] = [Math.sin((a * Math.PI) / 180), -Math.cos((a * Math.PI) / 180)];
      const long = a % 10 === 0 ? 6 : 3;
      c.beginPath();
      c.moveTo(ox + s * (R + 5), oy + q * (R + 5));
      c.lineTo(ox + s * (R + 5 + long), oy + q * (R + 5 + long));
      c.lineWidth = a % 10 === 0 ? 1.3 : 0.7;
      c.stroke();
      if (a % 30) continue;
      c.save();
      c.translate(ox + s * (R + 4 + rim * 0.64), oy + q * (R + 4 + rim * 0.64));
      c.rotate((a * Math.PI) / 180);
      c.fillText(String((a + 360) % 360).padStart(3, '0'), 0, 1);
      c.restore();
    }
    c.textBaseline = 'alphabetic';
    // Schrauben im Blech um den Ring
    for (const a of [-52, -33, -11, 11, 33, 52]) {
      const [x, y] = [ox + Math.sin((a * Math.PI) / 180) * (R + rim + 20), oy - Math.cos((a * Math.PI) / 180) * (R + rim + 20)];
      const head = c.createRadialGradient(x - 1.5, y - 2, 0.5, x, y, 6);
      for (const [at, color] of [[0, '#8b958e'], [0.6, '#4a534d'], [0.85, '#202623'], [1, 'rgb(0 0 0 / 0)']] as const) head.addColorStop(at, color);
      c.fillStyle = head;
      c.beginPath();
      c.arc(x, y, 6, 0, TAU);
      c.fill();
      c.strokeStyle = '#161b18';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(x - 3 * Math.cos(a), y - 3 * Math.sin(a));
      c.lineTo(x + 3 * Math.cos(a), y + 3 * Math.sin(a));
      c.stroke();
    }
  };

  const chart = (c: CanvasRenderingContext2D, shift: Shift, range: number, need: number) => {
    const rnd = seeded(5);
    const m = Math.min(12, w * 0.025);
    c.save();
    c.shadowColor = 'rgb(0 0 0 / 0.65)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 5;
    c.fillStyle = '#cfc7ad';
    c.fillRect(m, m, w - 2 * m, h - 2 * m);
    c.restore();
    c.save();
    c.beginPath();
    c.rect(m, m, w - 2 * m, h - 2 * m);
    c.clip();
    // Tiefenlinien, Land, Gradnetz
    for (const [off, color] of [[900, '#c3c4b3'], [420, '#b4bfb6'], [150, '#a3b6b4']] as const) {
      shore(c, off);
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.fillStyle = color;
      c.fill();
    }
    shore(c);
    c.strokeStyle = '#6b5b3c';
    c.lineWidth = 1.4;
    c.stroke();
    c.lineTo(w + 4, h);
    c.lineTo(0, h);
    c.fillStyle = '#c0a873';
    c.fill();
    c.lineWidth = 0.6;
    c.strokeStyle = 'rgb(74 62 40 / 0.32)';
    for (let i = -8; i <= 8; i++) {
      c.beginPath();
      c.moveTo(X(i * 1000), m);
      c.lineTo(X(i * 1000), h - m);
      c.moveTo(m, Y(-i * 1000));
      c.lineTo(w - m, Y(-i * 1000));
      c.stroke();
    }
    c.font = 'italic 10px Georgia, serif';
    c.fillStyle = 'rgb(54 66 72 / 0.6)';
    c.textAlign = 'center';
    // Tiefenzahlen, nie übereinander oder auf der Beschriftung
    const taken: [number, number][] = [[ox, Y(-range) - 11], [ox, Y(-ZONE) + 13], [w - m - 46, m + 50], [X(shift.lane[1]!.x), Y(shift.lane[1]!.z)]];
    for (let i = 0; i < 90; i++) {
      const [x, z, more] = [(rnd() * 2 - 1) * 5200, -500 - rnd() * 6200, rnd()];
      const d = Math.hypot(x, z);
      if ([range, need, ZONE].some((r) => Math.abs(d - r) * k < 13) || taken.some(([a, b]) => Math.abs(a - X(x)) < 50 && Math.abs(b - Y(z)) < 30)) continue;
      taken.push([X(x), Y(z)]);
      c.fillText(String(Math.round(4 - z / 105 + more * 9)), X(x), Y(z));
    }
    // Windrose
    const [rx, ry, rr] = [w - m - Math.min(46, w * 0.11), m + Math.min(50, w * 0.12), Math.min(31, w * 0.075)];
    c.strokeStyle = c.fillStyle = 'rgb(140 52 84 / 0.75)';
    c.lineWidth = 0.8;
    for (const r of [rr, rr * 0.8]) { c.beginPath(); c.arc(rx, ry, r, 0, TAU); c.stroke(); }
    for (let a = 0; a < 36; a++) {
      const [s, q] = [Math.sin((a * TAU) / 36), -Math.cos((a * TAU) / 36)];
      c.beginPath();
      c.moveTo(rx + s * rr * 0.8, ry + q * rr * 0.8);
      c.lineTo(rx + s * rr * (a % 9 ? 0.9 : 1.12), ry + q * rr * (a % 9 ? 0.9 : 1.12));
      c.stroke();
    }
    c.beginPath();
    c.moveTo(rx, ry - rr * 0.72);
    c.lineTo(rx + rr * 0.14, ry);
    c.lineTo(rx, ry + rr * 0.72);
    c.lineTo(rx - rr * 0.14, ry);
    c.fill();
    // gedruckte Fahrstrasse, wie auf Seekarten in Magenta
    c.lineWidth = 1.4;
    c.setLineDash([10, 6]);
    for (const side of [-1, 1]) {
      let from = { x: shift.lane[0]!.x * 1.5, z: shift.lane[0]!.z - 660 };
      for (const p of shift.lane.slice(1, 3)) {
        const long = Math.hypot(p.x - from.x, p.z - from.z);
        const off = { x: (-(p.z - from.z) / long) * 270 * side, z: ((p.x - from.x) / long) * 270 * side };
        c.beginPath();
        c.moveTo(X(from.x + off.x), Y(from.z + off.z));
        c.lineTo(X(p.x + off.x), Y(p.z + off.z));
        c.stroke();
        from = p;
      }
    }
    c.setLineDash([]);
    const lane = shift.lane[1]!;
    c.font = 'italic 13px Georgia, serif';
    c.fillText('Fahrstrasse', X(lane.x), Y(lane.z) + 4);
    c.fillStyle = '#3a3222';
    c.fillRect(X(shift.harbour.x) - 3.5, Y(shift.harbour.z) - 3.5, 7, 7);
    c.fillText('Hafen', Math.max(m + 26, Math.min(w - m - 26, X(shift.harbour.x))), Y(shift.harbour.z) + 18);
    c.beginPath();
    c.moveTo(ox, oy - 7);
    c.lineTo(ox + 6, oy + 5);
    c.lineTo(ox - 6, oy + 5);
    c.fill();
    // Buntstift: Sperrzone, nötige und eigene Reichweite
    const red = [178, 38, 26] as const;
    const blue = [30, 62, 132] as const;
    draw(c, ring(ZONE * k, 11, 2.4, 1.05), ox, oy, red, 0.9);
    write(c, 'Sperrzone', 9, ox, Y(-ZONE) + 13, red);
    c.setLineDash([2, 6]);
    draw(c, ring(need * k, 4, 2, 1), ox, oy, [48, 44, 36], 0.7);
    c.setLineDash([]);
    draw(c, ring(range * k, 8, 2.4, 1.03), ox, oy, blue, 0.92);
    write(c, 'Reichweite', 9, ox, Y(-range) - 11, blue);
    // Falten und Lampenlicht
    for (const f of [1 / 3, 2 / 3]) {
      const fx = m + (w - 2 * m) * f;
      const g = c.createLinearGradient(fx - 7, 0, fx + 7, 0);
      for (const [at, color] of [[0, 'rgb(0 0 0 / 0)'], [0.47, 'rgb(40 30 10 / 0.16)'], [0.53, 'rgb(255 250 230 / 0.24)'], [1, 'rgb(0 0 0 / 0)']] as const) g.addColorStop(at, color);
      c.fillStyle = g;
      c.fillRect(fx - 7, 0, 14, h);
    }
    const lamp = c.createRadialGradient(w * 0.45, h * 0.4, 0, w * 0.45, h * 0.4, Math.hypot(w, h) * 0.62);
    lamp.addColorStop(0, 'rgb(255 214 140 / 0.12)');
    lamp.addColorStop(0.45, 'rgb(20 12 0 / 0.12)');
    lamp.addColorStop(1, 'rgb(10 7 0 / 0.72)');
    c.fillStyle = lamp;
    c.fillRect(0, 0, w, h);
    c.restore();
  };

  /** Nummer und Zeichen mit dem Fettstift, einmal gezeichnet und dann nur noch verschoben */
  const note = (id: number, shown: Contact['shown'], struck: boolean): HTMLCanvasElement => {
    const key = `${id}|${shown}|${struck}|${ratio}`;
    let s = sprites.get(key);
    if (!s) {
      s = document.createElement('canvas');
      s.width = Math.ceil(52 * ratio);
      s.height = Math.ceil(24 * ratio);
      const c = s.getContext('2d')!;
      c.scale(ratio, ratio);
      const color = PENS[struck ? 'red' : shown === 'friend' ? 'blue' : shown === 'civil' ? 'green' : shown === 'none' ? 'yellow' : 'white'];
      const ink = script(String(id), 12, id);
      draw(c, ink, 5, 6, color);
      const x = 5 + ink.width + 10;
      // Kreis = Freund, Kasten = zivil, Fragezeichen = keine Kennung
      if (shown === 'friend') draw(c, ring(5, id, 1.7), x + 1, 12, color);
      else if (shown === 'civil') draw(c, { lines: [[-4, -4.5, 4.6, -4, 4, 4.6, -4.4, 4, -4, -5]], length: 36, width: 9, thick: 1.7 }, x + 1, 12, color);
      else if (shown === 'none') draw(c, script('?', 11, id), x - 2, 6.5, color);
      sprites.set(key, s);
    }
    return s;
  };

  return {
    canvas,
    clear() {
      marks = new Map();
      last = 0;
      kept = '';
    },
    resize() {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      ratio = Math.min(devicePixelRatio, 2);
      w = box.width;
      h = box.height;
      canvas.width = back.width = Math.round(w * ratio);
      canvas.height = back.height = Math.round(h * ratio);
      rim = h > 420 ? 26 : 18;
      // Basis unten in der Mitte: Gegner kommen vom Meer
      ox = w / 2;
      oy = h - Math.max(34, h * 0.13);
      k = Math.min((oy - rim - 6) / REACH, (w / 2 - 4) / (REACH * 0.7));
      // bleibt oben viel frei, rückt alles etwas hinauf
      oy -= Math.max(0, oy - rim - 6 - REACH * k) * 0.42;
      kept = '';
      sprites.clear();
    },
    draw(shift, { range, need, chosen, plan, time }) {
      const key = [plan, range, need, shift.life > 0].join('|');
      if (key !== kept) {
        kept = key;
        still.setTransform(ratio, 0, 0, ratio, 0, 0);
        still.clearRect(0, 0, w, h);
        if (plan) chart(still, shift, range, need ?? 0);
        else tube(still, shift, range);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(back, 0, 0);
      if (plan) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const R = REACH * k;
      const angle = (time / SWEEP) * TAU;
      // Strahl: vorne blauweiss, dahinter das gelbe Nachleuchten
      if ('createConicGradient' in ctx) {
        const g = ctx.createConicGradient(angle - Math.PI / 2 - 1.5, ox, oy);
        const at = 1.5 / TAU;
        g.addColorStop(0, `rgb(${GLOW} / 0)`);
        g.addColorStop(at * 0.62, `rgb(${GLOW} / 0.07)`);
        g.addColorStop(at * 0.94, `rgb(${GLOW} / 0.17)`);
        g.addColorStop(at, 'rgb(190 212 255 / 0.42)');
        g.addColorStop(at + 0.0005, `rgb(${GLOW} / 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, R, 0, TAU);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.sin(angle) * R, oy - Math.cos(angle) * R);
      ctx.strokeStyle = 'rgb(214 228 255 / 0.75)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      const before = (last / SWEEP) * TAU;
      // nichts malt über den Ring hinaus
      ctx.save();
      ctx.beginPath();
      ctx.arc(ox, oy, R + 4, 0, TAU);
      ctx.clip();
      const turn = angle - before;
      for (const c of live(shift)) {
        const bearing = (Math.atan2(c.x, -c.z) + TAU) % TAU;
        const swept = turn >= TAU || (bearing - (before % TAU) + TAU) % TAU <= turn;
        let m = marks.get(c.id);
        if (swept) {
          if (!m) marks.set(c.id, (m = { x: c.x, z: c.z, heading: c.heading, at: time, trail: [] }));
          else m.trail = [{ x: m.x, z: m.z }, ...m.trail].slice(0, 5);
          Object.assign(m, { x: c.x, z: c.z, heading: c.heading, at: time });
        }
        if (!m) continue;
        const fresh = Math.max(0, 1 - (time - m.at) / SWEEP);
        const flash = Math.exp(-(time - m.at) * 5);
        const px = X(m.x);
        const py = Y(m.z);
        const size = { klein: 5, mittel: 7.5, gross: 11 }[echo(c)];
        const thick = { klein: 3, mittel: 4, gross: 5.6 }[echo(c)];
        ctx.lineCap = 'round';
        /** Echo als Bogen quer zum Strahl, wie auf der echten Röhre */
        const blip = (at: { x: number; z: number }, half: number, wide: number, color: string, further = 0) => {
          const d = Math.min(Math.hypot(at.x, at.z) * k, R - 4);
          const a = Math.atan2(at.z, at.x);
          ctx.beginPath();
          ctx.arc(ox, oy, d + further, a - half / Math.max(half, d), a + half / Math.max(half, d));
          ctx.lineWidth = wide;
          ctx.strokeStyle = color;
          ctx.stroke();
        };
        m.trail.forEach((p, i) => blip(p, size * 0.62, thick * 0.55, `rgb(${GLOW} / ${0.34 - i * 0.06})`));
        const picked = c.id === chosen;
        // Bahn mit dem Stift: wohin es bei diesem Kurs geht
        const reach = (picked ? 9000 : Math.max(420, c.speed * 45)) * k;
        ctx.setLineDash(picked ? [7, 6] : []);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(m.heading) * reach, py - Math.sin(m.heading) * reach);
        ctx.lineWidth = picked ? 1.7 : 1.4;
        ctx.strokeStyle = wax(ctx, c.struck ? PENS.red : PENS.white, ratio);
        ctx.globalAlpha = picked ? 0.9 : 0.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        blip(m, size + 2.5, thick + 6, `rgb(${GLOW} / ${0.1 + 0.16 * fresh})`);
        blip(m, size, thick, `rgb(${GLOW} / ${0.74 + 0.26 * fresh})`);
        if (flash > 0.03) blip(m, size, thick * 0.8, `rgb(222 233 255 / ${flash})`);
        // Antwort des Kennungsgeräts: Striche hinter dem Echo
        const bars = c.shown === 'friend' ? 2 : c.shown === 'civil' ? 1 : 0;
        for (let i = 1; i <= bars; i++) blip(m, size * 0.9, 1.7, `rgb(${GLOW} / ${0.6 + 0.3 * fresh})`, thick / 2 + 1 + i * 4);
        const left = px > w - 48;
        const s = note(c.id, c.shown, !!c.struck);
        // am Rand der Röhre steht die Nummer darunter
        const low = Math.hypot(px + 30 - ox, py - 20 - oy) > R - 4;
        ctx.drawImage(s, left ? px - 56 : px + (picked ? 15 : 8), low ? py + 2 : py - (picked ? 25 : 23), 52, 24);
        if (picked) draw(ctx, ring(16, c.id, 1.9), px, py, PENS.white, 0.95);
      }
      ctx.restore();
      for (const id of marks.keys()) if (!shift.contacts.some((c) => c.id === id && !c.fate)) marks.delete(id);
      last = time;
    },
    pick(shift, x, y, chosen) {
      const near = live(shift).flatMap((c) => {
        const m = marks.get(c.id);
        return m ? [{ id: c.id, d: Math.hypot(X(m.x) - x, Y(m.z) - y) }] : [];
      }).filter((e) => e.d < 30).sort((a, b) => a.d - b.d);
      if (!near.length) return null;
      // liegen mehrere übereinander, wechselt jedes Tippen zum nächsten
      const i = near.findIndex((e) => e.id === chosen);
      return near[i >= 0 ? (i + 1) % near.length : 0]!.id;
    },
    at(c) {
      const m = marks.get(c.id);
      return m ? { x: X(m.x), y: Y(m.z) } : null;
    },
    dial: () => ({ x: ox, y: oy, r: REACH * k + 4 + rim }),
    seen: (c) => marks.get(c.id)
  };
}
