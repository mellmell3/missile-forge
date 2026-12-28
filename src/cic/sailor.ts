/** Der Mann hinter dem Glas: schreibt in Spiegelschrift. Man ahnt ihn nur im Licht der Tafelkante. */
import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { Builder, type V3 } from '../models/ship-build.ts';
import { roomMaterial } from './material.ts';

const loft = (b: Builder, rows: readonly (readonly [y: number, rx: number, rz: number, z?: number])[], n = 22) =>
  b.surface(rows.map(([y, rx, rz, z = 0]) => Array.from({ length: n + 1 }, (_, i): V3 => {
    const a = -(i / n) * Math.PI * 2;
    return [Math.sin(a) * rx, y, Math.cos(a) * rz + z];
  })).reverse());

function body(seed: number): Mesh {
  const b = new Builder(seed);
  // Hemd und Hose in Arbeitsblau, kaum Farbe
  b.paint(0x3a4348, { rough: 0.95, wear: 0.3 });
  loft(b, [[0.98, 0.17, 0.115], [1.1, 0.165, 0.115], [1.28, 0.195, 0.125], [1.42, 0.21, 0.115], [1.47, 0.17, 0.09], [1.5, 0.07, 0.065]]);
  b.ball([-0.205, 1.41, 0], 0.07, 0.075, 0.075, 14, 10);
  b.ball([0.205, 1.41, 0], 0.07, 0.075, 0.075, 14, 10);
  b.paint(0x23292c, { rough: 0.95 });
  loft(b, [[0.86, 0.18, 0.125], [0.93, 0.18, 0.125], [1.0, 0.168, 0.118]]);
  for (const s of [-1, 1]) b.tube([[s * 0.09, 0.9, 0], [s * 0.1, 0.5, 0.015], [s * 0.1, 0.09, -0.01]], 0.08, 14, { radius: (t) => 1 - 0.32 * t });
  b.paint(0x121414, { rough: 0.5 });
  for (const s of [-1, 1]) b.soft(s * 0.1, 0, 0.05, 0.1, 0.09, 0.27, 0.035, 3);
  // Kopf mit Mütze und Kopfhörer
  b.paint(0x5e4a3e, { rough: 0.7, wear: 0 });
  b.cyl([0, 1.47, 0], [0, 1.58, 0.01], 0.055, 0.052, 14, 0);
  loft(b, [[1.545, 0.03, 0.035, 0.03], [1.57, 0.055, 0.07, 0.022], [1.62, 0.07, 0.092, 0.012], [1.68, 0.077, 0.1, 0.004], [1.74, 0.075, 0.098, 0], [1.78, 0.06, 0.08, -0.004]]);
  b.ball([0, 1.645, 0.112], 0.012, 0.022, 0.018, 8, 6);
  b.paint(0x2a201b, { rough: 0.9, wear: 0 });
  for (const s of [-1, 1]) b.ball([s * 0.03, 1.672, 0.099], 0.015, 0.0085, 0.006, 8, 6);
  b.box(0, 1.602, 0.103, 0.04, 0.005, 0.004);
  for (const s of [-1, 1]) b.box(s * 0.03, 1.686, 0.1, 0.03, 0.005, 0.006);
  b.paint(0x1c1a18, { rough: 0.9 });
  loft(b, [[1.66, 0.079, 0.06, -0.045], [1.74, 0.082, 0.095, -0.012], [1.79, 0.072, 0.088, -0.006], [1.822, 0.035, 0.045, -0.004], [1.826, 0.001, 0.001, -0.004]]);
  b.paint(0x15181a, { rough: 0.45 });
  const band: V3[] = [];
  for (let i = 0; i <= 16; i++) band.push([Math.cos((i / 16) * Math.PI) * 0.094, 1.67 + Math.sin((i / 16) * Math.PI) * 0.166, 0]);
  b.tube(band, 0.008, 7);
  for (const s of [-1, 1]) b.cyl([s * 0.07, 1.665, 0.002], [s * 0.105, 1.665, 0.002], 0.04, 0.036, 18);
  // Brustmikrofon
  b.soft(0, 1.32, 0.13, 0.1, 0.07, 0.04, 0.012);
  b.cyl([0, 1.38, 0.15], [0, 1.47, 0.185], 0.02, 0.028, 14);
  return new Mesh(b.build(), roomMaterial());
}
const limb = (r0: number, r1: number, color: number, seed: number): Mesh => {
  const b = new Builder(seed);
  b.paint(color, { rough: 0.95, wear: 0.2 });
  // Einheitslänge entlang +z
  b.tube([[0, 0, 0], [0, 0, 0.5], [0, 0, 1]], r0, 12, { caps: true, radius: (t) => 1 + (r1 / r0 - 1) * t });
  const m = new Mesh(b.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  return m;
};

export class Sailor {
  readonly root = new Group();
  private readonly upper = limb(0.052, 0.042, 0x3a4348, 1);
  private readonly fore = limb(0.04, 0.03, 0x5e4a3e, 2);
  private readonly rest = [limb(0.052, 0.042, 0x3a4348, 3), limb(0.04, 0.03, 0x5e4a3e, 4)] as const;
  private readonly hand = new Vector3(0.2, 1.2, 0.28);
  private readonly want = new Vector3();
  private readonly elbow = new Vector3();
  private readonly aim = new Vector3();
  private breath = 0;
  /** home = Platz hinter der Tafel; er schaut zu uns (+z) */
  readonly home: { x: number; z: number };
  constructor(home: { x: number; z: number }, seed: number) {
    this.home = home;
    this.root.add(body(seed), this.upper, this.fore, ...this.rest);
    this.root.position.set(home.x, 0, home.z);
    this.limbTo(this.rest[0], new Vector3(-0.215, 1.4, 0), new Vector3(-0.27, 1.13, 0.03));
    this.limbTo(this.rest[1], new Vector3(-0.27, 1.13, 0.03), new Vector3(-0.12, 1.12, 0.21));
  }
  private limbTo(m: Mesh, a: Vector3, b: Vector3): void {
    m.position.copy(a);
    m.scale.set(1, 1, a.distanceTo(b));
    // lookAt rechnet in Weltkoordinaten, hier reicht die Drehung im eigenen Raum
    this.aim.subVectors(b, a).normalize();
    m.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), this.aim);
  }
  /** pen = Punkt auf der Scheibe im Raum, oder null */
  update(dt: number, pen: { x: number; y: number; z: number } | null): void {
    this.breath += dt;
    const side = pen ? pen.x - 0.24 : this.home.x + Math.sin(this.breath * 0.13) * 0.12;
    const k = 1 - Math.exp(-dt * 2.6);
    this.root.position.x += (side - this.root.position.x) * k;
    if (pen) this.want.set(pen.x - this.root.position.x, pen.y, pen.z - this.home.z - 0.02);
    else this.want.set(0.24, 1.08, 0.16 + Math.sin(this.breath * 0.9) * 0.01);
    this.hand.lerp(this.want, 1 - Math.exp(-dt * (pen ? 14 : 3)));
    // zwei Glieder zu je 0.3 m, Ellbogen nach aussen unten
    const shoulder = new Vector3(0.215, 1.4, 0);
    const reach = this.aim.subVectors(this.hand, shoulder);
    const d = Math.min(0.62, reach.length());
    reach.normalize();
    const end = shoulder.clone().addScaledVector(reach, d);
    const bend = Math.sqrt(Math.max(0, 0.315 ** 2 - (d / 2) ** 2));
    const down = new Vector3(0.5, -1, -0.15);
    down.addScaledVector(reach, -down.dot(reach)).normalize();
    this.elbow.copy(shoulder).addScaledVector(reach, d / 2).addScaledVector(down, bend);
    const elbow = this.elbow.clone();
    this.limbTo(this.upper, shoulder, elbow);
    this.limbTo(this.fore, elbow, end);
  }
}
