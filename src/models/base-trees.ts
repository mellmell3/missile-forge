/** Bäume und Büsche der Basis: wenige Formen, tausendfach gestellt, jede etwas anders gross, gedreht und gefärbt. */
import { Color, type DataTexture, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { broad, leafMaterial, pine, shrub } from './flora.ts';
import { mix, random, smooth } from './ship-build.ts';

export interface Forest { group: Group; dispose(): void }

/** free = darf hier etwas wachsen; height = Boden */
export function createForest(tile: DataTexture, free: (x: number, z: number, room: number) => boolean, height: (x: number, z: number) => number): Forest {
  const rnd = random(2024);
  const material = leafMaterial(tile);
  const kinds = [
    { shape: broad(1, false, true), tint: [0x3f4a27, 0x4c552c, 0x384324, 0x565830], list: [] as Matrix4[], room: 3 },
    { shape: broad(7, false, true), tint: [0x3b4726, 0x474f29, 0x5a5a35], list: [] as Matrix4[], room: 3 },
    { shape: pine(3), tint: [0x2f4028, 0x38492c, 0x2a3a27], list: [] as Matrix4[], room: 2.4 },
    { shape: pine(9), tint: [0x33452b, 0x2c3d28], list: [] as Matrix4[], room: 2.4 },
    { shape: shrub(5, false, true), tint: [0x3f482a, 0x4f5230, 0x323c25], list: [] as Matrix4[], room: 1 }
  ];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const plant = (kind: number, x: number, z: number, size: number) => {
    const { list, room } = kinds[kind]!;
    if (!free(x, z, room)) return;
    q.setFromAxisAngle(up, rnd() * 7);
    list.push(new Matrix4().compose(new Vector3(x, height(x, z) - 0.15, z), q.clone(), new Vector3(size * (0.88 + rnd() * 0.24), size * (0.85 + rnd() * 0.36), size * (0.88 + rnd() * 0.24))));
  };
  // Wald: dichte Kerne, ausfransende Ränder
  const wood = (x: number, z: number) => {
    const wave = Math.sin(x * 0.013 + 1.3) * Math.sin(z * 0.017 + x * 0.004) + 0.6 * Math.sin(x * 0.031 + 4) * Math.sin(z * 0.037 + 2);
    const edge = Math.max(smooth(330, 460, Math.abs(x)), smooth(206, 262, z));
    return edge * 1.25 + wave * 0.55 - 0.62;
  };
  for (let i = 0; i < 4200; i++) {
    const [x, z] = [(rnd() - 0.5) * 1160, -90 + rnd() * 430];
    const w = wood(x, z);
    if (w < rnd() * 0.5) continue;
    const firs = Math.sin(x * 0.009) + Math.cos(z * 0.012 + 1) > 0.1;
    plant(firs ? (rnd() < 0.5 ? 2 : 3) : rnd() < 0.5 ? 0 : 1, x, z, 0.85 + rnd() * 0.75);
    if (rnd() < 0.3) plant(4, x + (rnd() - 0.5) * 14, z + (rnd() - 0.5) * 14, 0.8 + rnd() * 0.9);
  }
  // Baumreihen und kleine Gruppen in der Anlage
  const row = (x0: number, z0: number, x1: number, z1: number, n: number, kind: number) => {
    for (let i = 0; i < n; i++) plant(kind, mix(x0, x1, i / (n - 1)) + rnd(), mix(z0, z1, i / (n - 1)) + rnd(), 0.8 + rnd() * 0.3);
  };
  row(25, 48, 25, 150, 10, 0);
  row(30, 36, 112, 36, 8, 1);
  row(118, 84, 262, 84, 13, 0);
  row(-190, -12, -160, 44, 5, 1);
  row(-40, 60, 6, 60, 5, 0);
  for (let i = 0; i < 26; i++) {
    const [x, z] = [-330 + rnd() * 640, -20 + rnd() * 168];
    for (let n = 0; n < 3 + rnd() * 5; n++) plant(rnd() < 0.3 ? 4 : i % 3 ? i % 2 : 2, x + (rnd() - 0.5) * 24, z + (rnd() - 0.5) * 18, 0.6 + rnd() * 0.6);
  }
  for (let i = 0; i < 420; i++) plant(4, -430 + rnd() * 860, -50 + rnd() * 270, 0.45 + rnd() * 0.7);

  const group = new Group();
  group.name = 'forest';
  const tone = new Color();
  const meshes = kinds.map(({ shape, tint, list }) => {
    const mesh = new InstancedMesh(shape, material, list.length);
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      tone.setHex(tint[Math.floor(rnd() * tint.length)]!).multiplyScalar(0.8 + rnd() * 0.5);
      mesh.setColorAt(i, tone);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    }
  };
}
