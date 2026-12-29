/** Schalttafel: zwölf Sicherungen mit Lampen. Gefallene hängen herunter; bernstein = einlegen, rot = Kurzschluss, stehen lassen. */
import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { CIRCUITS, hasRadar, type Power } from '../core/power.ts';
import { LABEL } from './glass.ts';
import { Sheet } from './papers.ts';

export const POWER = { x: 2.36, y: 1.7, z: -1.86, w: 0.56, h: 0.4, turn: -0.56 } as const;
const [W, H] = [1120, 800];
const ROWS = 2;
const COLS = CIRCUITS.length / ROWS;
/** Mitte eines Schalters auf der Platte, in Bildpunkten */
const spot = (i: number): [number, number] => [110 + (i % COLS) * 180, i < COLS ? 324 : 628];

export class Breakers {
  readonly root = new Group();
  readonly sheet = new Sheet(W, H);
  private readonly plate: HTMLCanvasElement;
  private readonly levers: InstancedMesh;
  private readonly lean = CIRCUITS.map(() => 1);
  private state = '';

  constructor() {
    this.root.position.set(POWER.x, POWER.y, POWER.z);
    this.root.rotation.y = POWER.turn;
    const steel = new MeshStandardMaterial({ color: 0x4d5653, roughness: 0.5, metalness: 0.35 });
    const black = new MeshStandardMaterial({ color: 0x17191a, roughness: 0.42 });
    const add = (g: BoxGeometry | CylinderGeometry, m: MeshStandardMaterial, x: number, y: number, z: number) => {
      const mesh = new Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.root.add(mesh);
    };
    // Gehäuse, Rahmen, Ständer vom Boden zur Decke, Kabelrohre nach oben
    add(new BoxGeometry(POWER.w + 0.05, POWER.h + 0.05, 0.13), steel, 0, 0, -0.07);
    for (const [w, h, x, y] of [[POWER.w + 0.05, 0.022, 0, POWER.h / 2 + 0.014], [POWER.w + 0.05, 0.022, 0, -POWER.h / 2 - 0.014], [0.022, POWER.h + 0.05, POWER.w / 2 + 0.014, 0], [0.022, POWER.h + 0.05, -POWER.w / 2 - 0.014, 0]] as const) add(new BoxGeometry(w, h, 0.03), steel, x, y, 0.004);
    add(new CylinderGeometry(0.026, 0.026, 2.4, 14), steel, 0, 1.18 - POWER.y, -0.16);
    for (const x of [-0.18, -0.12, 0.15]) add(new CylinderGeometry(0.011, 0.011, 0.5, 10), black, x, POWER.h / 2 + 0.25, -0.07);

    const face = new Mesh(new PlaneGeometry(POWER.w, POWER.h), new MeshStandardMaterial({ map: this.sheet.texture, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveMap: this.sheet.texture, emissiveIntensity: 0.42 }));
    face.receiveShadow = true;
    this.root.add(face);
    const lever = new BoxGeometry(0.026, 0.05, 0.02);
    lever.translate(0, 0.024, 0.008);
    this.levers = new InstancedMesh(lever, black, CIRCUITS.length);
    this.levers.castShadow = true;
    this.root.add(this.levers);
    this.plate = this.paint();
    this.pose();
    this.draw(null, 0);
  }

  private paint(): HTMLCanvasElement {
    const s = new Sheet(W, H);
    const { c } = s;
    c.fillStyle = '#525c58';
    c.fillRect(0, 0, W, H);
    let seed = 11;
    for (let i = 0; i < 16000; i++) {
      seed = (seed * 16807) % 2147483647;
      c.fillStyle = seed % 2 ? 'rgb(255 255 255 / 0.028)' : 'rgb(0 0 0 / 0.05)';
      c.fillRect(seed % W, (seed >> 11) % H, 2, 2);
    }
    c.fillStyle = '#1b1f1f';
    c.fillRect(40, 34, W - 80, 96);
    c.fillStyle = 'rgb(226 232 224 / 0.94)';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `400 58px ${LABEL}`;
    c.fillText('CIC POWER PANEL  115 V', W / 2, 85);
    CIRCUITS.forEach((name, i) => {
      const [x, y] = spot(i);
      c.fillStyle = '#121414';
      c.fillRect(x - 50, y - 92, 100, 184);
      c.fillStyle = '#23282a';
      c.fillRect(x - 40, y - 82, 80, 164);
      c.fillStyle = 'rgb(226 232 224 / 0.75)';
      c.font = `400 22px ${LABEL}`;
      // wie am echten Schalter: lesbar ist, was gerade gilt, der Hebel deckt das andere zu
      c.fillText('OFF', x, y - 66);
      c.fillText('ON', x, y + 68);
      c.fillStyle = '#d8d4c2';
      c.fillRect(x - 74, y + 112, 148, 44);
      c.fillStyle = '#17191a';
      c.font = `400 34px ${LABEL}`;
      c.fillText(name, x, y + 136);
    });
    return s.canvas;
  }

