/**
 * Mondoberfläche für den Sturzflug: Kugel und Krater von 400 km bis zu einem Meter, alles gerechnet.
 * Jede Lage hat ihr eigenes Gitter. Wo die Kamera darin steht, rechnet JavaScript mit doppelter Genauigkeit aus, sonst zittert das Bild in Bodennähe.
 */
import { BufferGeometry, Float32BufferAttribute, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector4 } from 'three';
import { MOON } from '../core/moon.ts';

const LAYERS = 13;
/** grösste Krater in km und das Verhältnis von Lage zu Lage */
const TOP = 520;
const STEP = 0.56;
/** halber Bildwinkel */
export const LENS = Math.tan((36 / 2) * (Math.PI / 180));

const FRAGMENT = /* glsl */ `
#define R ${MOON.toFixed(1)}
uniform float uH;
uniform vec2 uLens;
uniform vec2 uAt;                    // Einschlagpunkt neben dem Ziel
uniform vec4 uCell[${LAYERS}];       // Gitterzelle und Lage darin
uniform vec4 uLayer[${LAYERS}];      // Zellgrösse, Drehung als cos und sin, Gewicht
uniform float uFoot;                 // Bildpunkt in rad
varying vec2 vPos;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 hash3(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloudy(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.28 + noise(p * 4.3 + 3.1) * 0.17; }
/** Krater einer Zelle: Hang (xy), Helligkeit (z) */
vec3 crater(vec2 f, vec2 id, float crowd, float seed, float size) {
  vec3 a = hash3(id + seed);
  vec3 c = hash3(id + seed + 17.7);
  if (a.x > crowd) return vec3(0.0);
  float r = mix(0.09, 0.34, a.y * a.y * a.y);
  vec2 mid = 0.5 + (c.xy - 0.5) * (1.0 - 2.9 * r);
  vec2 q = f - mid;
  float len = length(q);
  // nicht ganz rund
  float way = atan(q.y, q.x);
  float d = len / (r * (1.0 + 0.035 * sin(way * 2.0 + a.z * 6.0) + 0.025 * sin(way * 3.0 + c.z * 6.0) + 0.012 * sin(way * 5.0 + c.x * 6.0)));
  float edge = 0.5 / r;
  if (d > min(edge, 4.0)) return vec3(0.0);
  vec2 dir = q / max(len, 1e-5);
  float fresh = mix(0.16, 1.0, c.z * c.z);
  float slope = d < 1.0 ? 0.92 * smoothstep(0.12, 0.92, d) * d : -0.42 * max(0.0, 1.45 - d) / 0.45;
  // grosse Krater haben einen flachen Boden, Stufen am Hang und einen Berg in der Mitte
  float big = smoothstep(18.0, 60.0, size * r) * fresh;
  if (d < 1.0) slope += big * (0.22 * sin(d * 34.0) * smoothstep(0.55, 0.7, d) - 1.3 * smoothstep(0.16, 0.08, d) * smoothstep(0.0, 0.05, d));
  // weicher Kamm
  slope *= 1.0 - 0.75 * smoothstep(0.1, 0.0, abs(d - 1.0));
  float young = smoothstep(0.9, 1.0, c.z) * step(r, 0.24);
  float rays = young * smoothstep(min(edge, 3.8), 0.9, d) * (0.45 + 0.55 * smoothstep(0.35, 0.8, noise(vec2(way * 4.0 + 20.0, a.z * 9.0))));
  return vec3(dir * slope * fresh, rays * 0.5 + (d < 1.0 ? 0.05 * fresh : 0.0));
}
void main() {
  vec3 d = normalize(vec3(vPos * uLens, -1.0));
  float b = (R + uH) * -d.z;
  float c = uH * (2.0 * R + uH);
  float disc = b * b - c;
  if (disc < 0.0) { gl_FragColor = vec4(vec3(0.004), 1.0); return; }
  float t = c / (b + sqrt(disc));
  vec2 q = t * d.xy;
  float s = length(q) / R;
  // Bogen über Grund statt Sehne, damit Krater am Rand schmal werden
  vec2 go = q * (s > 1e-3 ? asin(min(1.0, s)) / s : 1.0);
  vec3 up = vec3(q / R, sqrt(max(0.0, 1.0 - s * s)));
  vec2 pos = uAt + go;
  float foot = t * uFoot / max(0.08, dot(up, -d));
  // dunkle Meere, helles Hochland; das Ziel liegt in einem Meer
  float sea = smoothstep(0.47, 0.57, cloudy(pos / 620.0 + 3.7) + 0.32 * exp(-dot(pos, pos) / 90000.0));
  vec2 grad = vec2(0.0);
  float bright = 0.0;
  for (int i = 0; i < ${LAYERS}; i++) {
    vec4 l = uLayer[i];
    float show = l.w * smoothstep(1.4, 5.0, l.x / foot);
    if (show <= 0.0) continue;
    mat2 turn = mat2(l.y, l.z, -l.z, l.y);
    vec2 p = uCell[i].zw + (turn * go) / l.x;
    vec2 cell = floor(p);
    float crowd = l.x > 14.0 ? mix(0.95, 0.3, sea) : 0.82;
    vec3 k = crater(p - cell, mod(uCell[i].xy + cell, 1024.0), crowd, 1.0, l.x);
    grad += (k.xy * turn) * show;
    bright += k.z * show * (l.x > 3.0 ? 1.0 : 0.35);
  }
  // sanfte Hügel und feiner Staub
  vec2 dust = pos * 0.02;
  float e = 0.15;
  float hill = cloudy(dust);
  grad += vec2(cloudy(dust + vec2(e, 0.0)) - hill, cloudy(dust + vec2(0.0, e)) - hill) * (0.35 + 0.35 * (1.0 - sea));
  vec2 fold = pos * 0.011 + 5.0;
  float r0 = abs(noise(fold) - 0.5);
  vec2 rise = vec2(abs(noise(fold + vec2(0.05, 0.0)) - 0.5) - r0, abs(noise(fold + vec2(0.0, 0.05)) - 0.5) - r0);
  grad -= rise * 9.0 * smoothstep(0.075, 0.0, r0) * sea * smoothstep(0.2, 2.0, 30.0 / max(foot, 0.05) * 0.02);
  vec3 n = normalize(up - vec3(grad, 0.0));
  const vec3 sun = vec3(-0.900, 0.262, 0.349);
  float lit = max(0.0, dot(n, sun));
  float ground = max(0.0, dot(up, sun) + 0.03);
  lit *= smoothstep(0.0, 0.06, ground);
  float see = max(0.06, dot(n, -d));
  float glow = 1.75 * lit / (lit + see);
  float shade = mix(0.62, 0.3, sea) * (0.9 + 0.2 * cloudy(pos / 90.0)) + bright * 0.34;
  // Runzelrücken im Meer: lange, flache Wellen im Streiflicht
  float col = shade * glow;
  col = mix(col, col * col * 1.9, 0.45);
  gl_FragColor = vec4(vec3(col * 0.95 + 0.004), 1.0);
}
`;

