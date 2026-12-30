/** Angriff: Abwehr des Ziels mit Geschützen, Abfangraketen, Rauch und Täuschkörpern */
import { Vector3 } from 'three';
import type { Ship } from '../contracts.ts';
import { stepEmcon } from '../core/emcon.ts';
import { type Flak, type FlakEvents, hiddenAt, stepFlak } from '../core/flak.ts';
import { direction, type Flight, isFree, STEP } from '../core/flight.ts';
import { stepLures } from '../core/lures.ts';
import { type Sam, stepBattery } from '../core/sam.ts';
import { SMOKE, stepSmoke } from '../core/smoke.ts';
import type { LitFx } from '../world/fx.ts';
import type { Arms, Cam, Noise, Now, Readout } from './battle-types.ts';
import { createBroadside } from './broadside.ts';
import type { createGuards } from './guards.ts';
import type { createInterceptors } from './interceptors.ts';

/** Abwehr des Ziels: Geschütze, Abfangraketen, Rauch und Täuschkörper */
export function createDefence({ arms, cam, now, marked, torn, readout, fx, guards, interceptors, noise, jetDown, shotDown, calm, v, w }: {
  arms: Arms; cam: Cam; now(): Now; marked: { y: number }; torn: { x: number; y: number }; readout: Readout; fx: LitFx; guards: ReturnType<typeof createGuards>; interceptors: ReturnType<typeof createInterceptors>;
  noise(kind: Noise, at: Vector3, power?: number): void; jetDown(f: Flight): void; shotDown(f: Flight): void;
  /** Prüfungen: niemand schiesst */
  calm(): boolean; v: Vector3; w: Vector3;
}) {
  /** Granaten eines Schiffs zeigen; jedes hat seine eigenen Geschütze */
  const shooting = (from: Ship, own: Flak): FlakEvents => ({
    shot(gun, shell) {
      const heavy = shell.kind === 'main';
      const mouth = from.muzzle(own.guns.indexOf(gun), new Vector3());
      const speed = Math.hypot(shell.vel.x, shell.vel.y, shell.vel.z);
      // von der Mündung zum Zerlegepunkt, in der gleichen Zeit
      const way = v.set(shell.pos.x + shell.vel.x * shell.fuse, shell.pos.y + shell.vel.y * shell.fuse, shell.pos.z + shell.vel.z * shell.fuse).sub(mouth);
      fx.tracer(mouth, way.divideScalar(shell.fuse), shell.fuse, heavy);
      fx.muzzle(mouth, way.divideScalar(speed), heavy);
      noise(heavy ? 'gun' : 'pointGun', mouth);
    },
    burst(shell, damage) {
    const { flight } = now();
      const heavy = shell.kind === 'main';
      v.set(shell.pos.x, shell.pos.y, shell.pos.z);
      // am Ende der Bahn kurz über dem Wasser: einfach nass
      if (v.y < 2) return;
      fx.flak(v, heavy);
      noise(heavy ? 'burst' : 'pointBurst', v);
      if (damage && flight) wound(flight, damage);
    }
  });
  const wound = (f: Flight, damage: number) => {
    const { carry } = now();
    cam.shake = Math.min(1, cam.shake + 0.25 + damage / 60);
    fx.sparks(v.set(f.pos.x, f.pos.y, f.pos.z), 10, 22);
    noise('hurt', v, damage);
    if (carry > 0) return;
    // schwere Treffer reissen eine Flosse ab
    if (!arms.flak || arms.flak.hull >= 62 || torn.x || torn.y || damage <= 6) return;
    const a = Math.random() * Math.PI * 2;
    torn.x = Math.cos(a) * 0.2;
    torn.y = Math.sin(a) * 0.14;
    readout.torn = Math.sign(torn.x) || 1;
    fx.debris(v.set(f.pos.x, f.pos.y, f.pos.z), 5, 0.3, 14);
  };
  /** schwere Türme: Wassersäulen gegen Tiefflieger */
  const broadside = createBroadside(fx, (what, at) => noise(what === 'big' ? 'blast' : 'splash', at, what === 'big' ? 9 : 16), (damage) => {
    const { flight } = now();
    if (!arms.flak || !flight) return;
    arms.flak.hull = Math.max(0, arms.flak.hull - damage);
    wound(flight, damage);
  });
  /** Abfangraketen: steil aus dem Deck, dann auf die Rakete zu */
  const samEvents = {
    launch(sam: Sam) {
    const { flight } = now();
      v.set(sam.pos.x, sam.pos.y, sam.pos.z);
      fx.muzzle(v, w.set(0, 1, 0), true);
      noise('ignite', v);
      interceptors.launch(sam);
      if (flight) noise('inbound', v.set(flight.pos.x, flight.pos.y, flight.pos.z));
    },
    end(sam: Sam, damage: number) {
    const { flight } = now();
      interceptors.end(sam);
      v.set(sam.pos.x, sam.pos.y, sam.pos.z);
      if (v.y < 2) return fx.splash(v, 14);
      if (!damage) {
        fx.flak(v, true);
        return noise('burst', v);
      }
      fx.explosion(v, 3.4, { brief: true });
      noise('blast', v, 4);
      if (!arms.flak || !flight) return;
      arms.flak.hull = Math.max(0, arms.flak.hull - damage);
      wound(flight, damage);
    }
  };
  const seen = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, soft: 1, jam: 0, sneak: 0, low: 0, hidden: 0 };
  const defend = () => {
    const { track, ship, mission, run, phase, post, carry, flight, sinking, swim, stats, jetDef, region, def } = now();
    if (!arms.flak || !track || !ship || !arms.flak.guns.length) return;
    let target: typeof seen | null = null;
    const hurt = mission?.damage;
    arms.hush = Math.max(0, arms.hush - STEP);
    const jet = run === 'low' && phase === 'fly' && !post && carry > 0 && !!flight && !sinking && !calm();
    const chased = phase === 'fly' && !swim && !!flight && carry <= 0 && isFree(flight) && !!stats.hunts && !sinking && !calm() && !hurt?.dark;
    if (stepEmcon(arms.emcon, Math.hypot((flight?.pos.x ?? 0) - track.x, (flight?.pos.z ?? 0) - track.z), chased, STEP, Math.random)) noise('lure', v.set(track.x, 20, track.z));
    const dark = !!hurt?.dark || arms.emcon.off > 0;
    if (jet || (phase === 'fly' && !swim && flight && carry <= 0 && isFree(flight) && !sinking && !calm() && !arms.hush)) {
      const d = direction(flight!);
      target = seen;
      seen.soft = jet ? jetDef.soft : stats.soft;
      // ohne Brücke oder Radar fehlt die Feuerleitung
      seen.jam = Math.max((!jet && stats.jam) || 0, mission?.damage.blind || dark ? 0.8 : 0, region?.blur ?? 0);
      seen.sneak = (jet ? jetDef.sneak : stats.sneak) ?? 0;
      const f = flight!;
      seen.low = seen.hidden = hiddenAt(f.pos.y - marked.y);
      Object.assign(seen.pos, f.pos);
      seen.vel.x = d.x * f.speed;
      seen.vel.y = d.y * f.speed - f.fall;
      seen.vel.z = d.z * f.speed;
    }
    const awake = hurt?.stun ? null : target;
    stepFlak(arms.flak, track, awake, STEP, Math.random, shooting(ship, arms.flak));
    guards.step(track, target, STEP, shooting);
    // ohne Radar kein Start, und was fliegt, verliert das Ziel
    if (arms.battery) stepBattery(arms.battery, track, dark ? null : awake, STEP, Math.random, samEvents);
    broadside.step(track, ship, awake, STEP, (hurt?.blind || dark ? 0.6 : 1) * (mission && def && mission.hp < def.hp * 0.35 ? 0.7 : 1));
    readout.wall = !!target && broadside.ahead(target.pos, target.vel);
    if (target && flight && arms.flak.hull <= 0) jet ? jetDown(flight) : shotDown(flight);
  };

  /** Rauchbojen setzen und abdrehen */
  const cloud = () => {
    const { track, def, mission, phase, swim, flight, carry, sinking } = now();
    if (!arms.smoke || !track || !def) return;
    if (mission && mission.hp > def.hp * (SMOKE[def.id]?.below ?? 1)) return;
    const threat = phase === 'fly' && !swim && flight && carry <= 0 && isFree(flight) && !sinking && !calm() && !mission?.damage.blind;
    const gap = threat ? Math.hypot(flight!.pos.x - track.x, flight!.pos.z - track.z) : Infinity;
    track.course += stepSmoke(arms.smoke, def.id, { ...track, length: def.length }, gap, STEP, (float) => arms.floats.push({ float, veil: fx.emitter('fog', 22) }));
    arms.floats = arms.floats.filter(({ float, veil }) => {
      veil.position.set(float.x, 1, float.z);
      veil.strength = Math.min(1, float.left / 3);
      if (float.left > 0) return true;
      veil.stop();
      return false;
    });
  };

  /** Täuschkörper werfen und sinken lassen */
  const decoy = () => {
    const { track, def, phase, swim, flight, carry, sinking } = now();
    if (!arms.lures || !track || !def) return;
    const threat = phase === 'fly' && !swim && flight && carry <= 0 && isFree(flight) && !sinking && !calm() ? flight.pos : null;
    stepLures(arms.lures, { ...track, length: def.length }, threat, STEP, (lure) => {
      const from = v.set(track!.x, def!.length * 0.06 + 3, track!.z);
      w.set(lure.x, lure.y, lure.z).sub(from).normalize();
      fx.muzzle(from, w, false);
      noise('lure', from);
      const at = new Vector3(lure.x, lure.y, lure.z);
      if (lure.kind === 'chaff') return fx.chaff(at);
      for (let i = -1; i < 2; i++) {
        const fire = fx.emitter('flare', 2.4);
        // ungleich verteilt, sonst verschmelzen sie zu einem Lichtbalken
        const spread = 1 + def!.length / 90;
        const spot = new Vector3((i * 7 + Math.random() * 3) * spread, (i ? 2.5 + i : -2) * spread, (i * -6 + Math.random() * 4) * spread);
        arms.torches.push({ lure, fire, at: spot });
        fx.sparks(w.copy(at).add(spot), 14, 12);
      }
    });
    arms.torches = arms.torches.filter(({ lure, fire, at }) => {
      fire.position.set(lure.x + at.x, Math.max(0.5, lure.y + at.y), lure.z + at.z);
      if (lure.left > 0) return true;
      fire.stop();
      return false;
    });
  };
  return { broadside, defend, cloud, decoy };
}
