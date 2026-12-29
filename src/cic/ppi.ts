/**
 * Radarschirm: Der Leuchtstoff wird im Shader gerechnet. Jeder Punkt weiss, wann ihn der Strahl zuletzt traf,
 * und klingt danach aus. Die Fettstift-Zeichen auf dem Schutzglas liegen als eigene Schicht darüber.
 */
import { CanvasTexture, CircleGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial, SRGBColorSpace, Vector4 } from 'three';
import { exposed } from '../core/sonar.ts';
import { away, BLIND, domain, echo, emission, inAir, inbound, live, PACE, padView, REACH, seeing, strobes, SWEEP, ZONE, type Contact, type Watch } from '../core/watch.ts';
import { letter } from '../core/units.ts';
import { PENS, ring, script, stroke, trace, wax, type Ink } from '../ui/pencil.ts';

/** Echos, die der Shader gleichzeitig zeigt */
const MAX = 40;
const TAU = Math.PI * 2;
/** Der Schirm zeigt etwas mehr als die Reichweite */
export const SCALE = 1 / (REACH * 1.03);
const ECHO = { small: 0.6, medium: 1, large: 1.55 } as const;
/** Pixel der Fettstift-Schicht */
const PX = 1536;

/** nur gehört, oder die Ortung ist zu alt: ein Strahl statt eines Punkts */
export const beamOnly = (s: Pick<Watch, 'time'>, c: Contact): boolean => domain(c) === 'deep' && !!c.heard && (!c.mark || s.time - c.mark.at > 40);
/** Ort des Buchstabens am Ende des Strahls, -1…1 */
const tip = (c: Contact): { x: number; y: number } => ({ x: (c.x / away(c)) * 0.88, y: (-c.z / away(c)) * 0.88 });

export interface View { reach: number; chosen: number | null }
export interface Ppi {
  root: Group;
  update(dt: number, watch: Watch | null, view: View): void;
  clear(): void;
  /** Kontakt bei Schirmort -1…1, y nach oben */
  pick(watch: Watch, x: number, y: number, now: number | null): number | null;
  /** Ort eines Kontakts auf dem Schirm, -1…1 */
  at(c: Contact): { x: number; y: number } | null;
}

