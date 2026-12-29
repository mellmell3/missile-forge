/** Kapsel an drei Fallschirmen: für das Ende eines Testflugs */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial } from 'three';
import { createSatellite } from './missiles.ts';

export interface Descent {
  group: Group;
  /** t in Sekunden; wet 0…1: Schirme sinken neben der Kapsel ins Wasser */
  update(t: number, wet: number): void;
  dispose(): void;
}
const GORES = 24;
/** Winkel der Kuppel vom Scheitel bis zum Rand */
const RIM = 1.72;
const RISE = 15;
/** Richtung, in die die Schirme am Schluss liegen */
const LEE = [0.25, 1.05, 5.75];

/** Kuppel um die Achse: Rand bei ungefähr 0, Spitze bei h; Bahnen in zwei Farben */
export function dome({ r, h, gores, tones, rows = 12, band = 2 }: { r: number; h: number; gores: number; tones: readonly [number, number]; rows?: number; /** Bahnen je Farbe */ band?: number }): BufferGeometry {
  const pos: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const [one, two] = [new Color(tones[0]), new Color(tones[1])];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= gores * 4; i++) {
    const a = (i / (gores * 4)) * Math.PI * 2;
    const t = 0.06 + (j / rows) * 0.94;
    // zwischen den Bahnen wölbt sich der Stoff nach aussen
    const puff = 1 + 0.045 * Math.abs(Math.sin(a * gores * 0.5)) * t;
    const out = r * Math.sin(t * RIM) * puff;
    pos.push(Math.cos(a) * out, h * Math.cos(t * RIM), Math.sin(a) * out);
    const c = Math.floor((i / 4) % (band * 2)) < band ? one : two;
    color.push(c.r, c.g, c.b);
  }
  const n = gores * 4 + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < gores * 4; i++) {
    const a = j * n + i;
    index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** Leinen vom Rand zu einem Punkt, der down unter der Spitze (mit h = 0: unter der Mitte) liegt */
export function cords({ r, h, gores, down }: { r: number; h: number; gores: number; down: number }): BufferGeometry {
  const ends: number[] = [];
  for (let i = 0; i < gores; i++) {
    const a = (i / gores) * Math.PI * 2;
    const out = r * Math.sin(RIM);
    ends.push(Math.cos(a) * out, h * Math.cos(RIM), Math.sin(a) * out, 0, -down, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(ends), 3));
  return g;
}

export function createDescent(): Descent {
  const group = new Group();
  const capsule = createSatellite('cap-1');
  // Spitze nach oben, Hitzeschild nach unten
  capsule.group.rotation.x = Math.PI / 2;
  group.add(capsule.group);
  const skin = dome({ r: 5.4, h: 5, gores: GORES, tones: [0xb4532a, 0xc4c3ba] });
  const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
  const cord = new LineBasicMaterial({ color: 0x9a9a90 });
  const lines = cords({ r: 5.4, h: 5, gores: GORES, down: RISE });
  const chutes = [0, 1, 2].map(() => {
    const arm = new Group();
    const chute = new Group();
    const mesh = new Mesh(skin, cloth);
    mesh.castShadow = true;
    chute.add(mesh, new LineSegments(lines, cord));
    chute.position.y = RISE;
    arm.add(chute);
    arm.position.y = 2.9;
    group.add(arm);
    return { arm, chute };
  });
  return {
    group,
    update(t, wet) {
      chutes.forEach(({ arm, chute }, i) => {
        const breath = 1 + 0.03 * Math.sin(t * 2.1 + i * 2);
        // nach dem Aufsetzen treibt der Wind sie zusammen auf eine Seite, dort fallen sie ins Wasser
        const round = (i / 3) * Math.PI * 2;
        arm.rotation.y = round + (LEE[i]! - round) * Math.min(1, wet * 1.6);
        arm.rotation.z = -0.36 - 0.03 * Math.sin(t * 0.9 + i) - wet * 1.14;
        chute.scale.set(breath, 1 - wet * 0.72, breath * (1 + wet * 0.12));
        chute.position.y = RISE;
      });
      capsule.group.rotation.x = Math.PI / 2 + 0.05 * Math.sin(t * 1.1) * (1 + wet);
      capsule.group.rotation.y = 0.07 * Math.sin(t * 0.8 + 1) * (1 + wet);
    },
    dispose() {
      group.removeFromParent();
      capsule.dispose();
      skin.dispose();
      lines.dispose();
      cloth.dispose();
      cord.dispose();
    }
  };
}
