/** Kapsel am Fallschirm: für das Ende eines Testflugs und für die Rückkehr mit Besatzung */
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

/** cw · Fläche des gewöhnlichen Schirms und sein Radius am Rand in m */
const CLOTH = 560;
const WIDE = 12.5;
const LINES = 25;
const TONES = [0xb4532a, 0xc4c3ba] as const;
export interface Canopy {
  group: Group;
  readonly reach: number;
  /** open: 0 = eingepackt … 1 = offen, −1 = zerrissen */
  update(open: number, time: number): void;
  dispose(): void;
}
/** Ein grosser Schirm über dem Ursprung, Spitze nach +Y */
export function createCanopy(cloth: number): Canopy {
  const k = Math.sqrt(cloth / CLOTH);
  const group = new Group();
  const skin = dome({ r: WIDE, h: WIDE * 0.86, gores: 36, tones: TONES, rows: 16, band: 1 });
  const rags = dome({ r: WIDE, h: WIDE * 0.86, gores: 36, tones: TONES, rows: 16, band: 1 });
  // zerrissen: jede zweite Bahn fehlt
  const all = Array.from(rags.getIndex()!.array);
  rags.setIndex(all.filter((_, i) => { const quad = Math.floor(i / 6) % (36 * 4); return Math.floor(quad / 4) % 3 !== 0 && (Math.floor(quad / 4) * 7) % 5 !== 1; }));
  const cloths = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
  const cord = new LineBasicMaterial({ color: 0x9a9a90 });
  const lines = cords({ r: WIDE, h: WIDE * 0.86, gores: 36, down: LINES });
  const mesh = new Mesh(skin, cloths);
  mesh.castShadow = true;
  const chute = new Group();
  chute.add(mesh, new LineSegments(lines, cord));
  chute.scale.setScalar(k);
  chute.position.y = LINES * k;
  chute.visible = false;
  group.add(chute);
  return {
    group, reach: (LINES + WIDE) * k,
    update(open, time) {
      chute.visible = open !== 0;
      if (!chute.visible) return;
      const torn = open < 0;
      mesh.geometry = torn ? rags : skin;
      const breath = 1 + (torn ? 0.16 * Math.sin(time * 23) : 0.022 * Math.sin(time * 1.9));
      const wide = torn ? 0.2 : 0.07 + 0.93 * open ** 1.4;
      chute.scale.set(k * wide * breath, k * (torn ? 1 : 1.12 - 0.12 * open), k * wide * breath);
      const sway = torn ? 0.12 : 0.05;
      group.rotation.z = sway * Math.sin(time * (torn ? 7 : 0.83));
      chute.rotation.y = torn ? time * 2.4 : 0;
    },
    dispose() {
      group.removeFromParent();
      skin.dispose();
      rags.dispose();
      lines.dispose();
      cloths.dispose();
      cord.dispose();
    }
  };
}

/** Mit Besatzung: ein einziger grosser Schirm, oder gar keiner mehr */
export interface Crewed { cloth: number; chute: 'open' | 'torn' | 'none' }
function createReturn({ cloth, chute }: Crewed): Descent {
  const group = new Group();
  const capsule = createSatellite('cap-2');
  capsule.group.rotation.x = Math.PI / 2;
  group.add(capsule.group);
  const canopy = chute === 'none' ? null : createCanopy(cloth);
  if (canopy) {
    canopy.group.position.y = 2.1;
    group.add(canopy.group);
  }
  return {
    group,
    update(t, wet) {
      canopy?.update(chute === 'torn' ? -1 : 1, t);
      if (canopy) {
        // nach dem Aufsetzen legt der Wind ihn aufs Wasser
        canopy.group.rotation.z = -wet * 1.46 + 0.05 * Math.sin(t * 0.83) * (1 - wet);
        const flat = 1 - 0.74 * wet;
        const cap = canopy.group.children[0]!;
        cap.scale.z *= flat;
        cap.scale.x *= 1 - 0.3 * wet;
      }
      capsule.group.rotation.x = Math.PI / 2 + 0.06 * Math.sin(t * 1.1) * (0.6 + wet);
      capsule.group.rotation.y = 0.08 * Math.sin(t * 0.8 + 1) * (0.6 + wet);
    },
    dispose() {
      group.removeFromParent();
      capsule.dispose();
      canopy?.dispose();
    }
  };
}

export function createDescent(crew?: Crewed): Descent {
  if (crew) return createReturn(crew);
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
