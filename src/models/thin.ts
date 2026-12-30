/** Modelle aus grosser Entfernung: Ecken, die im Bild auf denselben Punkt fallen, werden eine. */
import { BufferAttribute, BufferGeometry, InstancedMesh, Mesh, type Object3D } from 'three';

/** cell = Weite in m, unter der man nichts mehr unterscheidet */
export function thin(from: BufferGeometry, cell: number): BufferGeometry {
  const pos = from.getAttribute('position');
  const nor = from.getAttribute('normal');
  const uv = from.getAttribute('uv');
  const surf = from.getAttribute('surf');
  const index = from.index;
  const first = new Map<string, number>();
  const same = new Uint32Array(pos.count);
  // der Ort einer Zelle ist für alle derselbe, sonst klaffen die Nähte; nur was in die Gegenrichtung schaut (Innenhaut, Unterseite), bleibt für sich
  const spots = new Map<string, number>();
  const spot = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    // dünne Flügel behalten beide Seiten, und an einer Naht der Bemalung bleibt jede Seite für sich
    // blankes Metall (Düsenblätter über der dunklen Hülle) liegt enger beisammen
    const w = surf && surf.getX(i) > 0.5 ? cell / 10 : cell;
    let place = `${w} ${Math.round(pos.getX(i) / w)} ${Math.round(pos.getY(i) / w)} ${Math.round(pos.getZ(i) / w)}`;
    const k = spots.get(place);
    if (k !== undefined && nor.getX(i) * nor.getX(k) + nor.getY(i) * nor.getY(k) + nor.getZ(i) * nor.getZ(k) < -0.3) place += ' back';
    if (!spots.has(place)) spots.set(place, i);
    spot[i] = spots.get(place)!;
    const key = `${place} ${Math.round(nor.getX(i))}${Math.round(nor.getY(i))}${Math.round(nor.getZ(i))} ${uv ? `${Math.round(uv.getX(i) * 6)} ${Math.round(uv.getY(i) * 6)}` : ''}`;
    const twin = first.get(key);
    if (twin === undefined) first.set(key, i);
    same[i] = twin ?? i;
  }
  const list: number[] = [];
  const n = index ? index.count : pos.count;
  const at = (i: number): number => same[index ? index.getX(i) : i]!;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (spot[a] !== spot[b] && spot[b] !== spot[c] && spot[c] !== spot[a]) list.push(a, b, c);
  }
  // nur die gebrauchten Ecken, in eigenem Speicher: So hängt nichts mehr am Vorbild
  const used = [...new Set(list)].sort((a, b) => a - b);
  const place = new Uint32Array(pos.count);
  used.forEach((i, k) => (place[i] = k));
  const g = new BufferGeometry();
  for (const [name, source] of Object.entries(from.attributes)) {
    const { array, itemSize, normalized } = source as BufferAttribute;
    const own = new (array.constructor as new (n: number) => typeof array)(used.length * itemSize);
    used.forEach((i, k) => { for (let c = 0; c < itemSize; c++) own[k * itemSize + c] = array[(source === pos ? spot[i]! : i) * itemSize + c]!; });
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
