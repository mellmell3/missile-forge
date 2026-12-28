/** Rumpfform aus Spanten: s = 0 Heck … 1 Bug. Eine Quelle für Netz, Trefferkästen, Schatten und Bruchstelle. */
import { Builder, clamp, mix, type V3 } from './ship-build.ts';

type Curve = (s: number) => number;

/** Knoten der Spantform von unten (Kiel) nach oben (Oberkante Bordwand) */
export interface Node {
  y: Curve;
  /** halbe Breite in Metern */
  w: Curve;
  /** Verlauf vom Knoten darunter bis hier: 0…1 → 0…1 */
  curve?: (t: number, s: number) => number;
  /** harte Kante (Knick) */
  crease?: boolean;
  /** Reihen bis hierher */
  rows?: number;
}

export interface HullSpec {
  length: number;
  nodes: readonly Node[];
  /** Vorsteven: x-Versatz in der Höhe y (0 = ganz vorn, negativ = zurück) */
  stem: (y: number) => number;
  /** Heckspiegel: x-Versatz in der Höhe y */
  stern?: (y: number) => number;
  /** Decksflächen; edge = Abstand zur Bordwand (Dicke des Schanzkleids) */
  decks: readonly DeckSpec[];
  stations?: number;
  /** Öffnung im Heckspiegel (Heckrampe): halbe Breite, ab Höhe y */
  gate?: { half: number; y: number };
}
export interface DeckSpec {
  s0: number;
  s1: number;
  y: Curve;
  edge?: number;
  /** ausgesparte Mitte (Heckrampe), halbe Breite */
  hole?: number;
  cells?: number;
  paint?: () => void;
}

const TABLE = 160;

export class Hull {
  readonly spec: HullSpec;
  private readonly tab: { s: number; sheer: number; deck: number; keel: number }[] = [];

  constructor(spec: HullSpec) {
    this.spec = spec;
    for (let i = 0; i <= TABLE; i++) {
      const s = i / TABLE;
      this.tab.push({ s, sheer: this.sheer(s), deck: this.deck(s), keel: this.keel(s) });
    }
  }

  keel(s: number): number {
    return this.spec.nodes[0]!.y(s);
  }
  sheer(s: number): number {
    return this.spec.nodes[this.spec.nodes.length - 1]!.y(s);
  }
  deck(s: number): number {
    const d = this.spec.decks.find((q) => s >= q.s0 - 1e-6 && s <= q.s1 + 1e-6) ?? this.spec.decks[0]!;
    return d.y(s);
  }

  /** Lage einer Spante; Steven und Heck laufen nur an den Enden schräg */
  x(s: number, y: number): number {
    const L = this.spec.length;
    const front = clamp((s - 0.72) / 0.28, 0, 1);
    const back = clamp((0.14 - s) / 0.14, 0, 1);
    return -L / 2 + s * L + front * front * this.spec.stem(y) + back * back * (this.spec.stern?.(y) ?? 0);
  }

  /** Umkehrung von x() */
  station(x: number, y: number): number {
    let s = clamp(x / this.spec.length + 0.5, 0, 1);
    for (let i = 0; i < 6; i++) s = clamp(s + (x - this.x(s, y)) / this.spec.length, 0, 1);
    return s;
  }

  /** halbe Breite in der Höhe y */
  half(s: number, y: number): number {
    const n = this.spec.nodes;
    for (let i = 1; i < n.length; i++) {
      const y1 = n[i]!.y(s);
      if (y <= y1 || i === n.length - 1) {
        const y0 = n[i - 1]!.y(s);
        const t = clamp((y - y0) / Math.max(1e-4, y1 - y0), 0, 1);
        return mix(n[i - 1]!.w(s), n[i]!.w(s), n[i]!.curve?.(t, s) ?? t);
      }
    }
    return 0;
  }

