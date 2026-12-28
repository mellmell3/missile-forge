/**
 * Eine einzige Wellenhöhe für alles: Meer-Shader, schwimmende Schiffe und Einschlag im Wasser.
 * height = Σ a · sin(k·(dx·x + dz·z) + w·t + p)
 */
export interface Wave { dx: number; dz: number; k: number; w: number; a: number; p: number }

const make = (deg: number, length: number, a: number, p: number): Wave => {
  const k = (2 * Math.PI) / length;
  const r = (deg * Math.PI) / 180;
  return { dx: Math.cos(r), dz: Math.sin(r), k, w: Math.sqrt(9.81 * k), a, p };
};

export const WAVES: readonly Wave[] = [
  make(25, 118, 0.62, 0),
  make(48, 71, 0.4, 1.7),
  make(-6, 43, 0.24, 4.1),
  make(71, 27, 0.13, 2.6),
  make(-34, 17, 0.075, 5.2),
  make(12, 10.5, 0.04, 0.9)
];

export function waveHeight(x: number, z: number, t: number): number {
  let y = 0;
  for (const v of WAVES) y += v.a * Math.sin(v.k * (v.dx * x + v.dz * z) + v.w * t + v.p);
  return y;
}

/** Steigung (dy/dx, dy/dz) */
export function waveSlope(x: number, z: number, t: number): [number, number] {
  let sx = 0;
  let sz = 0;
  for (const v of WAVES) {
    const c = v.a * v.k * Math.cos(v.k * (v.dx * x + v.dz * z) + v.w * t + v.p);
    sx += c * v.dx;
    sz += c * v.dz;
  }
  return [sx, sz];
}

const f = (n: number) => n.toFixed(6);
/** GLSL: vec3 waveAt(vec2 xz, float t) → x = Höhe, yz = Steigung. Gleiche Zahlen wie oben. */
export const WAVES_GLSL = `
vec3 waveAt(vec2 q, float t) {
  vec3 r = vec3(0.0);
  float a;
${WAVES.map(
  (v) =>
    `  a = ${f(v.k)} * dot(vec2(${f(v.dx)}, ${f(v.dz)}), q) + ${f(v.w)} * t + ${f(v.p)};
  r += vec3(${f(v.a)} * sin(a), ${f(v.a * v.k)} * cos(a) * vec2(${f(v.dx)}, ${f(v.dz)}));`
).join('\n')}
  return r;
}
`;
