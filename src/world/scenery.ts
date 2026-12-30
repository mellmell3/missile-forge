/** Was am Horizont liegt: Festland, Inseln, ein Vulkan oder Eisberge. Die Form kommt aus core/regions.ts, damit Raketen dort auch wirklich einschlagen. */
import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, UniformsLib, UniformsUtils, Vector3
} from 'three';
import { rise, rockAt, ROCKS, type RegionId, type Rock } from '../core/regions.ts';
import { hills } from '../core/shore.ts';
import { waveHeight } from '../core/waves.ts';
import { blend, createSoil, palms } from '../models/shore.ts';
import { random, smooth, type V3 } from '../models/ship-build.ts';
import type { Weather } from './moods.ts';

export interface Scenery {
  group: Group;
  /** Licht dieses Einsatzes; ein Gebiet wird nur einmal gebaut und dann wiederverwendet */
  look(weather: Weather): void;
  /** um das Schiff herum neu auslegen: vor jedem Abwurf, dann fährt es nie in eine Insel; heading = sein Kurs */
  place(x: number, z: number, heading: number): void;
  /** Boden an diesem Ort, unter Wasser negativ */
  height(x: number, z: number): number;
  update(time: number): void;
}

const SAND: V3 = [0.36, 0.33, 0.25];
const BLACK: V3 = [0.045, 0.043, 0.042];
const BUSH: V3 = [0.075, 0.1, 0.05];
const HEATH: V3 = [0.115, 0.125, 0.075];
const ROCK: V3 = [0.15, 0.145, 0.135];
const CINDER: V3 = [0.1, 0.09, 0.082];
/** karges Grün auf Asche */
const SCRUB: V3 = [0.044, 0.046, 0.029];
const LAVA: V3 = [0.075, 0.066, 0.06];
const SNOW: V3 = [0.58, 0.62, 0.66];
const ICE: V3 = [0.23, 0.4, 0.5];

/** Netz um einen Felsen: Ringe, am Ufer feiner; das Festland ist ein Streifen */
function mesh(id: RegionId, k: Rock): BufferGeometry {
  const strip = k.kind === 'coast';
  const [ns, nr] = strip ? [220, 40] : k.kind === 'cone' ? [150, 60] : [84, 30];
  const pos = new Float32Array((ns + 1) * (nr + 1) * 3);
  const color = new Float32Array(pos.length);
  const ice = k.kind === 'berg' || k.kind === 'tafel';
  const n = (scale: number, x: number, z: number, shift = 0): number => hills(k.seed + 1, x / scale + 40 + shift, z / scale + 40 + shift);
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= ns; i++) {
    const t = j / nr;
    const [x, z] = strip
      ? [((i / ns) * 2 - 1) * 9000, 700 - t * 3000]
      : [Math.cos((i / ns) * 2 * Math.PI) * k.r * 1.32 * t ** 0.85, Math.sin((i / ns) * 2 * Math.PI) * k.r * 1.32 * t ** 0.85];
    const y = rockAt(k, k.x + x, k.z + z);
    const at = (j * (ns + 1) + i) * 3;
    pos.set([x, y, z], at);
    const e = Math.max(3, k.r * 0.02);
    const steep = Math.hypot(rockAt(k, k.x + x + e, k.z + z) - y, rockAt(k, k.x + x, k.z + z + e) - y) / e;
    let c: V3;
    if (ice) c = blend(SNOW, ICE, Math.max(smooth(0.5, 1.6, steep), smooth(7, 1, y)) * (0.55 + 0.6 * n(k.r * 0.2, x, z)));
    else if (id === 'ash') {
      c = blend(BLACK, LAVA, n(170, x, z));
      c = blend(c, CINDER, smooth(0.5, 0.75, n(60, x, z, 3)) * smooth(40, 200, y) * 0.55);
      c = blend(c, SCRUB, smooth(0.52, 0.7, n(230, x, z, 9)) * smooth(210, 60, y) * smooth(5, 16, y));
    } else {
      c = blend(id === 'reef' ? BUSH : HEATH, ROCK, Math.max(smooth(0.45, 0.8, steep), smooth(0.62, 0.8, n(110, x, z, 3)) * 0.5));
      c = blend(id === 'reef' ? SAND : ROCK, c, smooth(2, 5, y + (n(40, x, z, 5) - 0.5) * 2));
    }
    const tint = 0.8 + 0.4 * n(k.r * 0.06, x, z, 4);
    color.set([c[0] * tint, c[1] * tint, c[2] * tint], at);
  }
  const index: number[] = [];
  for (let j = 0; j < nr; j++) for (let i = 0; i < ns; i++) {
    const a = j * (ns + 1) + i;
    if (Math.max(pos[a * 3 + 1]!, pos[(a + 1) * 3 + 1]!, pos[(a + ns + 1) * 3 + 1]!, pos[(a + ns + 2) * 3 + 1]!) < -9) continue;
    if (strip) index.push(a, a + 1, a + ns + 1, a + 1, a + ns + 2, a + ns + 1);
    else index.push(a, a + 1, a + ns + 1, a + 1, a + ns + 2, a + ns + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Eisscholle: ausgefranster Umriss, verwehter Schnee, aufgeworfener Rand, blauer Fuss unter Wasser. Radius 1, Dicke 1 */
function floe(seed: number): BufferGeometry {
  const rnd = random(seed);
  const n = 26;
  const waves = Array.from({ length: 5 }, (_, i) => [i + 2, rnd() * 6.28, (0.16 * (0.5 + rnd())) / (i * 0.6 + 1)] as const);
  const edge = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return 0.86 + waves.reduce((s, [k, p, h]) => s + h * Math.sin(k * a + p), 0) + (rnd() - 0.5) * 0.07;
  });
  const rings: readonly (readonly [number, number, number])[] = [[0, 0.5, 1], [0.42, 0.52, 1], [0.76, 0.5, 0.96], [0.93, 0.78, 0.9], [1, 0.45, 0.62], [1.03, -0.1, 0.38], [1.2, -0.7, 0.2]];
  const pos: number[] = [];
  const color: number[] = [];
  rings.forEach(([r, y, white], j) => {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const e = edge[i % n]! * r;
      const drift = j < 4 ? (hills(seed, Math.cos(a) * e * 3 + 9, Math.sin(a) * e * 3 + 9) - 0.5) * (j === 3 ? 1.1 : 0.7) : 0;
      pos.push(Math.cos(a) * e, y + drift, Math.sin(a) * e);
      const c = blend(ICE, SNOW, Math.min(1, Math.max(0, white + drift * 0.8 - 0.1)));
      color.push(...c);
    }
  });
  const index: number[] = [];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i;
    index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Rauchfahne über dem Krater: eine Fläche, die immer von vorn gesehen wird */
