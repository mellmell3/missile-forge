/** Design Bureau: read a contract, build a missile that meets it, watch it fly. */
import '../ui/style.css';
import './bureau.css';
import { tile, emblem, glyph } from './art.ts';
import { airframe, modules, mount, spec, trials, safeSpeed, descendants, joints, reach, type Mount, type Device, type Ship } from './lab.ts';
import { pilot, type RecordCard } from './pilot.ts';
import { ACESFilmicToneMapping, Mesh, MeshBasicMaterial, PCFShadowMap, Plane, Raycaster, SphereGeometry, Vector2, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { dressBay } from './bay.ts';
import { buildHall, SADDLE } from '../models/workshop-room.ts';
import { createSound } from '../sound/sound.ts';
import { h, icons, money, typing } from '../ui/dom.ts';
import { CONTRACTS, FAILS, judge, type Contract } from './contracts.ts';
import type { Film } from './film.ts';
import { buildModel, finAngle, finStart, type Model } from './model.ts';
import { BURNS, claim, freshId, KINDS, LIMITS, newFins, newSection, NOSES, PATHS, SEEKERS, WORKS, starter, type Design, type FinSet, type Kind, type Section } from './parts.ts';
import { rate, startsOf } from './ratings.ts';
import { createScope } from './scope.ts';

const query = new URLSearchParams(location.search);
const KEY = (query.has('test')?'test:':query.has('career')?'career:':'')+'missile-forge-bureau';
function trainer() {
  const d=starter();
  d.sections[3]!.len=.68;
  return d;
}
function claimMounts(d:Ship){
  claim({...d,sections:[...d.sections,...d.mounts.map(m=>({...d.sections[0]!,id:m.id}))]});
}
interface Kit { name:string; lab:boolean; body?:Section; fins:FinSet[]; mounts:Mount[] }
interface Save {
  kits:Kit[];
  labMode:boolean; lab:Ship; trial:number; medals:number[]; history:RecordCard[]; library:{lab:boolean;design:Design}[]; version: 1; funds: number; bought: string[]; stars: Record<string, number>; contract: string; design: Design }
const clamp = (v: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, v));
function load(): Save {
  const blank: Save = { version: 1, funds: 0, kits:[], bought: [], stars: {}, contract: 'drone', design: trainer(), labMode:true, lab:airframe(),trial:0,medals:[],history:[],library:[] };
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null;
    if (old?.version === 1 && old.design?.sections?.[0]?.kind === 'nose') return { ...blank, ...old, design: claim(old.design) };
  } catch { /* unreadable or blocked: start fresh */ }
  return blank;
}
const save = load();
claimMounts(save.lab);
let lab=save.labMode;
let flight:ReturnType<typeof pilot>|null=null;
const keep = (): void => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* plays on without saving */ } };
const sound = createSound(true, 0.6);

// ---------- workshop ----------
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const hall = buildHall(renderer);
const {scene,camera,floor,table,head,lift,dust}=hall;
dressBay(scene);
let height = 1.42;
table.rotation.y=Math.PI/2;
camera.near=.04;
camera.position.set(-2.5, height+1.4, 4);
const orbit = new OrbitControls(camera, canvas);
orbit.target.y=height;
Object.assign(orbit, {enableDamping:true,enablePan:false,minDistance:.75,maxDistance:13,maxPolarAngle:1.57});
let model: Model;
let xray = false;
const scope = createScope();
/** the point where the missile balances */
const pivot = new Mesh(new SphereGeometry(1, 20, 14), new MeshBasicMaterial({ color: 0xff6a4d, depthTest: false, transparent: true, opacity: 0.9, fog: false }));
pivot.renderOrder = 9;
scene.add(pivot);
let chosen: number | null = null;
let film: Film | null = null;
let screen: 'shop' | 'film' | 'pilot' = 'shop';
const past: string[] = [];
const design = (): Design => lab?save.lab:save.design;
const contract = (): Contract => CONTRACTS.find((c) => c.id === save.contract) ?? CONTRACTS[0]!;
const sectionOf = (id: number | null): Section | undefined => design().sections.find((s) => s.id === id);
const finsOf = (id: number | null): FinSet | undefined => design().fins.find((f) => f.id === id);

