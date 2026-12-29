/** Was an der Decke hängt, zeigt die Krängung: Handmikrofon am Kabel, zwei Becher am Haken. */
import { CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';

interface Pendulum { group: Group; long: number; angle: number; speed: number }
export interface Swingers { root: Group; /** Krängung in Grad */ update(dt: number, roll: number): void }

const RUBBER = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.78 });
const METAL = new MeshStandardMaterial({ color: 0x8d9490, roughness: 0.42, metalness: 0.7 });
const CHINA = new MeshStandardMaterial({ color: 0xd9d5c4, roughness: 0.3 });

const mesh = (parent: Group, geometry: Mesh['geometry'], material: MeshStandardMaterial, x = 0, y = 0, z = 0): Mesh => {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};
/** gewendeltes Kabel */
const coil = (long: number): TubeGeometry => {
  const turns = long * 62;
  const count = Math.round(turns * 9);
  const points = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const a = t * turns * Math.PI * 2;
    return new Vector3(Math.cos(a) * 0.0072, -t * long, Math.sin(a) * 0.0072);
  });
  return new TubeGeometry(new CatmullRomCurve3(points), points.length, 0.0024, 5);
};
function microphone(): Group {
  const g = new Group();
  mesh(g, coil(0.31), RUBBER);
  mesh(g, new CylinderGeometry(0.008, 0.013, 0.035, 14), RUBBER, 0, -0.325);
  const body = mesh(g, new CapsuleGeometry(0.031, 0.052, 6, 18), RUBBER, 0, -0.39);
  body.scale.z = 0.62;
  const grille = mesh(g, new CylinderGeometry(0.022, 0.022, 0.008, 22), METAL, 0, -0.376, 0.018);
  grille.rotation.x = Math.PI / 2;
  mesh(g, new CapsuleGeometry(0.0055, 0.034, 4, 10), METAL, 0.032, -0.395);
  return g;
}
function mug(): Group {
  const g = new Group();
  // hängt am Henkel, die Öffnung schaut zur Seite
  mesh(g, new TorusGeometry(0.021, 0.0055, 10, 24), CHINA, 0, -0.028);
  const profile = [[0, 0], [0.03, 0], [0.036, 0.006], [0.038, 0.088], [0.0345, 0.088], [0.032, 0.008], [0, 0.007]].map(([r, y]) => new Vector2(r, y));
  const cup = mesh(g, new LatheGeometry(profile, 36), CHINA, -0.044, -0.084);
  cup.rotation.z = -Math.PI / 2;
  return g;
}

export function createSwingers(): Swingers {
  const root = new Group();
  const list: Pendulum[] = [];
  const hang = (group: Group, long: number, x: number, y: number, z: number, turn = 0) => {
    const holder = new Group();
    holder.position.set(x, y, z);
    group.rotation.y = turn;
    const pivot = new Group();
    pivot.add(group);
    holder.add(pivot);
    root.add(holder);
    list.push({ group: pivot, long, angle: 0, speed: 0 });
  };
  hang(microphone(), 0.4, -0.335, 2.3, -1.05, 0.3);
  hang(mug(), 0.07, 0.44, 2.09, -1.34, 0.25);
  hang(mug(), 0.075, 0.56, 2.09, -1.36, -0.5);
  return {
    root,
    update(dt, roll) {
      const lean = (roll * Math.PI) / 180;
      const step = Math.min(dt, 0.05) / 4;
      for (const p of list) {
        for (let i = 0; i < 4; i++) {
          // Pendel: im schiefen Schiff hängt es weiter senkrecht, mit etwas Reibung
          p.speed += (-(9.81 / p.long) * Math.sin(p.angle - lean) - p.speed * 0.7) * step;
          p.angle += p.speed * step;
        }
        p.group.rotation.z = p.angle;
      }
    }
  };
}
