/** Modelle aus grosser Entfernung: Ecken, die im Bild auf denselben Punkt fallen, werden eine. */
import { BufferAttribute, BufferGeometry, InstancedMesh, Mesh, type Object3D } from 'three';

/** cell = Weite in m, unter der man nichts mehr unterscheidet */
export function thin(from: BufferGeometry, cell: number): BufferGeometry {
  const pos = from.getAttribute('position');
  const nor = from.getAttribute('normal');
  const uv = from.getAttribute('uv');
  const index = from.index;
  const first = new Map<string, number>();
  const same = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    // dünne Flügel behalten beide Seiten, und an einer Naht der Bemalung bleibt jede Seite für sich
    const key = `${Math.round(pos.getX(i) / cell)} ${Math.round(pos.getY(i) / cell)} ${Math.round(pos.getZ(i) / cell)} ${Math.round(nor.getX(i))}${Math.round(nor.getY(i))}${Math.round(nor.getZ(i))} ${uv ? `${Math.round(uv.getX(i) * 6)} ${Math.round(uv.getY(i) * 6)}` : ''}`;
    const twin = first.get(key);
    if (twin === undefined) first.set(key, i);
    same[i] = twin ?? i;
  }
  const list: number[] = [];
  const n = index ? index.count : pos.count;
  const at = (i: number): number => same[index ? index.getX(i) : i]!;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (a !== b && b !== c && c !== a) list.push(a, b, c);
  }
  // nur die gebrauchten Ecken, in eigenem Speicher: So hängt nichts mehr am Vorbild
  const used = [...new Set(list)].sort((a, b) => a - b);
  const place = new Uint32Array(pos.count);
  used.forEach((i, k) => (place[i] = k));
  const g = new BufferGeometry();
  for (const [name, source] of Object.entries(from.attributes)) {
    const { array, itemSize, normalized } = source as BufferAttribute;
    const own = new (array.constructor as new (n: number) => typeof array)(used.length * itemSize);
    used.forEach((i, k) => { for (let c = 0; c < itemSize; c++) own[k * itemSize + c] = array[i * itemSize + c]!; });
    g.setAttribute(name, new BufferAttribute(own, itemSize, normalized));
  }
  g.setIndex(list.map((i) => place[i]!));
  g.boundingSphere = from.boundingSphere?.clone() ?? null;
  g.boundingBox = from.boundingBox?.clone() ?? null;
  return g;
}

/** alle grossen Netze eines Modells austauschen; dieselbe Vorlage nur einmal rechnen. Gibt zurück, was am Ende freizugeben ist */
export function thinOut(model: Object3D, cell: number, done = new Map<BufferGeometry, BufferGeometry>()): BufferGeometry[] {
  model.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh) return;
    const g = o.geometry as BufferGeometry;
    if ((g.index?.count ?? g.getAttribute('position').count) < 6000) return;
    if (!done.has(g)) done.set(g, thin(g, cell));
    o.geometry = done.get(g)!;
  });
  return [...done.values()];
}