/** handles: yellow = length or position, blue = width or span */
type Grip = 'len' | 'dia' | 'pos' | 'span';
const balls = (['len', 'dia', 'pos', 'span'] as Grip[]).map((grip) => {
  const m = new Mesh(new SphereGeometry(1, 20, 14), new MeshBasicMaterial({ color: grip === 'len' || grip === 'pos' ? 0xffc65c : 0x6cc4ff, depthTest: false, transparent: true, fog: false }));
  m.renderOrder = 10;
  m.userData.grip = grip;
  m.visible = false;
  scene.add(m);
  return m;
});
function jointFor(id:number|null) {
  return lab?joints(save.lab).find(j=>j.m.id===id):undefined;
}
function placeBalls(): void {
  const d = design();
  const [s, f] = [sectionOf(chosen), finsOf(chosen)];
  const xs = startsOf(d);
  const off = model.group.position.x;
  const set = (grip: Grip, x: number, r: number, angle = 0): void => {
    const m = balls.find((b) => b.userData.grip === grip)!;
    m.visible = screen === 'shop';
    m.position.set(x + off, height+Math.cos(angle) * r, Math.sin(angle) * r);
  };
  for (const b of balls) b.visible = false;
  const joint=jointFor(chosen);
  if(joint){
    const {x,y,z,angle,m}=joint;
    for(const ball of balls){
      const grip=ball.userData.grip;
      if(grip!=='pos'&&grip!=='span')continue;
      const r=grip==='span'?reach(m):0;
      ball.position.set(x+off,height+y+Math.cos(angle)*r,z+Math.sin(angle)*r);
      ball.visible=screen==='shop';
    }
  }
  if (s) {
    const x = xs[d.sections.indexOf(s)]!;
    set('len', s.kind === 'nose' ? x : x + s.len, 0);
    set('dia', x + s.len * (s.kind === 'nose' ? 0.95 : 0.5), s.dia / 2);
  }
  if (f) {
    const home = sectionOf(f.sec)!;
    const x = finStart(f, home, xs[d.sections.indexOf(home)]!);
    set('pos', x + f.root / 2, home.dia / 2, finAngle(f, 0));
    set('span', x + f.sweep + f.tip / 2, home.dia / 2 + f.span, finAngle(f, 0));
  }
}
/** back off until the whole missile shows between the panels */
function fit(): void {
  const side = innerWidth > 1100 ? 282 : 234;
  const share = Math.max(0.3, 1 - (2 * side) / innerWidth);
  const half=Math.tan(camera.fov*Math.PI/360);
  const extent=lab?Math.max(0,...joints(save.lab).map(j=>Math.hypot(j.y,j.z)+reach(j.m))):0;
  const width=Math.max(model.length*.57,extent*.86);
  const delta=camera.position.clone().sub(orbit.target);
  const overhead=delta.y/delta.length()>.85;
  const vertical=overhead ? extent/(half*.66) : extent*2.5;
  const distance=Math.min(orbit.maxDistance,Math.max(width/(half*camera.aspect*share),vertical,2.3));
  if(delta.length()<distance)camera.position.copy(delta.setLength(distance)).add(orbit.target);
}
function rebuild(): void {
  if (model) { scene.remove(model.group); model.dispose(); }
  model = buildModel(design());
  model.group.position.x = -model.length / 2;
  model.glow(chosen);
  model.xray(xray);
  scene.add(model.group);
  pivot.position.x = model.group.position.x + (lab?spec(save.lab).balance:rate(design()).balance);
  const low=lab?Math.min(0,...joints(save.lab).map(j=>j.y+Math.min(0,Math.cos(j.angle)*reach(j.m))-.22)):0;
  const next=Math.max(1.42,-low+.18);
  camera.position.y+=next-height;
  height=next;
  orbit.target.y=model.group.position.y=pivot.position.y=height;
  const centers=startsOf(design());
  const center=design().sections.find((s,i)=>centers[i]!+s.len>=model.length*.5)!;
  const scale=Math.max(.45,center.dia/.45);
  head.scale.set(scale,scale,1);
  head.position.y=lift.position.y=height-SADDLE*scale;
  floor.tip.set(-model.length/2,height,0);
  floor.tail.set(model.length/2,height,0);
  if (!drag&&!deviceDrag) fit();
  placeBalls();
}
const snapshot = (): void => { past.push(JSON.stringify(design())); if (past.length > 60) past.shift(); };
/** change the design; live = while dragging, the snapshot was taken at the start */
function edit(change: (d: Design) => void, live = false): void {
  if (!live) snapshot();
  change(design());
  for (const s of design().sections) { s.len = clamp(s.len, LIMITS.len); s.dia = clamp(s.dia, LIMITS.dia); }
  for (const f of design().fins) {
    f.span = clamp(f.span, LIMITS.span); f.tip = clamp(f.tip, LIMITS.tip); f.sweep = clamp(f.sweep, LIMITS.sweep);
    f.root = Math.min(clamp(f.root, LIMITS.root), sectionOf(f.sec)?.len ?? 1);
    f.pos = clamp(f.pos, [0, 1]);
  }
  if(lab){
    const ids=new Set(save.lab.sections.map(s=>s.id));
    save.lab.mounts=save.lab.mounts.filter(m=>{if(!ids.has(m.parent))return false;ids.add(m.id);return true});
  }
  rebuild();
  keep();
  draw(live);
}
function undo(): void {
  const was = past.pop();
  if (!was) return;
  if(lab)save.lab=JSON.parse(was) as Ship;
  else save.design = JSON.parse(was) as Design;
  if (!sectionOf(chosen) && !finsOf(chosen)) chosen = null;
  rebuild(); keep(); draw();
}
function choose(id: number | null): void { if(lab)left.scrollTop=0; chosen = id; model.glow(id); placeBalls(); draw(); if (id !== null) sound.tap('click'); }

// ---------- mouse ----------
const ray = new Raycaster();
const pointer = new Vector2();
const aim = (e: PointerEvent): void => {
  pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  scene.updateMatrixWorld();
  ray.setFromCamera(pointer, camera);
};
let drag: { grip: Grip; plane: Plane; out: Vector3; start: Vector3; was: Design } | null = null;
let press: { x: number; y: number } | null = null;
let deviceDrag:{m:Mount;key:'pos'|'size';start:number;axis:Vector2}|null=null;
canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'shop') return;
  aim(e);
  const hit = ray.intersectObjects(balls.filter((b) => b.visible))[0];
  press = { x: e.clientX, y: e.clientY };
  if (!hit) return;
  const joint=jointFor(chosen);
  if(joint){
    const m=joint.m;
    const parent=jointFor(m.parent);
    const key=hit.object.userData.grip==='span'?'size':'pos';
    const along=key==='size'?joint:parent;
    const length=key==='size'?reach(m)/m.size:parent?reach(parent.m):sectionOf(m.parent)!.len;
    const direction=along?new Vector3(0,Math.cos(along.angle),Math.sin(along.angle)):new Vector3(1,0,0);
    const a=hit.object.position.clone().project(camera);
    const b=hit.object.position.clone().addScaledVector(direction,length).project(camera);
    const axis=new Vector2((b.x-a.x)*innerWidth/2,(a.y-b.y)*innerHeight/2);
    if(axis.length()<22)axis.set(0,-62);
    deviceDrag={m,key,start:m[key],axis};
    snapshot();orbit.enabled=false;canvas.setPointerCapture(e.pointerId);return;
  }
  const f = finsOf(chosen);
  const angle = f ? finAngle(f, 0) : 0;
  const out = new Vector3(0, Math.cos(angle), Math.sin(angle));
  const normal = new Vector3(1, 0, 0).cross(out);
  const plane = new Plane().setFromNormalAndCoplanarPoint(normal, hit.object.position);
  const start = new Vector3();
  if (!ray.ray.intersectPlane(plane, start)) return;
  drag = { grip: hit.object.userData.grip as Grip, plane, out, start, was: structuredClone(design()) };
  snapshot();
  orbit.enabled = false;
  canvas.setPointerCapture(e.pointerId);
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (screen !== 'shop') return;
  aim(e);
  if(deviceDrag&&press){
    const {m,key,start,axis}=deviceDrag;
    const shift=new Vector2(e.clientX-press.x,e.clientY-press.y).dot(axis)/axis.lengthSq();
    edit(()=>m[key]=clamp(Math.round((start+shift)*100)/100,key==='size'?[.4,2]:[0,1]),true);
    return;
  }
  if (!drag) { canvas.style.cursor = ray.intersectObjects(balls.filter((b) => b.visible)).length ? 'grab' : ''; return; }
  const p = new Vector3();
  if (!ray.ray.intersectPlane(drag.plane, p)) return;
  const { grip, start, out, was } = drag;
  const dx = p.x - start.x;
  const dr = p.clone().sub(start).dot(out);
  const step = (v: number): number => Math.round(v * 100) / 100;
  edit(() => {
    const s = sectionOf(chosen);
    const f = finsOf(chosen);
    const s0 = was.sections.find((x) => x.id === chosen);
    const f0 = was.fins.find((x) => x.id === chosen);
    // the missile stays centred, so its end only moves half as far as the length changes
    if (s && s0 && grip === 'len') s.len = step(s0.len + dx * (s0.kind === 'nose' ? -2 : 2));
    if (s && s0 && grip === 'dia') widen(s, step(s0.dia + dr * 2));
    if (f && f0 && grip === 'span') { f.span = step(f0.span + dr); f.sweep = step(f0.sweep + dx); }
    if (f && f0 && grip === 'pos') slide(f, f0, was, dx);
  }, true);
});
addEventListener('pointerup', (e) => {
  if (drag || deviceDrag) { deviceDrag=null;drag = null; orbit.enabled = true; press = null; draw(); return; }
  if (!press || screen !== 'shop' || e.target !== canvas) { press = null; return; }
  if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) {
    aim(e);
    choose((ray.intersectObject(model.group, true).find((x) => x.object.userData.id)?.object.userData.id as number | undefined) ?? null);
  }
  press = null;
});
canvas.addEventListener('pointercancel',()=>{deviceDrag=null;drag=null;press=null;orbit.enabled=screen==='shop';draw()});
let together = true;
/** neighbours of the same width follow, so the body stays smooth */
function widen(s: Section, dia: number): void {
  const old = s.dia;
  const list = design().sections;
  s.dia = clamp(dia, LIMITS.dia);
  if (!together) return;
  for (const way of [-1, 1]) for (let i = list.indexOf(s) + way; list[i] && Math.abs(list[i]!.dia - old) < 0.001; i += way) list[i]!.dia = s.dia;
}
/** fins slide along the body, across section joints */
function slide(f: FinSet, f0: FinSet, was: Design, dx: number): void {
  const xs = startsOf(design());
  const from = was.sections.findIndex((s) => s.id === f0.sec);
  const x = finStart(f0, was.sections[from]!, xs[from]!) + dx;
  const list = design().sections;
  const mid = x + f0.root / 2;
  let i = list.findIndex((s, k) => mid < xs[k]! + s.len);
  if (i < 0) i = list.length - 1;
  if (i < 1) i = 1;
  const s = list[i]!;
  f.sec = s.id;
  f.root = Math.min(f0.root, s.len);
  f.pos = s.len - f.root < 0.01 ? 1 : clamp((x - xs[i]!) / (s.len - f.root), [0, 1]);
}

