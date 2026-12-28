/**
 * Alles, was am Flugzeug leuchtet, in einem Zeichenaufruf: Triebwerksglut, Nachbrenner mit
 * Stosswellen und die Positionslichter. Jeder Lichtkörper ist ein weicher Fleck, der sich zur Kamera dreht.
 */
import {
  AddEquation, BufferAttribute, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor,
  ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4, ZeroFactor, type Texture
} from 'three';
import type { V } from './jet-kit.ts';

export interface FlameSpec {
  x: number; y: number; s: number;
  /** Länge und Radius des Strahls */
  length: number; radius: number;
  diamonds: number;
  outer: V; inner: V; core: V;
}

export class Glow {
  private place: number[] = [];
  private shape: number[] = [];
  private tint: number[] = [];
  private gate: number[] = [];
  private origin: number;
  private count = 0;

  constructor(origin: number) { this.origin = origin; }

  /** along = Abstand hinter der Düse, sr/sz = Radius quer/längs, gate = Schub von/bis, ab dem es leuchtet */
  add(x: number, y: number, s: number, along: number, sr: number, sz: number, c: V, power: number, gate: readonly [number, number], kind = 0): void {
    this.place.push(x, y, s - this.origin, along);
    this.shape.push(sr, sz, (this.count * 7.31) % 61, kind);
    this.tint.push(c[0] * power, c[1] * power, c[2] * power);
    this.gate.push(gate[0], gate[1]);
    this.count++;
  }
  /** Kleines Licht; bleibt auch von weitem ein klarer Punkt */
  lamp(x: number, y: number, s: number, c: V, size = 0.5, power = 1): void {
    this.add(x, y, s, 0, size, size, c, power, [-2, -1], 1);
  }
  /** Warmer Schein in der Düse, ohne Rauch */
  ember(x: number, y: number, s: number, r: number, power = 1): void {
    this.add(x, y, s - r * 0.9, 0, r * 0.62, r * 0.9, [1, 0.24, 0.05], 0.085 * power, [0, 1.3]);
    this.add(x, y, s + r * 0.35, 0, r * 0.62, r * 1.7, [1, 0.42, 0.16], 0.03 * power, [0.2, 1.3]);
  }
  /** Nachbrenner */
  flame(f: FlameSpec): void {
    const on = [1.02, 1.55] as const;
    const { x, y, s, length: L, radius: r } = f;
    this.add(x, y, s, 0, r * 2.6, r * 2.6, f.outer, 0.03, on);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const wide = 0.74 + 0.3 * Math.sin(Math.min(1, t * 2) * Math.PI * 0.5) - 0.42 * t * t;
      this.add(x, y, s, t * L * 0.9, r * wide * 0.62, L * 0.085, f.outer, 0.17 * (1 - t * 0.93) ** 1.2, on);
    }
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      this.add(x, y, s, t * L * 0.66, r * (0.46 - 0.2 * t), L * 0.075, f.inner, 0.19 * (1 - t * 0.9), on);
    }
    for (let i = 0; i < 3; i++) this.add(x, y, s, i * L * 0.045 - r * 0.6, r * (0.44 - i * 0.06), L * 0.045, f.core, 0.24 - i * 0.05, on);
    for (let i = 0; i < f.diamonds; i++) {
      const fade = 1 - i / (f.diamonds + 0.5);
      this.add(x, y, s, r * (1.15 + 1.75 * i), r * 0.2 * (0.75 + fade * 0.4), r * 0.34, f.core, 0.42 * fade ** 1.3, on);
    }
  }
  build(material: ShaderMaterial, flow: Vector4): Mesh<InstancedBufferGeometry, ShaderMaterial> {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const put = (name: string, a: number[], n: number) => g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(a), n));
    put('place', this.place, 4);
    put('shape', this.shape, 4);
    put('tint', this.tint, 3);
    put('gate', this.gate, 2);
    g.instanceCount = this.count;
    g.boundingSphere = new Sphere(new Vector3(), 18);
    const mesh = new Mesh(g, material);
    mesh.name = 'glow';
    mesh.renderOrder = 6;
    // Schub und Zeit gehören zum Flugzeug, das Material teilen sich alle
    mesh.onBeforeRender = (renderer) => {
      (material.uniforms.uFlow!.value as Vector4).copy(flow);
      material.uniforms.uView!.value = renderer.getDrawingBufferSize(size).y;
      material.uniformsNeedUpdate = true;
    };
    return mesh;
  }
}
const size = new Vector2();

