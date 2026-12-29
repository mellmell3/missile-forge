/** Kapsel auf dem Heimweg, was man an ihr sieht: Glut, Bremsraketen, Fluchtmotor, Schirm. Hängt im Massstab an der Rakete */
import { Group } from 'three';
import { RETRO_TIME, type Fall } from '../core/crew.ts';
import { layout, type Design } from '../core/design.ts';
import { CALIBER } from '../core/design.ts';
import { sectionOf, sectionPart } from '../core/parts.ts';
import { SCALE } from '../core/rocket.ts';
import { createCanopy } from '../models/chutes.ts';
import { createEntry } from '../world/entry.ts';
import { createPlume } from '../world/plume.ts';

export interface PodView {
  group: Group;
  /** Länge samt Schirm in m, für die Kamera */
  readonly reach: number;
  update(f: Fall, thin: number, time: number): void;
  dispose(): void;
}
/** cloth = cw · Fläche des Schirms */
export function createPodView(plan: Design, cloth: number): PodView {
  const { starts, length } = layout(plan);
  const cabin = plan.findIndex((s) => sectionPart(s.id).crew);
  /** Vorderkante von Teil i in Metern um die Mitte */
  const at = (i: number) => ((starts[i] ?? length) - length / 2) * SCALE;
  const what = (i: number) => (plan[i] ? sectionPart(plan[i]!.id).rescue : undefined);
  const neck = at(what(cabin - 1) === 'chute' ? cabin - 1 : cabin);
  let last = cabin;
  while (plan[last + 1] && what(last + 1) !== 'retro') last++;
  const face = at(last + 1);
  const rear = at(plan.length);
  const tower = plan.findIndex((_, i) => what(i) === 'tower');

  const group = new Group();
  group.scale.setScalar(1 / SCALE);
  const entry = createEntry((CALIBER / 2) * SCALE);
  entry.mesh.position.z = face;
  const retro = createPlume();
  retro.mesh.scale.setScalar(0.34);
  retro.mesh.position.z = rear - 0.3;
  group.add(entry.mesh, retro.mesh);
  // drei Düsen, schräg nach aussen
  const kick = tower < 0 ? [] : [0, 1, 2].map((i) => {
    const p = createPlume();
    p.mesh.scale.setScalar(0.2);
    const arm = new Group();
    arm.rotation.z = (i / 3) * 2 * Math.PI;
    p.mesh.position.set(0, 0.6, at(tower) + sectionOf(plan[tower]!).length * SCALE * 0.55);
    p.mesh.rotation.x = -0.5;
    arm.add(p.mesh);
    group.add(arm);
    return p;
  });
  const canopy = cloth ? createCanopy(cloth) : null;
  if (canopy) {
    canopy.group.position.z = neck;
    // Schirm steht über der Spitze
    canopy.group.rotation.x = -Math.PI / 2;
    group.add(canopy.group);
  }
  return {
    group,
    get reach() { return canopy?.reach ?? 0; },
    update(f, thin, time) {
      entry.set(f.end ? 0 : f.heat, time);
      retro.set(f.firing ? 0.75 : 0, thin, false, time);
      for (const p of kick) p.set(f.pull > 0 ? 1 : 0, thin, false, time);
      canopy?.update(f.chute === 'torn' ? -1 : f.chute === 'open' ? f.bloom : 0, time);
    },
    dispose() {
      group.removeFromParent();
      entry.dispose();
      retro.dispose();
      kick.forEach((p) => p.dispose());
      canopy?.dispose();
    }
  };
}
export const retroLeft = (f: Fall): number => f.retro / RETRO_TIME;