  /** Spant als Linie vom Kiel bis zur Oberkante (Steuerbord) */
  section(x: number, steps = 7): V3[] {
    const s0 = this.station(x, 0);
    const out: V3[] = [];
    const n = this.spec.nodes;
    for (let i = 1; i < n.length; i++) {
      const [y0, y1] = [n[i - 1]!.y(s0), n[i]!.y(s0)];
      if (y1 - y0 < 1e-3) continue;
      for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
        const y = mix(y0, y1, k / steps);
        out.push([x, y, this.half(this.station(x, y), y)]);
      }
    }
    return out;
  }

  /** Abstand zu Deck und Schanzkleid (für weiche Schatten); draussen gross */
  ground = (x: number, y: number, z: number): number => {
    const f = clamp(x / this.spec.length + 0.5, 0, 1) * TABLE;
    const row = this.tab[Math.round(f)]!;
    if (y < row.deck - 1.2 || y > row.deck + 9) return 99;
    const w = this.half(row.s, Math.min(y, row.sheer));
    const side = w - Math.abs(z);
    if (side < 0) return 99;
    return y < row.sheer - 0.05 ? Math.min(y - row.deck, side) : y - row.deck;
  };

  /** Bordwand beidseits, Heckspiegel, Decks, Schanzkleid */
  build(b: Builder, paint: { side: () => void; inner?: () => void; cap?: () => void; deck: () => void }): void {
    const spec = this.spec;
    const count = spec.stations ?? 56;
    // am Bug dichter, damit der Steven rund wird
    const at: number[] = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      at.push(clamp(t * 0.72 + 0.28 * (1 - (1 - t) ** 2), 0, 1));
    }
    paint.side();
    // Reihen zu Bändern zusammenfassen, an harten Kanten trennen
    const bands: { node: number; t: number }[][] = [[]];
    for (let i = 1; i < spec.nodes.length; i++) {
      const rows = spec.nodes[i]!.rows ?? 5;
      const band = bands[bands.length - 1]!;
      for (let k = band.length ? 1 : 0; k <= rows; k++) band.push({ node: i, t: k / rows });
      if (spec.nodes[i]!.crease && i < spec.nodes.length - 1) bands.push([]);
    }
    const point = (s: number, node: number, t: number): V3 => {
      const [n0, n1] = [spec.nodes[node - 1]!, spec.nodes[node]!];
      const y = mix(n0.y(s), n1.y(s), t);
      return [this.x(s, y), y, mix(n0.w(s), n1.w(s), n1.curve?.(t, s) ?? t)];
    };
    const uv = (p: V3): readonly [number, number] => [p[0], p[1]];
    b.both(() => {
      for (const band of bands) b.surface(band.map((r) => at.map((s) => point(s, r.node, r.t))), { uv });
    });
    // Heckspiegel: Reihen quer von Backbord nach Steuerbord, Blick von hinten
    for (const band of bands) {
      for (let j = 0; j < band.length - 1; j++) {
        const [p, q] = [point(0, band[j]!.node, band[j]!.t), point(0, band[j + 1]!.node, band[j + 1]!.t)];
        if (q[1] - p[1] < 1e-4) continue;
        const gate = spec.gate;
        if (gate && (p[1] + q[1]) / 2 > gate.y) {
          b.quad([p[0], p[1], gate.half], [p[0], p[1], p[2]], [q[0], q[1], q[2]], [q[0], q[1], gate.half], 2, 1);
          b.quad([p[0], p[1], -p[2]], [p[0], p[1], -gate.half], [q[0], q[1], -gate.half], [q[0], q[1], -q[2]], 2, 1);
        } else b.quad([p[0], p[1], -p[2]], [p[0], p[1], p[2]], [q[0], q[1], q[2]], [q[0], q[1], -q[2]], 4, 1);
      }
    }

    for (const d of spec.decks) {
      const edge = d.edge ?? 0.02;
      const list = at.filter((s) => s > d.s0 + 0.002 && s < d.s1 - 0.002);
      const line = [d.s0, ...list, d.s1];
      const cells = d.cells ?? 6;
      (d.paint ?? paint.deck)();
      const inner = d.hole ?? 0;
      const rim = (s: number): number => Math.max(0, this.half(s, d.y(s)) - edge);
      // von aussen (oben) gesehen: rechts = Bug, oben = Backbord
      const strip = (from: (s: number) => number, to: (s: number) => number, n: number): void => {
        const rows: V3[][] = [];
        for (let j = 0; j <= n; j++) {
          rows.push(line.map((s): V3 => [this.x(s, d.y(s)), d.y(s), mix(from(s), to(s), j / n)]));
        }
        b.surface(rows, { uv: (p) => [p[0], p[2]] });
      };
      if (inner > 0) b.both(() => strip(rim, () => inner, Math.ceil(cells / 2)));
      else strip(rim, (s) => -rim(s), cells);

      // Schanzkleid innen und Abdeckleiste
      if (line.some((s) => this.sheer(s) > d.y(s) + 0.05)) {
        b.both(() => {
          (paint.inner ?? paint.side)();
          const base = (s: number): V3 => [this.x(s, d.y(s)), d.y(s), rim(s)];
          const upper = (s: number): V3 => {
            const y = Math.max(d.y(s), this.sheer(s));
            return [this.x(s, y) - (s > 0.97 ? edge : 0), y, Math.max(0, this.half(s, y) - edge)];
          };
          const back = [...line].reverse();
          b.surface([back.map(base), back.map((s) => base(s).map((v, k) => mix(v, upper(s)[k]!, 0.35)) as unknown as V3), back.map(upper)], { uv });
          (paint.cap ?? paint.side)();
          const outer = (s: number): V3 => {
            const y = Math.max(d.y(s), this.sheer(s));
            return [this.x(s, y), y, this.half(s, y)];
          };
          b.surface([line.map(outer), line.map(upper)], { uv: (p) => [p[0], p[2]] });
        });
      }
    }
  }

  /** Trefferkästen entlang des Rumpfs */
  boxes(b: Builder, slices: readonly number[]): void {
    for (let i = 0; i < slices.length - 1; i++) {
      const [s0, s1] = [slices[i]!, slices[i + 1]!];
      const m = (s0 + s1) / 2;
      const top = this.sheer(m);
      const w = Math.max(this.half(m, top), this.half(m, 0));
      const x0 = i === 0 ? this.x(0, top) : this.x(s0, 0);
      const x1 = i === slices.length - 2 ? this.x(1, top) : this.x(s1, 0);
      b.addHit([x0, -0.5, -w], [x1, Math.max(this.sheer(s0), top, this.sheer(s1)), w]);
    }
  }
}

/** Übliche Linien: voll bis from, dann zum Bug hin spitz */
export const taper = (from: number, power: number, end = 0): Curve => (s) =>
  s <= from ? 1 : end + (1 - end) * Math.max(0, 1 - ((s - from) / (1 - from)) ** power);
/** Heck leicht eingezogen */
export const tuck = (width: number, to: number): Curve => (s) => (s < to ? mix(width, 1, Math.sin((s / to) * Math.PI * 0.5)) : 1);
