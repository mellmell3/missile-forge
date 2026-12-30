import { AdditiveBlending, BoxGeometry, CanvasTexture, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, type Scene, SRGBColorSpace } from 'three';

/** Set dressing for the assembly bay. All markings are printed onto the floor in world space. */
export function dressBay(scene:Scene) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1536;
  const c=canvas.getContext('2d')!;
  c.translate(768,768);
  c.strokeStyle='#e4a34c';c.fillStyle='#ecad4f';
  for(const [r,w] of [[717,6],[697,2],[369,4]] as const){
    c.lineWidth=w;
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
  }
  for(let j=0;j<144;j++){
    c.rotate(Math.PI/72);
    c.fillRect(-2,654+(j%3?26:0),4,j%3?12:38);
    if(j%12===0) {
      c.beginPath();c.moveTo(-15,390);c.lineTo(15,390);c.lineTo(0,371);c.fill();
    }
  }
  c.fillStyle='#d5dde2';c.textAlign='center';c.font='700 55px Bahnschrift, sans-serif';
  for(let j=0;j<4;j++){
    c.fillText('BAY   07',0,596);c.rotate(Math.PI/2);
  }
  const pattern=new CanvasTexture(canvas);pattern.colorSpace=SRGBColorSpace;pattern.anisotropy=8;
  const deck=new Mesh(new PlaneGeometry(5.3,5.3),new MeshStandardMaterial({map:pattern,transparent:true,opacity:.44,roughness:.76,depthWrite:false}));
  deck.rotation.x=-Math.PI/2;deck.position.y=.004;deck.receiveShadow=true;
  scene.add(deck);
  const strip=document.createElement('canvas');strip.width=512;strip.height=128;
  const p=strip.getContext('2d')!;
  p.translate(256,64);p.scale(4,1);
  const falloff=p.createRadialGradient(0,0,0,0,0,64);
  falloff.addColorStop(0,'#ffffffad');falloff.addColorStop(.4,'#ffffff40');falloff.addColorStop(1,'#ffffff00');
  p.fillStyle=falloff;p.fillRect(-64,-64,128,128);
  const glow=new CanvasTexture(strip);
  const beam=new MeshBasicMaterial({color:new Color(2.1,3.1,4.1)});
  const aura=new MeshBasicMaterial({map:glow,transparent:true,depthWrite:false,blending:AdditiveBlending,opacity:.27,color:0x80bfff});
  const tube=new BoxGeometry(2.4,.055,.07);
  const veil=new PlaneGeometry(6.7,1.9);
  for(const x of [-9,-4.5,0,4.5,9]){
    const led=new Mesh(tube,beam);led.position.set(x,1.72,-21.25);
    const bloom=new Mesh(veil,aura);bloom.position.set(x,1.72,-21.17);
    scene.add(led,bloom);
  }
  const lamp=new PointLight(0x81baff,62,13);
  lamp.position.set(4.5,3,-13);
  const warm=new PointLight(0xff9c56,30,10);
  warm.position.set(-4,2,-8);
  scene.add(lamp,warm);
}