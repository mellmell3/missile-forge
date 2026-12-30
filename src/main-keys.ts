/** Tasten, Maus und Finger ausserhalb des Lenkens */
import type { Save } from './core/save.ts';
import type { Contact } from './core/watch.ts';
import type { createBattle } from './game/battle.ts';
import type { createHomecoming } from './game/homing.ts';
import type { createLauncher } from './game/launch.ts';
import type { createMoonshot } from './game/moonshot.ts';
import type { createPhoto } from './game/photo.ts';
import type { createSnatch } from './game/snatch.ts';
import type { App } from './main-types.ts';
import type { Hangar } from './models/hangar.ts';
import type { createBaseSheet } from './ui/base.ts';
import type { createCentral } from './ui/central.ts';
import type { createChart } from './ui/chart.ts';
import { typing } from './ui/dom.ts';
import type { createProjector } from './ui/film.ts';
import type { createHangarSheet } from './ui/hangar.ts';
import type { createHud } from './ui/hud.ts';
import type { createLaunchHud } from './ui/launch.ts';
import type { Bench } from './ui/panel.ts';
import type { createPhotoBar } from './ui/photo.ts';
import type { createRate } from './ui/rate.ts';
import type { createReady } from './ui/ready.ts';
import type { createRecon } from './ui/recon.ts';
import type { createRefit } from './ui/refit.ts';
import type { createResearch } from './ui/research.ts';
import type { createSnatchHud } from './ui/snatch.ts';
import type { createLoudness } from './ui/volume.ts';

