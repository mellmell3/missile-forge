/** Builds the 3D missile from a design. Nose tip at x = 0, tail towards +x. */
import { AdditiveBlending, BackSide, BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry, type Material } from 'three';
import { noseAt, type Design, type FinSet, type Section } from './parts.ts';
import { enamel } from './enamel.ts';
import { hardware } from './lab-model.ts';
import type { Ship } from './lab.ts';
import { startsOf } from './ratings.ts';

export interface Model {
  group: Group;
  length: number;
  /** sections and fins from this index on leave with the booster; null = no booster */
  booster: Group | null;
  flame(amount: number, time: number): void;
  /** the booster is gone: the flame moves to the motor in front of it */
  stage(): void;
  glow(id: number | null): void;
  /** see-through skin, with the insides on show */
  xray(on: boolean): void;
  dispose(): void;
}
const DARK = 0x2a2e31;
const TIPS: Record<string, [number, number, number]> = { heat: [0x3a4650, 0.05, 0.6], heat2: [0x6d5a35, 0.05, 0.7], radar: [0xe9e4d2, 0.45, 0], radar2: [0xd5d9d6, 0.35, 0], hunter: [0x4a4f45, 0.5, 0] };

/** a radius profile turned around the x axis */
function lathe(points: [x: number, r: number][]): BufferGeometry {
  return new LatheGeometry(points.slice().reverse().map(([x, r]) => new Vector2(Math.max(r, 0.0001), -x)), 48).rotateZ(Math.PI / 2);
}
export const finStart = (f: FinSet, s: Section, start: number): number => start + f.pos * (s.len - f.root);
export const finAngle = (f: FinSet, i: number): number => ((i + (f.turned ? 0.5 : 0)) / f.count) * Math.PI * 2;

