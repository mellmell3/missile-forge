/** Prüfseite der Werkstatt: Ziehen dreht, Tasten 1-4 wechseln Teile. window.api für Bilder. */
import { Mesh, Vector3, type BufferAttribute, Matrix4 } from 'three';
import { partsOf, SLOTS, STARTER, type Loadout, type PartId } from '../src/core/parts.ts';
import { createRenderer } from '../src/game/renderer.ts';
import { createWorkshop } from '../src/models/workshop.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const free = document.querySelector<HTMLDivElement>('#free')!;
const panel = document.querySelector<HTMLDivElement>('#panel')!;
const sheet = document.querySelector<HTMLDivElement>('#sheet')!;
const renderer = createRenderer(canvas);
const t0 = performance.now();
let shop = createWorkshop(renderer);
const createMs = performance.now() - t0;

type Rect = { x: number; y: number; width: number; height: number };
/** gleiche Aufteilung wie später die Oberfläche */
function layout(w: number, h: number): Rect {
  if (w < 600 && h > w) return { x: 0, y: 56, width: w, height: 330 };
  if (h < 500) return { x: 0, y: 0, width: Math.min(460, w - 340), height: h };
  return { x: 0, y: 0, width: w - 420, height: h };
}
let area: Rect = layout(innerWidth, innerHeight);
function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  area = layout(innerWidth, innerHeight);
  shop.resize(innerWidth, innerHeight, area);
  Object.assign(free.style, { left: `${area.x}px`, top: `${area.y}px`, width: `${area.width}px`, height: `${area.height}px` });
  const below = area.width === innerWidth;
  Object.assign(panel.style, below
    ? { left: '0', top: `${area.y + area.height}px`, width: '100%', bottom: '0', height: 'auto' }
    : { left: `${area.width}px`, top: '0', width: `${innerWidth - area.width}px`, bottom: '0', height: 'auto' });
}
addEventListener('resize', resize);
let loadout: Loadout = { ...STARTER };
shop.setLoadout(loadout);
resize();

let running = true;
let clock = 0;
let last = performance.now();
let frames: number[] = [];
let firstRender = 0;
function frame(now: number): void {
  if (running) {
    const dt = Math.min(0.05, (now - last) / 1000);
    clock += dt;
    shop.update(clock, dt);
    const t = performance.now();
    renderer.render(shop.scene, shop.camera);
    firstRender ||= performance.now() - t;
    frames.push(now - last);
    if (frames.length > 240) frames.shift();
  }
  last = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

let px = 0;
let py = 0;
canvas.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (e.buttons) { shop.drag(e.clientX - px, e.clientY - py); px = e.clientX; py = e.clientY; } });
canvas.addEventListener('pointerup', () => shop.release());
addEventListener('keydown', (e) => {
  const slot = SLOTS[Number(e.key) - 1];
  if (!slot) return;
  const list = partsOf(slot);
  const i = list.findIndex((p) => p.id === loadout[slot]);
  loadout = { ...loadout, [slot]: list[(i + 1) % list.length]!.id };
  shop.setLoadout(loadout);
});

