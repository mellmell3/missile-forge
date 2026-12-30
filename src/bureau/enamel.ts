/** The same set of painted sheet-metal skins is shared across edits and flights. */
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';

type Pattern = 'wing'|'fin'|'stabilizer'|'hull'|'drive'|'payload';
const atlas = new Map<Pattern, CanvasTexture>();

export function enamel(kind:Pattern) {
  const cached=atlas.get(kind);
  if(cached)return cached;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d')!;
  const carbon='#202e3a', scarlet='#ff581b', steel='#79848b';
  function box(x:number,y:number,w:number,h:number,ink:string){
    c.fillStyle=ink;
    c.fillRect(x,y,w,h);
  }
  function panel(x:number,y:number,w:number,h:number,r=0){
    c.beginPath();c.roundRect(x,y,w,h,r);
    c.lineWidth=2;c.strokeStyle='#0008';c.stroke();
    c.lineWidth=1;c.strokeStyle='#ffffffaf';c.translate(1,1);c.stroke();c.translate(-1,-1);
    for(let a=x+10;a<x+w-6;a+=26)for(const b of [y+6,y+h-8])box(a,b,3,3,'#0d1b288f');
    for(let a=y+10;a<y+h-6;a+=26)for(const b of [x+6,x+w-8])box(b,a,3,3,'#0d1b288f');
  }
  function mark(t:string,x:number,y:number,h:number,col=carbon){
    c.fillStyle=col;c.font='bold '+h+'px Bahnschrift,Arial';c.fillText(t,x,y);
  }
  function crest(x:number,y:number,r:number){
    c.save();c.translate(x,y);c.scale(r/100,r/100);
    box(-152,-31,304,62,carbon);
    box(-143,-19,286,38,'#ffffff');
    box(-143,-8,286,16,scarlet);
    c.beginPath();c.arc(0,0,90,0,Math.PI*2);c.fillStyle=carbon;c.fill();
    c.beginPath();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      c.lineTo(Math.sin(a)*(i%2?29:78),-Math.cos(a)*(i%2?29:78));
    }
    c.fillStyle='#fff';c.fill();c.restore();
  }
  box(0,0,1024,1024,'#f9faf9');
  if(kind==='wing'){
    box(0,0,1024,345,scarlet);
    box(0,220,1024,94,carbon);
    box(0,246,1024,17,'#eee');
    box(0,0,1024,55,carbon);
    box(0,0,50,1024,carbon);
    box(50,0,8,1024,steel);
    box(790,19,234,1005,'#21314626');
    for(const y of [52,345,692,976])panel(60,y,726,2);
    panel(789,62,231,492,6);
    panel(789,563,231,430,6);
    box(775,69,11,920,carbon);
    for(const y of [145,488,611,915]){box(734,y,114,18,steel);box(737,y,94,5,'#cfcfcf')}
    for(const x of [165,540]) {panel(x,808,123,67,9);box(x+44,831,42,12,steel)}
    c.save();
    c.translate(414,511);
    c.transform(1,0,.21,.42,0,0);
    crest(0,0,182);
    c.restore();
    mark('NO STEP',540,940,33);
    box(156,365,146,8,carbon);
  } else if(kind==='fin'||kind==='stabilizer'){
    box(0,0,1024,1024,carbon);
    box(0,0,1024,196,scarlet);
    box(0,224,1024,22,'#eeeeee');
    box(786,0,12,1024,steel);
    panel(790,260,230,730);
    if(kind==='fin'){
      mark('07',180,660,336,'#f5f8f4');
      mark('FLIGHT  TEST',186,777,74,'#d6dee1');
    } else {
      panel(65,304,612,605,22);
      box(64,383,620,32,'#83939e');
      box(64,468,620,15,'#83939e');
    }
  } else {
    const drive=kind==='drive';
    if(drive)box(0,0,1024,1024,'#c7cdd1');
    box(0,0,82,1024,kind==='payload'?'#ecb42d':scarlet);
    box(94,0,15,1024,carbon);
    box(979,0,45,1024,drive?carbon:steel);
    for(const x of [125,752])panel(x,0,1,1024);
    for(const y of [0,164,376,512,676,888])panel(120,y,855,2);
    for(let k=0;k<2;k++){
      c.save();
      c.translate(k?0:1024,512);
      if(!k)c.rotate(Math.PI);
      panel(310,17,290,112,11);
      panel(758,186,195,148,16);
      if(drive){
        for(let j=0;j<12;j++)box(178+j*39,213,18,115,carbon);
        mark('CAUTION',215,412,26);
      }else{
        crest(241,268,63);
        mark('FORGE',376,288,76);
        mark('X–07    /    EXPERIMENTAL',386,322,19);
      }
      box(779,212,121,30,scarlet);
      for(let j=0;j<4;j++)box(782,264+j*10,126-j*11,4,carbon);
      mark('RESCUE   ➜',212,465,23);
      c.restore();
    }
  }
  const im=c.getImageData(0,0,1024,1024);
  let state=4723;
  for(let i=0;i<im.data.length;i+=4){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const grain=(state>>>24)/14-9;
    for(let k=0;k<3;k++)im.data[i+k]=im.data[i+k]!+grain;
  }
  c.putImageData(im,0,0);
  const out=new CanvasTexture(canvas);out.colorSpace=SRGBColorSpace;out.anisotropy=8;
  atlas.set(kind,out);
  return out;
}

/** Smooth, rounded leading edge and tapered trailing edge. */
export function foil(span:number){
  const v:number[]=[], tex:number[]=[],index:number[]=[];
  const steps=36;
  for(let j=0;j<=12;j++){
    const s=j/12;
    for(let i=0;i<=steps;i++){
      const a=i*Math.PI*2/steps;
      const u=(1-Math.cos(a))/2;
      const chord=.97-.73*s;
      const thickness=(.054-.036*s)*Math.sin(a)*(1.22-.86*u);
      v.push(-.48+.62*s+u*chord,s*span,thickness);
      tex.push(u,s);
      if(i&&j){
        const n=v.length/3-1;
        index.push(n-steps-2,n-1,n,n-steps-2,n,n-steps-1);
      }
    }
  }
  for(const j of [0,12])for(let i=1;i<steps-1;i++){
    const n=j*(steps+1);
    if(j)index.push(n,n+i,n+i+1);
    else index.push(n,n+i+1,n+i);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(v,3));
  g.setAttribute('uv',new Float32BufferAttribute(tex,2));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}