export function buildModel(d: Design): Model {
  const lab='mounts' in d;
  const group = new Group();
  const materials: MeshStandardMaterial[] = [];
  const geometries: BufferGeometry[] = [];
  const mat = (color: number, roughness = 0.5, metalness = 0.12): MeshStandardMaterial => {
    const m = new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide });
    m.shadowSide=BackSide;
    materials.push(m);
    return m;
  };
  const insides: Mesh[] = [];
  const skins = new Set<MeshStandardMaterial>();
  const xs = startsOf(d);
  const length = xs.at(-1)! + d.sections.at(-1)!.len;
  const rotors:Mesh[]=[];
  const cut = d.sections.findIndex((s) => s.kind === 'booster');
  const booster = cut > 0 ? new Group() : null;
  if (booster) group.add(booster);
  const put = (i: number, id: number, g: BufferGeometry, m: Material): Mesh => {
    geometries.push(g);
    const mesh = new Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.id = id;
    (booster && i >= cut ? booster : group).add(mesh);
    return mesh;
  };
  /** stand-ins for what a section holds, only for looks */
  const inner = (i: number, id: number, g: BufferGeometry, color: number, metal = 0.2): void => {
    const mesh = put(i, id, g, mat(color, 0.5, metal));
    mesh.visible = false;
    mesh.castShadow = false;
    insides.push(mesh);
  };
  const tube = (x: number, len: number, r: number): BufferGeometry => new CylinderGeometry(r, r, len, 32).rotateZ(Math.PI / 2).translate(x + len / 2, 0, 0);
  function fill(s: Section, i: number, x: number, r: number): void {
    const L = s.len;
    if (s.kind === 'nose') {
      if (s.seeker!.startsWith('radar')) inner(i, s.id, new SphereGeometry(r * 0.62, 28, 10, 0, Math.PI * 2, 0, 0.9).rotateZ(-Math.PI / 2).translate(x + L * 0.62 - r * 0.2, 0, 0), 0xd9b24a, 0.7);
      else if (s.seeker === 'hunter') for (let k = 0; k < 4; k++) inner(i, s.id, tube(x + L * 0.5, L * 0.2, r * 0.1).translate(0, r * 0.35, 0).rotateX((k * Math.PI) / 2), 0xd9b24a, 0.7);
      else inner(i, s.id, new SphereGeometry(r * 0.4, 24, 16).translate(x + L * 0.45, 0, 0), 0x7fb6d8, 0.6);
      inner(i, s.id, tube(x + L * 0.74, L * 0.22, r * 0.66), 0x3f8f5b);
    }
    if (s.kind === 'guidance') {
      for (let k = 0; k < 4; k++) inner(i, s.id, new BoxGeometry(L * 0.09, r * 1.2, r * 1.2).translate(x + L * (0.14 + k * 0.13), 0, 0), 0x3f8f5b);
      inner(i, s.id, tube(x + L * 0.64, L * 0.28, r * 0.7), 0x4477b8);
    }
    if (s.kind === 'warhead') inner(i, s.id, tube(x + L * 0.08, L * 0.84, r * 0.8), 0xd1a62c);
    if (s.kind === 'motor' || s.kind === 'booster') {
      const wide = s.burn === 'quick' ? 0.7 : s.burn === 'long' ? 0.86 : 0.78;
      inner(i, s.id, tube(x + L * 0.05, L * 0.86, r * wide), s.burn === 'quick' ? 0xc65a34 : s.burn === 'long' ? 0x8a6a52 : 0xa8623f);
    }
    if (s.kind === 'cruise') {
      inner(i, s.id, tube(x + L * 0.05, L * 0.5, r * 0.8), 0xb58a3a);
      inner(i, s.id, tube(x + L * 0.62, L * 0.32, r * 0.55), 0x9aa3a8, 0.9);
    }
  }
  const ring = (i: number, id: number, x: number, r: number, wide: number, m: Material): void => {
    put(i, id, new CylinderGeometry(r * 1.004, r * 1.004, wide, 48, 1, true).rotateZ(Math.PI / 2).translate(x, 0, 0), m);
  };
  d.sections.forEach((s, i) => {
    const r = s.dia / 2;
    const x = xs[i]!;
    const paint = mat(s.kind === 'booster' ? 0xb9bdba : d.paint, .37,.24);
    const band = mat(DARK, 0.6, 0.4);
    skins.add(paint);
    fill(s, i, x, r);
    if (s.kind === 'nose') {
      const [color, rough, metal] = TIPS[s.seeker!]!;
      const glass = lab?.39:s.seeker!.startsWith('heat') ? 0.3 : 0.86;
      const at = (from: number, to: number): [number, number][] => Array.from({ length: 25 }, (_, k) => { const t = from + ((to - from) * k) / 24; return [t * s.len, noseAt(s.shape!, t) * r]; });
      const tip = lab?mat(0x263541,.24,.58):mat(color, rough, metal);
      if(lab){
        const hood=mat(0x152633,.13,.63);
        skins.add(hood);
        const canopy=(scale:number)=>new SphereGeometry(1,40,20).scale(s.len*.285*scale,.55*r*scale,.67*r*scale).rotateZ(.12).translate(x+s.len*.68,r*.78,0);
        put(i,s.id,canopy(1.025).translate(0,-.1*r,0),mat(0x313c42,.4,.5));
        put(i,s.id,canopy(1),hood);
        ring(i,s.id,x+s.len*.9,r*noseAt(s.shape!,.925),s.len*.042,mat(0xff5e15));
      }
      skins.add(tip);
      put(i, s.id, lathe(at(0, glass)), tip);
      put(i, s.id, lathe(at(glass, 1)), paint);
      const g = noseAt(s.shape!, glass) * r;
      put(i, s.id, new TorusGeometry(g, r * 0.018, 8, 48).rotateY(Math.PI / 2).translate(glass * s.len, 0, 0), band);
      return;
    }
    const front = d.sections[i - 1]!.dia / 2;
    const taper = Math.abs(front - r) > 0.002 ? Math.min(s.len * 0.4, Math.abs(front - r) * 2.5) : 0;
    const shell=lathe(taper?[[x,front],[x+taper,r],[x+s.len,r]]:[[x,r],[x+s.len,r]]).rotateX(Math.PI/2);
    const coord=shell.getAttribute('uv'),pts=shell.getAttribute('position');
    for(let n=0;n<coord.count;n++)coord.setXY(n,(pts.getX(n)-x)/s.len,coord.getX(n));
    paint.map=enamel(s.kind==='motor'||s.kind==='booster'?'drive':s.kind==='warhead'?'payload':'hull');
    put(i,s.id,shell,paint);
    ring(i, s.id, x + taper + s.dia * 0.02, r, s.dia * 0.025, band);
    if (s.kind === 'warhead') ring(i, s.id, x + taper + s.dia * 0.2, r, s.dia * 0.12, mat(0xd1a62c));
    if (s.kind === 'motor' && !lab) ring(i, s.id, x + taper + s.dia * 0.2, r, s.dia * 0.12, mat(0x6b4a30));
    if (s.kind === 'guidance') for (let k = 0; k < 4; k++) {
      const box = new CylinderGeometry(r * 1.006, r * 1.006, s.len * 0.45, 12, 1, true, 0, 0.55).rotateZ(Math.PI / 2).rotateX((k * Math.PI) / 2 + 0.4).translate(x + s.len * 0.55, 0, 0);
      put(i, s.id, box, mat(0x8d9896, 0.6));
    }
    if (s.kind === 'cruise') {
      const scoop = lathe([[0, r * 0.42], [s.len * 0.05, r * 0.46], [s.len * 0.32, r * 0.4], [s.len * 0.48, r * 0.05]]).translate(x + s.len * 0.38, -r * 0.92, 0);
      put(i, s.id, scoop, paint);
      put(i, s.id, new CylinderGeometry(r * 0.41, r * 0.41, 0.004, 32).rotateZ(Math.PI / 2).translate(x + s.len * 0.39, -r * 0.92, 0), mat(0x08090a, 0.9, 0));
    }
    const lastOne = i === d.sections.length - 1 || i + 1 === cut;
    if (lastOne) {
      const end = x + s.len;
      const titanium=mat(0x59616a,.34,.8);
      ring(i,s.id,end-s.len*.065,r*1.004,s.len*.115,titanium);
      for(let j=0;j<20;j++){
        const plate=new BoxGeometry(s.len*.117,r*.04,r*.25).translate(end-s.len*.064,r*1.012,0).rotateX(j*Math.PI/10);
        put(i,s.id,plate,titanium);
      }
      ring(i,s.id,end-s.len*.135,r*1.01,s.len*.024,mat(0x172027,.35,.52));
      put(i, s.id, lathe([[end, r], [end + 0.001, r * 0.62], [end - r * 0.5, r * 0.3]]), mat(0x15171a, 0.8, 0.5));
      if(lab) {
        const fan=mat(0x8e9eae,.27,.68);
        const rim=mat(0x2f3b43,.33,.75);
        put(i,s.id,lathe([[end-r*.3,r*.53],[end+r*.18,r*.71],[end+r*.2,r*.84],[end,r]]),rim);
        put(i,s.id,new TorusGeometry(r*.76,r*.06,10,48).rotateY(Math.PI/2).translate(end+r*.19,0,0),fan);
        put(i,s.id,new SphereGeometry(r*.21,24,12).scale(1.65,1,1).translate(end+r*.13,0,0),fan);
        for(let j=0;j<12;j++){
          const blade=new BoxGeometry(.06*r,.52*r,.13*r).rotateY(.49).translate(end+.105*r,.42*r,0).rotateX(j*Math.PI/6);
          rotors.push(put(i,s.id,blade,fan));
        }
      } else put(i, s.id, lathe([[end - r * 0.1, r * 0.34], [end + r * 0.24, r * 0.58]]), mat(0x4b4641, 0.45, 0.9));
    }
  });
  for (const f of d.fins) {
    const i = d.sections.findIndex((s) => s.id === f.sec);
    if (i < 0) continue;
    const s = d.sections[i]!;
    const start = finStart(f, s, xs[i]!);
    const thick = Math.min(0.022, f.root * 0.05);
    const shape = new Shape([new Vector2(0, 0), new Vector2(f.sweep, f.span), new Vector2(f.sweep + f.tip, f.span), new Vector2(f.root, 0)]);
    const m = mat(f.steers ? 0xc3c8c6 : 0xa3a9a6, 0.4, 0.35);
    m.map=enamel('fin');
    const stab=mat(0xc2c8d2,.49,.42);
    stab.map=enamel('stabilizer');
    for (let k = 0; k < f.count; k++) {
      const g = new ExtrudeGeometry(shape, { depth: thick * 0.4, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: thick * 0.4, bevelSegments: 1 });
      const coords=g.getAttribute('uv'), points=g.getAttribute('position');
      for(let n=0;n<coords.count;n++){
        const v=Math.max(0,Math.min(1,points.getY(n)/f.span));
        const u=(points.getX(n)-v*f.sweep)/Math.max(.001,f.root+(f.tip-f.root)*v);
        coords.setXY(n,points.getZ(n)<0?1-u:u,v);
      }
      g.translate(start, s.dia / 2 - thick * 0.2, -thick * 0.2).rotateX(finAngle(f, k));
      put(i, f.id, g, Math.cos(finAngle(f,k))>.6?m:stab);
      if (f.steers) put(i, f.id, new CylinderGeometry(s.dia * 0.07, s.dia * 0.09, s.dia * 0.08, 16).translate(start + f.root * 0.5, s.dia / 2, 0).rotateX(finAngle(f, k)), mat(DARK, 0.5, 0.6));
    }
  }
  if ('mounts' in d) hardware(d as Ship, put, mat);
  const fire = new MeshBasicMaterial({ color: lab?0x55bfff:0xffa24a, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false });
  const core = new MeshBasicMaterial({ color: lab?0xc7f3ff:0xfff0cf, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false });
  const cone = new ConeGeometry(1, 1, 24, 1, true).translate(0, 0.5, 0).rotateZ(-Math.PI / 2);
  geometries.push(cone);
  const flames = [new Mesh(cone, fire), new Mesh(cone, core)];
  let tail = length;
  let wide = d.sections.at(-1)!.dia;
  for (const m of flames) { m.visible = false; group.add(m); }
  return {
    group, length, booster,
    flame(amount, time) {
      if(lab){
        for(const blade of rotors)blade.rotation.x=time*(amount>0?25:.6);
        return;
      }
      flames.forEach((m, k) => {
        m.visible = amount > 0.01;
        const flick = 1 + Math.sin(time * 70 + k) * 0.08 + Math.sin(time * 113) * 0.06;
        m.scale.set(wide * (k ? 2.6 : 6) * amount * flick, wide * (k ? 0.17 : 0.3), wide * (k ? 0.17 : 0.3));
        m.position.x = tail + wide * 0.08;
      });
    },
    stage() {
      if (!booster) return;
      tail = xs[cut]!;
      wide = d.sections[cut - 1]!.dia;
    },
    glow(id) {
      group.traverse((o) => {
        const m = (o as Mesh).material as MeshStandardMaterial | undefined;
        if (m?.isMeshStandardMaterial) { m.emissive.setHex(id !== null && o.userData.id === id ? 0xdcb66e : 0); m.emissiveIntensity = 0.22; }
      });
    },
    xray(on) {
      for (const m of skins) { m.transparent = on; m.opacity = on ? 0.16 : 1; m.depthWrite = !on; m.needsUpdate = true; }
      for (const m of insides) m.visible = on;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of [...materials, fire, core]) m.dispose();
    }
  };
}
