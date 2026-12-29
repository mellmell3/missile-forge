/**
 * Teilchen-Atlas: 4 × 4 Rauch-, Flammen- und Gischtballen, einmal beim Start gerechnet.
 * Jeder Ballen ist ein kleines Volumen aus Rauschen, das mit Lichtstrahlen aus sechs Richtungen
 * durchlaufen wird. So kann das Bild später aus jeder Richtung beleuchtet werden.
 *   light: rechts, links, oben, Deckung   ·   detail: unten, vorne, hinten, Ritzen (innen heiss)
 * Gerechnet wird in einem eigenen, sofort wieder freigegebenen WebGL-Kontext, damit weder der
 * Zustand des Renderers noch ein Kontextverlust die Bilder berührt.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, type Texture } from 'three';

export const GRID = 4;
const TILE = 256;
const SIZE = GRID * TILE;
/** Sichtbarer Anteil des Rechenraums bei den Feldern vor FLAME */
export const FILL = 0.86;
const VOLUME = 64;
const NOISE = 256;

/** Felder im Atlas */
export const PUFFS = 7;
export const WISP = 7;
export const WISPS = 3;
export const FLAME = 10;
export const FLAMES = 2;
export const SPRAY = 12;
export const SPRAYS = 3;
export const DROPS = 15;

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

/** Kachelbares 3D-Rauschen. r: weich · g: runde Zellen (Ballen) · b: feinere Zellen · a: fein */
const VOLUME_FS = `#version 300 es
precision highp float;
uniform float uZ;
out vec4 color;
vec3 hash(vec3 p) {
  uvec3 q = uvec3(ivec3(p) + 64) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = q.x ^ q.y ^ q.z;
  uvec3 r = n * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(r >> 8) / 16777215.0;
}
float cells(vec3 p, float n) {
  p *= n;
  vec3 i = floor(p), f = fract(p);
  float m = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(x, y, z);
    vec3 d = o + hash(mod(i + o, n)) - f;
    m = min(m, dot(d, d));
  }
  return 1.0 - m;
}
float grad(vec3 p, float n) {
  p *= n;
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 w = mix(1.0 - u, u, o);
    r += w.x * w.y * w.z * dot(normalize(hash(mod(i + o, n)) - 0.5), f - o);
  }
  return r;
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy / ${VOLUME}.0, uZ);
  float soft = grad(p, 3.0) + 0.5 * grad(p, 6.0) + 0.25 * grad(p, 12.0);
  float fine = grad(p, 8.0) + 0.55 * grad(p, 16.0);
  color = vec4(
    0.5 + 0.62 * soft,
    cells(p, 4.0) * 0.68 + cells(p, 8.0) * 0.22 + cells(p, 16.0) * 0.1,
    cells(p, 9.0) * 0.7 + cells(p, 18.0) * 0.3,
    0.5 + 0.7 * fine
  );
}`;

/** Durchläuft das Volumen eines Ballens von vorne nach hinten. */
const PUFF_FS = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform int uKind;
uniform vec3 uSeed;
uniform vec3 uShape;
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outDetail;

