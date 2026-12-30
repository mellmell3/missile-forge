// Träger mit Schanze aus der Nähe
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 26000);
const p = await (await b.newContext({ viewport: { width: 1280, height: 640 } })).newPage();
p.on('pageerror', (e) => console.log('FEHLER', e.stack));
await p.goto(process.env.MF); await p.waitForFunction('window.game'); await p.waitForSelector('#loading', { state: 'detached' });
console.log(await p.evaluate(() => { game.renderer.setAnimationLoop(null); game.build('nose-7 seek-4 body-4 body-4 engine-4 | fin-2@4.6'); game.battle.peace = true; game.pilot.on = false; game.go('carrier'); game.run(() => false, 0.5); return Object.keys(game.battle).join(','); }));
for (const [i, wait] of [[0, 3.2], [1, 1.6], [2, 1.1], [3, 1.4]]) {
  console.log(i, await p.evaluate((wait) => {
    game.run(() => false, wait);
    const scene = game.battle.scene; const jet = scene.getObjectByName('jet-flanker');
    if (!jet) return 'kein Jet';
    const cam = game.battle.camera.clone(); cam.fov = 38; cam.updateProjectionMatrix();
    const q = jet.position; const back = jet.position.clone().set(1.2, 0.25, 0.6).normalize().applyQuaternion(jet.quaternion).multiplyScalar(75);
    cam.position.copy(q).add(back); if (cam.position.y < 12) cam.position.y = 12; cam.lookAt(q); cam.updateMatrixWorld();
    game.renderer.render(scene, cam);
    return JSON.stringify([jet.visible, q.toArray().map(Math.round), game.battle.phase]);
  }, wait));
  await p.screenshot({ path: `.shots/z/schanze-${i}.png` });
}
clearTimeout(stop); await b.close();