/** Tasten, Maus und Finger ausserhalb des Lenkens */
export function createKeys({
  app, save, canvas, battle, launcher, launchHud, moonshot, homing, snatch, snatchHud, central, recon, research, projector,
  refit, ready, chart, hangarSheet, baseSheet, photo, photoBar, loudness, rate, hud, setVolume, toggleSound, togglePhoto, toHangar,
  toWorkshop, finish, room, build
}: {
  app: App; save: Save; canvas: HTMLCanvasElement; battle: ReturnType<typeof createBattle>; launcher: ReturnType<typeof createLauncher>;
  launchHud: ReturnType<typeof createLaunchHud>; moonshot: ReturnType<typeof createMoonshot>; homing: ReturnType<typeof createHomecoming>;
  snatch: ReturnType<typeof createSnatch>; snatchHud: ReturnType<typeof createSnatchHud>; central: ReturnType<typeof createCentral>;
  recon: ReturnType<typeof createRecon>; research: ReturnType<typeof createResearch>; projector: ReturnType<typeof createProjector>;
  refit: ReturnType<typeof createRefit>; ready: ReturnType<typeof createReady>; chart: ReturnType<typeof createChart>; hangarSheet: ReturnType<typeof createHangarSheet>;
  baseSheet: ReturnType<typeof createBaseSheet>; photo: ReturnType<typeof createPhoto>; photoBar: ReturnType<typeof createPhotoBar>;
  loudness: ReturnType<typeof createLoudness>; rate: ReturnType<typeof createRate>; hud: ReturnType<typeof createHud>;
  setVolume(v: number): void; toggleSound(): void; togglePhoto(): void; toHangar(): void; toWorkshop(): void; finish(): void;
  /** Werkbank, Dienst, Ziel aus der Zentrale und Halle in diesem Augenblick */
  room(): { bench: Bench; planning: boolean; contact: Contact | null; hall: Hangar | null };
  build(): { back(): boolean };
}) {
  /** Buchstaben nach der Beschriftung: Auf Schweizer Tastaturen liegen Y und Z anders als der Code sagt */
  const codeOf = (e: KeyboardEvent): string => (/^[a-z]$/i.test(e.key) ? `Key${e.key.toUpperCase()}` : e.code);
  window.addEventListener('keydown', (e) => {
    // wer einen Namen tippt, bedient nicht das Spiel
    if (typing(e)) return;
    if (['+', '=', '-'].includes(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setVolume(Math.min(1, Math.max(0, Math.round(((save.sound ? save.volume : 0) + (e.key === '-' ? -0.1 : 0.1)) * 20) / 20)));
      loudness.show(save.sound, save.volume);
      return e.preventDefault();
    }
    if (e.key === '0' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return rate.toggle();
    if (research.open) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey && research.key(e)) e.preventDefault();
      return;
    }
    if (projector.open) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey && projector.key(codeOf(e))) e.preventDefault();
      return;
    }
    if (refit.open) {
      if (refit.key(codeOf(e))) e.preventDefault();
      return;
    }
    if (ready.open) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey && ready.key(codeOf(e))) e.preventDefault();
      return;
    }
    if (chart.open) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey && chart.key(codeOf(e))) e.preventDefault();
      return;
    }
    if (app.screen === 'hangar') {
      if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && hangarSheet.key(codeOf(e))) e.preventDefault();
      return;
    }
    if (app.screen === 'workshop' && e.key === 'Escape' && !e.repeat && build().back()) return;
    if (app.screen === 'workshop' && !room().planning && room().bench === 'missiles' && e.key.toLowerCase() === 'h' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return toHangar();
    if (app.screen === 'workshop' && e.key.toLowerCase() === 'n' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return chart.show();
    if (app.screen === 'workshop' && e.key.toLowerCase() === 'o' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return ready.show();
    if (app.screen === 'workshop' && e.key.toLowerCase() === 'r' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) return research.show();
    if (app.screen === 'base' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && baseSheet.key(e.code)) return e.preventDefault();
    if (photo.active) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyF')) togglePhoto();
      else if (!e.repeat && (e.code === 'Enter' || (e.code === 'Space' && !(document.activeElement instanceof HTMLButtonElement)))) app.snap = true;
      else if (/^Digit[1-3]$/.test(e.code)) photoBar.root.querySelectorAll<HTMLButtonElement>('.tints button')[+e.code.slice(5) - 1]!.click();
      else if (!photo.key(e.code, true)) return;
      return e.preventDefault();
    }
    if (e.code === 'KeyF' && (app.screen === 'battle' || app.screen === 'launch' || app.screen === 'air' || app.screen === 'home') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !recon.open) return togglePhoto();
    if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) toggleSound();
    if (app.screen === 'central' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && central.key(codeOf(e))) return e.preventDefault();
    if (app.screen === 'home' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const button = launchHud.root.hidden ? null : launchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
      if (button) {
        if (e.repeat) return;
        if (e.code === 'Enter' || e.code === 'Space') button.click();
        else if (e.code === 'Escape') toWorkshop();
        else return;
      } else if (e.code === 'Escape' && !e.repeat) homing.skip();
      else if (e.repeat || !homing.key(e.code, true)) return;
      e.preventDefault();
      return;
    }
    if (app.screen === 'air' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const button = snatchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
      if (button && (e.code === 'Enter' || e.code === 'Space')) { if (!e.repeat) button.click(); }
      else if (e.code === 'Escape' && !e.repeat) button ? toWorkshop() : snatch.skip();
      else if (!snatch.key(e.code, true)) return;
      return e.preventDefault();
    }
    if (app.screen === 'moon' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const button = launchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
      if (!moonshot.active && button && (e.code === 'Enter' || e.code === 'Space')) button.click();
      else if (e.code === 'Escape' && moonshot.active) moonshot.skip();
      else if (!moonshot.key(e.code, true)) return;
      return e.preventDefault();
    }
    if (app.screen === 'launch' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const button = launchHud.root.querySelector<HTMLButtonElement>('[data-primary]');
      if (button && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (!e.repeat) button.click();
        return;
      }
      if (!e.repeat && launcher.key(e.code, true)) e.preventDefault();
      else if (e.repeat && ['Space', 'Enter'].includes(e.code)) e.preventDefault();
      return;
    }
    if (app.screen !== 'battle' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!(document.activeElement instanceof HTMLButtonElement && ['Space', 'Enter'].includes(e.code)) && recon.key(e.code)) return e.preventDefault();
    if (recon.open && e.code !== 'Escape') return;
    if (e.code === 'KeyC') battle.toggleCamera();
    if (/^Digit[1-9]$/.test(e.code)) hud.root.querySelectorAll<HTMLButtonElement>('.rack button')[+e.code.slice(5) - 1]?.click();
    // aus der Zentrale nicht: dort würde Esc die Rakete sprengen
    if (e.code === 'Escape' && !room().contact) return finish();
    if ((e.code === 'Space' || e.code === 'Enter') && !(document.activeElement instanceof HTMLButtonElement)) {
      const button = hud.root.querySelector<HTMLButtonElement>('[data-primary]');
      if (button) button.click();
      else if (!app.paused) battle.dropNow();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (photo.active) return void photo.key(e.code, false);
    if (app.screen === 'moon') moonshot.key(e.code, false);
    if (app.screen === 'air') snatch.key(e.code, false);
    if (app.screen === 'home') homing.key(e.code, false);
    if (app.screen !== 'launch') return;
    launcher.key(e.code, false);
    // sonst drückt die Leertaste zusätzlich den Knopf, der gerade den Fokus hat
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('blur', () => { launcher.release(); moonshot.release(); snatch.release(); homing.release(); photo.release(); });
  // Beim Start dreht Ziehen die Kamera, im Hangar das Flugzeug; das Mausrad holt heran
  let grab: { id: number; x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { if (app.screen === 'launch' || app.screen === 'hangar' || photo.active) grab = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    (photo.active ? photo : app.screen === 'hangar' ? room().hall! : launcher).drag(e.clientX - grab.x, e.clientY - grab.y);
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, () => (grab = null));
  canvas.addEventListener('wheel', (e) => {
    if (app.screen !== 'launch' && app.screen !== 'hangar' && !photo.active) return;
    e.preventDefault();
    const by = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.003);
    if (photo.active) photo.zoom(by);
    else if (app.screen === 'hangar') room().hall!.zoom(by, e.clientX);
    else launcher.zoom(by);
  }, { passive: false });
  // Basis: Gebäude unter dem Zeiger leuchtet auf, ein Klick führt hinein
  canvas.addEventListener('pointermove', (e) => { if (app.screen === 'base' && e.pointerType !== 'touch') baseSheet.hover(e.clientX, e.clientY); });
  canvas.addEventListener('pointerleave', () => { if (app.screen === 'base') baseSheet.leave(); });
  canvas.addEventListener('click', (e) => { if (app.screen === 'base') baseSheet.click(e.clientX, e.clientY); });
  // Kurz tippen wirft die Rakete sofort ab; Ziehen nicht, damit man schon vorher den Finger auflegen kann.
  let tap: { id: number; x: number; y: number; t: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => (tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }));
  canvas.addEventListener('pointerup', (e) => {
    if (app.screen !== 'battle' || app.paused || photo.active || room().contact || e.pointerId !== tap?.id) return;
    if (e.timeStamp - tap.t < 260 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) battle.phase === 'recon' ? recon.shutter() : battle.dropNow();
  });
}
