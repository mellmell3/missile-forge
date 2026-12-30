/** Raketenstart: Zahlen für die Tafeln und die nächste Handlung */
import { airspeed, altitude, arrived, burnt, climb, droppable, dry, EARTH, flanked, impactOf, orbitOf, packsOf, SPACE, spansOf, spent } from '../core/ascent.ts';
import { aloft, type Fall, OPEN_AT, RETRO_TIME, RIP, SHIELD_HEAT, speedOf } from '../core/crew.ts';
import { partById } from '../core/parts.ts';
import { groundOf } from '../core/sites.ts';
import { COUNT, ease, type LaunchCam, type LaunchNow, type LaunchReadout, type StageLight } from './launch-types.ts';

/** Zahlen für die Tafeln: Lage, Bahn, Stufen und was die Leertaste jetzt täte */
export function createReport({ readout, now, cam }: { readout: LaunchReadout; now(): LaunchNow; cam: LaunchCam }) {
  /** Testflug: wie weit neben dem Ziel, wenn der Antrieb jetzt stehen bliebe */
  const offBy = (): number | null => {
    const { a, goal } = now();
    const at = a && impactOf(a);
    return at ? (at.angle - goal.range) * EARTH : null;
  };
  /** Was die Leertaste jetzt täte */
  const nextStep = (): { label: string; hot: boolean } | null => {
    const { a, v, phase, fall, near, pod, load, goal } = now();
    if (!a || !v || a.end) return null;
    if (phase === 'pad') return { label: 'Launch', hot: true };
    if (phase === 'count') return { label: 'Hold', hot: false };
    if (phase === 'fall') {
      const f = fall!;
      if (f.end || f.firing) return null;
      if (f.retro > 0 && altitude(a) > 100_000) return { label: 'Fire retros', hot: aloft(a) && near !== null && Math.abs(near) < 70_000 };
      if (f.chute === 'packed' && !f.tower && climb(a).up < 0 && altitude(a) < 60_000) return { label: 'Open parachute', hot: speedOf(a) < RIP && altitude(a) < OPEN_AT + 1200 };
      return null;
    }
    if (pod && (phase === 'orbit' || (phase === 'climb' && !a.held && dry(a)))) return { label: 'Release capsule', hot: !a.burning };
    if (phase === 'orbit' && !load) return null;
    if (phase === 'orbit') return { label: goal.range ? 'Release capsule' : load === 'moon-1' ? 'Release probe' : 'Deploy satellite', hot: !a.burning };
    if (phase !== 'climb' || a.held) return null;
    if (!a.burning && !burnt(a)) return { label: 'Ignite', hot: arrived(a, goal) === false && altitude(a) > SPACE && climb(a).up < 60 };
    if (droppable(a)) return { label: a.packs.some((p, i) => p.on && p.drops && !v!.stages[a!.stage]!.sides![i]!.spot) ? 'Drop boosters' : 'Drop side stacks', hot: spent(a) };
    if (a.stage < v.stages.length - 1) return { label: `Stage ${a.stage + 2}`, hot: spent(a) };
    return null;
  };
  /** Bahn vorausrechnen: Länge und Breite in Grad */
  const geo = (angle: number, t: number): [number, number] => groundOf(now().place, now().course, angle, t);
  const plot = () => {
    const { a } = now();
    if (!a) return;
    const here = geo(Math.atan2(a.x, a.y), a.t);
    const last = readout.track.at(-1);
    if (!last || Math.hypot(here[0] - last[0], here[1] - last[1]) > 0.6) readout.track.push(here);
    let [x, y, vx, vy] = [a.x, a.y, a.vx, a.vy];
    const list: [number, number][] = [here];
    readout.falls = true;
    const h = Math.max(4, Math.min(40, altitude(a) / 4000));
    if (altitude(a) > 2000) for (let i = 0; i < 260; i++) {
      const r = Math.hypot(x, y);
      if (r < EARTH) break;
      const k = -3.986e14 / r ** 3;
      vx += k * x * h;
      vy += k * y * h;
      x += vx * h;
      y += vy * h;
      if (i % 3 === 2) list.push(geo(Math.atan2(x, y), a.t + (i + 1) * h));
      if (i === 259 || (i > 100 && i * h > 5600)) { readout.falls = false; break; }
    }
    readout.ahead = list;
  };

  /** Zustand der Rettungsteile für die Liste rechts */
  const lights = (f: Fall): StageLight[] => {
    const { pod } = now();
    const row = (id: 'retro-1' | 'heat-1' | 'chute-1', left: number, state: StageLight['state'], note: string): StageLight => ({ name: partById(id)!.name, left, side: null, seconds: 0, state, note });
    const worn = Math.min(1, f.hot / SHIELD_HEAT);
    return [
      row('retro-1', f.retro / RETRO_TIME, f.firing ? 'burn' : f.pack ? 'wait' : 'gone', f.firing ? `${Math.ceil(f.retro)} s` : f.pack ? 'ready' : pod!.retro ? 'dropped' : 'none'),
      row('heat-1', pod!.shield ? 1 - worn : 0, !pod!.shield ? 'gone' : f.heat > 0.03 ? 'burn' : 'wait', !pod!.shield ? 'none' : `${Math.round((1 - worn) * 100)}%`),
      row('chute-1', f.chute === 'packed' ? 1 : f.chute === 'open' ? f.bloom : 0, f.chute === 'open' ? 'burn' : f.chute === 'packed' ? 'wait' : 'gone', f.chute === 'packed' ? 'packed' : f.chute === 'none' ? (pod!.cloth ? 'burned' : 'none') : f.chute)
    ];
  };
  const report = () => {
    const { a, v, phase, countdown, descent, landing, time, goal, hit, fall, via, near, pace, auto } = now();
    if (!a || !v) return;
    const h = Math.max(0, altitude(a));
    const o = orbitOf(a);
    const air = airspeed(a);
    const go = climb(a);
    readout.phase = phase;
    readout.t = phase === 'pad' ? -COUNT : phase === 'count' ? -countdown : descent ? landing + time : a.t;
    readout.height = h;
    // am Boden zählt das Tempo über Grund, oben das im Raum
    readout.speed = air.speed + (Math.hypot(a.vx, a.vy) - air.speed) * ease((h - 20_000) / 70_000);
    readout.apo = o.apo;
    readout.peri = o.peri;
    readout.miss = goal.range ? (hit ?? offBy()) : null;
    readout.crew = fall && { off: via === 'orbit' ? near : null, g: descent ? 1 : fall.g, rows: lights(fall) };
    readout.pitch = a.pitch;
    readout.path = air.speed > 25 ? Math.atan2(go.up, h > 60_000 ? go.along : go.along - a.spin * EARTH) : a.pitch;
    readout.throttle = a.throttle;
    readout.burning = a.burning || !!fall?.firing;
    if (fall) readout.falls = !aloft(a);
    readout.pace = pace;
    readout.auto = auto;
    readout.view = cam.view;
    readout.next = nextStep();
    readout.stages.forEach((s, i) => {
      const tank = v!.stages[i]!;
      s.left = tank.fuel ? a!.fuel[i]! / tank.fuel : 0;
      const packs = i > a!.stage ? packsOf(tank) : i === a!.stage ? a!.packs : [];
      // alles, was seitlich noch hängt, in einem Balken
      const room = packs.reduce((n, p, k) => n + (p.on ? tank.sides![k]!.fuel : 0), 0);
      s.side = room ? packs.reduce((n, p) => n + (p.on ? p.left : 0), 0) / room : null;
      // mit Seitenstapeln zählt, bis alles leer ist, sonst nur der eigene Tank
      const lasts = flanked(tank) && packs.length ? spansOf(tank, a!.fuel[i]!, packs, 1).reduce((n, p) => n + p.time, 0) : tank.vac ? a!.fuel[i]! / (tank.vac / tank.flow) : 0;
      s.seconds = lasts / (i === a!.stage && !tank.solid ? Math.max(0.2, a!.throttle) : 1);
      s.state = i < a!.stage ? 'gone' : i === a!.stage && phase !== 'pad' && phase !== 'count' ? 'burn' : 'wait';
    });
  };
  return { offBy, nextStep, geo, plot, report };
}
