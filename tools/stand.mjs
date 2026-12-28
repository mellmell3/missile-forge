/**
 * Bild für die Tabelle im README: node tools/stand.mjs 1.2 → docs/screenshots/stand-1.2.jpg
 * Vier Szenen, passend zu dem, was im jeweiligen Stand neu ist.
 */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
const stand = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const stop = setTimeout(() => { console.log('Zeit um'); void b.close(); }, 27000);
try {
  await mkdir('docs/screenshots', { recursive: true });
  const p = await b.newPage({ viewport: { width: 1120, height: 630 } });
  p.on('pageerror', (e) => console.log(`[SEITENFEHLER] ${e.stack}`));
  await p.goto((process.env.MF ?? 'http://localhost:5183/'));
  await p.waitForFunction('window.game');
  await p.waitForSelector('#loading', { state: 'detached' });
  const shots = [];
  const snap = async () => shots.push((await p.screenshot({ type: 'png' })).toString('base64'));
  const run = (until) => p.evaluate(`game.run(() => ${until}, 40)`);
  /** sorgfältig spielen, bis until() stimmt */
  const play = (until, seconds) => p.evaluate(async ([stop, max]) => {
    const done = new Function('s', `return ${stop}`);
    const go = (sel) => { const b = document.querySelector(sel); return !b.disabled && (b.click(), true); };
    const s = game.central.shift;
    const end = performance.now() + max * 1000;
    while (!s.over && !done(s) && performance.now() < end) {
      for (const c of s.contacts.filter((e) => !e.fate).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) {
        const text = s.lines.filter((l) => l.id === c.id && l.from === 'ship').map((l) => l.text).join(' ');
        const near = !c.halt && Math.cos(c.heading) * -c.x + Math.sin(c.heading) * c.z > 0.93 * Math.hypot(c.x, c.z);
        const has = (q) => c.asked[q] !== undefined;
        if (c.shown === 'friend' || text.includes(`Losung ${s.word}`) || (!near && !has('warn')) || !game.central.spot(c.id)) continue;
        const act = !c.shown ? 'ping' : !has('call') ? 'call' : !has('warn') ? 'warn' : near && s.time - Math.max(...Object.values(c.asked)) > 1.7 ? 'fire' : null;
        if (!act) continue;
        game.central.select(c.id);
        if (!go(act === 'fire' ? '.fire' : `[data-ask=${act}]`)) continue;
        if (act === 'fire') {
          game.run(() => game.battle.phase !== 'fly', 70);
          await new Promise((r) => setTimeout(r, 950));
          document.querySelector('.sheet .go').click();
          game.renderer.setAnimationLoop(null);
        }
        break;
      }
      const t = s.time;
      game.tick(() => s.over || s.time > t + 0.6, 5);
    }
  }, [until, seconds]);
  const scenes = {
    '1.1': async () => {
      await snap();
      await p.evaluate("game.save.sunk.dinghy = 1; game.pilot.on = game.battle.peace = true; game.go('trawler'); game.battle.mission.hp = 50; game.run(() => game.battle.carry < 1.95)");
      await snap();
      await p.evaluate("game.run(() => game.battle.carry === 0); game.run(() => false, 2.6)");
      await snap();
      await p.evaluate("game.run(() => game.battle.phase === 'impact'); game.run(() => false, 2.3)");
      await p.waitForTimeout(600);
      await snap();
    },
    '1.2': async () => {
      const seed = (n) => p.evaluate(`{ let s = ${n}; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }`);
      const parts = (n) => p.evaluate(`game.build('${n}')`);
      const settle = async () => { await p.waitForTimeout(650); await snap(); };
      // Geschütz feuert, aus der Nähe
      await p.evaluate('game.pilot.on = true; document.querySelector(".hud").style.visibility = "hidden"');
      await parts('4333');
      await p.evaluate("game.go('patrol'); window.n = 0; const note = game.battle.onNoise; game.battle.onNoise = (k, ...r) => { if (k === 'gun') n++; note(k, ...r); }; game.run(() => n >= 2, 40)");
      await p.evaluate(`(() => { const { flight, track } = game.battle.state(); const x = track.x + Math.cos(track.heading) * 15.4, z = track.z - Math.sin(track.heading) * 15.4;
        const a = Math.atan2(flight.pos.x - x, flight.pos.z - z) + 0.9, cam = game.battle.camera;
        cam.position.set(x + Math.sin(a) * 17, 9.6, z + Math.cos(a) * 17); cam.lookAt(x, 5.6, z); cam.updateMatrixWorld(); game.renderer.render(game.battle.scene, cam); })()`);
      await snap();
      await p.evaluate('document.querySelector(".hud").style.visibility = ""; game.toWorkshop()');
      // im Feuer
      await parts('4311'); await seed(7);
      await p.evaluate("game.go('frigate')");
      await run('game.battle.carry === 0 && game.battle.readout.distance < 850');
      await settle();
      await p.evaluate('game.toWorkshop()');
      // abgeschossen
      await seed(21);
      await p.evaluate("game.go('frigate')");
      await run("game.battle.phase === 'impact'"); await run('false'.concat(' || (window.k = (window.k ?? 0) + 1) > 24'));
      await settle();
      await p.evaluate('game.toWorkshop()');
      // versenkt
      await parts('4333'); await seed(3);
      await p.evaluate("game.battle.peace = true; game.go('corvette'); game.battle.mission.hp = 100");
      await run("game.battle.phase === 'impact'"); await p.evaluate('game.run(() => false, 2.3)');
      await settle();
    },
    '1.3': async () => {
      const at = async (sel) => { const r = await p.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      const drag = async (part, x, y) => {
        await p.mouse.move(...(await at(`[data-part=${part}]`))); await p.mouse.down();
        await p.mouse.move(700, 300, { steps: 6 }); await p.mouse.move(x, y, { steps: 10 }); await p.waitForTimeout(600);
      };
      await p.evaluate("document.querySelector('.toast').style.visibility = 'hidden'");
      // Tank in der Hand
      await p.evaluate("game.build('nose-2 body-2 body-2 engine-2 | fin-2@3.9')");
      await p.click('.tabs button:has-text("Rumpf")');
      await drag('charge-2', 330, 175); await snap();
      // eingerastet
      await p.mouse.move(250, 325, { steps: 8 }); await p.waitForTimeout(500); await p.mouse.up(); await p.mouse.move(400, 620); await p.waitForTimeout(900); await snap();
      // Flügel zu weit vorn: zappelt
      await p.evaluate("game.build('nose-4 body-3 body-1 engine-3 | fin-3@4.2')");
      await p.click('.tabs button:has-text("Flügel")');
      await p.evaluate("document.querySelector('.cards').scrollLeft = 400"); await p.waitForTimeout(700);
      await drag('wing-2', 270, 330); await p.mouse.up(); await p.mouse.move(400, 620); await p.waitForTimeout(700); await snap();
      // selbst gebaut im Flug
      await p.evaluate("game.build('nose-2 charge-2 body-2 body-2 engine-2 | fin-3@4.6 wing-3@2.8'); game.pilot.on = game.battle.peace = true; game.go('corvette'); game.run(() => game.battle.carry === 0, 40); game.run(() => false, 0.75)");
      await p.waitForTimeout(500); await snap();
    },
    '1.8': async () => {
      await p.setViewportSize({ width: 1280, height: 720 });
      const flown = (t) => run(`game.battle.carry === 0 && game.battle.state().flight.time > ${t}`);
      // Schicht am Tag und in der Nacht, je ein Kontakt an fester Stelle
      const start = async (level, x, z) => {
        await p.evaluate(`game.build('nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72'); game.battle.peace = true; game.watch(${level})`);
        await p.click('.central [data-primary]');
        await p.evaluate(`game.tick(() => game.central.shift.contacts.length > 0, 60); Object.assign(game.central.shift.contacts[0], { x: ${x}, z: ${z} }); game.shootAt(game.central.shift.contacts[0])`);
        await p.waitForTimeout(150);
      };
      await start(2, 500, -2300);
      await p.evaluate('game.run(() => false, 0.1)'); await snap();
      await flown(0.2); await snap();
      await flown(0.45); await snap();
      await p.reload();
      await p.waitForFunction('window.game');
      await p.waitForSelector('#loading', { state: 'detached' });
      await start(1, 1500, -1800);
      await flown(0.24); await snap();
    },
    '1.7': async () => {
      await p.setViewportSize({ width: 1280, height: 720 });
      const late = 's.contacts.filter((c) => c.fate).length > 1 && s.contacts.filter((c) => !c.fate).length > 3 && s.lines.length > 12';
      const latest = "(() => { const s = game.central.shift; const id = s.lines.at(-1).id; if (s.contacts.some((c) => c.id === id && !c.fate)) game.central.select(id); game.central.update(0.016); })()";
      await p.evaluate("game.save.sunk = { dinghy: 1 }; game.build('nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72'); game.watch(4)");
      await p.waitForTimeout(250);
      await p.evaluate('game.pilot.on = true; game.tick(() => false, 2)');
      await snap();
      for (const level of [4, 5]) {
        if (level === 5) await p.evaluate('game.toWorkshop(); game.watch(5)');
        await p.click('.central [data-primary]');
        await play(late, 8);
        await p.evaluate(latest);
        await snap();
      }
      await play('false', 9);
      await p.waitForSelector('.log', { timeout: 3000 });
      await p.waitForTimeout(1200);
      await snap();
    },
    '1.6': async () => {
      await p.setViewportSize({ width: 1280, height: 720 });
      const late = 's.contacts.filter((c) => c.fate).length > 1 && s.contacts.filter((c) => !c.fate).length > 3 && s.lines.length > 12';
      const latest = "(() => { const s = game.central.shift; const id = s.lines.at(-1).id; if (s.contacts.some((c) => c.id === id && !c.fate)) game.central.select(id); game.central.update(0.016); })()";
      await p.evaluate("game.save.sunk = { dinghy: 1 }; game.build('nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72'); game.watch(4)");
      await p.waitForTimeout(250);
      await p.evaluate('game.pilot.on = true; game.central.update(0)');
      await snap();
      await p.click('.central [data-primary]');
      await play(late, 9);
      await p.evaluate(latest);
      await snap();
      await play('false', 12);
      await p.waitForSelector('.log', { timeout: 3000 });
      await p.waitForTimeout(1200);
      const log = (await p.screenshot({ type: 'png' })).toString('base64');
      await p.evaluate('game.toWorkshop(); game.watch(5)');
      await p.click('.central [data-primary]');
      await play(late, 9);
      await p.evaluate(latest);
      await snap();
      shots.push(log);
    },
    '1.5': async () => {
      await p.evaluate("game.save.sunk = { dinghy: 1 }; game.build('nose-6 body-2 body-3 engine-4 | fin-2@5.7 wing-5@2.72'); game.watch(4)");
      await p.waitForTimeout(250);
      await p.evaluate('game.pilot.on = true; game.central.update(0)');
      await snap();
      await p.click('.central [data-primary]');
      await play('s.contacts.filter((c) => !c.fate).length > 3 && s.contacts.some((c) => c.shown && !c.fate && c.asked.call && s.time - c.asked.call > 2.3)', 6);
      await p.evaluate("(() => { const s = game.central.shift; game.central.select(s.contacts.filter((c) => !c.fate && c.asked.call).sort((a, b) => b.asked.call - a.asked.call)[0].id); game.central.update(0); })()");
      await snap();
      await play('false', 14);
      await p.waitForSelector('.log', { timeout: 3000 });
      await p.waitForTimeout(1200);
      const log = (await p.screenshot({ type: 'png' })).toString('base64');
      // Startbild am Tag aus einer eigenen Schicht
      await p.evaluate("game.toWorkshop(); game.watch(2)");
      await p.click('.central [data-primary]');
      await p.evaluate("game.battle.peace = true; game.tick(() => game.central.shift.contacts.length > 0, 60); Object.assign(game.central.shift.contacts[0], { x: 900, z: -2300 }); game.shootAt(game.central.shift.contacts[0])");
      await p.waitForTimeout(100);
      await p.evaluate("game.run(() => game.battle.carry === 0 && game.battle.state().flight.time > 0.16, 8)");
      await snap();
      shots.push(log);
    },
    '1.4': async () => {
      await p.evaluate("document.querySelector('.toast').style.visibility = 'hidden'; game.save.metals = ['steel']; game.save.coins = 1480; game.save.sunk = { dinghy: 1, speedboat: 1, trawler: 1, patrol: 1, corvette: 1 }; game.save.target = 'corvette'");
      const tap = async (part) => { // Teil in der Rakete antippen
        const at = await p.evaluate(([n]) => { let g; game.workshop.scene.traverse((o) => { if (o.name === n && o.children.length) g = o; }); const v = g.localToWorld(g.position.clone().set(0, 0, 0.55)).project(game.workshop.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; }, [part]);
        await p.mouse.click(at.x, at.y); await p.click('[aria-label="Anpassen"]');
      };
      // Farbe wählen
      await p.evaluate("game.build('nose-5[c5] charge-1[c1] body-2[c1] brain-1 body-1[c5] engine-5[c5] | wing-4[c5]@2.95 fin-2[c1]@4.6')"); await p.waitForTimeout(800);
      await tap('body-2'); await p.waitForTimeout(600); await snap(); await p.click('[aria-label="Fertig"]');
      // Muster, Stahl, neue Teile
      await p.evaluate("game.build('nose-6[steel] charge-3[c7,w3] body-3[c7,w2] engine-4[steel] | fin-3[c6]@4.55 wing-5[steel]@2.85')"); await p.waitForTimeout(800);
      await tap('charge-3'); await p.click('.tabs button:has-text("Muster")'); await p.waitForTimeout(600); await snap(); await p.click('[aria-label="Fertig"]');
      // Klappflügel angelegt unter dem Jet, dann offen im Flug
      await p.evaluate("game.build('nose-4[c3,w1] body-3[c3,w1] body-2[c3,w1] engine-5[c3] | fin-3[c3]@4.8 wing-5[c3]@2.6'); game.pilot.on = game.battle.peace = true; game.go('corvette'); game.run(() => game.battle.carry < 1.05)");
      const look = (x, y, z) => p.evaluate(([a, b, c]) => { document.querySelector('.hint').style.visibility = 'hidden'; const f = game.battle.state().flight.pos, cam = game.battle.camera; cam.position.set(f.x + a, f.y + b, f.z + c); cam.lookAt(f.x, f.y, f.z); cam.updateMatrixWorld(); game.renderer.render(game.battle.scene, cam); }, [x, y, z]);
      await look(5.4, -2.1, 3.4); await snap();
      await p.evaluate('game.run(() => game.battle.carry === 0 && game.battle.state().flight.time > 1.5)'); await look(4.6, 1.7, 5.2); await snap();
    }
  };
  await scenes[stand]();
  await p.setViewportSize({ width: 1280, height: 724 });
  await p.setContent(`<body style="margin:0;background:#0c1013;display:grid;grid-template-columns:1fr 1fr;gap:4px">${shots.map((s) => `<img style="width:100%;display:block" src="data:image/png;base64,${s}">`).join('')}</body>`);
  await p.waitForTimeout(200);
  await p.screenshot({ path: `docs/screenshots/stand-${stand}.jpg`, type: 'jpeg', quality: 88 });
} finally { clearTimeout(stop); await b.close(); }
