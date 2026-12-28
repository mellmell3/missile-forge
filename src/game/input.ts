import { attitude, fromDrag, fromMouse, fromTilt, type Steer } from '../core/steering.ts';
import type { Steering } from '../core/save.ts';

export interface Input {
  mode: Steering;
  /** Nullpunkt neu setzen (bei jedem Abschuss) */
  reset(): void;
  read(dt: number): Steer;
  /** true, sobald seit reset() gesteuert wurde */
  readonly used: boolean;
  /** Finger auf dem Bild: Aufsetzpunkt und jetziger Punkt, sonst null */
  readonly stick: { x0: number; y0: number; x: number; y: number } | null;
}

export const STICK_RADIUS = 78;
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1]
};

type TiltEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

/** Muss direkt aus einem Tippen kommen (iOS fragt dann um Erlaubnis). */
export async function allowTilt(): Promise<boolean> {
  if (!('DeviceOrientationEvent' in window) || !window.isSecureContext) return false;
  const ask = (DeviceOrientationEvent as TiltEvent).requestPermission;
  if (!ask) return true;
  try {
    return (await ask.call(DeviceOrientationEvent)) === 'granted';
  } catch {
    return false;
  }
}

export function createInput(surface: HTMLElement): Input {
  let pointer: number | null = null;
  let stick: Input['stick'] = null;
  let mouse: { x: number; y: number } | null = null;
  let used = false;
  const down = new Set<string>();
  const keys = { x: 0, y: 0 };
  let lay: { roll: number; pitch: number } | null = null;
  let zero: { roll: number; pitch: number } | null = null;

  surface.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || pointer !== null) return;
    pointer = e.pointerId;
    stick = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    mouse = null;
    try { surface.setPointerCapture(e.pointerId); } catch { /* Finger schon weg */ }
  });
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
    else if (e.pointerId === pointer && stick) {
      stick.x = e.clientX;
      stick.y = e.clientY;
      // Aufsetzpunkt zieht nach, damit Gegensteuern sofort wirkt
      const dx = stick.x - stick.x0;
      const dy = stick.y - stick.y0;
      const over = Math.hypot(dx, dy) - STICK_RADIUS;
      if (over > 0) {
        const k = over / (over + STICK_RADIUS);
        stick.x0 += dx * k;
        stick.y0 += dy * k;
      }
    }
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    stick = null;
  };
  surface.addEventListener('pointerup', lift);
  surface.addEventListener('pointercancel', lift);
  document.addEventListener('mouseleave', () => (mouse = null));
  window.addEventListener('keydown', (e) => { if (KEYS[e.code]) down.add(e.code); });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
  window.addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    lay = attitude(e.beta, e.gamma, screen.orientation?.angle ?? 0);
  });

  const input: Input = {
    mode: 'finger',
    reset() {
      zero = null;
      used = false;
      mouse = null;
    },
    read(dt) {
      let kx = 0;
      let ky = 0;
      for (const code of down) {
        kx += KEYS[code]![0];
        ky += KEYS[code]![1];
      }
      const ease = 1 - Math.exp(-dt / 0.09);
      keys.x += (Math.max(-1, Math.min(1, kx)) - keys.x) * ease;
      keys.y += (Math.max(-1, Math.min(1, ky)) - keys.y) * ease;
      let s: Steer = { x: 0, y: 0 };
      if (stick) s = fromDrag(stick.x - stick.x0, stick.y - stick.y0, STICK_RADIUS);
      else if (input.mode === 'tilt' && lay) {
        zero ??= { ...lay };
        s = fromTilt(lay, zero);
      } else if (mouse && !down.size) s = fromMouse(mouse.x, mouse.y, innerWidth, innerHeight);
      if (Math.abs(s.x) + Math.abs(s.y) > 0.05 || down.size) used = true;
      return { x: Math.max(-1, Math.min(1, s.x + keys.x)), y: Math.max(-1, Math.min(1, s.y + keys.y)) };
    },
    get used() { return used; },
    get stick() { return stick; }
  };
  return input;
}
