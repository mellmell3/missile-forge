/** Experimental gliders. All flight values are arcade game units. */
import { freshId, newSection, newFins, noseAt, type Design } from './parts.ts';

export const modules = {
  wing: ['Wing', 'Generates lift. Larger wings slow the glide but add drag.'],
  arm: ['Boom', 'Carries equipment clear of the hull. Select it to extend a branch.'],
  solar: ['Solar array', 'Recharges above the cloud layer at 180 m.'],
  cell: ['Battery', 'Extends powered flight. Carries extra mass.'],
  lens: ['Survey camera', 'Collects data between 140 and 240 m while powered.'],
  silk: ['Parachute', 'Deploy below 34 m/s. Overspeed tears the fabric.'],
  fan: ['Ducted fan', 'Adds electric thrust and draws charge.'],
  sink: ['Radiator', 'Sheds heat so the drive runs longer.'],
  float: ['Pontoon', 'Cushions splashdown. Fit a pair for a faster landing.']
} as const;
export type Device = keyof typeof modules;
export interface Mount {
  id: number; parent: number; kind: Device; pos: number; angle: number; size: number; pair: boolean;
}
export interface Ship extends Design { mounts: Mount[] }
export const mount = (kind: Device, parent: number): Mount => ({
  id: freshId(), parent, kind, pos: 0.5, angle: kind === 'float' ? 140 : kind === 'lens' ? 180 : kind === 'silk' || kind === 'cell' ? 0 : 90,
  size: 1, pair: !['lens','silk','cell'].includes(kind)
});
export function airframe(style: 'kite' | 'twin' | 'blank' = 'kite'): Ship {
  const nose = newSection('nose', .36, .76);
  const body = newSection('spacer', .36, 1.48);
  const tail = newSection('motor', .28, .86);
  const wing = mount('wing', body.id);
  const mounts = style === 'blank' ? [] : [wing];
  if (style === 'twin') {
    const arm = {...mount('arm', wing.id),pos:.83,angle:0,pair:false};
    mounts.push(arm, {...mount('fan', arm.id),pos:.95,angle:0,pair:false},
      {...mount('solar', wing.id),pos:.22,angle:-9,pair:false,size:.85}, mount('cell', body.id));
  }
  return { name: {kite:'Kestrel', twin:'Sunbird', blank:'New airframe'}[style], sections:[nose,body,tail],
    paint: style === 'twin' ? 0xafd6d7 : 0xe8debf, mounts,
    fins:style === 'blank' ? [] : [{...newFins(tail,true),count:3,span:.38,root:.52,sweep:.25}] };
}
export function descendants(d: Ship, id: number): Set<number> {
  const ids = new Set([id]);
  for (const m of d.mounts) if (ids.has(m.parent)) ids.add(m.id);
  return ids;
}
export const reach = (m: Mount): number => m.size * ({wing:1.48, arm:.68, solar:.87, cell:.14, lens:.16, silk:.16, fan:.34, sink:.22, float:.39})[m.kind];
export interface Joint { m:Mount; x:number; y:number; z:number; angle:number; side:number }
/** Pairs mirror an entire branch. Children use their parent's local span. */
export function joints(d: Ship): Joint[] {
  const list: Joint[] = [];
  let x = 0;
  function walk(id:number, start:number, y:number, z:number, span:number, radius:number, angle:number, side:number, parent?:Mount) {
    for (const m of d.mounts) if (m.parent === id) {
      for (const sign of side ? [side] : m.pair ? [1,-1] : [1]) {
        const a = (side ? angle : 0) + sign * m.angle * Math.PI/180;
        const sec=side?undefined:d.sections.find(s=>s.id===id);
        const base=sec?.kind==='nose'?radius*noseAt(sec.shape!,m.pos):radius;
        const sweep=parent?.kind==='wing'?parent.size*.255*m.pos:0;
        const [px,py,pz] = side ? [start+sweep, y + Math.cos(angle)*span*m.pos, z + Math.sin(angle)*span*m.pos]
          : [start + span*m.pos, Math.cos(a)*base, Math.sin(a)*base];
        list.push({m,x:px,y:py,z:pz,angle:a,side:sign});
        walk(m.id,px,py,pz,reach(m),0,a,sign,m);
      }
    }
  }
  for (const s of d.sections) { walk(s.id,x,0,0,s.len,s.dia/2,0,0); x+=s.len; }
  return list;
}
export const trials = [
  ['Sea trials','Travel 500 m and splash down safely. Try a parachute or pontoons.'],
  ['Cloud atlas','Record 7 data units at 140–240 m. Bring the camera home.'],
  ['Thin air','Reach 410 m, then recover the airframe.'],
  ['Silent running','Glide 580 m with the drive off. No powered flight.'],
  ['Solar circuit','Harvest 30 charge above 180 m and travel 1,400 m.'],
  ['Mail run','Splash down between 850 and 1,050 m.'],
  ['Endurance','Stay airborne for 60 s and collect 12 data units.'],
  ['Free flight','Explore the coast. Fly for up to 150 seconds.']
] as const;
export function spec(d: Ship) {
  let mass=0, moment=0, length=0, drive=0, drag=0, lift=0, power=24, solar=0, cooling=0, cameras=0, silk=0, floats=0, roll=0;
  for (const s of d.sections) {
    const volume = s.dia*s.dia*s.len;
    const w = volume*(s.kind==='motor'? 72 : 40);
    mass+=w; moment+=w*(length+s.len/2); length+=s.len;
    if(s.kind==='motor') drive+=volume*16;
    drag+=s.dia*.18 + s.len*.04;
  }
  const tail = d.fins.reduce((n,f)=>n+f.count*f.span*(f.root+f.tip)*.5,0);
  drag+=tail*.12;
  for (const j of joints(d)) {
    const {kind,size} = j.m;
    const w = ({wing:1.4,arm:.55,solar:1,cell:4,lens:1.7,silk:1.25,fan:2,sink:1,float:1.3})[kind]*size;
    mass+=w; moment+=w*j.x; roll+=w*j.z; drag+=.045*size;
    if(kind==='wing') lift+=size*size*Math.abs(Math.sin(j.angle));
    if(kind==='cell') power+=size*36;
    if(kind==='fan') drive+=size*.55;
    if(kind==='solar') solar+=size*1.3;
    if(kind==='sink') cooling+=size*.14;
    if(kind==='lens') cameras+=size;
    if(kind==='silk') silk+=size*size;
    if(kind==='float') floats+=size;
  }
  return {mass, balance:moment/mass, length, drive, drag, lift, power, solar, cooling, cameras, silk, floats, roll:Math.abs(roll)/mass, tail};
}
export type Stats=ReturnType<typeof spec>;
export function release(s:Stats) {
  return {t:0,x:0,y:120,v:27,vy:0,peak:120,charge:s.power,heat:0,cut:false,drive:true,pitch:0,
    harvested:0,data:0,burn:0,canopy:'packed' as 'packed'|'open'|'torn',done:false,safe:false,event:'Air release',eventAt:0,log:[] as string[]};
}
export type Flight=ReturnType<typeof release>;
function note(f:Flight,msg:string) {
  f.event=msg; f.eventAt=f.t; f.log.push(f.t.toFixed(1)+' s   '+msg);
}
export function deploy(f:Flight,s:Stats) {
  if(f.done || f.canopy!=='packed' || !s.silk) return;
  f.canopy=Math.hypot(f.v,f.vy)>34?'torn':'open';
  if(f.canopy==='open') f.drive=false;
  note(f,f.canopy==='open'?'Canopy open':'Canopy torn above 34 m/s');
}
export const running=(f:Flight,s:Stats)=>f.drive && !f.cut && f.charge>0 && s.drive>0 && f.canopy!=='open';
export const safeSpeed=(s:Stats)=>4.2+Math.min(7,s.floats*3);
export function tick(f:Flight,s:Stats,dt:number) {
  if(f.done) return;
  f.t+=dt;
  const open=f.canopy==='open';
  const on=running(f,s);
  const survey=s.cameras>0 && f.y>=140 && f.y<=240 && f.charge>0;
  const draw=(on?2*s.drive:0)+(survey?.65*s.cameras:0);
  const gained=Math.max(0,Math.min(s.power-f.charge+draw*dt,(f.y>=180?s.solar:0)*dt));
  f.harvested+=gained;
  f.charge=Math.max(0,f.charge+gained-draw*dt);
  if(survey) f.data+=s.cameras*dt;
  if(on) f.burn+=dt;
  if(on && !f.charge) { f.drive=false; note(f,'Battery flat'); }
  f.heat=Math.max(0,f.heat+dt*((on?.098*s.drive:-.14)-s.cooling));
  if(f.heat>=1 && !f.cut) { f.cut=true; note(f,'Drive overheated'); }
  if(f.heat<=.32 && f.cut) { f.cut=false; note(f,'Drive cooled'); }
  const thrust=on? s.drive*21/s.mass : 0;
  const pull= Math.min(1,s.tail*3+.22)*f.pitch;
  const speed=open?2:Math.max(5,22+thrust*16-pull*7-s.drag*4);
  f.v+=(speed-f.v)*dt*(open?1.6:.44);
  const sink=Math.min(34, (s.mass*.62)/(s.lift+.26) + s.roll*12 + Math.max(0,15-f.v)*.65);
  const climb=open ? -Math.sqrt(s.mass/(s.silk*1.7+.01)) : thrust*13-sink+(pull>0?pull*Math.min(sink*.42+thrust*4,f.v*.25):pull*f.v*.25);
  f.vy+=(climb-f.vy)*dt*(open?1.7:.8);
  f.x+=f.v*dt; f.y+=f.vy*dt; f.peak=Math.max(f.peak,f.y);
  if(f.y<=0 || f.t>=150) {
    f.done=true;
    f.safe=f.y<=0 && -f.vy<=safeSpeed(s) && f.v<=25+s.floats*5;
    note(f,f.y>0?'Range time expired':f.safe?'Airframe recovered':'Hard splashdown');
    f.y=Math.max(0,f.y);
  }
}
export function goals(f:Flight,i:number):[string,boolean][] {
  const checks:[string,boolean][][]=[
    [['500 m distance',f.x>=500]], [['7 data',f.data>=7]], [['410 m altitude',f.peak>=410]],
    [['580 m distance',f.x>=580],['Drive never used',f.burn===0]],
    [['30 harvested',f.harvested>=30],['1,400 m distance',f.x>=1400]],
    [['850–1,050 m',f.x>=850 && f.x<=1050]],
    [['60 s airborne',f.t>=60],['12 data',f.data>=12]], []
  ];
  return i===7?[]:[...checks[i]!,['Safe recovery',f.safe]];
}
