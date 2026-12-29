/** Tonknopf mit Lautstärke: ein Klick schaltet stumm, der Regler klappt darunter auf */
import './volume.css';
import { h, icons } from './dom.ts';

export interface VolumeHooks {
  /** ein oder aus; volume 0…1 */
  state(): { on: boolean; volume: number };
  toggle(): void;
  /** 0 = stumm */
  set(volume: number): void;
}
export interface VolumeControl { root: HTMLElement; draw(): void }

export function createVolume(hooks: VolumeHooks): VolumeControl {
  const button = h('button.round', { type: 'button', onclick: () => { hooks.toggle(); draw(); } });
  const slider = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': 'Volume' });
  const value = h('b');
  slider.oninput = () => { hooks.set(+slider.value / 100); draw(); };
  // danach gehören die Tasten wieder dem Spiel
  slider.onpointerup = () => slider.blur();
  const root = h('div.volume', null, button, h('div.level', null, h('label', null, slider, value)));
  let was = '';
  function draw(): void {
    const { on, volume } = hooks.state();
    const level = on ? Math.round(volume * 100) : 0;
    if (was === `${on} ${level}`) return;
    was = `${on} ${level}`;
    button.replaceChildren(on ? icons.sound() : icons.mute());
    button.setAttribute('aria-label', on ? 'Sound off' : 'Sound on');
    slider.value = String(level);
    slider.style.setProperty('--at', `${level}%`);
    value.textContent = on ? String(level) : 'Off';
  }
  draw();
  return { root, draw };
}

/** kurze Anzeige, wenn die Lautstärke mit einer Taste geändert wird */
export function createLoudness(): { root: HTMLElement; show(on: boolean, volume: number): void } {
  const bar = h('i');
  const value = h('b');
  const icon = h('span');
  const root = h('div.loudness', { 'aria-live': 'polite' }, icon, h('span.gauge-line', null, bar), value);
  let timer = 0;
  return {
    root,
    show(on, volume) {
      const level = on ? Math.round(volume * 100) : 0;
      icon.replaceChildren(on ? icons.sound() : icons.mute());
      bar.style.width = `${level}%`;
      value.textContent = on ? String(level) : 'Off';
      root.dataset.on = '';
      clearTimeout(timer);
      timer = window.setTimeout(() => delete root.dataset.on, 1100);
    }
  };
}