/** Ein Material für alle Flugzeuge, bleibt bestehen, damit nichts neu übersetzt wird */
let shared: ShaderMaterial | null = null;
export function glowMaterial(noise: Texture): ShaderMaterial {
  shared ??= new ShaderMaterial({
    name: 'jet-glow', transparent: true, depthWrite: false, fog: true, side: DoubleSide,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    uniforms: UniformsUtils.merge([UniformsLib.fog, { uFlow: { value: new Vector4() }, uView: { value: 800 }, uNoise: { value: null } }]),
    vertexShader: /* glsl */ `
attribute vec4 place;
attribute vec4 shape;
attribute vec3 tint;
attribute vec2 gate;
uniform vec4 uFlow; // x Schub 0…2, y Zeit
uniform float uView;
varying vec2 vQ;
varying vec4 vFlow;
varying vec3 vTint;
#include <common>
#include <fog_pars_vertex>
void main() {
  float t = uFlow.y;
  float seed = shape.z;
  float amount = smoothstep(gate.x, gate.y, uFlow.x);
  vec4 mvPosition;
  if (shape.w > 0.5) {
    mvPosition = modelViewMatrix * vec4(place.xyz, 1.0);
    // etwas zur Kamera, damit das Licht nicht im Blech steckt; mindestens ein paar Bildpunkte gross
    mvPosition.xyz *= 1.0 - 0.06 / max(0.5, length(mvPosition.xyz));
    float px = shape.x * projectionMatrix[1][1] * uView * 0.5 / max(0.1, -mvPosition.z);
    float grow = max(1.0, 6.0 / px);
    vQ = position.xy;
    mvPosition.xy += position.xy * shape.x * grow;
    vFlow = vec4(0.0, 0.0, 0.0, 1.0);
    vTint = tint;
  } else {
    float flick = 1.0 + 0.1 * sin(t * 43.0 + seed * 5.1) + 0.07 * sin(t * 71.0 + seed * 2.3);
    float reach = mix(0.35, 1.0, amount) * (1.0 + 0.035 * sin(t * 27.0) + 0.03 * sin(t * 59.0 + 1.0));
    float sr = shape.x * mix(0.8, 1.0, amount);
    float sz = shape.y * reach;
    mvPosition = modelViewMatrix * vec4(place.xy, place.z + place.w * reach, 1.0);
    vec3 axis = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
    vec3 view = normalize(mvPosition.xyz);
    float along = dot(axis, view);
    vec3 side = axis - view * along;
    float sine = length(side);
    vec3 e1 = sine > 0.02 ? side / sine : normalize(cross(view, vec3(0.0, 1.0, 0.0)));
    vec3 e2 = cross(view, e1);
    float s1 = sqrt(sz * sz * sine * sine + sr * sr * along * along);
    // von hinten schaut man durch die ganze Länge: heller, aber gebremst
    float depth = pow(sz / s1, 0.35);
    vQ = position.xy;
    mvPosition.xyz += (e1 * position.x * s1 + e2 * position.y * sr) * 2.7;
    vFlow = vec4((position.x * s1 * 2.7 + place.w * reach * sine) * 0.3 - t * 3.7, position.y * sr * 2.7 + seed * 0.013, sine, 0.0);
    vTint = tint * flick * depth * amount;
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D uNoise;
varying vec2 vQ;
varying vec4 vFlow;
varying vec3 vTint;
#include <common>
#include <fog_pars_fragment>
void main() {
  float d = dot(vQ, vQ);
  if (d > 1.0) discard;
  float g;
  if (vFlow.w > 0.5) {
    float r = 1.0 - sqrt(d);
    g = r * r * r * 0.22 + smoothstep(0.76, 1.0, r) * 1.5;
  } else {
    g = exp(-3.6 * d) - 0.0273;
    float n = texture2D(uNoise, vFlow.xy).r;
    g *= mix(1.0, 0.55 + 0.9 * n, 0.25 + 0.6 * vFlow.z * smoothstep(0.0, 0.5, d));
  }
  gl_FragColor = vec4(vTint * g, 1.0);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  shared.uniforms.uNoise!.value = noise;
  return shared;
}