// ---------- panels ----------
const has = (id: string, price: number): boolean => !price || save.bought.includes(id);
const top = h('header.b-top');
const left = h('aside.b-left');
const right = h('aside.b-right');
const cover = h('div.b-cover', { hidden: true });
const titles = h('div.b-film', { hidden: true });
ui.append(top, left, right, cover, titles);
const button = (label: string | Node, onclick: () => void, look = '', title = ''): HTMLButtonElement => h(`button.${look || 'b-btn'}`, { type: 'button', onclick, title: title || undefined, 'aria-label': title || undefined }, label);

function buy(id: string, price: number): void {
  if (save.funds < price) return;
  save.funds -= price;
  save.bought.push(id);
  sound.tap('coins');
  keep(); draw();
}
const shop = (id: string, price: number): HTMLButtonElement => {
  const b = button(`Unlock ${money(price)}`, () => buy(id, price), 'b-buy');
  b.disabled = save.funds < price;
  return b;
};
function add(kind: Kind): void {
  edit((d) => {
    const at = kind === 'booster' ? d.sections.length : (() => { const i = d.sections.findIndex((s) => s.id === chosen); const b = d.sections.findIndex((s) => s.kind === 'booster'); const most = b < 0 ? d.sections.length : b; return i < 0 ? most : Math.min(i + 1, most); })();
    const near = d.sections[Math.max(0, at - 1)]!;
    const s = newSection(kind, near.dia, KINDS[kind].len * Math.min(1, near.dia / 0.32 + 0.2));
    d.sections.splice(at, 0, s);
    if (kind === 'booster') d.fins.push(newFins(s));
    chosen = s.id;
  });
  sound.tap('mount');
}
function addFins(): void {
  edit((d) => {
    const s = sectionOf(chosen);
    const f = newFins(s && s.kind !== 'nose' ? s : d.sections.at(-1)!, true);
    d.fins.push(f);
    chosen = f.id;
  });
  sound.tap('mount');
}
function slider(name: string, value: number, [lo, hi]: readonly [number, number], set: (v: number) => void, show = (v: number): string => `${Math.round(v * 100)} cm`): HTMLElement {
  const out = h('output', null, show(value));
  let begun = false;
  const input = h('input', { type: 'range', min: lo, max: hi, step: 0.01, value, 'aria-label': name });
  input.oninput = () => {
    if (!begun) { snapshot(); begun = true; }
    edit(() => set(Number(input.value)), true);
    out.textContent = show(Number(input.value));
  };
  input.onchange = () => { begun = false; draw(); };
  return h('label.b-slide', null, h('span', null, name), out, input);
}
const picks = (options: [label: string, on: boolean, pick: () => void][]): HTMLElement => h('div.b-picks', null, ...options.map(([label, on, pick]) => { const b = button(label, pick); b.setAttribute('aria-pressed', String(on)); return b; }));

