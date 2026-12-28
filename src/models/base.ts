/**
 * Die Küstenbasis: Betonmole mit drehbarer Startrampe, Radarturm und Lampen.
 * Ursprung = Mitte der Rampe auf Meereshöhe, Norden (-Z) ist offenes Meer.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, DodecahedronGeometry, Group, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, PointLight, Points, PointsMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, type Texture, Vector3, Float32BufferAttribute, BufferGeometry as Geometry
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RAMP } from '../core/flight.ts';
import { seeded } from '../core/shift.ts';

export interface Base {
  group: Group;
  /** Rampe in diese Richtung drehen */
  aim(yaw: number): void;
  /** Feuerschein beim Zünden */
  ignite(): void;
  /** Standort der Kamera beim Start; t = 0…1 bis zum Zünden */
  lookout(aspect: number, t: number, out: Vector3): void;
  update(time: number, dt: number): void;
}

/** Oberkante der Mole über dem Wasser */
const DECK = 4;
const PAINT = { steel: 0x5b6366, dark: 0x2b3032, olive: 0x4c5340, yellow: 0xb98a22, white: 0xaeb2ae, red: 0x8a2f22, black: 0x17191a, rust: 0x5b3a26 };

/** Fleckiger Beton mit Fugen und Wasserläufen; dazu dieselben Flecken als Rauheit */
function concrete(random: () => number): { map: Texture; rough: Texture } {
  const size = 1024;
  const paint = (go: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    go(canvas.getContext('2d')!);
    const t = new CanvasTexture(canvas);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const spots = Array.from({ length: 900 }, () => ({ x: random() * size, y: random() * size, r: 6 + random() ** 3 * 150, dark: random() < 0.55, a: 0.02 + random() * 0.07 }));
  const grit = Array.from({ length: 15000 }, () => ({ x: random() * size, y: random() * size, v: random() }));
  const cover = (c: CanvasRenderingContext2D, base: string, strength: number) => {
    c.fillStyle = base;
    c.fillRect(0, 0, size, size);
    for (const s of spots) for (const [ox, oy] of [[0, 0], [size, 0], [0, size], [-size, 0], [0, -size]] as const) {
      const [x, y] = [s.x + ox, s.y + oy];
      if (x + s.r < 0 || y + s.r < 0 || x - s.r > size || y - s.r > size) continue;
      const g = c.createRadialGradient(x, y, 0, x, y, s.r);
      const tone = s.dark ? '20 22 22' : '214 212 200';
      g.addColorStop(0, `rgb(${tone} / ${s.a * strength})`);
      g.addColorStop(1, `rgb(${tone} / 0)`);
      c.fillStyle = g;
      c.fillRect(x - s.r, y - s.r, s.r * 2, s.r * 2);
    }
    for (const g of grit) {
      c.fillStyle = g.v < 0.6 ? `rgb(24 26 26 / ${0.08 + g.v * 0.2})` : `rgb(228 226 214 / ${(g.v - 0.5) * 0.3})`;
      c.fillRect(g.x, g.y, 1.4, 1.4);
    }
  };
  const map = paint((c) => {
    cover(c, '#77766f', 1);
    // Fugen: vier Platten je Kachel
    for (let i = 0; i < 2; i++) for (const [w, tone] of [[7, 'rgb(30 31 30 / 0.5)'], [2.5, 'rgb(12 13 13 / 0.85)']] as const) {
      c.fillStyle = tone;
      c.fillRect(i * 512 - w / 2 + 4, 0, w, size);
      c.fillRect(0, i * 512 - w / 2 + 4, size, w);
    }
    // Risse
    c.strokeStyle = 'rgb(18 19 19 / 0.55)';
    for (let i = 0; i < 9; i++) {
      let [x, y, a] = [random() * size, random() * size, random() * 6.28];
      c.lineWidth = 0.7 + random();
      c.beginPath();
      c.moveTo(x, y);
      for (let n = 0; n < 26; n++) {
        a += (random() - 0.5) * 1.1;
        c.lineTo((x += Math.cos(a) * 11), (y += Math.sin(a) * 11));
      }
      c.stroke();
    }
  });
  map.colorSpace = SRGBColorSpace;
  return { map, rough: paint((c) => cover(c, '#cfcfcf', 2.4)) };
}

export function createBase(): Base {
  const random = seeded(41);
  const group = new Group();
  const { map, rough } = concrete(random);
  const stone = new MeshStandardMaterial({ map, roughnessMap: rough, bumpMap: rough, bumpScale: 1.6, roughness: 1, metalness: 0, vertexColors: true });
  const metal = new MeshStandardMaterial({ roughnessMap: rough, bumpMap: rough, bumpScale: 0.25, roughness: 0.72, metalness: 0.35, vertexColors: true });

  const tint = new Color();
  /** Teil einfärben und platzieren; unten dunkler, damit nichts schwebt */
  const part = (g: BufferGeometry, color: number, place: [number, number, number], turn: [number, number, number] = [0, 0, 0], uv = 0.25): BufferGeometry => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...place);
    flat.computeVertexNormals();
    const pos = flat.getAttribute('position');
    const normal = flat.getAttribute('normal');
    const colors = new Float32Array(pos.count * 3);
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      tint.setHex(color);
      const shade = 0.78 + 0.22 * Math.max(0, normal.getY(i)) - (pos.getY(i) < 1.6 ? 0.34 : 0);
      colors.set([tint.r * shade, tint.g * shade, tint.b * shade], i * 3);
      // von der Seite, die am ehesten hinschaut, damit die Flecken überall gleich gross sind
      const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
      const [u, w] = ny > nx && ny > nz ? [pos.getX(i), pos.getZ(i)] : nx > nz ? [pos.getZ(i), pos.getY(i)] : [pos.getX(i), pos.getY(i)];
      uvs.set([u * uv, w * uv], i * 2);
    }
    flat.setAttribute('color', new BufferAttribute(colors, 3));
    flat.setAttribute('uv', new BufferAttribute(uvs, 2));
    for (const name of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) flat.deleteAttribute(name);
    return flat;
  };
  const box = (w: number, h: number, d: number, color: number, at: [number, number, number], turn?: [number, number, number]) => part(new BoxGeometry(w, h, d), color, at, turn);
  /** Rohr zwischen zwei Punkten */
  const tube = (a: [number, number, number], b: [number, number, number], r: number, color: number, sides = 10) => {
    const [from, to] = [new Vector3(...a), new Vector3(...b)];
    const way = to.clone().sub(from);
    const g = new CylinderGeometry(r, r, way.length(), sides);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize()));
    const mid = from.add(to).multiplyScalar(0.5);
    return part(g, color, [mid.x, mid.y, mid.z]);
  };
  const post = (r0: number, r1: number, h: number, color: number, at: [number, number, number], sides = 20) => part(new CylinderGeometry(r1, r0, h, sides), color, [at[0], at[1] + h / 2, at[2]]);
  const add = (parts: BufferGeometry[], material: MeshStandardMaterial, to: Group = group): Mesh => {
    const mesh = new Mesh(mergeGeometries(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };

  // Mole: Plattform mit abgeschrägten Ecken, Damm nach Süden, kleine Plattform für den Turm
  const GREY = 0xd8d6cc;
  const quay = (w: number, d: number, x: number, z: number, top: number) => {
    const g = new CylinderGeometry(1, 1.06, top + 4, 8, 1).rotateY(Math.PI / 8);
    g.scale(w / 2 / Math.cos(Math.PI / 8), 1, d / 2 / Math.cos(Math.PI / 8));
    return part(g, GREY, [x, (top - 4) / 2, z]);
  };
  const ground: BufferGeometry[] = [
    quay(23, 21, 0, 1, DECK), box(7, 7, 60, GREY, [0, 0.4, 39]), quay(8.5, 8.5, -16.5, -6.5, DECK + 0.6), box(9, 6, 3.4, GREY, [-10.6, 0.6, -4.6], [0, -0.3, 0]),
    // Podest der Rampe
    post(3.9, 3.7, 0.5, 0xc4c2b8, [0, DECK, 0], 48)
  ];
  // Randstein
  const rim = Array.from({ length: 8 }, (_, i) => (i + 0.5) * Math.PI / 4);
  for (let i = 0; i < 8; i++) {
    const a = rim[i]! + Math.PI / 8;
    const [rx, rz] = [11.35, 10.35];
    const p = [Math.sin(a - Math.PI / 8) * rx / Math.cos(Math.PI / 8), Math.cos(a - Math.PI / 8) * rz / Math.cos(Math.PI / 8) + 1] as const;
    const q = [Math.sin(a + Math.PI / 8) * rx / Math.cos(Math.PI / 8), Math.cos(a + Math.PI / 8) * rz / Math.cos(Math.PI / 8) + 1] as const;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // im Süden offen: dort kommt der Damm an
    if (Math.cos(a) > 0.95) continue;
    ground.push(box(len, 0.42, 0.5, 0xcfcdc2, [(p[0] + q[0]) / 2, DECK + 0.21, (p[1] + q[1]) / 2], [0, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), 0]));
  }
  add(ground, stone);

  // Warnstreifen rund ums Podest
  const steel: BufferGeometry[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    steel.push(box(0.5, 0.012, 0.42, i % 2 ? PAINT.yellow : PAINT.black, [Math.sin(a) * 4.35, DECK + 0.008, Math.cos(a) * 4.35], [0, a, 0]));
  }
  // Poller und Geländer
  for (const [x, z] of [[-9.4, -5.2], [-4, -8.1], [4, -8.1], [9.4, -5.2], [10.1, 3], [-10.1, 3]] as const) {
    steel.push(post(0.24, 0.2, 0.55, PAINT.dark, [x, DECK, z]), post(0.32, 0.32, 0.12, PAINT.dark, [x, DECK + 0.5, z]));
  }
  const fence = (a: [number, number], b: [number, number], y: number) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6));
    for (let i = 0; i <= n; i++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
      steel.push(tube([x, y, z], [x, y + 1.05, z], 0.028, PAINT.yellow, 6));
    }
    for (const up of [0.55, 1.05]) steel.push(tube([a[0], y + up, a[1]], [b[0], y + up, b[1]], 0.022, PAINT.yellow, 6));
  };
  fence([-20.2, -4.9], [-20.2, -8.2], DECK + 0.6);
  fence([-20.2, -8.2], [-18.2, -10.2], DECK + 0.6);
  fence([-18.2, -10.2], [-14.8, -10.2], DECK + 0.6);
  fence([-14.8, -10.2], [-12.9, -8.3], DECK + 0.6);
  fence([-3.4, 12], [-3.4, 26], DECK - 0.1);
  fence([3.4, 19], [3.4, 33], DECK - 0.1);

  // Radarturm: Gittermast mit Plattform
  const [tx, tz] = [-16.5, -6.5];
  const foot = DECK + 0.6;
  const top = foot + 11;
  const leg = (i: number, y: number): [number, number, number] => {
    const k = 1.55 - (0.95 * (y - foot)) / 11;
    return [tx + (i === 0 || i === 3 ? -k : k), y, tz + (i < 2 ? -k : k)];
  };
  for (let i = 0; i < 4; i++) {
    steel.push(tube(leg(i, foot), leg(i, top), 0.085, PAINT.white, 8));
    for (let n = 0; n < 5; n++) {
      const [y0, y1] = [foot + n * 2.2, foot + (n + 1) * 2.2];
      const j = (i + 1) % 4;
      steel.push(tube(leg(i, y0), leg(j, y1), 0.035, n % 2 ? PAINT.white : PAINT.red, 6), tube(leg(j, y0), leg(i, y1), 0.035, n % 2 ? PAINT.white : PAINT.red, 6), tube(leg(i, y1), leg(j, y1), 0.045, PAINT.white, 6));
    }
  }
  steel.push(box(2.3, 0.14, 2.3, PAINT.dark, [tx, top, tz]), post(0.34, 0.26, 0.8, PAINT.steel, [tx, top, tz]));
  for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]] as const) steel.push(tube([tx + dx, top, tz + dz], [tx + dx, top + 1, tz + dz], 0.03, PAINT.yellow, 6));
  for (const [a, b] of [[[-1.1, -1.1], [1.1, -1.1]], [[1.1, -1.1], [1.1, 1.1]], [[1.1, 1.1], [-1.1, 1.1]], [[-1.1, 1.1], [-1.1, -1.1]]] as const) steel.push(tube([tx + a[0], top + 1, tz + a[1]], [tx + b[0], top + 1, tz + b[1]], 0.025, PAINT.yellow, 6));
  steel.push(tube([tx + 1, top, tz], [tx + 1, top + 3.6, tz], 0.03, PAINT.white, 6));

  // steht links, rechts fährt beim Start die Kamera
  // Technik: Schaltkasten, Container, Kabelkanal, Lichtmast
  steel.push(
    box(2.5, 2.5, 6, PAINT.olive, [-7.2, DECK + 1.3, 5.4], [0, 0.35, 0]), box(2.56, 0.12, 6.06, PAINT.dark, [-7.2, DECK + 2.56, 5.4], [0, 0.35, 0]),
    ...Array.from({ length: 13 }, (_, i) => { const t = -2.7 + i * 0.45; return box(2.58, 2.2, 0.09, PAINT.olive, [-7.2 + Math.sin(0.35) * t, DECK + 1.3, 5.4 + Math.cos(0.35) * t], [0, 0.35, 0]); }),
    box(1.1, 1.5, 0.7, PAINT.steel, [-6.6, DECK + 0.75, -2.4], [0, 0.9, 0]), box(0.9, 0.06, 0.55, PAINT.yellow, [-6.6, DECK + 1.53, -2.4], [0, 0.9, 0]),
    tube([-6.2, DECK + 0.07, -2.1], [-3.4, DECK + 0.07, -1], 0.06, PAINT.black, 8), tube([-6.3, DECK + 0.07, -1.8], [-3.5, DECK + 0.07, -0.7], 0.06, PAINT.black, 8),
    tube([-9, DECK, -1], [-9, DECK + 6.5, -1], 0.07, PAINT.steel, 8), tube([-9, DECK + 6.4, -1], [-7.6, DECK + 6.6, -0.8], 0.05, PAINT.steel, 8), box(0.62, 0.12, 0.3, PAINT.dark, [-7.5, DECK + 6.55, -0.8])
  );
  add(steel, metal);

  // Drehbare Rampe: Drehkranz, Gabel, Schiene mit Fachwerk, Strahlabweiser
  const mount = new Group();
  const s = Math.sin(RAMP.pitch);
  const c = Math.cos(RAMP.pitch);
  /** Punkt auf der Schiene: along nach vorn, off über der Raketenachse */
  const at = (x: number, along: number, off: number): [number, number, number] => [x, RAMP.height + along * s + off * c, -along * c + off * s];
  const rail = (w: number, h: number, len: number, color: number, x: number, along: number, off: number) => box(w, h, len, color, at(x, along, off), [RAMP.pitch, 0, 0]);
  const arm: BufferGeometry[] = [
    post(2.5, 2.4, 0.34, PAINT.steel, [0, DECK + 0.5, 0], 40), post(2.1, 2.1, 0.16, PAINT.dark, [0, DECK + 0.84, 0], 40),
    ...Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return post(0.05, 0.05, 0.05, PAINT.dark, [Math.sin(a) * 2.26, DECK + 0.84, Math.cos(a) * 2.26], 6); }),
    // Schiene
    rail(0.2, 0.12, 8.4, PAINT.white, 0, 0.1, -0.32), rail(0.08, 0.3, 8.4, PAINT.olive, 0, 0.1, -0.5), rail(0.3, 0.07, 8.4, PAINT.olive, 0, 0.1, -0.66)
  ];
  for (const x of [-0.42, 0.42]) arm.push(tube(at(x, -4, -1.12), at(x, 4.1, -1.12), 0.055, PAINT.olive, 8));
  for (let i = 0; i <= 10; i++) {
    const a = -4 + i * 0.81;
    const b = a + 0.81;
    arm.push(tube(at(-0.42, a, -1.12), at(0.42, a, -1.12), 0.035, PAINT.olive, 6));
    for (const x of [-0.42, 0.42]) {
      arm.push(tube(at(x, a, -1.12), at(0, a, -0.66), 0.03, PAINT.olive, 6));
      if (i < 10) arm.push(tube(at(x, a, -1.12), at(0, b, -0.66), 0.03, PAINT.olive, 6), tube(at(x, a, -1.12), at(-x, b, -1.12), 0.024, PAINT.olive, 6));
    }
  }
  // Gabel und Hubzylinder
  const hinge = at(0, -0.9, -1.12);
  const push = at(0, 1.9, -1.12);
  for (const x of [-0.72, 0.72]) {
    arm.push(
      tube([x, DECK + 0.9, hinge[2] - 0.9], [x, hinge[1], hinge[2]], 0.12, PAINT.olive, 10), tube([x, DECK + 0.9, hinge[2] + 0.9], [x, hinge[1], hinge[2]], 0.12, PAINT.olive, 10),
      tube([x * 0.8, DECK + 0.95, push[2] + 1.25], [x * 0.8, (DECK + 0.95 + push[1]) / 2, push[2] + 0.62], 0.13, PAINT.steel, 12), tube([x * 0.8, DECK + 0.95, push[2] + 1.25], [x * 0.8, push[1], push[2]], 0.07, PAINT.white, 12)
    );
  }
  arm.push(tube([-0.85, hinge[1], hinge[2]], [0.85, hinge[1], hinge[2]], 0.1, PAINT.dark, 12), tube([-0.7, push[1], push[2]], [0.7, push[1], push[2]], 0.07, PAINT.dark, 12));
  // Strahlabweiser: gebogenes Blech auf einem Ausleger, in der Mitte vom Feuer geschwärzt
  const bend = (t: number): [number, number] => [DECK + 0.82 + 1.9 * (1 - Math.cos(t)), 4.9 + 1.9 * Math.sin(t)];
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) * 0.185;
    const [y, z] = bend(t);
    for (const [x, w, color] of [[-0.98, 0.5, PAINT.steel], [0, 1.46, i > 4 ? PAINT.rust : PAINT.black], [0.98, 0.5, PAINT.steel]] as const) arm.push(box(w, 0.07, 0.37, color, [x, y, z], [-t, 0, 0]));
  }
  const [lipY, lipZ] = bend(1.3);
  arm.push(tube([-1.23, lipY, lipZ], [1.23, lipY, lipZ], 0.05, PAINT.yellow, 8), box(1.5, 0.22, 3.4, PAINT.olive, [0, DECK + 0.68, 3.6]));
  for (const x of [-1, 0, 1]) arm.push(tube([x, DECK + 0.62, lipZ + 0.1], [x, lipY - 0.1, lipZ], 0.05, PAINT.olive, 8), tube([x, DECK + 0.62, 4.6], [x, DECK + 0.62, lipZ + 0.1], 0.05, PAINT.olive, 8));
  for (const x of [-0.9, 0.9]) arm.push(part(new CylinderGeometry(0.28, 0.28, 0.2, 18).rotateZ(Math.PI / 2), PAINT.dark, [x, DECK + 0.29, lipZ]), tube([x, DECK + 0.3, lipZ], [x, DECK + 0.62, lipZ], 0.07, PAINT.dark, 8));
  // Bedienkasten
  arm.push(box(0.7, 0.9, 1.1, PAINT.olive, [1.65, DECK + 1.4, 0.6]), box(0.72, 0.05, 0.7, PAINT.dark, [1.65, DECK + 1.88, 0.6]));
  add(arm, metal, mount);
  group.add(mount);

  // Antenne, dreht sich
  const dish = new Group();
  dish.position.set(tx, top + 1.05, tz);
  const net: BufferGeometry[] = [tube([0, -0.3, 0], [0, 0.35, 0], 0.09, PAINT.dark, 10), box(3.6, 0.95, 0.1, PAINT.steel, [0, 0.72, -0.24], [0.14, 0, 0]), tube([0, 0.3, 0.1], [0, 0.2, 0.85], 0.04, PAINT.dark, 8), box(0.4, 0.2, 0.16, PAINT.dark, [0, 0.24, 0.88])];
  for (let i = 0; i < 13; i++) net.push(box(0.03, 0.93, 0.16, PAINT.white, [-1.74 + i * 0.29, 0.72, -0.2], [0.14, 0, 0]));
  add(net, metal, dish);
  group.add(dish);

  // Felsen rundum
  const rock = new InstancedMesh(new DodecahedronGeometry(1, 0), new MeshStandardMaterial({ map, roughness: 0.95, bumpMap: rough, bumpScale: 3, color: 0x6d6a62, flatShading: true }), 210);
  const m = new Matrix4();
  const q = new Quaternion();
  for (let i = 0; i < rock.count; i++) {
    const a = random() * Math.PI * 2;
    const tower = i % 4 === 0;
    const ring = 1 + random() * 0.2;
    const pos = i % 7 === 3
      ? new Vector3((random() < 0.5 ? -1 : 1) * (4 + random() * 2.2), 0, 12 + random() * 34)
      : tower ? new Vector3(tx + Math.sin(a) * 5 * ring, 0, tz + Math.cos(a) * 5 * ring) : new Vector3(Math.sin(a) * 12.6 * ring, 0, 1 + Math.cos(a) * 11.6 * ring);
    const size = 0.6 + random() * 1.15;
    pos.y = -0.5 + random() * 0.9 - (ring - 1) * 5;
    q.setFromAxisAngle(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), random() * 6);
    rock.setMatrixAt(i, m.compose(pos, q, new Vector3(size * (1 + random() * 0.5), size * (0.7 + random() * 0.3), size)));
  }
  rock.castShadow = rock.receiveShadow = true;
  group.add(rock);

  // Lichter: Punkte mit Schein und eine Lampe über der Rampe
  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const g2 = glow.getContext('2d')!;
  const halo = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, alpha] of [[0, 1], [0.12, 0.9], [0.3, 0.22], [1, 0]] as const) halo.addColorStop(k, `rgb(255 255 255 / ${alpha})`);
  g2.fillStyle = halo;
  g2.fillRect(0, 0, 64, 64);
  const lamps: [number, number, number, number][] = [[-7.5, DECK + 6.42, -0.8, 0xfff0cf], [tx + 1, top + 3.7, tz, 0xff4a30], [-9.4, DECK + 0.75, -5.2, 0xffb040], [9.4, DECK + 0.75, -5.2, 0xffb040], [-4, DECK + 0.75, -8.1, 0xffb040], [4, DECK + 0.75, -8.1, 0xffb040], [1.65, DECK + 1.95, 0.2, 0x7dff9a]];
  const points = new Geometry();
  points.setAttribute('position', new Float32BufferAttribute(lamps.flatMap(([x, y, z]) => [x, y, z]), 3));
  points.setAttribute('color', new Float32BufferAttribute(lamps.flatMap(([, , , hex]) => tint.setHex(hex).toArray()), 3));
  const shine = new Points(points, new PointsMaterial({ map: new CanvasTexture(glow), size: 1.5, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }));
  group.add(shine);
  const lamp = new PointLight(0xffe2b4, 60, 26, 1.8);
  lamp.position.set(-7.4, DECK + 6.2, -0.8);
  const fire = new PointLight(0xffa050, 0, 60, 1.6);
  fire.position.set(0, DECK + 1.6, 4.6);
  group.add(lamp);
  mount.add(fire);

  let facing = 0;
  let heat = 0;
  return {
    group,
    aim(yaw) { mount.rotation.y = facing = yaw; },
    ignite() { heat = 1; },
    lookout(aspect, t, out) {
      const far = aspect < 1 ? 14.5 : 10.8;
      const a = facing + 1.02 - 0.26 * t;
      out.set(Math.sin(a) * far, RAMP.height - 1.1 + 0.5 * t, Math.cos(a) * far);
    },
    update(time, dt) {
      dish.rotation.y = -time * 1.9;
      heat = Math.max(0, heat - dt / 1.1);
      fire.intensity = heat ? 900 * heat * heat * (0.8 + 0.2 * Math.sin(time * 70)) : 0;
    }
  };
}
