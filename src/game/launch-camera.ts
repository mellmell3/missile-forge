/** Raketenstart: Kamera vom Startplatz bis ins Meer */
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { altitude } from '../core/ascent.ts';
import { SCALE } from '../core/rocket.ts';
import { waveHeight } from '../core/waves.ts';
import { ease, type LaunchCam, type LaunchNow, Y } from './launch-types.ts';

/** Kamera vom Startplatz bis ins Meer */
export function createLaunchCamera({ camera, cam, user, now, arm, at, nose, quat, spot, own, out, lift, aspect, p, q, w }: {
  camera: PerspectiveCamera; cam: LaunchCam; user: { yaw: number; pitch: number; zoom: number }; now(): LaunchNow;
  /** Kamera, von der Kapsel aus */
  arm: Vector3; at: Vector3; nose: Vector3; quat: Quaternion; spot: Vector3; own: { half: number; far: number }; out(x: Vector3): Vector3; lift(): number; aspect(): number;
  /** Zwischenspeicher, die sich alle teilen */
  p: Vector3; q: Vector3; w: Vector3;
}) {
  const eye = new Vector3();
  const look = new Vector3();
  // ───────────── Kamera ─────────────
  const ground = new Vector3();
  const placeCamera = (dt: number) => {
    const { descent, splashed, time, freedAt, fall, podView, high, a, rocket, full, phase, sat, rolled, told } = now();
    if (descent) {
      // am Wasser: Blick von einem Boot aus, am Schluss näher
      const y = descent.group.position.y;
      const near = ease(splashed / 5);
      const yaw = 0.5 + user.yaw + (time - freedAt) * 0.006;
      eye.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar((58 - 26 * near) * user.zoom);
      eye.y = Math.max(3.4 + user.pitch * 20, waveHeight(eye.x, eye.z, time) + 1.8);
      look.set(0, y + 9 - 4 * near, 0);
      camera.up.copy(Y);
      camera.position.copy(eye);
      camera.lookAt(look);
      if (camera.fov !== 38) {
        camera.fov = 38;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      return;
    }
    if (fall) {
      // nah an der Kapsel, am offenen Schirm weiter weg
      const open = fall.chute === 'open' ? ease(fall.bloom) : fall.chute === 'torn' ? 0.55 : 0;
      const hot = ease(fall.heat * 2.5) * (1 - open);
      const yaw = -0.62 + 1.05 * hot + 0.16 * Math.sin((time - freedAt) * 0.11) + user.yaw;
      const tilt = Math.min(1.45, Math.max(-1.3, 0.2 - 0.12 * hot - 0.16 * open + user.pitch));
      const dist = (fall.tower ? 34 : 17 + 5 * hot + 66 * open) * user.zoom / Math.min(aspect(), 1.25) * 1.25;
      const back = cam.view === 'onboard';
      // aussen auf der Kapsel, Blick zurück über den Hals in den Schweif
      if (back) q.copy(nose).multiplyScalar(-3.2).addScaledVector(w.set(1, 0, 0).applyQuaternion(quat), 3.6);
      else out(q.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)).multiplyScalar(dist));
      const soft = time - freedAt < 4 ? 1.2 : back ? 0.12 : 0.35;
      arm.lerp(q, 1 - Math.exp(-dt / soft));
      eye.copy(at).add(arm);
      if (back) {
        look.copy(eye).addScaledVector(nose, 10).addScaledVector(w, -2.6);
        camera.up.copy(w);
      } else {
        look.copy(at).addScaledVector(nose, podView!.reach * 0.42 * open);
        camera.up.copy(Y);
      }
      if (!high) eye.y = Math.max(eye.y, waveHeight(eye.x, eye.z, time) + 2.5);
      camera.position.copy(eye);
      camera.lookAt(look);
      const s = cam.shake * cam.shake * 0.014;
      camera.rotateX(Math.sin(time * 47) * s);
      camera.rotateZ(Math.sin(time * 39 + 2) * s * 0.7);
      const fov = back ? 62 : 38;
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt / 0.35));
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      return;
    }
    const h = altitude(a!);
    const long = rocket ? rocket.length * SCALE : full;
    const still = phase === 'pad' || phase === 'count';
    const near = Math.min(aspect(), 1.25);
    let fov = 38;
    const orbitAt = (yaw: number, tilt: number, dist: number) => {
      const t = Math.min(1.45, Math.max(-1.3, tilt + user.pitch));
      const s = yaw + user.yaw;
      return p.set(Math.sin(s) * Math.cos(t), Math.sin(t), Math.cos(s) * Math.cos(t)).multiplyScalar(dist * user.zoom);
    };
    const chase = cam.view === 'chase' || (cam.view === 'auto' && (still || h > 420)) || (high && cam.view === 'ground');
    if (cam.view === 'onboard' && !still && phase !== 'freed') {
      // Kamera aussen an der Oberstufe, Blick nach hinten
      const back = q.set(0, 0, 1).applyQuaternion(quat);
      const outer = w.set(-1, 0, 0).applyQuaternion(quat);
      const rest = (full - long) / 2;
      eye.copy(at).addScaledVector(outer, 6.4).addScaledVector(back, -Math.min(9, long * 0.24) + rest * 0);
      look.copy(eye).addScaledVector(back, 10).addScaledVector(outer, -2.6);
      camera.up.copy(outer);
      fov = 62;
    } else {
      camera.up.copy(Y);
      if ((phase === 'freed' || phase === 'over') && freedAt && sat) {
        sat.group.getWorldPosition(spot).addScaledVector(nose, own.half);
        cam.away += (1 - cam.away) * (1 - Math.exp(-dt / 1.6));
        look.copy(at).lerp(spot, cam.away);
        eye.copy(look).add(orbitAt(-0.62 + (time - freedAt) * 0.03, 0.16, (long * 2.1) * (1 - cam.away) + own.far * cam.away));
      } else if (chase) {
        const up = ease((h - 420) / 1500);
        const wide = ease((h - 30_000) / 90_000);
        const yaw = still ? -0.5 + 0.022 * (time - rolled) : -0.42 - 0.22 * wide + 0.14 * Math.sin(time * 0.05);
        const tilt = still ? 0.03 : 0.02 + 0.13 * up + 0.05 * wide;
        const dist = (still ? long * 1.6 + 52 : long * 2.3 + 38) / near;
        eye.copy(out(orbitAt(yaw, tilt, dist))).add(at);
        look.copy(at);
        // Rakete etwas links, damit die Tafeln frei bleiben
        look.y -= long * (still ? 0.1 : 0.06);
        if (cam.view === 'auto' && !still && h < 1300) {
          // weicher Übergang von der Kamera am Boden
          const k = ease((h - 420) / 880);
          eye.lerp(q.copy(ground), 1 - k);
        }
      } else {
        eye.copy(ground);
        look.copy(at);
        const far = eye.distanceTo(at);
        fov = Math.max(9, Math.min(38, (long * 3.4 * 57.3) / far));
      }
      if (still) ground.copy(eye);
      else if (!high && phase === 'climb' && h < 420 && !told.has('spot')) {
        told.add('spot');
        ground.copy(out(q.set(-0.52, 0, 0.85).normalize().multiplyScalar(full * 1.5 + 118))).setY(9 + lift() * 0.4);
      }
    }
    if (!high) eye.y = Math.max(eye.y, waveHeight(eye.x, eye.z, time) + 2.5, Math.hypot(eye.x, eye.z) < (lift() ? 95 : 160) ? 5.5 + lift() : 0);
    camera.position.copy(eye);
    camera.lookAt(look);
    const s = cam.shake * cam.shake * 0.016;
    camera.rotateX(Math.sin(time * 47) * s);
    camera.rotateZ(Math.sin(time * 39 + 2) * s * 0.7);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = cam.view === 'onboard' ? fov : camera.fov + (fov - camera.fov) * (1 - Math.exp(-dt / 0.35));
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };
  return { placeCamera };
}
