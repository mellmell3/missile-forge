import { attitude, fromDrag, fromTilt, keyAxis, stepKey, type Steer } from '../core/steering.ts';
import type { Steering } from '../core/save.ts';

export interface Input {
  mode: Steering;
  /** Nullpunkt neu setzen (bei jedem Abschuss) */
  reset(): void;
  read(dt: number): Steer;
  /** Bremstaste gehalten; nach letGo() erst wieder, wenn sie neu gedrückt wird */
  readonly brake: boolean;
  letGo(): void;
  /** true, sobald seit reset() gesteuert wurde */
  readonly used: boolean;
  /** Finger auf dem Bild: Aufsetzpunkt und jetziger Punkt, sonst null */
  readonly stick: { x0: number; y0: number; x: number; y: number } | null;
}

export const STICK_RADIUS = 78;
/** So weit muss ein Finger wandern, bevor er das Neigen übersteuert */
const TILT_SLACK = 12;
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
  /** alle Finger (oder die gedrückte Maustaste) auf dem Bild; der erste steuert */
  const touches = new Map<number, { x: number; y: number }>();
  let pointer: number | null = null;
  let stick: Input['stick'] = null;
  let moved = false;
  let used = false;
  let clock = 0;
  const down = new Set<string>();
  const brakes = new Set<string>();
  const keys = { x: keyAxis(), y: keyAxis() };
  let lay: { roll: number; pitch: number } | null = null;
  let zero: { roll: number; pitch: number } | null = null;

  const take = (id: number, at: { x: number; y: number }) => {
    pointer = id;
    stick = { x0: at.x, y0: at.y, x: at.x, y: at.y };
    moved = false;
  };
  surface.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const at = { x: e.clientX, y: e.clientY };
    touches.set(e.pointerId, at);
    if (pointer === null) take(e.pointerId, at);
    try { surface.setPointerCapture(e.pointerId); } catch { /* Finger schon weg */ }
  });
  surface.addEventListener('pointermove', (e) => {
    const at = touches.get(e.pointerId);
    if (!at) return;
    at.x = e.clientX;
    at.y = e.clientY;
    if (e.pointerId !== pointer || !stick) return;
    stick.x = at.x;
    stick.y = at.y;
    // Aufsetzpunkt zieht nach, damit Gegensteuern sofort wirkt
    const dx = stick.x - stick.x0;
    const dy = stick.y - stick.y0;
    const len = Math.hypot(dx, dy);
    if (len > TILT_SLACK) moved = true;
    const over = len - STICK_RADIUS;
    if (over > 0) {
      const k = over / (over + STICK_RADIUS);
      stick.x0 += dx * k;
      stick.y0 += dy * k;
    }
  });
  const lift = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    if (e.pointerId !== pointer) return;
    pointer = null;
    stick = null;
    // liegt noch ein Finger auf, steuert er von dort weiter, wo er ist
    for (const [id, at] of touches) {
      take(id, at);
      break;
    }
  };
  surface.addEventListener('pointerup', lift);
  surface.addEventListener('pointercancel', lift);
  window.addEventListener('keydown', (e) => {
    // Cmd+A und Ähnliches gehört dem Browser
    if (KEYS[e.code] && !e.metaKey && !e.ctrlKey && !e.altKey) down.add(e.code);
    // Leertaste auf einem Knopf drückt den Knopf
    if (!e.repeat && (e.code.startsWith('Shift') || (e.code === 'Space' && !(document.activeElement instanceof HTMLButtonElement)))) brakes.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    // Auf dem Mac fehlt nach Cmd+Taste das Loslassen der Taste.
    if (e.key === 'Meta') { down.clear(); brakes.clear(); }
    down.delete(e.code);
    brakes.delete(e.code);
  });
  window.addEventListener('blur', () => { down.clear(); brakes.clear(); });
  window.addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    lay = attitude(e.beta, e.gamma, screen.orientation?.angle ?? 0);
  });

  /** Führt der Finger gerade? Beim Neigen erst, wenn er wirklich zieht. */
  const dragging = () => !!stick && (input.mode === 'finger' || moved);

  const input: Input = {
    mode: 'finger',
    reset() {
      zero = null;
      used = false;
      clock = 0;
      brakes.clear();
    },
    get brake() { return brakes.size > 0; },
    letGo: () => brakes.clear(),
    read(dt) {
      clock += dt;
      let kx = 0;
      let ky = 0;
      for (const code of down) {
        kx += KEYS[code]![0];
        ky += KEYS[code]![1];
      }
      kx = stepKey(keys.x, kx, dt);
      ky = stepKey(keys.y, ky, dt);
      let s: Steer = { x: 0, y: 0 };
      if (stick && dragging()) s = fromDrag(stick.x - stick.x0, stick.y - stick.y0, STICK_RADIUS);
      else if (input.mode === 'tilt' && lay) {
        zero ??= { ...lay };
        s = fromTilt(lay, zero);
      }
      // kurz warten, sonst verschwindet der Hinweis, bevor ihn jemand liest
      if (clock > 1.2 && (Math.abs(s.x) + Math.abs(s.y) > 0.05 || down.size)) used = true;
      return { x: Math.max(-1, Math.min(1, s.x + kx)), y: Math.max(-1, Math.min(1, s.y + ky)) };
    },
    get used() { return used; },
    get stick() { return dragging() ? stick : null; }
  };
  return input;
}
