/** Der Radarschirm: Küste, Ringe, Strahl und Kontakte. Kontakte zeigen sich nur, wenn der Strahl sie trifft. */
import { echo, live, REACH, ZONE, type Contact, type Shift } from '../core/shift.ts';

/** Eine Umdrehung des Strahls in s */
export const SWEEP = 2.6;
export interface Scope {
  canvas: HTMLCanvasElement;
  /** neue Schicht: alles Alte weg */
  clear(): void;
  resize(): void;
  /** plan = Lagekarte ohne Strahl */
  draw(shift: Shift, view: { range: number; need?: number; chosen: number | null; plan: boolean; time: number }): void;
  /** Kontakt unter dem Finger, x/y in CSS-Pixeln der Fläche; mehrfaches Tippen wechselt zwischen nahen */
  pick(shift: Shift, x: number, y: number, chosen: number | null): number | null;
  /** zuletzt gesehener Ort */
  seen(c: Contact): Mark | undefined;
  /** Ort auf dem Schirm in Pixeln; null = noch nie überstrichen */
  at(c: Contact): { x: number; y: number } | null;
}
interface Mark { x: number; z: number; heading: number; at: number; trail: { x: number; z: number }[] }

const INK = '#0b1214';
const GRID = 'rgb(143 199 164 / 0.2)';
const GLOW = '143 199 164';
const WARN = '#ee6a4d';
const BRASS = '#dcb66e';
const TONES = { friend: '#7fb4e6', civil: '#a5dcb4', none: '#dcb66e', open: '#e8eef0' } as const;

