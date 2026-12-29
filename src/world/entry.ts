/** Glut beim Eintauchen: Stosswelle vor dem Schild, dahinter ein flackernder Schweif. Luft kommt von +Z, Schweif geht nach −Z, alles in Metern */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';

export interface Entry {
  mesh: Mesh;
  /** heat: 0 = kalt … 1 = gewöhnliche Rückkehr */
  set(heat: number, time: number): void;
  dispose(): void;
}
/** wide = Radius des Schilds */
export function createEntry(wide: number): Entry {
  const [n, m] = [56, 56];
  const at: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) at.push(i / n, j / m, 0);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i;
    index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  const uniforms = { uHeat: { value: 0 }, uTime: { value: 0 }, uWide: { value: wide } };
  const material = new ShaderMaterial({
    uniforms, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uHeat, uTime, uWide;
      varying float vAlong, vTurn, vFace;
      // vorn eine flache Kuppel, dann um die Schulter und nach hinten zusammen
      vec2 outline(float t) {
        float cap = 0.24;
        if (t < cap) {
          float q = t / cap * 1.5708;
          return vec2(uWide * 1.14 * sin(q), 0.55 + 0.34 * uWide * cos(q));
        }
        float s = (t - cap) / (1.0 - cap);
        float len = uWide * mix(4.0, 17.0, uHeat);
        float r = uWide * (1.14 + 0.62 * sin(min(1.0, s * 2.6) * 1.5708)) * pow(1.0 - s, 0.42);
        return vec2(r * (1.0 + 0.045 * sin(uTime * 31.0 + s * 26.0) * s), 0.55 - pow(s, 1.35) * len);
      }
      void main() {
        float a = position.x * 6.28318;
        vAlong = position.y;
        vTurn = position.x;
        vec2 o = outline(position.y);
        vec2 next = outline(min(1.0, position.y + 0.01)) - outline(max(0.0, position.y - 0.01));
        vec2 out2 = normalize(vec2(-next.y, next.x) + 1e-5);
        vec3 normal = normalize(vec3(cos(a) * out2.x, sin(a) * out2.x, out2.y));
        vec4 view = modelViewMatrix * vec4(cos(a) * o.x, sin(a) * o.x, o.y, 1.0);
        vFace = abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uHeat, uTime;
      varying float vAlong, vTurn, vFace;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = p - i; f = f * f * (3.0 - 2.0 * f);
        float w = 32.0;
        return mix(mix(hash(vec2(mod(i.x, w), i.y)), hash(vec2(mod(i.x + 1.0, w), i.y)), f.x), mix(hash(vec2(mod(i.x, w), i.y + 1.0)), hash(vec2(mod(i.x + 1.0, w), i.y + 1.0)), f.x), f.y);
      }
      void main() {
        float cap = smoothstep(0.3, 0.12, vAlong);
        float back = clamp((vAlong - 0.24) / 0.76, 0.0, 1.0);
        float run = back * 7.0 - uTime * 9.0;
        float streak = noise(vec2(vTurn * 32.0, run)) * 0.6 + noise(vec2(vTurn * 32.0 + 7.0, run * 2.1)) * 0.4;
        float soft = pow(clamp(vFace, 0.0, 1.0), 1.7);
        float edge = pow(1.0 - clamp(vFace, 0.0, 1.0), 2.0);
        // die Stosswelle leuchtet am Rand, der Schweif in der Mitte
        float a = cap * (0.2 + 1.2 * edge) + (1.0 - cap) * soft * pow(1.0 - back, 1.4) * smoothstep(-0.1, 0.42, back) * (0.16 + 1.5 * streak * streak);
        float hot = clamp(uHeat, 0.0, 1.4);
        vec3 deep = vec3(1.0, 0.2, 0.05);
        vec3 warm = vec3(1.0, 0.5, 0.18);
        vec3 pale = vec3(1.0, 0.74, 0.46);
        vec3 color = mix(deep, mix(warm, pale, smoothstep(0.5, 1.1, hot)), smoothstep(0.05, 0.55, hot) * (1.0 - 0.75 * back));
        gl_FragColor = vec4(color * a * smoothstep(0.015, 0.5, hot) * (0.75 + 0.6 * hot), 1.0);
      }`
  });
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return {
    mesh,
    set(heat, time) {
      mesh.visible = heat > 0.012;
      uniforms.uHeat.value = heat;
      uniforms.uTime.value = time % 600;
    },
    dispose() {
      g.dispose();
      material.dispose();
    }
  };
}
