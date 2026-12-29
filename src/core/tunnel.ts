/**
 * Windkanal: Die Rakete hängt in ihrem Schwerpunkt und kann nicken. Der Wind richtet sie aus oder wirft sie herum.
 * Kippen, Zug zur Seite, Widerstand und Bruch kommen aus denselben Zahlen wie im Flug; hier steht nur, wie sie schwingt.
 */
import { dragOf, dragTilt, itemAt, legsOf, lengthOf, sameSpot, type Design, type Snap, type Spot } from './design.ts';
import { holdOf } from './faults.ts';
import { partById } from './parts.ts';

/** Anschlag des Gelenks in rad, so weit kippt auch der Ständer */
export const STOP = (50 * Math.PI) / 180;
/** Wind in m/s: kleinste und grösste Stufe, Schallgeschwindigkeit */
export const WIND = { min: 60, max: 620, step: 10 } as const;
export const SOUND = 340;
/** bei diesem Wind gelten die Zahlen unten */
const FULL = 300;

/** Was der Wind über eine Rakete wissen muss */
export interface Model {
  /** Steifigkeit: unter 0 dreht der Wind sie herum */
  hold: number;
  /** Ruhelage durch einseitige Teile, als Drehmoment; oben = plus */
  lean: number;
  /** grosse Raketen schwingen langsamer */
  size: number;
  /** eigenes Tempo in m/s, damit bläst der Kanal zuerst */
  cruise: number;
  /** Querbeschleunigung in m/s² bei vollem Einschlag und eigenem Tempo */
  bend: number;
  snap: Snap | null;
  /** Widerstandsfläche und wer sie macht, grösste zuerst; Anteil 0…1 */
  drag: number;
  shares: readonly { name: string; spot: Spot | null; share: number }[];
}
export function modelOf(design: Design): Model | null {
  if (!design.length) return null;
  const leg = legsOf(design)[0]!;
  const smart = design.some((s) => partById(s.id)!.kind === 'brain');
  const items = dragOf(design);
  const drag = items.reduce((n, q) => n + q.drag, 0);
  // gleiche Teile zusammen, damit die Liste kurz bleibt
  const by = new Map<string, { spot: Spot | null; sum: number }>();
  for (const { spot, drag: d } of items) {
    const name = spot ? partById(itemAt(design, spot)!.id)!.name : 'No nose';
    const was = by.get(name);
    if (was) was.sum += d;
    else by.set(name, { spot, sum: d });
  }
  const shares = [...by].map(([name, { spot, sum }]) => ({ name, spot, share: drag ? sum / drag : 0 })).sort((a, b) => b.share - a.share);
  const speed = leg.speed || 160;
  return {
    hold: holdOf(leg.balance.margin, smart), lean: dragTilt(design)?.y ?? 0, size: Math.max(0.5, lengthOf(design) / 3.5),
    cruise: Math.min(WIND.max, Math.max(WIND.min, Math.round(speed / WIND.step) * WIND.step)),
    bend: speed * Math.max(12, leg.agility) * (Math.PI / 180), snap: leg.snap ?? null, drag, shares
  };
}
/** Luftwiderstand in Newton; am Anschlag steht sie breit im Wind */
export const dragForce = (m: Model, wind: number, angle: number): number => 0.5 * 1.2 * wind * wind * m.drag * 0.11 * (1 + 7 * Math.sin(angle) ** 2);

export interface Swing {
  time: number;
  /** Nase hoch = plus, in rad */
  angle: number;
  rate: number;
  /** Wind jetzt in m/s; läuft dem Regler nach */
  wind: number;
  /** jemand hält sie fest */
  held: boolean;
  /** abgerissen */
  torn: boolean;
}
export const newSwing = (): Swing => ({ time: 0, angle: 0, rate: 0, wind: 0, held: false, torn: false });
/** Unruhe der Luft: immer gleich, damit ein Versuch wiederholbar ist */
const gust = (t: number) => 0.5 * Math.sin(t * 1.7) + 0.3 * Math.sin(t * 4.1 + 1) + 0.2 * Math.sin(t * 9.7 + 2);
const STIFF = 30;
const LEAN = 0.75;
/** Ein Schritt; 'bang' = an den Anschlag geschlagen, 'snap' = etwas ist abgerissen */
export function stepSwing(s: Swing, m: Model, goal: number, dt: number): 'bang' | 'snap' | null {
  let event: 'bang' | 'snap' | null = null;
  const n = Math.max(1, Math.ceil(dt / 0.004));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.time += h;
    s.wind += Math.max(-420 * h, Math.min(260 * h, goal - s.wind));
    const q = (s.wind / FULL) ** 2;
    if (s.held) s.rate = 0;
    else {
      const push = (-STIFF * Math.max(-3, Math.min(6, m.hold)) * Math.sin(s.angle) + LEAN * m.lean + 0.9 * gust(s.time)) * q;
      s.rate += ((push / m.size) - (0.5 + 1.7 * Math.sqrt(q)) * s.rate) * h;
      s.angle += s.rate * h;
      if (Math.abs(s.angle) > STOP) {
        s.angle = Math.sign(s.angle) * STOP;
        if (s.rate * s.angle > 0) {
          if (Math.abs(s.rate) > 0.7) event ??= 'bang';
          s.rate *= -0.28;
        }
      }
    }
    if (!s.torn && m.snap && loadOf(s, m) > m.snap.limit) {
      s.torn = true;
      event = 'snap';
    }
  }
  return event;
}
/** Querlast jetzt in m/s²: bei 25 Grad und eigenem Tempo so viel wie in der härtesten Kurve */
export const loadOf = (s: Pick<Swing, 'angle' | 'wind'>, m: Pick<Model, 'bend' | 'cruise'>): number => (m.bend * (s.wind / m.cruise) ** 2 * Math.abs(Math.sin(s.angle))) / Math.sin((25 * Math.PI) / 180);
/** Ruhelage in rad; null = sie bleibt nirgends stehen */
export const restOf = (m: Model): number | null => {
  const k = (LEAN * m.lean) / (STIFF * Math.min(6, m.hold));
  return m.hold <= 0 || Math.abs(k) >= Math.sin(STOP) ? null : Math.asin(k);
};
/** Teile, die beim Bruch wegfliegen: der Seitenstapel oder die leichtere Hälfte */
export function tornOff(design: Design, snap: Snap): (spot: Spot) => boolean {
  const { spot } = snap;
  if (spot.fin !== undefined) return (q) => q.section === spot.section && q.fin === spot.fin && (q.sub !== undefined || sameSpot({ section: q.section, fin: q.fin! }, { section: spot.section, fin: spot.fin! }));
  const front = lengthOf(design.slice(0, spot.section)) < lengthOf(design.slice(spot.section + 1));
  return (q) => (front ? q.section < spot.section : q.section > spot.section);
}