function inspector(): HTMLElement {
  const s = sectionOf(chosen);
  const f = finsOf(chosen);
  const box = h('section.b-inspect');
  if (s) {
    const fixed = s.kind === 'nose' || s.kind === 'booster';
    const i = design().sections.indexOf(s);
    const swap = (way: number) => (): void => edit((d) => { const [x] = d.sections.splice(i, 1); d.sections.splice(i + way, 0, x!); });
    const [fore, aft] = [button(icons.left(), swap(-1), 'b-icon', 'Move forward'), button(icons.right(), swap(1), 'b-icon', 'Move back')];
    fore.disabled = fixed || i <= 1;
    aft.disabled = fixed || i >= design().sections.length - 1 || design().sections[i + 1]?.kind === 'booster';
    box.append(h('h3', null, partLabel(s), h('span.b-tools', null, ...(fixed ? [] : [fore, aft]), s.kind !== 'nose' && button(icons.remove(), () => { edit((d) => { d.sections.splice(i, 1); d.fins = d.fins.filter((x) => x.sec !== s.id); chosen = null; }); }, 'b-icon', 'Remove'))), h('p', null, lab?(s.kind==='motor'?'A larger drive draws more power and runs hotter.':'Select a module to mount it here.'):KINDS[s.kind].about));
    if (s.kind === 'nose' && lab) box.append(picks((Object.keys(NOSES) as (keyof typeof NOSES)[]).map(id=>[NOSES[id].name,s.shape===id,()=>edit(()=>{s.shape=id})])));
    if (s.kind === 'nose' && !lab) {
      box.append(picks((Object.keys(NOSES) as (keyof typeof NOSES)[]).map((id) => [NOSES[id].name, s.shape === id, () => edit(() => { s.shape = id; })])), h('h4', null, 'Seeker'));
      for (const [id, def] of Object.entries(SEEKERS) as [keyof typeof SEEKERS, (typeof SEEKERS)[keyof typeof SEEKERS]][]) {
        const owned = has(id, def.price);
        const row = h('button.b-seeker', { type: 'button', 'aria-pressed': String(s.seeker === id), onclick: () => edit(() => { s.seeker = id; }) }, h('strong', null, def.name), h('small', null, def.about), h('small', null, { ship: 'Guided by the launcher’s radar all the way.', own: 'Switches on its own radar for the last stretch.', heat: 'Sends out nothing, so it is harder to notice.', listen: 'Sends out nothing, only listens.' }[WORKS[id].beam]), h('small', null, `Best against: ${def.good.map((x) => ({ drone: 'drones', jet: 'jets', fighter: 'fighters', bomber: 'bombers', skimmer: 'sea-skimmers', ship: 'ships', radar: 'radar ships' })[x]).join(', ')}`));
        row.disabled = !owned;
        box.append(row);
        if (!owned) box.append(shop(id, def.price));
      }
    }
    if (s.kind === 'guidance') box.append(h('h4', null, 'Flight path'), picks((Object.keys(PATHS) as (keyof typeof PATHS)[]).map((id) => [PATHS[id].name, (s.path ?? 'straight') === id, () => edit((d) => { for (const x of d.sections) if (x.kind === 'guidance') x.path = id; })])), h('small', null, PATHS[s.path ?? 'straight'].about));
    if (!lab && s.kind === 'motor') box.append(picks((Object.keys(BURNS) as (keyof typeof BURNS)[]).map((id) => [BURNS[id].name, s.burn === id, () => edit(() => { s.burn = id; })])), h('small', null, 'Quick is faster, Long goes farther.'));
    box.append(slider('Length', s.len, LIMITS.len, (v) => { s.len = v; }), slider('Width', s.dia, LIMITS.dia, (v) => widen(s, v)));
    const link = h('input', { type: 'checkbox', checked: together, onchange: () => { together = link.checked; } });
    box.append(h('label.b-check', null, link, 'Neighbours keep the same width'));
  } else if (f) {
    const steers = h('input', { type: 'checkbox', checked: f.steers, onchange: () => edit(() => { f.steers = steers.checked; }) });
    const turned = h('input', { type: 'checkbox', checked: f.turned, onchange: () => edit(() => { f.turned = turned.checked; }) });
    box.append(
      h('h3', null, 'Fins', h('span.b-tools', null, button(icons.copy(), () => edit((d) => { const c = { ...f, id: freshId(), pos: Math.max(0, f.pos - 0.5) }; d.fins.push(c); chosen = c.id; }), 'b-icon', 'Duplicate'), button(icons.remove(), () => { edit((d) => { d.fins = d.fins.filter((x) => x !== f); chosen = null; }); }, 'b-icon', 'Remove'))),
      h('p', null, 'Yellow slides them along the body, blue pulls the tip.'),
      picks([2, 3, 4, 6].map((n) => [String(n), f.count === n, () => edit(() => { f.count = n; })])),
      slider('Span', f.span, LIMITS.span, (v) => { f.span = v; }), slider('Root', f.root, LIMITS.root, (v) => { f.root = v; }), slider('Tip', f.tip, LIMITS.tip, (v) => { f.tip = v; }), slider('Sweep', f.sweep, LIMITS.sweep, (v) => { f.sweep = v; }),
      lab ? '' : h('label.b-check', null, steers, 'Steers the missile'), h('label.b-check', null, turned, 'Turned half a step')
    );
  } else {

    box.append(h('p', null, lab?'Click a part to build from it. Drag yellow to move or stretch, blue to resize. Red marks the balance point.':'Select a section. Drag yellow for length and blue for width. Red marks balance.'));
  }
  return box;
}
function drawLeft(): void {
  if(lab)return labLeft();
  const scroll = left.scrollTop;
  const d = design();
  left.replaceChildren(
    h('h2.b-title', null, 'Parts'),
    h('div.b-tiles', null, ...(Object.keys(KINDS) as Kind[]).filter((k) => k !== 'nose' && !(k === 'booster' && d.sections.some((s) => s.kind === 'booster'))).map((k) => {
      const def = KINDS[k];
      if (!has(k, def.price)) return h('div.b-locked', null, h('span', null, def.name), shop(k, def.price));
      const label=def.name.replace('Rocket motor','Motor').replace(' engine','').replace(' stage','');
      return h('button.b-tile',{'aria-label':'+ '+label,onclick:()=>add(k),title:def.about},tile(label),h('span',null,label));
    }), h('button.b-tile',{'aria-label':'+ Fins',onclick:addFins},tile('Fins'),h('span',null,'Fins'))),
    h('h4',null,'ASSEMBLY'),
    h('div.b-stack', null, ...d.sections.map((s) => {
      const b = button(KINDS[s.kind].name, () => choose(s.id), 'b-item');
      b.setAttribute('aria-pressed', String(s.id === chosen));
      return h('div', null, b, ...d.fins.filter((f) => f.sec === s.id).map((f) => { const x = button(`${f.count} fins${f.steers ? ', steering' : ''}`, () => choose(f.id), 'b-fin'); x.setAttribute('aria-pressed', String(f.id === chosen)); return x; }));
    })),
    inspector()
  );
  left.scrollTop = scroll;
}
function drawRight(): void {
  if(lab)return labRight();
  const c = contract();
  const r = rate(design(), c.from === 'air');
  const v = judge(design(), c);
  const go = button('Launch', launch, 'go');
  go.disabled = !v.ready;
  const rows = (limit: boolean): HTMLElement[] => v.checks.filter((k) => k.limit === limit).map((k) => h('div.b-need', { 'data-ok': String(k.ok) }, h('span', null, k.name), h('b', null, k.have), h('small', null, k.id === 'seeker' ? '' : `${k.limit ? 'max' : 'min'} ${k.want}`), h('i', { style: `width:${Math.min(100, k.fill * 100)}%` })));
  const blocked = v.checks.some((k) => k.limit && !k.ok) ? ['Over the limits of this contract'] : [];
  right.replaceChildren(
    h('div.b-job', null, h('small', null, `Contract · launched from ${c.from === 'air' ? 'an aircraft' : 'a ship'}`), h('h2', null, c.name), h('p', null, c.brief)),
    button('Copy to flight lab',testCopy,'b-btn','Keep this design and adapt a copy as an electric test vehicle'),
    h('h4', null, 'It has to'), ...rows(false), h('h4', null, 'It may not exceed'), ...rows(true),
    h('div.b-notes', null, ...[...r.faults, ...blocked].map((x) => h('p.bad', null, x)), ...(r.faults.length ? [] : r.tips.map((x) => h('p', null, x)))),
    h('div.b-go', null, h('span', null, save.stars[c.id] ? 'Repeat pays' : 'Pays', ' ', h('b', null, money(save.stars[c.id] ? c.pay * 0.2 : c.pay))), go)
  );
}
function testCopy(){
  const src=structuredClone(save.design);
  const ship:Ship={...src,name:(src.name.slice(0,17)+' · Test'),mounts:[]};
  for (const s of ship.sections) {
    if (s.kind==='nose') continue;
    s.kind=s.kind==='motor'||s.kind==='cruise'?'motor':'spacer';
  }
  const center=ship.sections[Math.floor(ship.sections.length/2)]!;
  ship.mounts.push(mount('wing',center.id));
  save.library.unshift({lab:true,design:structuredClone(save.lab)});
  toMode(true);restore(ship);
}
function toMode(mode:boolean):void {
  if(lab===mode) return;
  lab=mode; save.labMode=mode;
  past.length=0; chosen=null; cover.hidden=true;
  keep(); rebuild(); resetView(); draw();
}
function resetView() {
  camera.position.set(-1.15,height+(lab?.80:.43),2.24); orbit.target.set(0,height,0);fit();orbit.update();
}
function saveCopy(){
  save.library.unshift({lab,design:structuredClone(design())});
  keep();library();
}
function restore(d:Design){
  claim(d);
  if('mounts' in d) claimMounts(d as Ship);
  edit(()=>{chosen=null;if(lab)save.lab=structuredClone(d as Ship);else save.design=structuredClone(d)});
  cover.hidden=true;resetView();
}
function captureKit():Kit|null {
  const body=sectionOf(chosen),f=finsOf(chosen);
  const part=lab?save.lab.mounts.find(m=>m.id===chosen):null;
  if(!part&&!body&&!f)return null;
  if(body && (body.kind==='nose'||body.kind==='booster'))return null;
  const nodes=lab?descendants(save.lab,chosen!):new Set<number>();
  const name=body?partLabel(body):part?modules[part.kind][0]:'Fins';
  const fins=f?[f]:design().fins.filter(fin=>fin.sec===body?.id);
  const mounts=lab?save.lab.mounts.filter(m=>nodes.has(m.id)):[];
  return structuredClone({name:design().name+' / '+name,lab,body,fins,mounts});
}
function installKit(kit:Kit){
  if(kit.lab!==lab)return;
  edit(d=>{
    const at=d.sections.findIndex(s=>s.kind==='booster');
    const fallback=d.sections[Math.max(0,(at<0?d.sections.length:at)-1)]!;
    const target=sectionOf(chosen)??sectionOf(finsOf(chosen)?.sec??null)??fallback;
    const parent=lab?jointFor(chosen)?.m:undefined;
    const ids=new Map<number,number>();
    let base=target.id;
    if(kit.body){
      const body={...kit.body,id:freshId()};
      d.sections.splice(Math.min(d.sections.indexOf(target)+1,at<0?d.sections.length:at),0,body);
      ids.set(kit.body.id,body.id);
      base=chosen=body.id;
    }
    for(const fin of kit.fins){
      const x={...fin,id:freshId(),sec:base};d.fins.push(x);
      if(!kit.body)chosen=x.id;
    }
    for(const old of kit.mounts){
      const id=freshId(),anchor=ids.get(old.parent);
      const m={...old,id,parent:anchor??parent?.id??base};
      if(!anchor && parent)m.pair=false;
      save.lab.mounts.push(m);
      ids.set(old.id,id);
      if(!kit.body&&!anchor)chosen=id;
    }
  });
  cover.hidden=true;
  left.scrollTop=0;
}
function library(){
  const selected=captureKit();
  const kits=save.kits.flatMap((kit,i)=>kit.lab!==lab?[]:[h('div.l-copy',null,
    h('span',null,kit.name,h('small',null,kit.fins.length+' fin sets · '+kit.mounts.length+' mounts')),
    button('Insert',()=>installKit(kit)),button('Delete',()=>{
      if(confirm('Delete this assembly?')){save.kits.splice(i,1);keep();library()}
    }))]);
  cover.hidden=false;
  const cards=save.library.flatMap((item,i)=>item.lab===lab?[h('div.l-copy',null,
    h('span',null,item.design.name,h('small',null,item.design.sections.length+' sections · '+item.design.fins.length+' fin sets'+(lab?' · '+(item.design as Ship).mounts.length+' mounts':''))),
    button('Load',()=>restore(item.design)),button('Delete',()=>{
      if(confirm('Delete this saved copy of '+item.design.name+'?')){save.library.splice(i,1);keep();library()}
    }))]:[]);
  const newBuild=(label:string,d:()=>Design)=>button(label,()=>restore(d()));
  cover.replaceChildren(h('div.b-sheet.l-library',null,h('h1',null,lab?'Flight lab hangar':'Contract hangar'),
    h('div.b-row',null,button('Save current copy',saveCopy,'go'),button('Close',()=>{cover.hidden=true})),
    h('p',null,'Templates'), h('div.b-picks',null,...(lab?[newBuild('Kestrel',()=>airframe()),newBuild('Sunbird',()=>airframe('twin')),newBuild('Bare hull',()=>airframe('blank'))]:
      [newBuild('Small',()=>starter('small')),newBuild('Medium',trainer)])),
    h('p',null,'Reusable assemblies'),selected?button('Save selected assembly',()=>{save.kits.unshift(selected);keep();library()}):h('small',null,'Select a body section, fins or a branch in the shop to save it here.'),...kits,
    h('p',null,'Saved variants · newest first'),...cards,!cards.length&&h('small',null,'Save a copy before trying a different layout.')));
}
function attach(kind:Device) {
  edit(()=>{
    const d=save.lab;
    const anchor=d.mounts.find(m=>m.id===chosen);
    const parent=anchor?.id??sectionOf(chosen)?.id??finsOf(chosen)?.sec??d.sections[1]?.id??d.sections[0]!.id;
    const part=mount(kind,parent);
    if(anchor){
      part.angle=kind==='solar'&&anchor.kind==='wing'?-9:0;
      part.pair=false;part.pos=kind==='solar'&&anchor.kind==='wing'?.22:1;
    } else if(kind==='solar') {
      part.angle=65;part.pos=.34;
    }
    d.mounts.push(part); chosen=part.id;
  });
  sound.tap('mount');
}
function modulePanel(m:Mount):HTMLElement{
  const d=save.lab;
  const children=descendants(d,m.id);
  const root=sectionOf(m.parent);
  const parent=d.mounts.find(p=>p.id===m.parent);
  const del=()=>edit(()=>{d.mounts=d.mounts.filter(p=>!children.has(p.id));chosen=null});
  const duplicate=()=>edit(()=>{
    const ids=new Map<number,number>();
    for(const old of d.mounts.filter(p=>children.has(p.id))){
      const id=freshId();ids.set(old.id,id);
      d.mounts.push({...old,id,parent:ids.get(old.parent)??old.parent,pos:old===m?(m.pos>.5?.25:.75):old.pos});
    }
    chosen=ids.get(m.id)!;
  });
  const go=button('Select '+(root?partLabel(root):modules[parent!.kind][0]),()=>choose(m.parent));
  go.title='Select parent to add a sibling';
  const mirror=h('input',{type:'checkbox',checked:m.pair,onchange:()=>edit(()=>{m.pair=mirror.checked})});
  return h('section.b-inspect',null,
    h('h3',null,modules[m.kind][0],h('span.b-tools',null,button(icons.copy(),duplicate,'b-icon','Duplicate branch'),button(icons.remove(),del,'b-icon','Remove'))),
    h('p',null,modules[m.kind][1]),slider('Position',m.pos,[0,1],v=>m.pos=v,v=>Math.round(v*100)+'%'),
    slider('Rotation',m.angle,[-180,180],v=>m.angle=Math.round(v),v=>Math.round(v)+'°'),
    slider('Size',m.size,[.4,2],v=>m.size=v,v=>Math.round(v*100)+'%'),
    root?h('label.b-check',null,mirror,'Mirror branch'):h('p',null,'Mirrors with the parent branch.'),
    h('div.b-picks',null,go));
}
function partLabel(s:Section):string {
  return lab ? s.kind==='nose'?'Fairing':s.kind==='motor'?'Electric drive':'Fuselage' : KINDS[s.kind].name;
}
function labLeft(){
  const d=save.lab;
  const selected=d.mounts.find(m=>m.id===chosen);
  const anchor=selected?modules[selected.kind][0]:sectionOf(chosen)?partLabel(sectionOf(chosen)!):'hull';
  function tree(id:number):HTMLElement[]{
    return d.mounts.filter(m=>m.parent===id).map(m=>h('div.l-branch',null,
      h('button.b-fin',{'aria-pressed':String(chosen===m.id),onclick:()=>choose(m.id)},modules[m.kind][0]+(m.pair?'  ×2':'')),...tree(m.id)));
  }
  const before=left.scrollTop;
  const part=(name:string,fn:()=>void,help:string)=>h('button.b-tile',{'aria-label':'+ '+name,onclick:fn,title:help},tile(name),h('span',null,name==='Survey camera'?'Camera':name));
  left.replaceChildren(h('h2.b-title',null,'Parts',h('small',null,'12')),
    h('div.b-tiles',null,part('Hull',()=>add('spacer'),'Extend the fuselage'),part('Drive',()=>add('motor'),'Add an electric drive'),part('Fins',addFins,'Add a fin set'),
      ...(Object.keys(modules) as Device[]).map(k=>part(modules[k][0],()=>attach(k),modules[k][1]))),
    h('div.b-socket',null,h('span',null,'Mount on'),h('b',null,anchor==='hull'?'Fuselage':anchor),chosen!==null&&button('×',()=>choose(null),'b-icon','Clear selection')),
    selected?modulePanel(selected):chosen!==null?inspector():'',
    h('h4',null,'ASSEMBLY'),h('div.b-stack',null,...d.sections.map(s=>h('div',null,
      h('button.b-item',{'aria-pressed':String(chosen===s.id),onclick:()=>choose(s.id)},partLabel(s)),...tree(s.id),
      ...d.fins.filter(f=>f.sec===s.id).map(f=>h('button.b-fin',{'aria-pressed':String(chosen===f.id),onclick:()=>choose(f.id)},f.count+' fins'))))));
  left.scrollTop=before;
}
function graph(current:RecordCard,previous?:RecordCard) {
  const plot=h('canvas.l-plot',{width:700,height:180});
  const c=plot.getContext('2d')!;
  const max=Math.max(1,current.distance,previous?.distance??0);
  const y=Math.max(1,current.peak,previous?.peak??0);
  c.fillStyle='#0b161c';c.fillRect(0,0,700,180);c.strokeStyle='#273a41';
  for(let x=0;x<700;x+=70)c.strokeRect(x,0,70,180);
  for(let j=0;j<180;j+=45)c.strokeRect(0,j,700,45);
  function trace(r:RecordCard,color:string){
    c.strokeStyle=color;c.lineWidth=3;c.beginPath();
    for(const [a,b] of r.points)c.lineTo(4+692*a!/max,175-165*b!/y);
    c.stroke();
  }
  if(previous)trace(previous,'#6f8999');
  trace(current,'#edbd70');
  return plot;
}
function report(r:RecordCard){
  cover.hidden=false;
  const last=save.history.find(other=>other!==r && other.trial===r.trial);
  const close=()=>{cover.hidden=true};
  cover.replaceChildren(h('div.b-sheet.l-library',null,h('small',null,trials[r.trial]![0]+'   /   '+r.name),
    h('h1',null,r.pass?'Trial complete':r.safe?'Recovered':r.notes.some(n=>n.includes('expired'))?'Time limit':'Hard landing'),
    h('p',null,r.checks.map(([name,ok])=>(ok?'✓ ':'✕ ')+name).join('   ·   ')),graph(r,last),
    h('small',null,'Altitude over distance   /   Gold · '+r.name+(last?'    Blue · '+last.name:'')),
    h('p',null,summary(r)),...r.notes.slice(-5).map(line=>h('div.l-note',null,line)),
    h('div.b-row',null,button('Back to shop',close),button('Load this build',()=>restore(r.design)),
      r.pass&&r.trial<6&&button('Next trial',()=>{save.trial=r.trial+1;keep();draw();close()},'go'))));
}
function summary(r:RecordCard) {
  return Math.floor(r.distance)+' m   ·   '+Math.floor(r.peak)+' m peak   ·   '+r.time.toFixed(1)+' s   ·   '+r.data.toFixed(1)+' data';
}
function logbook(){
  cover.hidden=false;
  cover.replaceChildren(h('div.b-sheet.l-library',null,h('h1',null,'Last 12 flights'),
    ...save.history.map(r=>h('div.l-copy',null,h('span',null,(r.pass?'✓ ':'')+trials[r.trial]![0]+' / '+r.name,h('small',null,summary(r))),button('Report',()=>report(r)))),
    h('div.b-row',null,button('Close',()=>{cover.hidden=true}))));
}
function fly(){
  screen='pilot';choose(null);orbit.enabled=false;
  const host=h('section.l-flight');ui.append(host);
  for(const p of [left,right,top])p.hidden=true;
  flight=pilot(renderer,save.lab,save.trial,host,(card)=>{
    screen='shop';flight=null;orbit.enabled=true;
    for(const p of [left,right,top])p.hidden=false;
    if(card){
      save.history.unshift(card);save.history.length=Math.min(12,save.history.length);
      if(card.pass&&!save.medals.includes(card.trial)){
        save.medals.push(card.trial);
        save.funds+=250;
        card.notes.push('First completion · '+money(250)+' for the contract shop');
      }
      keep();report(card);sound.tap(card.safe?'win':'radio');
    }
    draw();
  });
}
function labRight(){
  const s=spec(save.lab),i=save.trial;
  const t=trials[i]!;
  const recent=save.history.find(r=>r.trial===i);
  const select=h('select',{'aria-label':'Flight trial'},...trials.map(([name],k)=>h('option',{value:k,selected:k===i},(save.medals.includes(k)?'✓ ':'')+name)));
  select.onchange=()=>{save.trial=Number(select.value);keep();labRight()};
  const stat=(title:string,value:string,pct:number)=>h('div.l-stat',null,title,h('i',null,h('em',{style:'width:'+Math.min(100,pct)+'%'})),h('b',null,value));
  const short=(n:number)=>n.toFixed(1);
  const tip=i===3?'This trial starts unpowered. Fit broad wings to stretch the glide.':i===4?'Add solar arrays. Cut power to descend before 150 s.':i===1||i===6?'Fit a camera and keep charge available for surveying.':i===5?'A parachute slows forward movement. Time the release.':i===2?'Add batteries and cooling. Cut power for descent.':'Use the yellow and blue grips to reshape the hull. Select a wing to mount equipment on it.';
  const start=button('Fly',fly,'go');
  start.prepend(glyph('Fly'));
  const log=button('Logbook',logbook);
  log.prepend(glyph('Logbook'));
  right.replaceChildren(
    h('div.b-title',null,'Flight trials',h('small',null,save.medals.length+' / 7')),
    h('div.b-track',null,...trials.slice(0,7).map(([name],k)=>h('button',{title:name,'aria-label':name,'data-done':save.medals.includes(k),'aria-current':String(i===k),onclick:()=>{save.trial=k;keep();labRight()}}))),
    h('section.b-mission',null,select,h('p.l-brief',null,t[1]),
      i!==7&&h('span.b-reward',null,save.medals.includes(i)?'✓  Recovered':'First completion    +'+money(250))),
    h('h4',null,'FLIGHT ESTIMATES'),
    stat('Mass',short(s.mass)+' kg',s.mass*2),stat('Lift area',short(s.lift),s.lift*22),stat('Drive',short(s.drive),s.drive*33),
    stat('Battery',short(s.power),s.power*1.25),stat('Solar','+'+short(s.solar)+'/s',s.solar*24),stat('Survey',short(s.cameras)+'/s',s.cameras*40),
    stat('Safe descent',short(safeSpeed(s))+' m/s',safeSpeed(s)*9),stat('Parachute',s.silk?'Fitted':'None',s.silk*100),
    h('p.l-tip',null,s.roll>.18?'Heavy on one side. Mirror the branch or offset the load.':tip),
    recent?h('h4',null,'LAST FLIGHT'):'',recent?h('small',null,summary(recent)):'',
    h('div.b-go.l-launch',null,log,start));
}

