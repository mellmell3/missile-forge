/**
 * Trägerflugzeuge, von denen die Rakete fällt. Sechs Muster nach echten Vorbildern in echter Grösse, alles im Code erzeugt.
 * Je Flugzeug drei Zeichenaufrufe: Haut (bewegliche Teile an starren Knochen), Scheiben, Lichter und Flammen.
 */
import { Bone, Group, Matrix4, Mesh, Skeleton, SkinnedMesh, Sphere, Vector3, Vector4, type BufferGeometry, type CanvasTexture } from 'three';
import type { CreateJet, Jet } from '../contracts.ts';
import type { JetLook } from '../core/livery.ts';
import type { JetTier } from '../core/jets.ts';
import { avenger } from './jet-0.ts';
import { panther } from './jet-1.ts';
import { skyhawk } from './jet-2.ts';
import { phantom } from './jet-3.ts';
import { hornet } from './jet-4.ts';
import { lightning } from './jet-5.ts';
import { flanker } from './jet-flanker.ts';
import { hauler } from './jet-hauler.ts';
import { Glow, glowMaterial } from './jet-glow.ts';
import { Mesher } from './jet-kit.ts';
import { COATS, Stencil } from './jet-look.ts';
import { giveMaterials, setPaint, SHEET, Sheet, takeMaterials } from './jet-material.ts';
import type { Build, JetDesign, Joint } from './jet-plan.ts';
import { acquireSkin } from './missiles.ts';

type Airframe = JetTier | 'hauler' | 'flanker';
const DESIGNS: Record<Airframe, JetDesign> = { 0: avenger, 1: panther, 2: skyhawk, 3: phantom, 4: hornet, 5: lightning, hauler, flanker };

/** Rechenergebnis eines Flugzeugs; das zuletzt gebaute bleibt im Arbeitsspeicher, die Grafikkarte wird frei */
interface Built {
  tier: Airframe;
  design: JetDesign;
  skin: BufferGeometry;
  glass: BufferGeometry;
  glow: Glow;
  sheet: CanvasTexture;
  joints: readonly Joint[];
  users: number;
}
const built = new Map<Airframe, Built>();

function take(tier: Airframe): Built {
  let it = built.get(tier);
  if (!it) {
    for (const [key, old] of built) if (old.users === 0) built.delete(key);
    const design = DESIGNS[tier] ?? panther;
    // freie Stelle unten rechts im Bogen für Teile ohne Zeichnung
    const plain = [(SHEET - 8) / SHEET, (SHEET - 8) / SHEET] as const;
    const b: Build = {
      skin: new Mesher(design.origin, plain), glass: new Mesher(design.origin, plain),
      glow: new Glow(design.origin), sheet: new Sheet(design.seed), joints: []
    };
    design.build(b);
    it = { tier, design, skin: b.skin.build(), glass: b.glass.build(), glow: b.glow, sheet: b.sheet.texture(), joints: b.joints, users: 0 };
    built.set(tier, it);
  }
  it.users++;
  return it;
}
function drop(it: Built): void {
  if (--it.users > 0) return;
  it.skin.dispose();
  it.glass.dispose();
  it.sheet.dispose();
}

export const jetPaint = (tier: JetTier): JetDesign['paint'] => DESIGNS[tier].paint;

const assemble = (tier: Airframe, look?: JetLook): Jet => {
  const it = take(tier);
  const { design, joints } = it;
  const missile = acquireSkin();
  const mats = takeMaterials(it.sheet, missile.grunge, design.paint);
  const group = new Group();
  group.name = `jet-${tier}`;

  const bones = [new Bone(), ...joints.map((j) => {
    const bone = new Bone();
    bone.position.set(j.at[0], j.at[1], j.at[2] - design.origin);
    return bone;
  })];
  const skeleton = new Skeleton(bones, bones.map((b) => new Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z)));
  const skin = new SkinnedMesh(it.skin, mats.skin);
  skin.name = 'skin';
  skin.castShadow = skin.receiveShadow = true;
  const sphere = it.skin.boundingSphere!;
  skin.boundingSphere = new Sphere(sphere.center.clone(), sphere.radius + 1);
  skin.add(...bones);
  skin.bind(skeleton, new Matrix4());

  const glass = new Mesh(it.glass, mats.glass);
  glass.name = 'glass';
  glass.renderOrder = 4;
  const flow = new Vector4();
  const glow = it.glow.build(glowMaterial(missile.grunge), flow);
  group.add(skin, glass, glow);

  const axes = joints.map((j) => new Vector3(...j.axis));
  const turn = (joint: number, angle: number) => bones[joint]!.quaternion.setFromAxisAngle(axes[joint - 1]!, angle);
  const lift = (joint: number, y: number) => { bones[joint]!.position.y = joints[joint - 1]!.at[1] + y; };
  const now = { roll: 0, pitch: 0, bay: 0 };
  const pose = () => design.pose(now.roll, now.pitch, now.bay, turn, lift);
  const unit = (v: number, lo: number) => Math.max(lo, Math.min(1, v));

  let alive = true;
  let stencil: Stencil | null = null;
  const jet: Jet = {
    group,
    length: design.length,
    span: design.span,
    hardpoint: new Vector3(design.hardpoint[0], design.hardpoint[1], design.hardpoint[2] - design.origin),
    setThrottle(amount, time) {
      const a = Math.max(0, Math.min(2, amount));
      // Zeit klein halten, sonst ruckelt das Flackern bei wenig Genauigkeit
      const t = time % 1000;
      flow.set(a, t, 0, 0);
      if (design.spin) for (const joint of [design.spin.joint, design.spin.also]) if (joint) turn(joint, t * design.spin.rate);
      mats.uniforms.uHeat.value.set(a, 1 + 0.05 * Math.sin(t * 37) + 0.04 * Math.sin(t * 61), 0, 0);
    },
    steer(roll, pitch) {
      now.roll = unit(roll, -1);
      now.pitch = unit(pitch, -1);
      pose();
    },
    setBay(open) {
      now.bay = unit(open, 0);
      pose();
    },
    dress(next) {
      const coat = COATS[next.paint];
      const { number, tail, kills } = design.spots;
      const u = mats.uniforms;
      setPaint(u, { ...design.paint, ...coat });
      (stencil ??= new Stencil()).write(next);
      u.uStencil.value = stencil.texture;
      u.uInk.value.setHex(coat.ink ?? design.paint.mark);
      // die Felder im Bogen sind 2 : 1, das der Schiffe 4 : 1
      [number, tail, kills].forEach(([s, y, high], i) => u.uSpots.value[i]!.set(s - design.origin, y, high * (i === 2 ? 4 : 2), high));
    },
    dispose() {
      if (!alive) return;
      alive = false;
      stencil?.texture.dispose();
      group.removeFromParent();
      skeleton.dispose();
      glow.geometry.dispose();
      giveMaterials(mats);
      missile.release();
      drop(it);
    }
  };
  if (look) jet.dress(look);
  return jet;
};
export const createJet: CreateJet = (tier, look) => assemble(tier, look);
/** Transporter mit offenem Heck, nur für den Fang der Filmkapseln */
export const createHauler = (): Jet => assemble('hauler');
/** Suchoi Su-33 des gegnerischen Trägers */
export const createFlanker = (): Jet => assemble('flanker');