export interface Lunar {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Höhe und Einschlagpunkt in km neben dem Ziel */
  look(h: number, x: number, y: number): void;
  resize(width: number, height: number): void;
}

export function createLunar(): Lunar {
  const cells = Array.from({ length: LAYERS }, () => new Vector4());
  const layers = Array.from({ length: LAYERS }, () => new Vector4());
  const uniforms = { uH: { value: 1 }, uLens: { value: new Vector2(1, 1) }, uAt: { value: new Vector2() }, uCell: { value: cells }, uLayer: { value: layers }, uFoot: { value: 0.001 } };
  const material = new ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vPos; void main() { vPos = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAGMENT
  });
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new PerspectiveCamera(36, 1, 0.1, 10);
  return {
    scene, camera,
    look(h, x, y) {
      uniforms.uH.value = Math.max(0.004, h);
      uniforms.uAt.value.set(x, y);
      // grösste Lage, die noch ins Bild passt; vier grössere bleiben als Hänge stehen
      const wide = Math.max(0.01, h) * LENS * 2 * camera.aspect;
      const first = Math.max(0, Math.log(wide / TOP) / Math.log(STEP) - 3.5);
      const from = Math.floor(first);
      for (let i = 0; i < LAYERS; i++) {
        const n = from + i;
        const size = TOP * STEP ** n;
        const turn = n * 1.9 + 0.4;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const u = (x * c - y * s) / size + 311.3 + n * 7.7;
        const v = (x * s + y * c) / size + 207.9 + n * 3.1;
        cells[i]!.set(((Math.floor(u) % 1024) + 1024) % 1024, ((Math.floor(v) % 1024) + 1024) % 1024, u - Math.floor(u), v - Math.floor(v));
        // die oberste Lage blendet aus, bevor sie wegfällt
        layers[i]!.set(size, c, s, n === 0 ? 1 : Math.min(1, Math.max(0, n - first)));
      }
    },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      uniforms.uLens.value.set(LENS * camera.aspect, LENS);
      uniforms.uFoot.value = (2 * LENS) / Math.max(1, height);
    }
  };
}