function drawTop(): void {
  const name = h('input.b-name', { type:'text',value:design().name,maxlength:24,'aria-label':'Design name',
    onchange:()=>{design().name=name.value.trim()||'Unnamed';name.value=design().name;keep()} });
  const un=button(icons.undo(),undo,'b-icon','Undo');
  un.disabled=!past.length;
  const see=button('X-ray',()=>{xray=!xray;model.xray(xray);draw()});
  see.setAttribute('aria-pressed',String(xray));
  const back=button('Base',()=>{location.href='./'+location.search});
  const hangar=button('Hangar',library);
  const center=button('Recenter',resetView);
  for(const b of [back,hangar,center,see]) b.prepend(glyph(b.textContent!));
  const mode=(name:string,active:boolean,action:()=>void)=>h('button.b-mode',{'aria-pressed':String(active),onclick:action},name);
  const view=(dir:Vector3)=>{
    orbit.target.set(0,height,0);
    camera.position.copy(dir).setLength(2).add(orbit.target);
    fit();orbit.update();
  };
  const swatches=[0xe8debf,0xc0d1d7,0x657482,0x637862,0xd57f43,0xcd4535];
  const paint = h('input.b-tint', { type:'color',value:'#'+design().paint.toString(16).padStart(6,'0'),'aria-label':'Custom paint',onchange:()=>edit(d=>d.paint=parseInt(paint.value.slice(1),16)) });
  top.replaceChildren(
    h('div.b-brand',null,emblem(),'DESIGN BUREAU'),
    h('div.b-modes',null,mode('Flight lab',lab,()=>toMode(true)),mode('Contracts',!lab,()=>{toMode(false);contracts()})),
    h('div.b-nav',null,!lab&&h('strong.b-funds',null,money(save.funds)),hangar,back),
    h('div.b-viewport',null,
      h('div.b-strip',null,h('div.b-cluster',null,
        button(glyph('orbit'),resetView,'b-icon','Perspective view'),
        button(glyph('side'),()=>view(new Vector3(0,0,1)),'b-icon','Side view'),
        button(glyph('top'),()=>view(new Vector3(0,1,.001)),'b-icon','Top view')),
        h('div.b-cluster',null,center,see,un)),
      h('div.b-ident',null,h('div',null,h('small',null,lab?'EXPERIMENTAL AIRFRAME':'CONTRACT DESIGN'),
        h('label.b-edit',null,name,glyph('edit'))),
        h('div.b-swatches',null,...swatches.map((color,i)=>h('button',{style:'background:#'+color.toString(16).padStart(6,'0'),
          'aria-label':['Ivory','Ice','Slate','Olive','Copper','Vermilion'][i],'aria-pressed':String(design().paint===color),onclick:()=>edit(d=>d.paint=color)})),paint))
    )
  );
}
/** while a slider is held only the numbers change, otherwise it would lose the pointer */
function draw(live = false): void { drawRight(); if (!live || drag || deviceDrag) drawLeft(); if (!live) drawTop(); }

