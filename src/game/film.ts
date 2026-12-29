/**
 * Bordkamera: hält von jedem gezeigten Bild sechzehnmal in der Sekunde eine kleine Kopie fest, wie die Schusskameras von damals.
 * Zwei Bögen wechseln sich ab: Auf einem läuft die Aufnahme im Kreis, auf dem anderen liegt der beste Treffer des Einsatzes.
 */
export const FRAME = { w: 384, h: 216 } as const;
const COLS = 7;
const COUNT = 84;
const RATE = 16;
const BEFORE = 2.8;
const AFTER = 2.2;

export interface Film {
  sheet: HTMLCanvasElement;
  /** Bilder in der Reihenfolge der Aufnahme: Platz im Bogen und Zeit in s, 0 = Treffer */
  frames: readonly { x: number; y: number; t: number }[];
  /** Ziel, für die Klappe */
  target: string;
  sunk: boolean;
}
export interface Reel {
  /** neuer Einsatz: alter Film weg */
  begin(): void;
  /** direkt nach dem Zeichnen rufen, sonst ist die Leinwand schon wieder leer; now in s */
  shoot(from: HTMLCanvasElement, now: number): void;
  /** Treffer; je höher score, desto eher wird er behalten */
  hit(score: number, target: string, sunk: boolean): void;
  /** bester Treffer; schliesst eine laufende Aufnahme ab */
  take(): Film | null;
}

/** Ausschnitt im Seitenverhältnis des Films aus der Mitte */
export const crop = (w: number, h: number): readonly [number, number, number, number] => {
  const wide = Math.min(w, (h * FRAME.w) / FRAME.h);
  const high = (wide * FRAME.h) / FRAME.w;
  return [(w - wide) / 2, (h - high) / 2, wide, high];
};

export function createReel(): Reel {
  const make = (): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = COLS * FRAME.w;
    c.height = Math.ceil(COUNT / COLS) * FRAME.h;
    return c;
  };
  let sheets: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
  let times: number[] = [];
  let next = 0;
  let last = -1;
  let running: { at: number; until: number; score: number; target: string; sunk: boolean } | null = null;
  let best: { film: { sunk: boolean } & Omit<Film, 'sunk'>; score: number } | null = null;
  /** letzter Treffer, auf der Uhr der Aufnahme */
  let struck = -99;

  const develop = (): void => {
    if (!running || !sheets) return;
    const { at, until, score, target, sunk } = running;
    running = null;
    if (best && best.score >= score) return;
    const frames = times
      .map((t, i) => ({ x: (i % COLS) * FRAME.w, y: Math.floor(i / COLS) * FRAME.h, t: t - at }))
      .filter((f) => f.t >= -BEFORE && f.t <= until - at + 0.2)
      .sort((a, b) => a.t - b.t);
    if (frames.length < 8) return;
    best = { score, film: { sheet: sheets[0], frames, target, sunk } };
    // der andere Bogen ist frei für die nächste Aufnahme
    sheets = [sheets[1], sheets[0]];
    times = [];
    next = 0;
  };
  return {
    begin() {
      running = best = null;
      times = [];
      next = 0;
      last = -1;
      struck = -99;
    },
    shoot(from, now) {
      if (now - last < 1 / RATE - 0.004 && now >= last) return;
      last = now;
      if (running && now > running.until) develop();
      sheets ??= [make(), make()];
      const g = sheets[0].getContext('2d', { alpha: false })!;
      g.drawImage(from, ...crop(from.width, from.height), (next % COLS) * FRAME.w, Math.floor(next / COLS) * FRAME.h, FRAME.w, FRAME.h);
      times[next] = now;
      next = (next + 1) % COUNT;
    },
    hit(score, target, sunk) {
      if (last < 0) return;
      // läuft das Schiff erst danach voll, gehört das zum selben Film
      if (sunk && !running && best && last - struck < 9) {
        best.score = Math.max(best.score, score);
        best.film.sunk = true;
        return;
      }
      struck = last;
      // Salve: weitere Treffer verlängern dieselbe Aufnahme
      if (running) Object.assign(running, { until: last + AFTER, score: Math.max(running.score, score), sunk: running.sunk || sunk });
      else running = { at: last, until: last + AFTER, score, target, sunk };
    },
    take() {
      develop();
      return best?.film ?? null;
    }
  };
}

/** Vorführung: Aufnahmezeit nach s Sekunden; um den Treffer herum läuft der Film langsam */
const SLOW = [-0.55, 1.1] as const;
const CRAWL = 0.32;
export function clockAt(from: number, to: number, s: number): number {
  const a = Math.min(to, Math.max(from, SLOW[0]));
  const b = Math.min(to, Math.max(a, SLOW[1]));
  if (s < a - from) return from + s;
  const crawl = (b - a) / CRAWL;
  if (s < a - from + crawl) return a + (s - (a - from)) * CRAWL;
  return Math.min(to, b + (s - (a - from) - crawl));
}
export const lengthOfShow = (from: number, to: number): number => {
  const a = Math.min(to, Math.max(from, SLOW[0]));
  const b = Math.min(to, Math.max(a, SLOW[1]));
  return a - from + (b - a) / CRAWL + (to - b);
};
