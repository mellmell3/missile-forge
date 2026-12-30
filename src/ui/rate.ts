/** Bildrate zum Ablesen: Bilder je Sekunde, das zäheste Bild der letzten Sekunde, gerechnete Bildpunkte und wie billig das Bild gerade ist */
import './rate.css';
import { h } from './dom.ts';

export interface Rate {
  root: HTMLElement;
  toggle(): void;
  /** seconds = Dauer des Bildes; width × height = gerechnete Punkte; lean = 0 volles Bild … 2 billigstes */
  frame(seconds: number, width: number, height: number, lean: number): void;
}
export function createRate(): Rate {
  const [fps, low, size, detail] = [h('b'), h('span'), h('span'), h('span')];
  const root = h('div.framerate', { hidden: true }, fps, low, size, detail);
  let [sum, count, worst] = [0, 0, 0];
  const reset = () => { [sum, count, worst] = [0, 0, 0]; };
  return {
    root,
    toggle() {
      root.hidden = !root.hidden;
      fps.textContent = '– FPS';
      reset();
    },
    frame(seconds, width, height, lean) {
      if (root.hidden || seconds <= 0) return;
      sum += seconds;
      count++;
      worst = Math.max(worst, seconds);
      if (sum < 0.5) return;
      fps.textContent = `${Math.round(count / sum)} FPS`;
      low.textContent = `Low ${Math.round(1 / worst)}`;
      size.textContent = `${width} × ${height}`;
      detail.textContent = `Detail ${3 - lean}/3`;
      reset();
    }
  };
}