float field(vec3 p, bool full) {
  float r = length(p * uShape);
  if (r > 1.25) return 0.0;
  // Nichts darf am Rand des Feldes abgeschnitten werden
  float rim = smoothstep(0.7, 1.0, length(p)) * 0.9;
  if (uKind == 0) {
    // Dichter Ballen: Kugel mit grossen, mittleren und kleinen Beulen
    vec3 q = p * 0.27 + uSeed;
    vec4 a = texture(uNoise, q);
    float d = 0.43 - r + (a.g - 0.52) * 0.92 + (a.r - 0.5) * 0.42 - rim;
    if (d < -0.3) return 0.0;
    d += (texture(uNoise, q * 2.6 + 0.37).g - 0.55) * 0.34;
    if (full) d += (texture(uNoise, q * 6.3 + 0.11).g - 0.55) * 0.2;
    return clamp(d * 5.5, 0.0, 1.0) * 13.0;
  }
  if (uKind == 1) {
    // Lockere Schwade
    vec3 q = p * 0.3 + uSeed;
    vec4 a = texture(uNoise, q);
    float d = 0.4 - r * 0.85 + (a.r - 0.5) * 1.7 + (a.g - 0.52) * 0.4 - rim;
    if (d < -0.25) return 0.0;
    vec4 b = texture(uNoise, q * 2.9 + 0.37);
    d += (b.g - 0.55) * 0.34 + (b.r - 0.5) * 0.75;
    if (full) d += (texture(uNoise, q * 6.7).a - 0.5) * 0.24;
    return clamp(d * 1.5, 0.0, 1.0) * 4.0;
  }
  if (uKind == 2) {
    // Flammen: unten geschlossen, nach oben in Zungen zerrissen, überall durchscheinend
    float h = p.y * 0.5 + 0.5;
    vec3 q = vec3(p.x, p.y * 0.4, p.z) * 0.5 + uSeed;
    vec4 a = texture(uNoise, q);
    vec4 b = texture(uNoise, q * vec3(2.5, 1.9, 2.5) + 0.2);
    vec2 c = p.xz + (a.rg - 0.5) * vec2(1.0, 0.6) * h;
    float d = 0.6 * pow(max(1.0 - h, 0.0), 0.7) * smoothstep(-0.02, 0.22, h) - length(c);
    d += (a.r - 0.5) * 1.1 * h + (b.r - 0.5) * (0.25 + 0.9 * h) + (b.g - 0.55) * 0.25;
    if (full) d += (texture(uNoise, q * vec3(6.0, 3.6, 6.0)).r - 0.5) * 0.3;
    d -= smoothstep(0.75, 1.0, h) * 0.5 + smoothstep(0.75, 1.0, abs(p.x));
    return clamp(d * 2.4, 0.0, 1.0) * 3.6;
  }
  // Gischt: senkrechte Fäden, die am Rand in Tropfen zerfallen
  vec3 q = vec3(p.x, p.y * 0.3, p.z) * 0.5 + uSeed;
  vec4 a = texture(uNoise, q);
  vec4 b = texture(uNoise, q * vec3(3.3, 2.6, 3.3) + 0.31);
  float body = 0.42 - r * 0.9 + (a.r - 0.5) * 1.25 + (b.r - 0.5) * 1.1 + (b.g - 0.55) * 0.3 - rim;
  float d = clamp(body * 2.2, 0.0, 1.0) * 4.5;
  if (full) {
    float thread = texture(uNoise, p * vec3(2.3, 0.55, 2.3) + uSeed.yzx).b;
    float drop = texture(uNoise, p * vec3(2.9, 1.7, 2.9) + uSeed.zxy).b;
    float near = smoothstep(-0.75, 0.1, body);
    d = d * mix(0.35, 1.6, smoothstep(0.45, 0.85, thread)) + smoothstep(0.93 - 0.05 * near, 0.985, drop) * near * 60.0;
  }
  return d;
}
/** Licht, das aus der Richtung dir noch ankommt; der zweite Teil ahmt Mehrfachstreuung nach */
float reach(vec3 p, vec3 dir) {
  float t = 0.0, s = 0.055, at = 0.03;
  for (int i = 0; i < 5; i++) {
    t += field(p + dir * (at + s * 0.5), false) * s;
    at += s;
    s *= 1.6;
  }
  return 0.76 * exp(-t * 1.25) + 0.24 * exp(-t * 0.22);
}
void main() {
  vec2 uv = fract(gl_FragCoord.xy / ${TILE}.0) * 2.0 - 1.0;
  // Ballen und Schwaden füllen ihr Feld möglichst aus (FILL), leere Ränder kosten nur Füllrate
  if (uKind < 2) uv *= ${FILL};
  const int STEPS = 72;
  float ds = 2.1 / float(STEPS);
  float through = 1.0;
  vec3 la = vec3(0.0), lb = vec3(0.0);
  float inner = 0.0;
  if (uKind == 4) {
    // Nur Tropfen, flach gestreut
    float sum = 0.0;
    for (int i = 0; i < 6; i++) {
      // Jede Schicht hat eigene Tropfengrösse
      float s = 1.0 + 0.45 * float(i);
      vec3 q = vec3(uv * vec2(s, s * 0.62), float(i) * 0.171) + uSeed;
      float keep = smoothstep(0.95, 0.2, length(uv) + (texture(uNoise, q * 0.35).r - 0.5) * 1.3);
      sum = max(sum, smoothstep(0.955 - 0.06 * keep, 0.985, texture(uNoise, q).b) * smoothstep(0.0, 0.3, keep));
    }
    outLight = vec4(vec3(0.62), sum);
    outDetail = vec4(0.45, 0.6, 0.62, 0.3);
    return;
  }
  // Versetzter Start gegen Höhenlinien
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < STEPS && through > 0.01; i++) {
    vec3 p = vec3(uv, 1.05 - (float(i) + jitter) * ds);
    float d = field(p, true);
    if (d < 0.02) continue;
    float a = 1.0 - exp(-d * ds);
    float w = through * a;
    la += w * vec3(reach(p, vec3(1, 0, 0)), reach(p, vec3(-1, 0, 0)), reach(p, vec3(0, 1, 0)));
    lb += w * vec3(reach(p, vec3(0, -1, 0)), reach(p, vec3(0, 0, 1)), reach(p, vec3(0, 0, -1)));
    // Ritzen liegen näher an der Mitte als die Kuppen der Beulen
    float r = length(p * uShape) - 0.42 * length(uv);
    inner += w * smoothstep(0.72, 0.2, r);
    through *= 1.0 - a;
  }
  float cover = 1.0 - through;
  float n = 1.0 / (cover + 0.004);
  la = (la + 0.002) * n;
  lb = (lb + 0.002) * n;
  float dark = 1.0 - (la.x + la.y + la.z + lb.x + lb.y + lb.z) / 3.6;
  float edge = smoothstep(1.0, 0.86, max(abs(uv.x), abs(uv.y)) / (uKind < 2 ? ${FILL} : 1.0));
  outLight = vec4(la, cover * edge);
  float heat = inner * n * 0.66 + dark * 0.62;
  // Flammen sind in der dicken Mitte am heissesten, nach oben kühler
  if (uKind == 2) heat = cover * (1.12 - 0.5 * (uv.y * 0.5 + 0.5)) - 0.04;
  outDetail = vec4(lb, clamp(heat, 0.0, 1.0));
}`;

/** Kachelbares 2D-Rauschen für Verwirbelung (rg) und Schaum (ba) */
const NOISE_FS = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
out vec4 color;
void main() {
  vec2 p = gl_FragCoord.xy / ${NOISE}.0;
  vec4 a = texture(uNoise, vec3(p, 0.13)), b = texture(uNoise, vec3(p, 0.63));
  vec4 c = texture(uNoise, vec3(p * 2.0, 0.4)), d = texture(uNoise, vec3(p * 4.0, 0.8));
  float web = 1.0 - (0.55 * c.b + 0.45 * d.b);
  color = vec4(a.r * 0.75 + c.r * 0.25, b.r * 0.75 + d.r * 0.25, smoothstep(0.1, 0.62, web), a.g * 0.5 + c.a * 0.5);
}`;

