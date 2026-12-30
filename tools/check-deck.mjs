/**
 * Start vom eigenen Schiff: berührt die Rakete beim Abheben etwas, fährt die Kamera durch das Schiff, bleibt alles auf dem Bildschirm?
 * node tools/check-deck.mjs <Grösse> [Bau] [Ziel x,z] [Winkel vom Bug in Grad, Steuerbord positiv] (MF = Adresse, REFITS = Umbauten als JSON)
 */
import { chromium } from 'playwright-core';
const [,, size = '1280x800', bau = 'nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72', at = '500,-2300', off = '83'] = process.argv;
const [width, height] = size.split('x').map(Number);
const [x, z] = at.split(',').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('ZU LANG'); browser.close(); process.exit(1); }, 26000);
const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.env.MF ?? 'http://localhost:5183/');
await page.waitForFunction('window.game');
await page.waitForSelector('#loading', { state: 'detached' });
const result = await page.evaluate(({ bau, x, z, off, refits }) => {
  const { game } = window;
  game.save.refits = refits;
  game.renderer.setAnimationLoop(null);
  game.build(bau);
  game.watch('word');
  game.battle.peace = true;
  document.querySelector('.central [data-primary]').click();
  game.tick(() => game.central.watch.contacts.length > 0, 200, 1 / 10);
  const c = game.central.watch.contacts[0];
  Object.assign(c, { x, z });
  const s = game.central.watch;
  s.course = s.ordered = Math.atan2(x, -z) - (off * Math.PI) / 180;
  game.shootAt(c);
  const { battle } = game;
  battle.update(1 / 60);
  battle.scene.updateMatrixWorld(true);
  const ownShip = battle.scene.children.find((o) => o.name === 'own-ship');
  const rocket = battle.scene.children.find((o) => o.name === 'missile');
  if (!ownShip || !rocket) return { missing: [!!ownShip, !!rocket] };
  // Dreiecke des Schiffs in der Welt, nur rund ums Startgerät
  const v = battle.camera.position.clone();
  const triangles = () => {
    const out = [];
    ownShip.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.getAttribute('position');
      const index = o.geometry.index.array;
      const world = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); world.set([v.x, v.y, v.z], i * 3); }
      for (let i = 0; i < index.length; i += 3) {
        const t = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3].map((k) => [world[k], world[k + 1], world[k + 2]]);
        if (t.some((q) => Math.hypot(q[0], q[2]) < 24)) out.push(t);
      }
    });
    return out;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** schneidet die Strecke p–q das Dreieck? */
  const crosses = (p, q, [a, b, d]) => {
    const [e1, e2, dir, s] = [sub(b, a), sub(d, a), sub(q, p), sub(p, a)];
    const h = cross(dir, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) return false;
    const u = dot(s, h) / det;
    if (u < 0 || u > 1) return false;
    const k = cross(s, e1);
    const w = dot(dir, k) / det;
    if (w < 0 || u + w > 1) return false;
    const t = dot(e2, k) / det;
    return t >= 0 && t <= 1;
  };
  /** kleinster Abstand eines Punkts zu einer Ecke oder Kantenmitte */
  const gap = (p, list) => {
    let best = Infinity;
    for (const [a, b, d] of list) for (const q of [a, b, d, a.map((n, i) => (n + b[i]) / 2), b.map((n, i) => (n + d[i]) / 2)]) best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    return best;
  };
  /** Kanten der Rakete samt Startstufe, ohne Feuer */
  const edges = () => {
    const out = [];
    rocket.updateMatrixWorld(true);
    rocket.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.index || o.material.transparent || o.geometry.isInstancedBufferGeometry) return;
      const p = o.geometry.getAttribute('position');
      const index = o.geometry.index.array;
      const at = (i) => { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); return [v.x, v.y, v.z]; };
      for (let i = 0; i < index.length; i += 3) out.push([at(index[i]), at(index[i + 1]), o.name || o.parent.name || '?']);
    });
    return out;
  };
  const report = { camera: Infinity, through: 0, touch: {}, low: Infinity };
  let before = null;
  let frames = 0;
  const still = triangles();
  while (frames++ < 400) {
    const flight = battle.state()?.flight;
    if (!flight || flight.time > 2.2) break;
    battle.scene.updateMatrixWorld(true);
    const eye = battle.camera.position.toArray();
    if (frames % 6 === 1 || flight.time > 0) {
      const near = still.filter((t) => Math.hypot(t[0][0] - eye[0], t[0][1] - eye[1], t[0][2] - eye[2]) < 6);
      report.camera = Math.min(report.camera, gap(eye, near));
      if (before) for (const t of near) if (crosses(before, eye, t)) report.through++;
      before = eye;
    }
    // Berührung: auf der Schiene und in vier Augenblicken beim Abheben
    const when = battle.carry > 0 ? (frames === 1 ? 'Schiene' : null) : [0.05, 0.15, 0.25, 0.35, 0.45].find((t) => flight.time >= t && !(t in report.touch));
    if (when != null) {
      const lines = edges();
      for (const [a] of lines) report.low = Math.min(report.low, a[1]);
      const box = lines.reduce((b, [a]) => [Math.min(b[0], a[0]), Math.max(b[1], a[0]), Math.min(b[2], a[1]), Math.max(b[3], a[1]), Math.min(b[4], a[2]), Math.max(b[5], a[2])], [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]);
      const close = still.filter((t) => [0, 1, 2].every((k) => Math.max(t[0][k], t[1][k], t[2][k]) >= box[k * 2] && Math.min(t[0][k], t[1][k], t[2][k]) <= box[k * 2 + 1]));
      // Ort im Raum der Schiene: quer, über der Raketenachse, nach vorn
      const { yaw } = flight;
      const local = (p) => {
        const [px, pz] = [p[0] * Math.cos(yaw) - p[2] * Math.sin(yaw), p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw)];
        const y = p[1] - 7.4;
        return [px, y * Math.cos(0.6) + pz * Math.sin(0.6), y * Math.sin(0.6) - pz * Math.cos(0.6)].map((n) => +n.toFixed(2));
      };
      // zuerst die Kästen vergleichen, das geht viel schneller als schneiden
      const boxes = close.map((q) => [0, 1, 2].flatMap((k) => [Math.min(q[0][k], q[1][k], q[2][k]), Math.max(q[0][k], q[1][k], q[2][k])]));
      const apart = (a, b, q) => Math.max(a[0], b[0]) < q[0] || Math.min(a[0], b[0]) > q[1] || Math.max(a[1], b[1]) < q[2] || Math.min(a[1], b[1]) > q[3] || Math.max(a[2], b[2]) < q[4] || Math.min(a[2], b[2]) > q[5];
      const hits = {};
      for (const [a, b, name] of lines) {
        const t = close.find((q, i) => !apart(a, b, boxes[i]) && crosses(a, b, q));
        if (!t) continue;
        const spot = local(a);
        const key = `${name} ${spot[2].toFixed(0)}`;
        const h = (hits[key] ??= { n: 0, x: [9, -9], off: [9, -9], ship: local(t[0]) });
        h.n++;
        for (const [k, i] of [['x', 0], ['off', 1]]) h[k] = [Math.min(h[k][0], spot[i]), Math.max(h[k][1], spot[i])];
      }
      report.touch[when] = hits;
    }
    battle.update(1 / 60);
  }
  report.frames = frames;
  return report;
}, { bau, x, z, off: Number(off) , refits: JSON.parse(process.env.REFITS ?? '{}') });
const { touch = {}, ...rest } = result;
const ok = !result.missing && !errors.length && result.camera > 1 && !result.through && result.low > 3.9 && Object.keys(touch).length === 6 && Object.values(touch).every((t) => !Object.keys(t).length);
console.log(ok ? 'ok    ' : 'FEHLER', size, `${off}°`, bau.slice(0, 60), JSON.stringify(rest), errors.length ? errors : '');
for (const [when, hits] of Object.entries(touch)) for (const [name, h] of Object.entries(hits)) console.log(' ', when, name, JSON.stringify(h));
clearTimeout(stop);
await browser.close();
process.exitCode = ok ? 0 : 1;
