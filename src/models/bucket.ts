/** Filmkapsel am Schirm, aufgehängt an der Schirmspitze: Kübel aus Gold, darüber die Leinen */
import { Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, SphereGeometry, CylinderGeometry, DoubleSide } from 'three';
import { CANOPY } from '../core/midair.ts';
import { cords, dome } from './chutes.ts';

export interface Bucket {
  group: Group;
  /** open 1 = steht voll, 0 = zusammengefallen; wet 0…1 = liegt neben der Kapsel im Wasser */
  shape(open: number, wet: number): void;
  sway(t: number): void;
  dispose(): void;
}
const GORES = 16;
const DEEP = 3.9;

export function createBucket(): Bucket {
  const group = new Group();
  const top = new Group();
  const skin = dome({ r: CANOPY.r, h: DEEP, gores: GORES, tones: [0xb4532a, 0xc9c7bd], rows: 12, band: 1 });
  const lines = cords({ r: CANOPY.r, h: DEEP, gores: GORES, down: CANOPY.long - DEEP });
  const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
  const cord = new LineBasicMaterial({ color: 0xa3a196 });
  const canopy = new Mesh(skin, cloth);
  canopy.castShadow = true;
  // dome hat die Spitze bei h, hier liegt sie im Ursprung
  const sail = new Group();
  sail.add(canopy, new LineSegments(lines, cord));
  sail.position.y = -DEEP;
  top.add(sail);
  const gold = new MeshStandardMaterial({ color: 0xc79a45, metalness: 0.85, roughness: 0.38 });
  const dark = new MeshStandardMaterial({ color: 0x2b2d2f, metalness: 0.4, roughness: 0.6 });
  const load = new Group();
  const parts = [new SphereGeometry(0.62, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new CylinderGeometry(0.44, 0.62, 0.72, 28), new CylinderGeometry(0.47, 0.47, 0.1, 28), new CylinderGeometry(0.16, 0.2, 0.3, 14)];
  const add = (i: number, y: number, mat: MeshStandardMaterial) => {
    const m = new Mesh(parts[i]!, mat);
    m.position.y = y;
    m.castShadow = true;
    load.add(m);
  };
  add(0, 0, gold);
  add(1, 0.36, gold);
  add(2, 0.74, dark);
  add(3, 0.9, dark);
  load.position.y = -CANOPY.long - 1.05;
  group.add(top, load);
  let [open, wet] = [1, 0];
  return {
    group,
    shape(o, w) {
      [open, wet] = [o, w];
    },
    sway(t) {
      const breath = 1 + 0.025 * Math.sin(t * 2.3);
      const flap = open < 0.95 ? 1 + 0.16 * Math.sin(t * 17) : 1;
      // Drehpunkt ist der Kapseldeckel: dort laufen die Leinen zusammen, im Wasser kippt der Schirm darum herum
      const long = 1 + (1 - open) * 0.05;
      sail.scale.set(open * breath * flap, long * (1 - 0.35 * wet), open * breath / flap);
      sail.position.y = (CANOPY.long - DEEP) * sail.scale.y;
      top.position.y = -CANOPY.long * long;
      top.rotation.z = 1.5 * wet;
      load.position.y = top.position.y - 1.05;
      load.rotation.set(0.06 * Math.sin(t * 1.3), t * 0.12 * (1 - wet), 0.06 * Math.sin(t * 1.7) + 0.2 * wet);
    },
    dispose() {
      group.removeFromParent();
      [skin, lines, ...parts].forEach((g) => g.dispose());
      [cloth, cord, gold, dark].forEach((m) => m.dispose());
    }
  };
}
