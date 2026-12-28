/** Schaum- und Druckwellenringe, die auf den Wellen liegen. Ein Zeichenaufruf. */
import {
  AddEquation, BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, UniformsLib, UniformsUtils
} from 'three';
import { WAVES_GLSL } from '../core/waves.ts';
import type { FxTextures } from './fx-atlas.ts';
import type { Lighting } from './fx-particles.ts';

const CAPACITY = 28;
const SPOKES = 72;
const BANDS = 9;

const VERTEX = /* glsl */ `
attribute vec4 aRing;   // x, z, Radius, Zufall
attribute vec4 aState;  // Alter 0…1, Art (0 Ring, 1 Fleck), Deckung, –
uniform float uTime;
#ifdef USE_FOG
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear, fogFar;
  #endif
#endif
varying vec2 vDir;
varying vec2 vWorld;
varying vec4 vState;
varying float vFog;
varying float vSeed;
varying float vRadius;
${WAVES_GLSL}
void main() {
  vec2 q = aRing.xy + position.xy * aRing.z;
  vec3 wave = waveAt(q, uTime);
  vec3 world = vec3(q.x, wave.x + 0.06, q.y);
  vec4 view = viewMatrix * vec4(world, 1.0);
  float dist = length(view.xyz);
  gl_Position = projectionMatrix * view;
  // knapp vor die Wasserfläche ziehen, auch wenn deren Netz weiter weg gröber ist
  vec4 near = projectionMatrix * vec4(view.xyz * (1.0 - min(0.3, (0.25 + dist * 0.006) / max(dist, 1.0))), 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
  vDir = position.xy;
  vWorld = q;
  vState = aState;
  vSeed = aRing.w;
  vRadius = aRing.z;
  vFog = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      vFog = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
    #else
      vFog = smoothstep(fogNear, fogFar, dist);
    #endif
  #endif
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uSun, uSky;
#ifdef USE_FOG
  uniform vec3 fogColor;
#endif
varying vec2 vDir;
varying vec2 vWorld;
varying vec4 vState;
varying float vFog;
varying float vSeed;
varying float vRadius;
void main() {
  float r = length(vDir);
  float fine = clamp(2.0 / vRadius, 0.03, 0.5);
  vec4 n = texture2D(uNoise, vWorld * fine * 0.6 + vSeed);
  vec4 m = texture2D(uNoise, vWorld * fine * 0.17 - vSeed * 3.1);
  float cover;
  if (vState.y < 0.5) {
    // Ring: scharfe Aussenkante, nach innen auslaufend und fleckig
    float e = r + (m.r - 0.5) * 0.12;
    float band = smoothstep(0.96, 0.92, e) * smoothstep(mix(0.5, 0.83, sqrt(vState.x)), 0.95, e);
    cover = band * band * smoothstep(0.12 + vState.x * 0.6, 0.6 + vState.x * 0.4, n.b * 0.55 + n.a * 0.4 + band * 0.25);
  } else {
    // Fleck: dichter Schaum, der zu Adern zerfällt
    float e = r + (m.r - 0.5) * 0.65 + (n.r - 0.5) * 0.2;
    float body = smoothstep(0.95, 0.4, e);
    float hole = mix(0.1, 0.8, sqrt(vState.x));
    float web = texture2D(uNoise, vWorld.yx * fine * 1.7 + m.rg * 0.2).b;
    cover = body * smoothstep(hole, hole + 0.4, n.b * 0.4 + web * 0.3 + m.a * 0.3 + body * 0.22);
  }
  cover *= vState.z;
  if (cover < 0.003) discard;
  vec3 color = vec3(0.72, 0.77, 0.8) * (uSky * 0.85 + uSun * 0.1) * (0.75 + 0.4 * n.a);
  #ifdef USE_FOG
    color = mix(color, fogColor, vFog);
  #endif
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * cover, cover);
}`;

interface Ring { x: number; z: number; from: number; to: number; age: number; life: number; kind: number; alpha: number; seed: number }

export class Rings {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly rings: Ring[] = Array.from({ length: CAPACITY }, () => ({ x: 0, z: 0, from: 0, to: 0, age: 1, life: 0, kind: 0, alpha: 0, seed: 0 }));
  private readonly place = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
  private readonly state = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
  private readonly time = { value: 0 };

  constructor(textures: FxTextures, lighting: Lighting) {
    const points: number[] = [];
    const index: number[] = [];
    for (let b = 0; b <= BANDS; b++) {
      // aussen feiner, dort sitzt der Ring
      const r = Math.pow(b / BANDS, 0.7);
      for (let s = 0; s <= SPOKES; s++) {
        const a = (s / SPOKES) * Math.PI * 2;
        points.push(Math.cos(a) * r, Math.sin(a) * r, 0);
        if (b < BANDS && s < SPOKES) {
          const i = b * (SPOKES + 1) + s;
          const j = i + SPOKES + 1;
          index.push(i, i + 1, j, j, i + 1, j + 1);
        }
      }
    }
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    geometry.setIndex(index);
    geometry.setAttribute('aRing', this.place.setUsage(DynamicDrawUsage));
    geometry.setAttribute('aState', this.state.setUsage(DynamicDrawUsage));
    geometry.instanceCount = 0;
    const uniforms = UniformsUtils.clone(UniformsLib.fog) as ShaderMaterial['uniforms'];
    Object.assign(uniforms, { uNoise: { value: textures.noise }, uTime: this.time, uSun: { value: lighting.sun }, uSky: { value: lighting.sky } });
    const material = new ShaderMaterial({
      name: 'FxRings', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, fog: true, transparent: true, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'fx-rings';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 10;
  }

  add(x: number, z: number, from: number, to: number, life: number, kind: 0 | 1, alpha: number, seed: number): void {
    let slot = this.rings[0]!;
    for (const r of this.rings) {
      if (r.age >= r.life) { slot = r; break; }
      if (r.age / r.life > slot.age / slot.life) slot = r;
    }
    slot.x = x; slot.z = z; slot.from = from; slot.to = to; slot.age = 0; slot.life = life;
    slot.kind = kind; slot.alpha = alpha; slot.seed = seed;
  }

  clear(): void {
    for (const r of this.rings) r.age = r.life;
    this.mesh.geometry.instanceCount = 0;
  }

  update(time: number, dt: number): void {
    this.time.value = time;
    const p = this.place.array;
    const s = this.state.array;
    let n = 0;
    for (const r of this.rings) {
      if (r.age >= r.life) continue;
      r.age += dt;
      const part = r.age / r.life;
      if (part >= 1) continue;
      const o = n++ * 4;
      p[o] = r.x; p[o + 1] = r.z;
      p[o + 2] = r.from + (r.to - r.from) * (1 - Math.exp(-3.2 * part)) / (1 - Math.exp(-3.2));
      p[o + 3] = r.seed;
      s[o] = part; s[o + 1] = r.kind;
      s[o + 2] = r.alpha * (r.kind === 0 ? (1 - part) * (1 - part) : Math.min(1, part * 12) * (1 - part * part));
    }
    this.mesh.geometry.instanceCount = n;
    if (n > 0) this.place.needsUpdate = this.state.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
