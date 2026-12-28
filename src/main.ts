import './ui/style.css';
import { isUnlocked, loadSave, storeSave } from './core/save.ts';
import { isOver, payout } from './core/mission.ts';
import { SHIPS, shipById, type ShipDef } from './core/ships.ts';
import { createBattle } from './game/battle.ts';
import { allowTilt, createInput } from './game/input.ts';
import { createRenderer } from './game/renderer.ts';
import { shipThumbs } from './game/ship-thumbs.ts';
import { createWorkshop } from './models/workshop.ts';
import { createHud } from './ui/hud.ts';
import { createPanel } from './ui/panel.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const loading = document.querySelector<HTMLElement>('#loading')!;
const touch = matchMedia('(pointer: coarse)').matches;
const save = loadSave(localStorage);
const renderer = createRenderer(canvas);

let screen: 'workshop' | 'battle' = 'workshop';
let paused = false;
/** laufende Verzögerungen des Einsatzes, werden beim Verlassen gelöscht */
let timers: number[] = [];
const later = (ms: number, go: () => void) => timers.push(window.setTimeout(go, ms));
const cancel = () => {
  timers.forEach(clearTimeout);
  timers = [];
};

const input = createInput(canvas);
input.mode = save.steering;
const workshop = createWorkshop(renderer);
workshop.setLoadout(save.loadout);

const persist = () => void storeSave(localStorage, save);

const panel = createPanel({
  save, touch, changed: persist,
  show: (loadout) => workshop.setLoadout(loadout),
  start: () => void startMission(shipById(save.target)!),
  steering: async () => {
    if (save.steering === 'finger' && !(await allowTilt())) return panel.note('Neigen geht hier nicht');
    save.steering = save.steering === 'finger' ? 'tilt' : 'finger';
    input.mode = save.steering;
    persist();
    panel.refresh();
  }
});
const hud = createHud({ camera: () => battle.toggleCamera(), quit: () => finish() });
ui.append(panel.root, hud.root);
const battle = createBattle(renderer, input);

const hint = (): string => {
  if (Object.keys(save.sunk).length) return '';
  return !touch ? 'Mit der Maus steuern' : save.steering === 'tilt' ? 'Handy neigen' : 'Ziehen zum Steuern';
};

async function startMission(def: ShipDef): Promise<void> {
  if (!isUnlocked(save, def.id)) return;
  // iOS vergisst die Erlaubnis beim Schliessen, darum bei jedem Start fragen
  if (save.steering === 'tilt') input.mode = (await allowTilt()) ? 'tilt' : 'finger';
  cancel();
  screen = 'battle';
  paused = false;
  panel.root.hidden = true;
  battle.begin(def, save.loadout);
  hud.begin(battle.mission!, hint());
}

function toWorkshop(): void {
  cancel();
  battle.leave();
  hud.clear();
  screen = 'workshop';
  panel.root.hidden = false;
  panel.refresh();
  workshop.setLoadout(save.loadout);
  resize();
}

/** Einsatz abrechnen und Ergebnis zeigen */
function finish(): void {
  const mission = battle.mission;
  if (!mission) return;
  cancel();
  const def = mission.ship;
  const sunk = mission.hp <= 0;
  save.coins += payout(mission).total;
  if (sunk) save.sunk[def.id] = (save.sunk[def.id] ?? 0) + 1;
  const next = SHIPS[SHIPS.indexOf(def) + 1];
  if (sunk && next && (save.sunk[next.id] ?? 0) === 0) save.target = next.id;
  persist();
  if (battle.phase === 'fly' && mission.hits === 0) return toWorkshop();
  battle.endFlight();
  hud.result(mission, { label: 'Nochmal', go: () => void startMission(def) }, toWorkshop);
}

battle.onImpact = (outcome, damage) => {
  const mission = battle.mission!;
  hud.impact(outcome, damage, mission);
  if (isOver(mission)) later(outcome === 'sunk' ? 3800 : 2200, finish);
  else later(1100, () => hud.offerNext(mission.left, () => {
    battle.shoot();
    hud.begin(mission, '');
  }));
};

// Rakete in der Werkstatt drehen
let grip: { id: number; x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (screen === 'workshop') grip = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', (e) => {
  if (!grip || e.pointerId !== grip.id) return;
  workshop.drag(e.clientX - grip.x, e.clientY - grip.y);
  grip.x = e.clientX;
  grip.y = e.clientY;
});
for (const type of ['pointerup', 'pointercancel'] as const)
  window.addEventListener(type, (e) => {
    if (e.pointerId !== grip?.id) return;
    grip = null;
    workshop.release();
  });
window.addEventListener('keydown', (e) => {
  if (screen !== 'battle' || e.repeat) return;
  if (e.code === 'KeyC') battle.toggleCamera();
  if ((e.code === 'Space' || e.code === 'Enter') && !(document.activeElement instanceof HTMLButtonElement))
    document.querySelector<HTMLButtonElement>('[data-primary]')?.click();
});

// Weg vom Bild: Flug anhalten
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || screen !== 'battle' || battle.phase !== 'fly' || paused) return;
  paused = true;
  hud.pause(() => (paused = false));
});

let ratio = Math.min(devicePixelRatio, 2);
function resize(): void {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  battle.resize(w, h);
  if (screen === 'workshop') workshop.resize(w, h, panel.free());
}
window.addEventListener('resize', resize);

/** Wird es zäh, sinkt zuerst die Auflösung. */
let slow = 0;
const adapt = (dt: number) => {
  slow = dt > 1 / 42 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 40 && ratio > 1) {
    ratio = Math.max(1, ratio - 0.25);
    slow = 0;
    resize();
  }
};

let last = 0;
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  draw(now, dt);
}
function draw(now: number, dt: number): void {
  if (screen === 'workshop') {
    workshop.update(now / 1000, dt);
    renderer.render(workshop.scene, workshop.camera);
    return;
  }
  if (!paused) {
    adapt(dt);
    battle.update(dt);
    hud.frame(battle.readout, input, battle.phase === 'fly');
  }
  renderer.render(battle.scene, battle.camera);
}

resize();
panel.setThumbs(workshop.thumbnails(192), shipThumbs(renderer, battle.envMap));
await battle.warmUp();
resize();
last = performance.now();
renderer.setAnimationLoop(frame);
loading.classList.add('gone');
setTimeout(() => loading.remove(), 700);

if (import.meta.env.DEV) {
  const { attach } = await import('../dev/pilot.ts');
  const game = { save, battle, workshop, panel, hud, input, renderer, startMission, toWorkshop, finish, draw };
  Object.assign(window, { game: Object.assign(game, attach(game)) });
}
