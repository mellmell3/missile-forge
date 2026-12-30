/** Abgasstrahl einer Trägerrakete: am Boden schmal und hell, im Vakuum weit und blass */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';

export interface Plume {
  mesh: Mesh;
  /** thin: 0 = Meereshöhe … 1 = Vakuum; cold = Wasserstoff, fast unsichtbar blau. Strahl geht nach +Z */
  set(power: number, thin: number, cold: boolean, time: number): void;
  dispose(): void;
}
export function createPlume(): Plume {
  const [n, m] = [40, 30];
  const at: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) at.push(i / n, (j / m) ** 1.6, 0);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i;
    index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  const uniforms = { uPower: { value: 0 }, uThin: { value: 0 }, uCold: { value: 0 }, uTime: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uPower, uThin, uTime;
      varying float vAlong, vTurn, vFace;
      void main() {
        float a = position.x * 6.28318;
        float t = position.y;
        vAlong = t;
        vTurn = position.x;
        float far = mix(3.4, 34.0, uThin * uThin);
        float bend = mix(0.75, 0.52, uThin);
        float r = mix(1.15, far, pow(t, bend));
        r *= 1.0 + 0.05 * sin(uTime * 43.0 + t * 22.0) * (1.0 - uThin);
        float slope = (far - 1.15) * bend * pow(max(t, 0.02), bend - 1.0);
        float len = mix(46.0, 105.0, uThin) * (0.5 + 0.5 * uPower);
        vec3 p = vec3(cos(a) * r, sin(a) * r, t * len);
        vec3 normal = normalize(vec3(cos(a) * len, sin(a) * len, -slope));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vFace = abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uPower, uThin, uCold, uTime;
      varying float vAlong, vTurn, vFace;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = p - i; f = f * f * (3.0 - 2.0 * f);
        float w = 24.0;
        return mix(mix(hash(vec2(mod(i.x, w), i.y)), hash(vec2(mod(i.x + 1.0, w), i.y)), f.x), mix(hash(vec2(mod(i.x, w), i.y + 1.0)), hash(vec2(mod(i.x + 1.0, w), i.y + 1.0)), f.x), f.y);
      }
      void main() {
        float run = vAlong * mix(9.0, 5.0, uThin) - uTime * 11.0;
        float streak = noise(vec2(vTurn * 24.0, run)) * 0.65 + noise(vec2(vTurn * 24.0 + 9.0, run * 2.3)) * 0.35;
        float soft = pow(clamp(vFace, 0.0, 1.0), mix(1.3, 2.4, uThin));
        float fade = pow(clamp(1.0 - vAlong, 0.0, 1.0), mix(1.6, 2.6, uThin)) * smoothstep(0.0, 0.015, vAlong);
        vec3 warm = mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.36, 0.09), smoothstep(0.0, 0.55, vAlong + (streak - 0.5) * 0.3));
        vec3 high = mix(vec3(0.95, 0.72, 0.55), vec3(0.42, 0.5, 0.78), smoothstep(0.0, 0.25, vAlong));
        vec3 color = mix(mix(warm, high, smoothstep(0.35, 0.9, uThin)), vec3(0.4, 0.55, 1.0) * 0.6, uCold);
        float a = soft * fade * (0.45 + 0.8 * streak) * mix(2.6, 0.32, smoothstep(0.0, 0.95, uThin)) * uPower;
        // im Vakuum bleibt gleich hinter der Düse ein heller Kern
        a += pow(clamp(vFace, 0.0, 1.0), 1.4) * exp(-vAlong * mix(13.0, 26.0, uThin * uThin)) * (0.6 + 0.6 * streak) * 1.25 * smoothstep(0.3, 0.8, uThin) * (1.0 - 0.6 * uCold) * uPower;
        gl_FragColor = vec4(color * a, 1.0);
      }`
  });
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return {
    mesh,
    set(power, thin, cold, time) {
      mesh.visible = power > 0.01;
      uniforms.uPower.value = power;
      uniforms.uThin.value = thin;
      uniforms.uCold.value = cold ? 1 : 0;
      uniforms.uTime.value = time % 600;
    },
    dispose() {
      g.dispose();
      material.dispose();
    }
  };
}