export function createPpi(radius: number): Ppi {
  const blips = Array.from({ length: MAX }, () => new Vector4(0, 0, 0, -99));
  const jams = Array.from({ length: 3 }, () => new Vector4(0, 0, 0, 0));
  const screen = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOn: { value: 1 }, uFade: { value: 0 }, uBlips: { value: blips }, uCount: { value: 0 }, uJams: { value: jams }, uZone: { value: ZONE * SCALE }, uCloud: { value: 0 }, uStorm: { value: 0 }, uRain: { value: 0 }, uHead: { value: -1 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy / ' + radius.toFixed(4) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
#define MAX ${MAX}
#define SWEEP ${SWEEP.toFixed(3)}
#define BLIND ${BLIND.toFixed(4)}
varying vec2 vP;
uniform float uTime, uOn, uFade, uZone, uCloud, uRain, uHead, uStorm; uniform int uCount; uniform vec4 uBlips[MAX]; uniform vec4 uJams[3];
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = length(vP);
  float a = atan(vP.x, vP.y); if (a < 0.0) a += 6.28318531;
  float beam = mod(uTime / SWEEP, 1.0) * 6.28318531;
  float behind = mod(beam - a + 6.28318531, 6.28318531) / 6.28318531;   // 0 = gerade überstrichen
  float age = behind * SWEEP + uFade;                                    // Sekunden seit dem Strahl
  float turn = floor(uTime / SWEEP - (a > beam ? 1.0 : 0.0));
  float px = fwidth(r);
  float glow = 0.0;
  // Strahl und Nachleuchten
  float decay = exp(-age * 0.95);
  float sweep = uOn * (exp(-behind * 260.0) * 0.85 + exp(-behind * 26.0) * 0.13);
  // Empfängerrauschen, in Bögen
  vec2 cell = vec2(floor(a * 210.0), floor(r * 150.0));
  float speck = pow(hash(cell + turn * 17.0), 26.0) * 0.6 * smoothstep(0.02, 0.2, r);
  // Seegang nahe beim Schiff
  float sea = smoothstep(0.17, 0.02, r) * pow(hash(cell * vec2(0.5, 1.0) + turn * 5.0), 3.0) * 0.9;
  // Sturmnacht: Brecher bis weit hinaus, in Reihen, die mit dem Wind laufen; kleine Boote gehen darin unter
  if (uStorm > 0.0) {
    float reach = smoothstep(0.86, 0.1, r);
    float wave = 0.7 * soft(vec2(vP.x * 9.0 + vP.y * 4.0 + uTime * 0.021, vP.y * 40.0 - vP.x * 11.0 - uTime * 0.06)) + 0.3 * soft(vec2(vP.x * 23.0, vP.y * 71.0 - vP.x * 20.0 - uTime * 0.09));
    sea += uStorm * reach * (0.1 * pow(hash(cell * vec2(0.4, 1.0) + turn * 7.0), 2.0) + 1.5 * smoothstep(0.58, 0.86, wave) * (0.35 + 0.65 * hash(cell * vec2(0.22, 0.5) + turn * 3.0))) * step(-0.05, vP.y);
  }
  // Küste im Süden
  float shore = -0.04 - 0.075 * soft(vec2(vP.x * 4.0, 2.0)) - 0.03 * soft(vec2(vP.x * 15.0, 9.0)) - 0.012 * soft(vec2(vP.x * 60.0, 4.0));
  float depth = shore - vP.y;
  float hills = soft(vP * vec2(9.0, 22.0) + 3.0) * soft(vP * vec2(23.0, 51.0) + 8.0);
  float land = smoothstep(0.0, 0.01, depth) * (exp(-depth * 30.0) * 0.75 + smoothstep(0.2, 0.62, hills) * exp(-depth * 3.2) * 0.9) * (0.45 + 0.75 * hash(cell + turn));
  glow += (speck + sea + land) * decay;
  // Regenböen ziehen mit dem Wind: fleckige Schleier, in denen kleine Echos untergehen
  if (uRain > 0.0) {
    vec2 q = vP * 2.3 + vec2(-0.011, 0.006) * uTime;
    float squall = smoothstep(0.56, 0.82, 0.62 * soft(q) + 0.38 * soft(q * 2.7 + 5.0));
    glow += uRain * squall * (0.12 + 0.62 * pow(hash(cell * vec2(0.6, 1.0) + turn * 3.0), 2.2)) * decay * step(shore, vP.y);
  }
  // Düppelwolke
  if (uCloud > 0.0) glow += uCloud * exp(-r * r * 260.0) * (0.4 + 0.8 * hash(cell + turn)) * decay * 2.0;
  // Echos: kurze Bögen quer zum Strahl
  for (int i = 0; i < MAX; i++) {
    if (i >= uCount) break;
    vec4 b = uBlips[i];
    float br = length(b.xy); if (br < 0.004) continue;
    vec2 dir = b.xy / br; vec2 d = vP - b.xy;
    float along = dot(d, dir); float across = dot(d, vec2(dir.y, -dir.x));
    float wide = (0.009 + 0.022 * br) * (0.7 + 0.45 * b.z); float deep = 0.0066 * (0.8 + 0.5 * b.z);
    float shape = exp(-pow(abs(across) / wide, 3.0)) * exp(-pow(along / deep, 2.0));
    float old = uTime - b.w;
    glow += shape * (0.8 + 0.6 * b.z) * (exp(-old * 0.42) * 1.35 + exp(-old * 3.0)) * step(0.0, old) * (0.85 + 0.3 * hash(cell));
  }
  // Störer: heller Keil über die ganze Tiefe
  for (int i = 0; i < 3; i++) {
    if (uJams[i].y <= 0.0) continue;
    float off = abs(atan(sin(a - uJams[i].x), cos(a - uJams[i].x)));
    float wedge = smoothstep(uJams[i].y, uJams[i].y * 0.45, off) + 0.22 * smoothstep(uJams[i].y * 2.6, uJams[i].y, off);
    glow += wedge * (0.25 + 0.9 * hash(cell + floor(uTime * 9.0))) * exp(-age * 0.6) * uOn;
  }
  // elektronische Ringe und Kreuz, schwach
  float rings = 0.0;
  for (int i = 1; i < 5; i++) rings += smoothstep(px * 1.4, 0.0, abs(r - float(i) * 0.2427));
  float lines = smoothstep(px * 1.3, 0.0, abs(vP.x)) + smoothstep(px * 1.3, 0.0, abs(vP.y));
  glow += (rings * 0.17 + lines * 0.05) * (0.4 + 0.6 * exp(-age * 0.5)) * max(uOn, 0.35);
  // eigener Kurs: heller Strich voraus, daneben gestrichelt der tote Winkel des Werfers
  if (uHead > -0.5) {
    float ahead = atan(sin(a - uHead), cos(a - uHead));
    float edge = abs(abs(ahead) - BLIND) * r;
    glow += smoothstep(px * 1.7, 0.0, abs(ahead) * r) * step(abs(ahead), 1.0) * 0.42;
    glow += smoothstep(px * 1.5, 0.0, edge) * step(0.5, fract(r * 26.0)) * step(r, 0.72) * 0.26;
  }
  glow += sweep + exp(-r * r * 5000.0) * 0.8;
  // Leuchtstoff: dunkel grün, hell fast weiss
  vec3 color = vec3(0.010, 0.026, 0.018) + vec3(0.10, 0.78, 0.36) * glow + vec3(0.55, 0.75, 0.55) * pow(min(glow, 1.6), 3.0) * 0.55;
  color *= smoothstep(1.0, 0.985, r) * (1.0 - 0.25 * r * r);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`
  });
  const root = new Group();
  const disc = new Mesh(new CircleGeometry(radius, 96), screen);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PX;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const marks = new Mesh(new CircleGeometry(radius, 64), new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  marks.position.z = 0.004;
  marks.renderOrder = 2;
  root.add(disc, marks);

  let time = 0;
  let off = 0;
  let next = 0;
  let state = '';
  /** Flugkörper, Vögel und Hubschrauber: gesehen beim letzten Überstreichen */
  const others = new Map<string, Vector4>();
  const put = (ink: Ink, x: number, y: number, pen: keyof typeof PENS) => {
    ctx.strokeStyle = wax(ctx, PENS[pen]);
    trace(ctx, ink, x, y);
  };
  const half = PX / 2;
  const px = (m: number) => m * SCALE * half;

  const drawMarks = (s: Watch, view: View) => {
    ctx.clearRect(0, 0, PX, PX);
    // Sperrzone und Reichweite der eigenen Rakete, von Hand gezogen
    put(ring(px(ZONE), 4, 3.2, 1.01), half, half, 'white');
    ctx.setLineDash([26, 20]);
    const pad = padView(s, view.reach);
    // vom Flugzeug aus reicht es überallhin: kein Kreis
    if (s.pad !== 'hangar') put(ring(px(Math.min(pad.reach, REACH)), 7, 3.4, 1.01), half + px(pad.at.x), half + px(pad.at.z), 'yellow');
    if (s.pad === 'coast') {
      // Batterie an der Küste: Dreieck mit Fuss
      ctx.setLineDash([]);
      put({ lines: [[-16, 14, 0, -16, 16, 14, -16, 14], [-22, 22, 22, 22]], length: 999, width: 1, thick: 4.5 }, half + px(pad.at.x), half + px(pad.at.z), 'white');
    }
    if (s.pad === 'sub' || s.boat.state !== 'deep') {
      // eigenes Boot: getaucht als Bogen nach unten, aufgetaucht mit Turm
      ctx.setLineDash([]);
      const [x, y] = [half + px(s.boat.at.x), half + px(s.boat.at.z)];
      const hull = Array.from({ length: 13 }, (_, i) => [-22 * Math.cos((i / 12) * Math.PI), 4 + 20 * Math.sin((i / 12) * Math.PI)]).flat();
      put({ lines: s.boat.state === 'up' ? [[...hull, -22, 4], [-7, 4, -7, -10, 7, -10, 7, 4]] : [hull], length: 999, width: 1, thick: 4.5 }, x, y, 'white');
      if (s.boat.state !== 'up') put(ring(3, 2, 4, 1), x, y + 5, 'white');
    }
    const { jet } = s.hangar;
    if (jet) {
      const goal = jet.state === 'home' ? null : s.contacts.find((c) => c.id === jet.id)?.mark;
      const [x, y] = [half + px(jet.x), half + px(jet.z)];
      if (goal) {
        ctx.setLineDash([5, 14]);
        put(stroke(half + px(goal.x) - x, half + px(goal.z) - y, 5, 2.6), x, y, 'white');
      }
      ctx.setLineDash([]);
      put({ lines: [Array.from({ length: 13 }, (_, i) => [-22 * Math.cos((i / 12) * Math.PI), 6 - 24 * Math.sin((i / 12) * Math.PI)]).flat()], length: 999, width: 1, thick: 4.5 }, x, y, 'white');
      if (jet.armed) put(ring(5, 2, 4, 1), x, y + 1, 'white');
    }
    ctx.setLineDash([]);
    // Buchstaben weichen einander aus
    const taken: { x: number; y: number }[] = live(s).filter((c) => c.mark && !beamOnly(s, c)).map((c) => ({ x: half + px(c.mark!.x), y: half + px(c.mark!.z) }));
    const label = (x: number, y: number) => {
      const spots = [[34, -46], [34, 10], [-62, -46], [-62, 10], [70, -18], [-98, -18]].map(([dx, dy]) => ({ x: x + dx!, y: y + dy! }));
      const room = (p: { x: number; y: number }) => Math.min(60, ...taken.filter((t) => t.x !== x || t.y !== y).map((t) => Math.hypot(t.x - p.x - 14, t.y - p.y - 20)));
      const best = spots.reduce((a, b) => (room(b) > room(a) + 8 ? b : a));
      taken.push({ x: best.x + 14, y: best.y + 20 });
      return best;
    };
    for (const c of live(s)) {
      const m = c.mark;
      const deep = domain(c) === 'deep';
      const old = m && deep ? s.time - m.at : 0;
      if (deep && c.heard && (beamOnly(s, c) || old > 5)) {
        // Horchgerät: Die Richtung stimmt immer, die Entfernung kennt es nicht
        const end = tip(c);
        const pen = c.tag === 'hostile' ? 'red' : c.tag === 'unknown' ? 'yellow' : 'white';
        ctx.setLineDash([12, 13]);
        put(stroke(end.x * half * 0.95, -end.y * half * 0.95, c.id, 4.4), half, half, pen);
        ctx.setLineDash([]);
        if (beamOnly(s, c)) {
          put(script(letter(c.id), 40, c.id * 3), half + end.x * half - 13, half - end.y * half - 20, pen);
          if (view.chosen === c.id) put(ring(34, c.id, 5), half + end.x * half, half - end.y * half, 'white');
          continue;
        }
      }
      if (!m) {
        if (deep) continue;
        // nur gehört: Peilstrahl der Funkpeilung
        if (!c.esm) continue;
        const d = away(c);
        ctx.setLineDash([9, 18]);
        put(stroke((c.x / d) * half * 0.94, (c.z / d) * half * 0.94, c.id, 3), half, half, c.esm === 'jam' || c.esm === 'fire' ? 'red' : 'yellow');
        ctx.setLineDash([]);
        put(script(letter(c.id), 34, c.id), half + (c.x / d) * half * 0.86 + 12, half + (c.z / d) * half * 0.86 - 17, 'yellow');
        continue;
      }
      const x = half + px(m.x);
      const y = half + px(m.z);
      const pen = c.tag === 'hostile' ? 'red' : c.tag === 'unknown' ? 'yellow' : 'white';
      for (const p of m.trail) put(ring(2.2, 3, 4, 1), half + px(p.x), half + px(p.z), 'yellow');
      const r = 26;
      if (inAir(c)) {
        // Flugzeuge: nur die obere Hälfte des Zeichens, wie auf den Schirmen der Navy
        const half = c.tag === 'friend' ? Array.from({ length: 13 }, (_, i) => [-r * Math.cos((i / 12) * Math.PI), 6 - r * 1.1 * Math.sin((i / 12) * Math.PI)]).flat()
          : c.tag === 'hostile' ? [-r * 1.1, 6, 0, -r * 1.05, r * 1.1, 6] : [-r * 0.9, 6, -r * 0.9, -r * 0.8, r * 0.9, -r * 0.8, r * 0.9, 6];
        put({ lines: [half], length: 999, width: 1, thick: 4.5 }, x, y, pen);
      } else if (deep) {
        // unter Wasser: nur die untere Hälfte des Zeichens; der Kreis wächst, so weit kann es seither gefahren sein
        const low = c.tag === 'friend' ? Array.from({ length: 13 }, (_, i) => [-r * Math.cos((i / 12) * Math.PI), -6 + r * 1.1 * Math.sin((i / 12) * Math.PI)]).flat()
          : c.tag === 'hostile' ? [-r * 1.1, -6, 0, r * 1.05, r * 1.1, -6] : [-r * 0.9, -6, -r * 0.9, r * 0.8, r * 0.9, r * 0.8, r * 0.9, -6];
        put({ lines: [low], length: 999, width: 1, thick: 4.5 }, x, y, pen);
        const wide = px(m.speed * PACE * old);
        if (wide > r) {
          ctx.setLineDash([8, 12]);
          put(ring(wide, c.id, 3, 1.01), x, y, pen);
          ctx.setLineDash([]);
        }
      } else if (c.tag === 'friend') put(ring(r, c.id, 4.5), x, y, pen);
      else if (c.tag !== 'unknown') {
        const k = c.tag === 'hostile' ? [0, -r * 1.25, r * 1.25, 0, 0, r * 1.25, -r * 1.25, 0, 0, -r * 1.25] : [-r, -r, r, -r, r, r, -r, r, -r, -r];
        put({ lines: [k], length: 999, width: 1, thick: 4.5 }, x, y, pen);
      }
      // Fahrtstrich: Ort in etwa zwölf Sekunden
      const lead = m.speed * (inAir(c) ? 50 : 120);
      if (m.speed > 0.4) put(stroke(px(Math.cos(m.heading) * lead), px(-Math.sin(m.heading) * lead), c.id, 3.4), x, y, pen);
      const spot = label(x, y);
      put(script(letter(c.id), 40, c.id * 3), spot.x, spot.y, pen);
      if (view.chosen === c.id) {
        const g = 48;
        const e = 20;
        put({ lines: [[-g, -g + e, -g, -g, -g + e, -g], [g - e, -g, g, -g, g, -g + e], [g, g - e, g, g, g - e, g], [-g + e, g, -g, g, -g, g - e]], length: 999, width: 1, thick: 5 }, x, y, 'white');
      }
    }
    for (const v of inbound(s)) {
      if (v.fish) {
        // Torpedo: das Horchgerät kennt nur die Richtung
        const d = away(v.start);
        put(stroke((v.start.x / d) * half * 0.8, (v.start.z / d) * half * 0.8, v.id, 6), half, half, 'red');
        continue;
      }
      const x = half + px(v.x);
      const y = half + px(v.z);
      put({ lines: [[-22, 12, 0, -22, 22, 12]], length: 999, width: 1, thick: 6 }, x, y, 'red');
    }
    texture.needsUpdate = true;
  };

  return {
    root,
    clear() {
      others.clear();
      state = '';
      ctx.clearRect(0, 0, PX, PX);
      texture.needsUpdate = true;
    },
    at: (c) => (domain(c) === 'deep' && c.heard && !c.mark ? tip(c) : c.mark ? { x: c.mark.x * SCALE, y: -c.mark.z * SCALE } : null),
    pick(watch, x, y, now) {
      const spot = (c: Contact) => (beamOnly(watch, c) ? tip(c) : c.mark ? { x: c.mark.x * SCALE, y: -c.mark.z * SCALE } : null);
      const near = live(watch).filter(spot).map((c) => ({ id: c.id, d: Math.hypot(spot(c)!.x - x, spot(c)!.y - y) })).filter((e) => e.d < 0.075).sort((a, b) => a.d - b.d);
      if (!near.length) return null;
      // mehrere übereinander: nochmals klicken nimmt das nächste
      const i = near.findIndex((e) => e.id === now);
      return i === 0 && near[1] && near[1].d < 0.05 ? near[1].id : near[0]!.id;
    },
    update(dt, watch, view) {
      const u = screen.uniforms;
      const before = time;
      time = watch ? watch.time : time + dt;
      const on = !watch || seeing(watch);
      off = on ? Math.max(0, off - dt * 4) : off + dt;
      u.uTime!.value = time;
      u.uOn!.value = on ? 1 : 0;
      u.uFade!.value = off;
      u.uHead!.value = watch ? ((watch.course % TAU) + TAU) % TAU : -1;
      u.uCloud!.value = watch && watch.cloud > watch.time ? 1 : 0;
      u.uStorm!.value = watch?.duty.storm ? 1 : 0;
      u.uRain!.value = watch?.duty.rough ? 0.8 : watch?.duty.night ? 0.34 : 0.16;
      let n = 0;
      const add = (x: number, z: number, size: number, at: number) => {
        if (n < MAX) blips[n++]!.set(x * SCALE, -z * SCALE, size, at);
      };
      if (watch) {
        const turn = (t: number) => ((t / SWEEP) % 1) * TAU;
        const swept = (x: number, z: number) => {
          const a = (Math.atan2(x, -z) + TAU) % TAU;
          return ((a - turn(before) + TAU) % TAU) <= ((time - before) / SWEEP) * TAU;
        };
        const seen = new Set<string>();
        const track = (key: string, x: number, z: number, size: number) => {
          seen.add(key);
          if (!others.has(key)) others.set(key, new Vector4(0, 0, size, -99));
          if (seeing(watch) && swept(x, z)) others.get(key)!.set(x, z, size, time);
        };
        for (const v of inbound(watch)) if (!v.fish) track(`v${v.id}`, v.x, v.z, 0.45);
        for (const b of watch.birds) if (b.wet === undefined) track(`b${b.target}${b.salvo}${b.at}`, b.x, b.z, 0.35);
        // die Granate vor dem Bug: eine Wassersäule, kurz so hell wie ein Boot
        if (watch.shell) track('shell', watch.shell.x, watch.shell.z, 0.5);
        if (watch.helo.state !== 'deck') track('helo', watch.helo.x, watch.helo.z, 0.35);
        if (watch.cap.state !== 'deck') track('cap', watch.cap.x, watch.cap.z, 0.4);
        for (const key of others.keys()) if (!seen.has(key)) others.delete(key);
        for (const c of watch.contacts) {
          if (!c.mark || time - c.mark.at > 9) continue;
          if (domain(c) === 'deep' && !exposed(watch, c)) continue;
          add(c.mark.x, c.mark.z, ECHO[echo(c)], c.mark.at);
          const last = c.mark.trail[0];
          if (last && c.mark.speed > 0.5) add(last.x, last.z, ECHO[echo(c)] * 0.55, c.mark.at - SWEEP);
        }
        for (const o of others.values()) add(o.x, o.y, o.z, o.w);
        const noise = strobes(watch);
        jams.forEach((j, i) => j.set(noise[i]?.angle ?? 0, noise[i] ? 0.13 : 0, 0, 0));
        // Fettstift nur nachziehen, wenn sich etwas geändert hat
        const now = [watch.pad, watch.hangar.jet && `${watch.hangar.jet.state}${Math.round(watch.hangar.jet.x / 50)}/${Math.round(watch.hangar.jet.z / 50)}`, Math.floor(time * 1.4) * Number(live(watch).some((c) => domain(c) === 'deep' && c.heard)), view.chosen, view.reach, inbound(watch).map((v) => `${Math.round(v.x / 60)}/${Math.round(v.z / 60)}`).join(), live(watch).map((c) => `${c.id}${c.tag}${c.mark?.at ?? ''}${c.mark ? '' : `${emission(watch, c)}${Math.round(Math.atan2(c.x, c.z) * 30)}${c.esm}`}`).join()].join('|');
        if (now !== state && (time >= next || time < next - 1)) {
          state = now;
          next = time + 0.12;
          drawMarks(watch, view);
        }
      }
      for (let i = n; i < MAX; i++) blips[i]!.w = -99;
      u.uCount!.value = n;
    }
  };
}
