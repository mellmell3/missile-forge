/** The radar screen beside the launch film: sweep, blips, beams and a side view. Draws the film, decides nothing. */
import type { SeekerId } from './parts.ts';

export interface Track {
  /** share of the film's distance, 0 = launcher, 1 = target at the end; y = height share */
  missile: { x: number; z: number; y: number }; target: { x: number; z: number; y: number };
  seeker: SeekerId; beam: 'ship' | 'own' | 'heat' | 'listen'; on: boolean; alive: boolean; hit: boolean;
  decoys: readonly { x: number; z: number }[];
  range: number;
}
export interface Scope { canvas: HTMLCanvasElement; reset(): void; draw(t: Track, time: number): void }
const [W, H] = [250, 330];
const GREEN = '#8fe0a8';
const AMBER = '#ffc65c';
const RED = '#ff7a5c';

export function createScope(): Scope {
  const canvas = document.createElement('canvas');
  const k = Math.min(devicePixelRatio, 2);
  canvas.width = W * k;
  canvas.height = H * k;
  canvas.className = 'b-scope';
  const g = canvas.getContext('2d')!;
  let trail: { x: number; y: number; h: number; w: number }[] = [];
  const R = 218;
  const at = (p: { x: number; z: number }): [number, number] => [W / 2 + p.x * R * 0.72, R + 8 - p.z * R * 0.72];
  const wedge = (x: number, y: number, angle: number, half: number, r: number, color: string): void => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, r, angle - half, angle + half);
    g.fill();
  };
  return {
    canvas,
    reset() { trail = []; },
    draw(t, time) {
      g.setTransform(k, 0, 0, k, 0, 0);
      g.clearRect(0, 0, W, H);
      g.save();
      g.beginPath();
      g.arc(W / 2, R + 8, R, Math.PI * 1.17, Math.PI * 1.83);
      g.lineTo(W / 2, R + 8);
      g.closePath();
      g.fillStyle = 'rgb(9 22 16 / 0.86)';
      g.fill();
      g.clip();
      g.lineWidth = 1;
      g.strokeStyle = 'rgb(143 224 168 / 0.22)';
      g.fillStyle = 'rgb(143 224 168 / 0.6)';
      g.font = '10px sans-serif';
      for (let i = 1; i <= 4; i++) {
        g.beginPath();
        g.arc(W / 2, R + 8, (R * 0.72 * i) / 4, 0, Math.PI * 2);
        g.stroke();
        g.fillText(`${Math.round((t.range * i) / 4)}`, W / 2 + 4, R + 5 - (R * 0.72 * i) / 4);
      }
      const sweep = Math.PI * 1.5 + Math.sin(time * 1.6) * 1.04;
      for (let i = 0; i < 12; i++) wedge(W / 2, R + 8, sweep - Math.sign(Math.cos(time * 1.6)) * i * 0.022, 0.012, R, `rgb(143 224 168 / ${0.2 - i * 0.016})`);
      const [mx, my] = at(t.missile);
      // far-off targets wait at the rim
      const far = Math.hypot(t.target.x, t.target.z);
      const [tx, ty] = at(far > 1.3 ? { x: (t.target.x / far) * 1.3, z: (t.target.z / far) * 1.3 } : t.target);
      const toward = Math.atan2(ty - my, tx - mx);
      if (t.on && t.alive) {
        const pulse = 0.16 + 0.07 * Math.sin(time * 12);
        if (t.beam === 'ship') wedge(W / 2, R + 8, Math.atan2(ty - R - 8, tx - W / 2), 0.05, R, `rgb(108 196 255 / ${pulse})`);
        if (t.beam === 'own') wedge(mx, my, toward, 0.26, 95, `rgb(108 196 255 / ${pulse + 0.08})`);
        if (t.beam === 'heat') wedge(mx, my, toward, 0.14, 80, `rgb(255 122 92 / ${pulse + 0.06})`);
        if (t.beam === 'listen') for (let i = 0; i < 4; i++) {
          g.strokeStyle = `rgb(255 122 92 / ${0.5 - i * 0.11})`;
          g.beginPath();
          g.arc(tx, ty, ((time * 26) % 22) + i * 22, 0, Math.PI * 2);
          g.stroke();
        }
      }
      if (t.alive) trail.push({ x: mx, y: my, h: t.missile.y, w: t.missile.z });
      g.strokeStyle = AMBER;
      g.lineWidth = 1.5;
      g.beginPath();
      trail.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.stroke();
      for (const d of t.decoys) { const [x, y] = at(d); g.fillStyle = 'rgb(255 255 255 / 0.7)'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
      if (!t.hit) {
        g.strokeStyle = RED;
        g.lineWidth = 2;
        g.strokeRect(tx - 6, ty - 6, 12, 12);
      }
      if (t.alive) { g.fillStyle = AMBER; g.beginPath(); g.arc(mx, my, 3.5, 0, Math.PI * 2); g.fill(); }
      g.restore();
      // side view: how high it flies on the way there
      const [top, base] = [250, 318];
      g.fillStyle = 'rgb(9 22 16 / 0.86)';
      g.fillRect(8, top - 8, W - 16, base - top + 16);
      g.strokeStyle = 'rgb(143 224 168 / 0.45)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(14, base); g.lineTo(W - 14, base); g.stroke();
      const sx = (z: number): number => 16 + Math.min(1.1, z) * (W - 44);
      const sy = (y: number): number => base - Math.min(1, y) * (base - top);
      g.strokeStyle = AMBER;
      g.lineWidth = 1.5;
      g.beginPath();
      trail.forEach((p, i) => (i ? g.lineTo(sx(p.w), sy(p.h)) : g.moveTo(sx(p.w), sy(p.h))));
      g.stroke();
      if (!t.hit) { g.strokeStyle = RED; g.strokeRect(sx(t.target.z) - 4, sy(t.target.y) - 4, 8, 8); }
      g.fillStyle = GREEN;
      g.fillText('Height', 14, top + 3);
    }
  };
}
