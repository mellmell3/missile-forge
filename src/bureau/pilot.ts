import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, SphereGeometry, Vector3, type WebGLRenderer } from 'three';
import { createEnvironment } from '../world/environment.ts';
import { createScenery } from '../world/scenery.ts';

function makeRange(renderer:WebGLRenderer) {
  const scene=new Scene();
  const sea=createEnvironment(renderer,scene);
  sea.setMood('clear','reef');
  sea.setFine(1);
  const islands=createScenery('reef')!;
  const cliffs=createScenery('ash')!;
  for(const land of [islands,cliffs]){
    scene.add(land.group);
    land.look(sea.weather);
  }
  islands.group.scale.set(.47,.95,.43);
  cliffs.group.scale.set(.76,.9,.74);
  cliffs.place(-2380,-1300,0);
  islands.place(0,260,0);
  return {scene,sea,islands,cliffs};
}
let range:ReturnType<typeof makeRange>|undefined;
import { h } from '../ui/dom.ts';
import { buildModel } from './model.ts';
import { deploy, goals, release, running, safeSpeed, spec, tick, trials, type Ship } from './lab.ts';

export interface RecordCard { name:string; trial:number; pass:boolean; peak:number; distance:number; time:number; data:number; safe:boolean; points:number[][]; design:Ship; notes:string[]; checks:[string,boolean][] }
export function pilot(renderer:WebGLRenderer,d:Ship, trial:number, host:HTMLElement, finish:(card:RecordCard|null)=>void) {
  const stats=spec(d);
  const f=release(stats);
  if(trial===3) f.drive=false;
  range??=makeRange(renderer);
  const {scene,sea,cliffs,islands}=range;
  const camera=new PerspectiveCamera(41,1,.04,18000);
  const craft=buildModel(d);
  let view=0;
  const frame=new Group();
  frame.add(craft.group);scene.add(frame);craft.group.position.x=-stats.balance;
  const canopy=new Group();
  scene.add(canopy);
  const radius=1.5;
  for(let k=0;k<12;k++) {
    const angle=k*Math.PI/6;
    const mat=new MeshStandardMaterial({color:k%2?0xe66132:0xffedc7,side:DoubleSide});
    const gore=new Mesh(new SphereGeometry(radius,6,10,angle,Math.PI/6,0,Math.PI/2),mat);
    gore.position.y=2.5;canopy.add(gore);
    const to=new Vector3(radius*Math.cos(angle),2.5,radius*Math.sin(angle));
    const line=new Mesh(new CylinderGeometry(.009,.009,to.length(),5),new MeshStandardMaterial({color:0xf2ead5}));
    line.quaternion.setFromUnitVectors(new Vector3(0,1,0),to.clone().normalize());line.position.copy(to).multiplyScalar(.5);canopy.add(line);
  }
  let closed=false,paused=false,pace=1,acc=0;
  const points:number[][]=[];
  function close(card:RecordCard|null) {
    if(closed)return;
    closed=true;removeEventListener('keydown',key);
    scene.remove(frame,canopy);craft.dispose();
    canopy.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();o.material.dispose()}});
    host.remove();finish(card);
  }
  const btn=(label:string,action:()=>void)=>h('button.b-btn',{type:'button',onclick:action},label);
  const motor=btn('Drive',()=>{if(f.canopy!=='open') f.drive=!f.drive});
  const chute=btn('C · Chute',()=>deploy(f,stats));
  const more=btn('↑ Climb',()=>{f.pitch=Math.min(1,f.pitch+.25)});
  const less=btn('↓ Dive',()=>{f.pitch=Math.max(-1,f.pitch-.25)});
  const level=btn('Level',()=>{f.pitch=0});
  const speed=btn('1×',()=>{pace=pace===1?2:pace===2?5:1;speed.textContent=pace+'×'});
  const pause=btn('Pause',()=>{paused=!paused;pause.textContent=paused?'Resume':'Pause';display()});
  const angle=btn('V · Chase',()=>{view=(view+1)%3;angle.textContent=['V · Chase','V · Side','V · High'][view]!;display()});
  const key=(e:KeyboardEvent)=>{
    const b:Record<string,HTMLButtonElement>={KeyV:angle,ArrowUp:more,ArrowDown:less,KeyC:chute,KeyL:level,Space:motor,KeyP:pause,KeyF:speed};
    if(e.code==='Escape') return close(null);
    if(b[e.code] && !e.repeat){e.preventDefault();b[e.code]!.click()}
  };
  addEventListener('keydown',key);
  const meters=h('div.l-readout'),message=h('strong'),objective=h('div'),systems=h('div.l-systems');
  const data=['Distance','Altitude','Speed','Climb'].map(name=>{
    const value=h('b');meters.append(h('div',null,h('small',null,name), value));return value;
  });
  const gauge=(name:string)=>{
    const level=h('i'),value=h('span');
    systems.append(h('div.l-gauge',null,name,h('div',null,level),value));
    return (fraction:number,text:string,danger:boolean)=>{
      value.textContent=text;
      level.style.width=Math.min(100,fraction*100)+'%';
      level.style.backgroundColor=danger?'#ff8240':'#78d9cc';
    };
  };
  const battery=gauge('Charge'),heat=gauge('Heat'),other=h('p.l-other');
  systems.append(other);
  const trialInfo=trials[trial]!;
  host.append(h('div.l-hud',null,h('div',null,h('small',null,'FLIGHT LAB    /    '+d.name),h('h2',null,trialInfo[0]),h('p',null,trialInfo[1]),objective),h('div',null,meters,systems)),
    h('div.l-controls',null,message,h('div',null,less,level,more,motor,chute,angle,speed,pause,btn('Abort',()=>close(null)))));
  function display() {
    const hot=running(f,stats);
    motor.textContent='Space · '+(f.drive?'Cut drive':'Start drive');
    motor.disabled=f.canopy==='open'||!stats.drive;
    motor.setAttribute('aria-pressed',String(hot));
    chute.disabled=!stats.silk || f.canopy!=='packed';
    chute.textContent=!stats.silk?'No chute':f.canopy==='packed'?'C · Chute':f.canopy;
    const fast=Math.hypot(f.v,f.vy)>34;
    chute.classList.toggle('l-danger',fast && !chute.disabled);
    const status = paused?'Paused':f.t-f.eventAt<2?f.event:f.cut?'Cooling down':!chute.disabled&&fast?'Too fast for chute':f.y<45?'Splashdown soon':f.y>=140 && f.y<=240 && stats.cameras && f.charge?'Survey active':hot?'Powered flight':f.canopy==='open'?'Descending':'Gliding';
    message.textContent=status+'   ·   Trim '+Math.round(f.pitch*100)+'%   ·   '+f.t.toFixed(1)+' s';
    data[0]!.textContent=Math.floor(f.x)+' m';
    data[1]!.textContent=Math.round(f.y)+' m';
    data[2]!.textContent=Math.round(f.v)+' m/s';
    data[3]!.textContent=f.vy.toFixed(1)+' m/s';
    battery(f.charge/stats.power,Math.ceil(f.charge)+' / '+Math.ceil(stats.power),f.charge<stats.power*.16);
    heat(f.heat,Math.round(f.heat*100)+'%',f.heat>.78);
    other.textContent='Data '+f.data.toFixed(1)+'    ·    Solar +'+f.harvested.toFixed(1)+'    ·    Peak '+Math.floor(f.peak)+' m';
    objective.textContent=goals(f,trial).map(([name,ok])=>(ok?'✓ ':'○ ')+name).join('    ');
    frame.rotation.z=-Math.atan2(f.vy,Math.max(10,f.v))*.7;
    frame.rotation.x=Math.sin(f.t*3)*Math.min(.6,stats.roll*2);
    canopy.visible=f.canopy==='open';
    craft.flame(hot?.22:0,f.t);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    const zoom=Math.max(5.28,stats.length*1.54,...d.mounts.map(m=>m.size*3.7))*(canopy.visible?1.68:1)*Math.max(1,1.45/camera.aspect);
    const center=frame.position.set(-f.x,f.y+1.35,0);
    canopy.position.copy(center);
    const az=[.67,.07,.46][view]!+.052*Math.sin(f.t*.29);
    const el=[.2,.075,.72][view]!+.022*Math.cos(f.t*.48);
    camera.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(zoom).add(center);
    camera.lookAt(center.x-.28,center.y+(canopy.visible?1.1:0),center.z);
    sea.focusShadow(center,Math.max(5,stats.length));
    sea.update(f.t,1/60,camera);
    islands.update(f.t);cliffs.update(f.t);
  }
  display();
  return {scene,camera, update(dt:number) {
    if(paused||closed)return;
    acc+=Math.min(.24,dt)*pace;
    while(acc>=1/60 && !f.done){
      tick(f,stats,1/60);acc-=1/60;
      if(f.t>=points.length*.5 || f.done) points.push([f.x,f.y]);
    }
    display();
    if(f.done){
      const pass=trial!==7&&goals(f,trial).every(([,ok])=>ok);
      if(!f.safe && f.y<=0) f.log.push('Contact '+Math.abs(f.vy).toFixed(1)+' m/s down, '+Math.round(f.v)+' m/s forward. Limits '+safeSpeed(stats).toFixed(1)+' and '+Math.round(25+stats.floats*5)+' m/s.');
      close({name:d.name,trial,pass,safe:f.safe,peak:f.peak,distance:f.x,time:f.t,data:f.data,points,design:structuredClone(d),notes:f.log,checks:goals(f,trial)});
    }
  }};
}