export function createScope(): Scope {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  let w = 1;
  let h = 1;
  let ratio = 1;
  /** Bildpunkte je Meter und Ort der Basis */
  let k = 0.05;
  let ox = 0;
  let oy = 0;
  let marks = new Map<number, Mark>();
  let last = 0;

  const X = (x: number) => ox + x * k;
  const Y = (z: number) => oy + z * k;
  const label = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'center', size = 12) => {
    ctx.font = `500 ${size}px -apple-system, 'Segoe UI', sans-serif`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    // dunkler Rand, damit man es auch über Linien lesen kann
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgb(10 15 17 / 0.75)';
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  };
  const arc = (r: number, color: string, width = 1, dash: number[] = []) => {
    ctx.beginPath();
    ctx.arc(ox, oy, r * k, 0, Math.PI * 2);
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
  };
  /** Küste: feste Zacken, damit sie jedes Mal gleich aussieht */
  const coast = (x: number): number => 190 + 130 * Math.sin(x * 0.0011 + 1) + 60 * Math.sin(x * 0.0037) + 28 * Math.sin(x * 0.011 + 2);

  const ground = (shift: Shift, plan: boolean) => {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, REACH * k);
    g.addColorStop(0, 'rgb(40 66 62 / 0.55)');
    g.addColorStop(1, 'rgb(20 34 36 / 0.2)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, REACH * k, 0, Math.PI * 2);
    ctx.fill();
    // Fahrstrasse
    ctx.beginPath();
    ctx.moveTo(X(shift.lane[0]!.x * 1.5), Y(shift.lane[0]!.z - 660));
    for (const p of shift.lane.slice(1)) ctx.lineTo(X(p.x), Y(p.z));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgb(${GLOW} / ${plan ? 0.17 : 0.09})`;
    ctx.lineWidth = 560 * k;
    ctx.stroke();
    // Land
    ctx.beginPath();
    ctx.moveTo(0, h + 2);
    for (let px = 0; px <= w + 4; px += 3) ctx.lineTo(px, Math.min(h + 2, Y(coast((px - ox) / k))));
    ctx.lineTo(w + 4, h + 2);
    ctx.fillStyle = '#1b2627';
    ctx.fill();
    ctx.strokeStyle = 'rgb(214 226 232 / 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Zahlen am Ring dort, wo die Fahrstrasse nicht durchgeht
    const to = Math.sign(shift.harbour.x);
    for (const [r, a] of [[2000, -0.92], [4000, -0.92], [6000, 0.36]] as const) {
      arc(r, GRID);
      label(`${r / 1000} km`, X(Math.sin(a) * to * (r - 190)), Y(-Math.cos(a) * (r - 190)) + 3, 'rgb(143 199 164 / 0.6)', 'center', 10);
    }
    arc(ZONE, 'rgb(238 106 77 / 0.75)', 1.2);
    // Hafen
    const hx = X(shift.harbour.x);
    const hy = Y(shift.harbour.z);
    ctx.fillStyle = TONES.civil;
    ctx.fillRect(hx - 3.5, hy - 3.5, 7, 7);
    label('Hafen', Math.min(w - 26, Math.max(26, hx)), hy + 18, 'rgb(165 220 180 / 0.85)', 'center', 11);
    // Basis
    ctx.fillStyle = shift.life > 0 ? '#e8eef0' : WARN;
    ctx.beginPath();
    ctx.moveTo(ox, oy - 7);
    ctx.lineTo(ox + 6, oy + 5);
    ctx.lineTo(ox - 6, oy + 5);
    ctx.fill();
  };

  const scope: Scope = {
    canvas,
    clear() {
      marks = new Map();
      last = 0;
    },
    resize() {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      ratio = Math.min(devicePixelRatio, 2);
      w = box.width;
      h = box.height;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      // Basis unten in der Mitte: Gegner kommen vom Meer
      ox = w / 2;
      oy = h - Math.max(34, h * 0.13);
      k = Math.min((oy - 6) / REACH, (w / 2 - 4) / (REACH * 0.7));
      // bleibt oben viel frei, rückt alles etwas hinauf
      oy -= Math.max(0, oy - 6 - REACH * k) * 0.42;
    },
    draw(shift, { range, need, chosen, plan, time }) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ground(shift, plan);
      if (need) arc(need, 'rgb(214 226 232 / 0.55)', 1.2, [3, 5]);
      arc(range, BRASS, 1.6, [7, 5]);
      if (plan) {
        label('Sperrzone', ox, Y(-ZONE) + 14, WARN, 'center', 11);
        label('Reichweite', ox, Y(-range) - 6, BRASS, 'center', 11);
        const mid = shift.lane[1]!;
        label('Fahrstrasse', X(mid.x), Y(mid.z) + 4, 'rgb(165 220 180 / 0.85)', 'center', 11);
        return;
      }
      // Strahl mit Nachleuchten
      const angle = (time / SWEEP) * Math.PI * 2;
      if ('createConicGradient' in ctx) {
        const g = ctx.createConicGradient(angle - Math.PI / 2 - 1.1, ox, oy);
        g.addColorStop(0, `rgb(${GLOW} / 0)`);
        g.addColorStop(1.1 / (Math.PI * 2), `rgb(${GLOW} / 0.26)`);
        g.addColorStop(1.1 / (Math.PI * 2) + 0.0005, `rgb(${GLOW} / 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, REACH * k, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const c of live(shift)) {
        const bearing = (Math.atan2(c.x, -c.z) + Math.PI * 2) % (Math.PI * 2);
        const before = (last / SWEEP) * Math.PI * 2;
        const swept = angle - before >= Math.PI * 2 || ((bearing - (before % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) <= angle - before;
        let m = marks.get(c.id);
        if (swept) {
          if (!m) marks.set(c.id, (m = { x: c.x, z: c.z, heading: c.heading, at: time, trail: [] }));
          else m.trail = [{ x: m.x, z: m.z }, ...m.trail].slice(0, 5);
          Object.assign(m, { x: c.x, z: c.z, heading: c.heading, at: time });
        }
        if (!m) continue;
        const tone = c.struck ? WARN : TONES[c.shown ?? 'open'];
        const fresh = Math.max(0, 1 - (time - m.at) / SWEEP);
        const px = X(m.x);
        const py = Y(m.z);
        m.trail.forEach((p, i) => {
          ctx.globalAlpha = 0.42 - i * 0.075;
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.arc(X(p.x), Y(p.z), 1.7, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        const picked = c.id === chosen;
        // Bahn: wohin es bei diesem Kurs geht
        const reach = picked ? 9000 : Math.max(420, c.speed * 45);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(m.heading) * reach * k, py - Math.sin(m.heading) * reach * k);
        ctx.strokeStyle = tone;
        ctx.globalAlpha = picked ? 0.75 : 0.5;
        ctx.lineWidth = 1.2;
        ctx.setLineDash(picked ? [2, 4] : []);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.62 + 0.38 * fresh;
        const r = { klein: 3.4, mittel: 4.6, gross: 6.2 }[echo(c)];
        ctx.fillStyle = ctx.strokeStyle = tone;
        ctx.shadowColor = tone;
        ctx.shadowBlur = 10 * fresh;
        ctx.beginPath();
        if (c.shown === 'friend') ctx.arc(px, py, r + 0.6, 0, Math.PI * 2);
        else if (c.shown === 'civil') ctx.rect(px - r, py - r, r * 2, r * 2);
        else {
          ctx.moveTo(px, py - r * 1.3);
          ctx.lineTo(px + r * 1.3, py);
          ctx.lineTo(px, py + r * 1.3);
          ctx.lineTo(px - r * 1.3, py);
        }
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        if (picked) {
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#e8eef0';
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
            ctx.beginPath();
            ctx.moveTo(px + sx * 13, py + sy * 7);
            ctx.lineTo(px + sx * 13, py + sy * 13);
            ctx.lineTo(px + sx * 7, py + sy * 13);
            ctx.stroke();
          }
        }
        label(String(c.id), px + (px > w - 30 ? -1 : 1) * (picked ? 18 : 12), py - (picked ? 9 : 7), picked ? '#e8eef0' : 'rgb(214 226 232 / 0.75)', px > w - 30 ? 'right' : 'left', 13);
      }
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
    seen: (c) => marks.get(c.id)
  };
  return scope;
}