const load = (n: string): Loadout => ({
  nose: `nose-${n[0]}` as PartId, body: `body-${n[1]}` as PartId, wings: `wings-${n[2]}` as PartId, engine: `engine-${n[3]}` as PartId
});
/** Ziel-Lage über drag anfahren, damit nichts am Vertrag vorbei geht */
let yawNow = 2.15;
let pitchNow = 0.1;
const api = {
  renderer, get shop() { return shop; },
  stop() { running = false; },
  /** fester Zustand: Teile, Drehung, Neigung */
  show(code: string, yaw = 2.15, pitch = 0.1, time = 5) {
    running = false;
    shop.setLoadout(load(code));
    shop.drag((yaw - yawNow) / 0.0085, -(pitch - pitchNow) / 0.0062);
    yawNow = yaw;
    pitchNow = pitch;
    for (let i = 0; i < 12; i++) shop.update(time, 0.1);
    renderer.render(shop.scene, shop.camera);
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, z: shop.camera.position.z };
  },
  /** echte Zahl der Zeichenaufrufe samt Spiegelbild und Schatten */
  cost(code: string) {
    api.show(code);
    renderer.info.autoReset = false;
    renderer.info.reset();
    shop.update(5, 0.016);
    renderer.render(shop.scene, shop.camera);
    const out = { ...renderer.info.render };
    renderer.info.autoReset = true;
    const t = performance.now();
    for (let i = 0; i < 200; i++) { shop.update(5 + i * 0.016, 0.016); renderer.render(shop.scene, shop.camera); }
    return { calls: out.calls, triangles: out.triangles, cpuMsPerFrame: (performance.now() - t) / 200 };
  },
  /** Grafikzeit: rendern und mit readPixels auf das Ende warten */
  gpu(code: string, frames = 60) {
    api.show(code);
    const gl = renderer.getContext();
    const one = new Uint8Array(4);
    const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    wait();
    const t = performance.now();
    for (let i = 0; i < frames; i++) { shop.update(5 + i * 0.016, 0.016); renderer.render(shop.scene, shop.camera); wait(); }
    return { msPerFrame: (performance.now() - t) / frames, size: [canvas.width, canvas.height] };
  },
  /** Was kostet was? Median je Bild, einzelne Teile ausgeschaltet */
  split(code = '4333') {
    api.show(code);
    const gl = renderer.getContext();
    const one = new Uint8Array(4);
    const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    const run = (draw: () => void) => {
      const list = [];
      for (let i = 0; i < 90; i++) { wait(); const t = performance.now(); draw(); wait(); list.push(performance.now() - t); }
      list.sort((a, b) => a - b);
      return [+list[9]!.toFixed(2), +list[45]!.toFixed(2)];
    };
    const full = () => renderer.render(shop.scene, shop.camera);
    const floor = shop.scene.getObjectByName('floor')!;
    const hangar = shop.scene.getObjectByName('hangar')!;
    const out: Record<string, number[]> = { leer: run(() => renderer.clear()), alles: run(full) };
    const hook = floor.onBeforeRender;
    floor.onBeforeRender = () => {};
    out.ohneSpiegelbild = run(full);
    renderer.shadowMap.autoUpdate = false;
    out.ohneSpiegelbildUndSchatten = run(full);
    renderer.shadowMap.autoUpdate = true;
    floor.visible = false;
    out.ohneBoden = run(full);
    hangar.visible = false;
    out.ohneBodenUndHangar = run(full);
    floor.visible = hangar.visible = true;
    floor.onBeforeRender = hook;
    out.nochmalAlles = run(full);
    return out;
  },
  /** Ziehen, loslassen, 6 s laufen lassen: Neigung und Drehtempo zu einigen Zeiten */
  spin() {
    api.show('4333');
    const head = () => { const f = shop.scene.getObjectByName('missile')!; const d = new Vector3(); f.getWorldDirection(d); return [Math.atan2(d.x, d.z), Math.asin(-d.y)]; };
    let max = 0;
    for (let i = 0; i < 12; i++) { shop.drag(14, -30); shop.update(5, 0.016); max = Math.max(max, Math.abs(head()[1]!)); }
    shop.release();
    const log: number[][] = [];
    let before = head()[0]!;
    for (let i = 1; i <= 375; i++) {
      shop.update(5 + i * 0.016, 0.016);
      const [y, p] = head();
      max = Math.max(max, Math.abs(p!));
      let d = y! - before;
      d = Math.atan2(Math.sin(d), Math.cos(d)) / 0.016;
      before = y!;
      if (i === 1 || i % 62 === 0) log.push([+(i * 0.016).toFixed(2), +d.toFixed(3), +p!.toFixed(3)]);
    }
    return { maxPitchDeg: (max * 180) / Math.PI, 'Zeit, rad/s, Neigung': log };
  },
  /** Eine Rakete rundherum, als Kontaktbogen */
  turns(code: string) {
    sheet.innerHTML = '';
    sheet.style.display = 'flex';
    for (let i = 0; i < 9; i++) {
      api.show(code, 0.4 + (i / 9) * Math.PI * 2, 0.12);
      const img = new Image(400);
      img.src = canvas.toDataURL('image/jpeg', 0.9);
      sheet.append(img);
    }
  },
  /** Vorschaubilder müssen auch vor setLoadout und resize gehen */
  early() {
    running = false;
    shop.dispose();
    shop = createWorkshop(renderer);
    return Object.values(shop.thumbnails(96)).every((u) => u.length > 2000);
  },
  /** Einsetz-Bewegung nach t Sekunden */
  swap(from: string, to: string, t: number) {
    api.show(from);
    shop.setLoadout(load(to));
    for (let s = 0; s < t - 1e-6; s += 0.02) shop.update(5, 0.02);
    renderer.render(shop.scene, shop.camera);
  },
  guides(on: boolean) { free.style.display = panel.style.display = on ? 'block' : 'none'; },
  thumbs(size: number, show = size) {
    running = false;
    const state = () => JSON.stringify([renderer.getSize({ set(x: number, y: number) { return [x, y]; } } as never), renderer.getPixelRatio(), renderer.getRenderTarget(), renderer.getClearAlpha(), renderer.autoClear, renderer.info.memory]);
    const before = state();
    const t = performance.now();
    const list = shop.thumbnails(size);
    const ms = performance.now() - t;
    const after = state();
    sheet.innerHTML = '';
    sheet.style.display = 'flex';
    for (const [id, url] of Object.entries(list)) {
      const box = document.createElement('div');
      const img = new Image(show, show);
      img.src = url;
      box.append(img, document.createElement('br'), id);
      sheet.append(box);
    }
    return { ms, same: before === after, before, after, kb: Object.values(list).reduce((n, u) => n + u.length, 0) / 1024 };
  },
  /** Ragt irgendeine Kombination in irgendeiner Lage aus dem freien Bereich? */
  checkFit() {
    running = false;
    const p = new Vector3();
    const m = new Matrix4();
    let worst = -99;
    let fill = 0;
    let far = 0;
    let low = 99;
    let at = '';
    for (const n of '1234') for (const b of '123') for (const w of '123') for (const e of '123') {
      const code = n + b + w + e;
      let wide = 0;
      for (const pitch of [-0.8727, 0, 0.8727]) for (let k = 0; k < 8; k++) {
        api.show(code, (k / 4) * Math.PI, pitch);
        far = Math.max(far, shop.camera.position.z);
        shop.scene.updateMatrixWorld(true);
        shop.scene.getObjectByName('missile')!.traverse((o) => {
          if (!(o instanceof Mesh) || o.name === 'flame') return;
          const pos = o.geometry.attributes.position as BufferAttribute;
          for (let c = 0; c < (o.name === 'fins' ? 4 : 1); c++) {
            m.copy(o.matrixWorld);
            if (o.name === 'fins') m.multiply(new Matrix4().fromArray((o as unknown as { instanceMatrix: BufferAttribute }).instanceMatrix.array, c * 16));
            for (let i = 0; i < pos.count; i += 7) {
              p.fromBufferAttribute(pos, i).applyMatrix4(m);
              low = Math.min(low, p.y);
              p.project(shop.camera);
              const x = (p.x * 0.5 + 0.5) * innerWidth;
              const y = (0.5 - p.y * 0.5) * innerHeight;
              const out = Math.max(area.x - x, x - area.x - area.width, area.y - y, y - area.y - area.height);
              if (out > worst) { worst = out; at = `${code} yaw ${k} pitch ${pitch}`; }
              wide = Math.max(wide, Math.abs(x - area.x - area.width / 2) / (area.width / 2), Math.abs(y - area.y - area.height / 2) / (area.height / 2));
            }
          }
        });
      }
      fill += wide / 108;
    }
    return { worstOutsidePx: worst, at, averageFill: fill, farthestCamera: far, lowestPoint: low };
  },
  /** Speicher nach mehrfachem Auf- und Abbau */
  leaks() {
    running = false;
    const count = () => ({ ...renderer.info.memory });
    const list = [];
    for (let i = 0; i < 3; i++) {
      shop.dispose();
      list.push(count());
      shop = createWorkshop(renderer);
      shop.setLoadout(load('4333'));
      resize();
      renderer.render(shop.scene, shop.camera);
      list.push(count());
    }
    return list;
  },
  speed() {
    const s = [...frames].sort((a, b) => a - b);
    return { createMs, firstRender, programs: renderer.info.programs?.length, frames: s.length, median: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)] };
  }
};
Object.assign(window, { api });