function contracts(): void {
  const done = CONTRACTS.filter((c) => save.stars[c.id]).length;
  cover.hidden = false;
  cover.replaceChildren(h('div.b-sheet', null, h('h1', null, 'Contracts'), h('div.b-cards', null, ...CONTRACTS.map((c, i) => {
    const open = i <= done + 1;
    const stars = save.stars[c.id] ?? 0;
    const card = h('button.b-card', { type: 'button', 'aria-pressed': String(c.id === save.contract), onclick: () => { save.contract = c.id; keep(); cover.hidden = true; sound.tap('stamp'); draw(); } },
      h('strong', null, !open && icons.lock(), c.name), h('p', null, open ? c.brief : 'Finish more contracts first.'),
      open && h('small', null, `${c.range} km${c.alt ? `, ${c.alt} km up` : ''} · max ${c.weight.toLocaleString('en-US')} kg, ${c.length} m`),
      h('span', null, stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : money(c.pay)));
    card.disabled = !open;
    return card;
  })), h('p', null, 'One star for the hit. One more each for staying 15% under the cost and the weight limit.'), button('Close', () => { cover.hidden = true; })));
}
async function launch(): Promise<void> {
  const c = contract();
  const v = judge(design(), c);
  if (!v.ready || screen === 'film') return;
  screen = 'film';
  choose(null);
  for (const p of [top, left, right]) p.hidden = true;
  titles.hidden = false;
  titles.replaceChildren(h('p', null, 'Rolling out…'));
  orbit.enabled = false;
  await new Promise((done) => setTimeout(done, 60));
  film ??= (await import('./film.ts')).createFilm(renderer, (kind, distance, power) => sound.noise(kind, distance, 0, power));
  film.resize(innerWidth / innerHeight);
  film.play(design(), c, v.failed, () => result(c));
  scope.reset();
  titles.replaceChildren(h('p'), h('div.b-way', null, h('i')), button('Skip', () => film!.skip()), scope.canvas, h('div.b-gauges'), h('ol.b-log'));
}
function result(c: Contract): void {
  const v = judge(design(), c);
  const first = v.hit && !save.stars[c.id];
  const paid = v.hit ? Math.round(first ? c.pay : c.pay * 0.2) : 0;
  save.funds += paid;
  if (v.hit) save.stars[c.id] = Math.max(save.stars[c.id] ?? 0, v.stars);
  keep();
  sound.tap(v.hit ? 'win' : 'radio');
  titles.hidden = true;
  cover.hidden = false;
  const leave = (then?: () => void) => (): void => {
    film!.stop();
    screen = 'shop';
    orbit.enabled = true;
    cover.hidden = true;
    for (const p of [top, left, right]) p.hidden = false;
    draw(); placeBalls(); then?.();
  };
  const fail = v.failed && FAILS[v.failed];
  cover.replaceChildren(h('div.b-sheet.b-result', null,
    h('h1', null, fail ? fail.title : 'Contract fulfilled'),
    fail ? h('p', null, fail.tip) : h('p.b-stars', null, '★'.repeat(v.stars) + '☆'.repeat(3 - v.stars)),
    h('div.b-list', null, ...v.checks.map((k) => h('div', { 'data-ok': String(k.ok) }, h('span', null, k.ok ? '✓' : '✗'), k.name, h('b', null, k.have), h('small', null, k.id === 'seeker' ? '' : `${k.limit ? 'max' : 'min'} ${k.want}`)))),
    v.hit && h('p', null, `Paid ${money(paid)}`),
    h('div.b-row', null, button(v.hit ? 'Improve it' : 'Back to the design', leave()), v.hit && button('Next contract', leave(contracts), 'go'))));
}

addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if (e.code === 'Escape' && screen === 'film') return film?.skip();
  if (screen !== 'shop') return;
  if (!cover.hidden) {if(e.code==='Escape')cover.hidden=true;return}
  if(e.code==='Escape')choose(null);
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); }
  if (e.code === 'Delete' && chosen !== null) left.querySelector<HTMLButtonElement>('[title="Remove"]')?.click();
});
function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // the panels cover the sides: keep the whole missile between them
  camera.fov = innerWidth < 1300 ? 42 : 39;
  floor.resize(innerWidth,innerHeight);
  camera.updateProjectionMatrix();
  film?.resize(camera.aspect);
  if(model)fit();
}
addEventListener('resize', resize);
resize();
rebuild();
draw();
resetView();
let before = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - before) / 1000);
  before = now;
  renderer.toneMappingExposure=screen==='shop'?.88:1;
  if (flight) {
    flight.update(dt);
    if(flight)renderer.render(flight.scene,flight.camera);
    return;
  }
  if (screen === 'film' && film) {
    film.update(dt);
    sound.update(film.ear());
    const { way, line, log, speed, height, left: rest } = film.status();
    const track = film.track();
    if (track && film.playing) scope.draw(track, now / 1000);
    const [gauges, list] = [titles.querySelector('.b-gauges'), titles.querySelector('ol')];
    if (gauges) gauges.textContent = `Mach ${speed.toFixed(1)}   ·   ${height < 1 ? `${Math.round(height * 1000)} m` : `${height.toFixed(1)} km`} high   ·   ${rest.toFixed(0)} km to go`;
    if (list && list.children.length < log.length) list.append(...log.slice(list.children.length).map((x) => h('li', null, x)));
    const [p, bar] = [titles.querySelector('p'), titles.querySelector<HTMLElement>('i')];
    if (p && p.textContent !== line && line) p.textContent = line;
    if (bar) bar.style.width = `${Math.min(100, way * 100)}%`;
    renderer.render(film.scene, film.camera);
    return;
  }
  orbit.update();
  sound.update({ place: 'workshop', jet: Infinity, tier: 2, thrust: 0, speed: 0, nose: 0, tense: false });
  dust.material.uniforms.uTime!.value=now*.001;
  dust.material.uniforms.uSize!.value=innerHeight*.028;
  pivot.visible = screen === 'shop' && (xray||chosen!==null);
  pivot.scale.setScalar(camera.position.distanceTo(pivot.position) * 0.0075);
  for (const b of balls) b.scale.setScalar(camera.position.distanceTo(b.position) * 0.0115);
  renderer.render(scene, camera);
});