function plume(): { mesh: Mesh<PlaneGeometry, ShaderMaterial>; look(w: Weather): void; time(t: number): void } {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: { value: 0 }, uDark: { value: new Color() }, uLit: { value: new Color() }, uGlow: { value: 1 } },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec2 vUv;
      void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; 
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime, uGlow; uniform vec3 uDark, uLit; varying vec2 vUv;
      float grid(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(grid(i), grid(i + vec2(1.0, 0.0)), f.x), mix(grid(i + vec2(0.0, 1.0)), grid(i + 1.0), f.x), f.y); }
      float fbm(vec2 p) { return soft(p) * 0.5 + soft(p * 2.1 + 3.0) * 0.27 + soft(p * 4.3 + 7.0) * 0.15 + soft(p * 8.9 + 1.0) * 0.08; }
      void main() {
        // steigt erst steil, dann nimmt der Wind sie mit
        float up = vUv.y;
        float lean = 0.16 + 0.62 * pow(up, 1.7);
        float width = 0.018 + 0.24 * pow(up, 0.8);
        vec2 q = vec2(vUv.x * 9.0 - uTime * 0.012, vUv.y * 5.0 - uTime * 0.05);
        float n = fbm(q);
        float n2 = fbm(q * 1.7 + 5.0);
        float side = (vUv.x - lean) / width + (n - 0.5) * 1.5;
        float body = (1.0 - smoothstep(0.35, 1.0, abs(side))) * smoothstep(0.0, 0.015, up) * (1.0 - smoothstep(0.62, 1.0, up + (n2 - 0.5) * 0.35));
        float cover = body * smoothstep(0.12, 0.5, n2 + 0.32 - up * 0.3) * 0.93;
        if (cover < 0.004) discard;
        float light = clamp(0.35 + 0.5 * (n - 0.42) * 2.2 - side * 0.28 + up * 0.25, 0.0, 1.0);
        vec3 col = mix(uDark, uLit, light);
        col += vec3(1.0, 0.2, 0.03) * uGlow * exp(-up * 26.0) * (0.6 + 0.6 * n);
        gl_FragColor = vec4(col, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const face = new Mesh(new PlaneGeometry(3400, 1500).translate(1150, 750, 0), material);
  face.renderOrder = -1;
  return {
    mesh: face,
    look(w) {
      material.uniforms.uDark!.value.setRGB(...w.shade).multiplyScalar(0.9);
      material.uniforms.uLit!.value.setRGB(...w.thin).multiplyScalar(0.78);
      material.uniforms.uGlow!.value = 0.75 / w.exposure;
    },
    time(t) { material.uniforms.uTime!.value = t; }
  };
}

export function createScenery(id: RegionId): Scenery | null {
  const rocks = ROCKS[id];
  if (!rocks.length) return null;
  const group = new Group();
  group.name = 'scenery';
  const { material: soil, uniforms } = createSoil();
  const ice = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, emissive: 0x16303c, emissiveIntensity: 0.1 });
  for (const k of rocks) {
    const m = new Mesh(mesh(id, k), k.kind === 'berg' || k.kind === 'tafel' ? ice : soil);
    m.position.set(k.x, 0, k.z);
    group.add(m);
  }
  const rnd = random(77);
  const [m4, at, turn, size, up] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(), new Vector3(0, 1, 0)];

  // Palmen und Büsche: aus dieser Entfernung zählt nur der Umriss
  if (id === 'reef' || id === 'home') {
    const palm = id === 'reef';
    const shape = palm ? palms() : new ConeGeometry(0.34, 1, 5, 1, true).translate(0, 0.5, 0);
    const leaf = new MeshStandardMaterial({ color: palm ? 0x3a4630 : 0x323c2a, roughness: 1, side: 2 });
    const trees = new InstancedMesh(shape, leaf, 900);
    let n = 0;
    for (let i = 0; i < 16000 && n < 900; i++) {
      const k = rocks[Math.floor(rnd() * rocks.length)]!;
      const [x, z] = palm ? [k.x + (rnd() * 2 - 1) * k.r, k.z + (rnd() * 2 - 1) * k.r] : [(rnd() * 2 - 1) * 4200, k.z - rnd() * 900];
      const y = rise(id, x, z);
      if (y < 3 || hills(9, x / 130 + 50, z / 130 + 50) < 0.42) continue;
      const s = palm ? 9 + rnd() * 9 : 12 + rnd() * 12;
      turn.setFromAxisAngle(up, rnd() * 6.28);
      trees.setMatrixAt(n++, m4.compose(at.set(x, y - 0.4, z), turn, size.set(s, s, s)));
    }
    trees.count = n;
    group.add(trees);
  }
  // Leuchtturm auf der Landspitze
  let lamp: MeshStandardMaterial | null = null;
  if (id === 'home') {
    const x = 620;
    let z = -4200;
    while (rise(id, x, z) < 4) z -= 10;
    const y = rise(id, x, z) - 1;
    const white = new MeshStandardMaterial({ color: 0xc9c6bc, roughness: 0.9 });
    const tower = new Mesh(new CylinderGeometry(3.4, 5.4, 46, 10).translate(0, 23, 0), white);
    lamp = new MeshStandardMaterial({ color: 0x20221f, emissive: 0xffe2a8, emissiveIntensity: 0 });
    const head = new Mesh(new CylinderGeometry(3, 3, 6, 10).translate(0, 49, 0), lamp);
    for (const m of [tower, head]) {
      m.position.set(x, y, z);
      group.add(m);
    }
  }
  // Treibeis um das Schiff herum
  const floes = id === 'ice' ? [31, 32, 33].map((seed) => new InstancedMesh(floe(seed), ice, 207)) : null;
  const spots: { x: number; z: number; s: number; w: number; a: number; hide: boolean }[] = [];
  if (floes) {
    for (let i = 0; i < 621; i++) {
      const x = (rnd() * 2 - 1) * 2600;
      const z = 1000 - rnd() * 3400;
      const s = (1.6 + 13 * rnd() ** 3) * (0.4 + 1.1 * hills(4, x / 260 + 50, z / 260 + 50));
      spots.push({ x, z, s, w: 0.65 + rnd() * 0.7, a: rnd() * 6.28, hide: false });
    }
    for (const m of floes) {
      m.frustumCulled = false;
      group.add(m);
    }
  }
  const fire = id === 'ash' ? plume() : null;
  if (fire) {
    const k = rocks[0]!;
    fire.mesh.position.set(k.x, k.h * 0.88, k.z);
    group.add(fire.mesh);
  }
  let glare = 1;
  return {
    group,
    look(weather) {
      ice.emissiveIntensity = 0.12 * weather.fill;
      glare = 1 / weather.exposure;
      fire?.look(weather);
    },
    place(x, z, heading) {
      group.position.set(x, 0, z);
      group.updateMatrixWorld(true);
      const [c, s] = [Math.cos(heading), Math.sin(heading)];
      for (const f of spots) f.hide = Math.abs(f.x * s + f.z * c) < 34 + f.s;
    },
    height: (x, z) => rise(id, x - group.position.x, z - group.position.z),
    update(time) {
      uniforms.uTime.value = time;
      fire?.time(time);
      if (lamp) lamp.emissiveIntensity = Math.max(0, Math.sin(time * 1.05)) ** 14 * 26 * glare;
      if (!floes) return;
      spots.forEach((f, i) => {
        turn.setFromAxisAngle(up, f.a);
        const y = waveHeight(f.x + group.position.x, f.z + group.position.z, time);
        floes[i % 3]!.setMatrixAt(Math.floor(i / 3), m4.compose(at.set(f.x, y, f.z), turn, f.hide ? size.set(0, 0, 0) : size.set(f.s, 0.5 + f.s * 0.08, f.s * f.w)));
      });
      for (const m of floes) m.instanceMatrix.needsUpdate = true;
    }
  };
}
