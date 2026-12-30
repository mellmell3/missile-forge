import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { enamel, foil } from './enamel.ts';
import { joints, reach, type Ship } from './lab.ts';

export function hardware(d:Ship, put:(i:number,id:number,g:BufferGeometry,m:MeshStandardMaterial)=>Mesh, mat:(color:number,roughness?:number,metalness?:number)=>MeshStandardMaterial) {
  const dark=0x28333a, trim=0xe18136, metal=0x929fa3;
  for (const {m,x,y,z,angle} of joints(d)) {
    const l=reach(m)/m.size;
    const add=(g:BufferGeometry,c:number)=>{
      g.scale(m.size,m.size,m.size).rotateX(angle).translate(x,y,z);
      put(0,m.id,g,mat(c,.46,.28));
    };
    const box=(w:number,h:number,t:number,c:number,at=l/2,dx=0,dz=0)=>add(new BoxGeometry(w,h,t).translate(dx,at,dz),c);
    const cylinder=(r:number,len:number,c:number,at:number,dx=0)=>add(new CylinderGeometry(r,r,len,32).rotateZ(Math.PI/2).translate(dx,at,0),c);
    switch(m.kind) {
      case 'wing': {
        const surface=mat(d.paint,.62,.17);
        surface.map=enamel('wing');
        const profile=foil(l);
        profile.scale(m.size,m.size,m.size).rotateX(angle).translate(x,y,z);
        put(0,m.id,profile,surface);
        add(new SphereGeometry(.025,12,8).scale(1.7,.65,1).translate(.205,l,0),z>0?0xbe250d:0x32bc81);
        break;
      }
      case 'arm':
        box(.09,l,.09,metal);
        for(const at of [.06,l-.06]) box(.14,.12,.14,trim,at);
        break;
      case 'fan':
        box(.1,.18,.08,metal,.09);
        cylinder(.18,.48,dark,l-.06); cylinder(.19,.07,trim,l-.06,-.22);
        cylinder(.145,.02,0x111719,l-.06,-.26);
        cylinder(.052,.08,metal,l-.06,-.26);
        for(let k=0;k<8;k++) add(new BoxGeometry(.025,.13,.022).translate(-.28,.08,0).rotateX(k*Math.PI/4).translate(0,l-.06,0),metal);
        break;
      case 'solar':
        box(.56,l,.032,metal);
        for(let k=0;k<6;k++) for(const dx of [-.135,.135]) box(.25,.126,.04,0x244d82,l*(k+.5)/6,dx);
        break;
      case 'float':
        box(.08,.29,.065,metal,.14);add(new SphereGeometry(.15,24,12).scale(4.8,.8,1).translate(0,.28,0),d.paint);
        cylinder(.144,.08,trim,.28,-.08); break;
      case 'lens':
        box(.3,.13,.27,dark,.06);
        add(new SphereGeometry(.112,24,16).translate(0,.13,0),0x519ca7);
        add(new TorusGeometry(.113,.016,8,30).rotateX(Math.PI/2).translate(0,.16,0),metal); break;
      case 'sink':
        box(.44,.06,.26,dark,.03);for(let k=-3;k<=3;k++)box(.023,l,.23,metal,l/2,k*.06);break;
      default:
        box(.47,l,.23,m.kind==='cell'?0x547761:trim);
        for(const dx of [-.14,.14]) box(.04,l+.008,.245,dark,l/2,dx);
    }
  }
}