export interface FxTextures {
  light: Texture;
  detail: Texture;
  noise: Texture;
  dispose(): void;
}

/** Einmal gerechnet, für alle Bilder dieselben */
let baked: FxTextures | null = null;
export const fxTextures = (): FxTextures => (baked ??= bakeTextures());
function bakeTextures(): FxTextures {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: true });
  if (!gl) throw new Error('WebGL2 fehlt');

  const program = (fragment: string): WebGLProgram => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader');
    }
    gl.linkProgram(p);
    gl.useProgram(p);
    return p;
  };
  const target = (size: number): WebGLTexture => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, size, size);
    return t;
  };
  const read = (attachment: number, size: number): Uint8Array => {
    const data = new Uint8Array(size * size * 4);
    gl.readBuffer(attachment);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
  };
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());

  // 1. Rauschvolumen, Schicht für Schicht
  const volume = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, volume);
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, VOLUME, VOLUME, VOLUME);
  for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, key, gl.LINEAR);
  const slices = program(VOLUME_FS);
  const uZ = gl.getUniformLocation(slices, 'uZ');
  gl.viewport(0, 0, VOLUME, VOLUME);
  for (let z = 0; z < VOLUME; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, volume, 0, z);
    gl.uniform1f(uZ, (z + 0.5) / VOLUME);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // 2. Kachelrauschen
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target(NOISE), 0);
  gl.viewport(0, 0, NOISE, NOISE);
  program(NOISE_FS);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const noise = read(gl.COLOR_ATTACHMENT0, NOISE);

  // 3. Ballen
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target(SIZE), 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, target(SIZE), 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const puff = program(PUFF_FS);
  const uKind = gl.getUniformLocation(puff, 'uKind');
  const uSeed = gl.getUniformLocation(puff, 'uSeed');
  const uShape = gl.getUniformLocation(puff, 'uShape');
  for (let i = 0; i < GRID * GRID; i++) {
    gl.uniform1i(uKind, i < WISP ? 0 : i < FLAME ? 1 : i < SPRAY ? 2 : i < DROPS ? 3 : 4);
    gl.uniform3f(uSeed, (i * 0.381 + 0.07) % 1, (i * 0.617 + 0.31) % 1, (i * 0.273 + 0.62) % 1);
    const wide = i < WISP ? 1 + 0.16 * Math.sin(i * 2.3) : 1;
    if (i >= SPRAY) gl.uniform3f(uShape, 1.32, 1, 1.32);
    else gl.uniform3f(uShape, wide, 1 / wide, 1);
    gl.viewport((i % GRID) * TILE, Math.floor(i / GRID) * TILE, TILE, TILE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const light = read(gl.COLOR_ATTACHMENT0, SIZE);
  const detail = read(gl.COLOR_ATTACHMENT1, SIZE);
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const texture = (data: Uint8Array, size: number): DataTexture => {
    const t = new DataTexture(data, size, size, RGBAFormat);
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.colorSpace = NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const result = { light: texture(light, SIZE), detail: texture(detail, SIZE), noise: texture(noise, NOISE) };
  result.noise.wrapS = result.noise.wrapT = RepeatWrapping;
  return {
    ...result,
    dispose() {
      result.light.dispose();
      result.detail.dispose();
      result.noise.dispose();
    }
  };
}