  /** Lampen neu malen, wenn sich etwas ändert */
  draw(p: Power | null, time: number): void {
    const warming = !!p && !p.open[0] && !hasRadar(p, time);
    const state = p ? `${p.open.map(Number).join('')}${p.short}${warming && Math.floor(time * 3) % 2}` : '';
    if (state === this.state && this.state) return;
    this.state = state || '-';
    const { c } = this.sheet;
    c.drawImage(this.plate, 0, 0);
    CIRCUITS.forEach((_, i) => {
      const [x, y] = spot(i);
      const open = !!p?.open[i];
      const tone = open ? (i === p!.short ? ['#ffd9cc', '#e2452a', '#4a120a'] : ['#fff3cf', '#e4a83f', '#6f4c14']) : i === 0 && warming ? ['#fff3cf', Math.floor(time * 3) % 2 ? '#e4a83f' : '#54411c', '#2a2010'] : ['#cfe3d2', '#4f7a5c', '#1d2a22'];
      c.fillStyle = '#121414';
      c.beginPath();
      c.arc(x, y - 124, 25, 0, 7);
      c.fill();
      const g = c.createRadialGradient(x, y - 129, 2, x, y - 124, 20);
      tone.forEach((t, k) => g.addColorStop(k / 2, t));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y - 124, 19, 0, 7);
      c.fill();
      if (!open) return;
      c.globalAlpha = 0.28;
      const halo = c.createRadialGradient(x, y - 124, 8, x, y - 124, 58);
      halo.addColorStop(0, tone[1]!);
      halo.addColorStop(1, 'rgb(0 0 0 / 0)');
      c.fillStyle = halo;
      c.fillRect(x - 60, y - 184, 120, 120);
      c.globalAlpha = 1;
    });
    this.sheet.done();
  }
  private pose(): void {
    const [m, q, p, one, axis] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(1, 1, 1), new Vector3(1, 0, 0)];
    this.lean.forEach((up, i) => {
      const [x, y] = spot(i);
      // oben liegt der Hebel hoch, unten hängt er herunter
      q.setFromAxisAngle(axis, 0.42 + (1 - up) * 2.2);
      p.set((x / W - 0.5) * POWER.w, (0.5 - y / H) * POWER.h, 0.004);
      this.levers.setMatrixAt(i, m.compose(p, q, one));
    });
    this.levers.instanceMatrix.needsUpdate = true;
  }
  update(dt: number, p: Power | null, time: number): void {
    let moved = false;
    this.lean.forEach((up, i) => {
      const want = p?.open[i] ? 0 : 1;
      if (Math.abs(want - up) < 1e-3) return;
      this.lean[i] = up + Math.max(-dt * 9, Math.min(dt * 9, want - up));
      moved = true;
    });
    if (moved) this.pose();
    this.draw(p, time);
  }
  /** Sicherung an dieser Stelle der Platte */
  pick(u: number, v: number): number | null {
    const [x, y] = [u * W, v * H];
    const i = CIRCUITS.findIndex((_, k) => Math.abs(spot(k)[0] - x) < 84 && Math.abs(spot(k)[1] - y) < 156);
    return i < 0 ? null : i;
  }
  at(i: number): { u: number; v: number } {
    const [x, y] = spot(i);
    return { u: x / W, v: y / H };
  }
}
