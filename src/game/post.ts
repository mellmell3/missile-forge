/**
 * Filmstufe: das Bild wird zuerst mit vollem Helligkeitsumfang gerechnet, dann kommen Glühen, Lichtstrahlen, Regen,
 * Belichtung, etwas Entsättigung, Randschatten und Korn dazu. In der Raketenspitze ist es ein Fernsehbild von damals.
 */
import {
  BufferAttribute, BufferGeometry, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, Scene, ShaderMaterial, Vector2, Vector3, Vector4,
  RGBFormat, UnsignedInt101111Type, WebGLRenderTarget, type Camera, type WebGLRenderer
} from 'three';

export interface Film {
  /** Belichtung und Sättigung */
  exposure: number;
  color: number;
  /** Glühen heller Stellen, Randschatten, Korn, je 0…1 */
  bloom: number;
  edge: number;
  grain: number;
  /** Lichtstrahlen von der Sonne: Ort 0…1, Stärke in z */
  sun?: Vector3 | null;
  rain?: number;
  /** Fernsehbild aus der Raketenspitze, 0…1; torn = Bild reisst ab */
  tv?: number;
  torn?: number;
  /** Blick aus der Raketenspitze: heller und klarer als andere Fernsehbilder, damit man das Ziel findet, 0…1 */
  eye?: number;
  /** … und wie stark er das Licht verstärkt */
  gain?: number;
  /** Wärmebild: Himmel und Meer sind kalt, 0…1 */
  heat?: number;
  /** Schnee (positiv) oder Asche (negativ), −1…1 */
  flakes?: number;
}
export interface Post {
  render(scene: Scene, camera: Camera, film: Film, time: number): void;
  resize(): void;
  /** 0 = volles Bild; 1 und 2 sparen Kantenglättung und Leuchtstufen */
  setLean(lean: number): void;
}

const LEVELS = 6;
/** Kantenglättung und Leuchtstufen je Sparstufe */
const THRIFT = [[4, LEVELS], [2, 5], [0, 4]] as const;
const SPREAD = 0.92;
/** wie hell das Leuchten mit so vielen Stufen zusammen wird */
const glowOf = (levels: number): number => (1 - SPREAD ** levels) / (1 - SPREAD);
const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const DOWN = /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uTexel;
uniform float uFirst;
varying vec2 vUv;
vec3 tap(vec2 o) { return max(texture2D(uFrom, vUv + o * uTexel).rgb, 0.0); }
// nur was heller ist als Papier; ein einzelner heller Punkt soll nicht flackern
vec4 soft(vec3 c) {
  float l = max(c.r, max(c.g, c.b));
  float over = max(l - 0.9, 0.0);
  c *= over / max(l, 1e-4);
  return vec4(c, 1.0) / (1.0 + min(l, 40.0));
}
void main() {
  if (uFirst > 0.5) {
    vec4 s = soft(tap(vec2(-1.0, -1.0))) + soft(tap(vec2(1.0, -1.0))) + soft(tap(vec2(-1.0, 1.0))) + soft(tap(vec2(1.0, 1.0))) + soft(tap(vec2(0.0)));
    gl_FragColor = vec4(s.rgb / s.w, 1.0);
    return;
  }
  vec3 c = tap(vec2(0.0)) * 0.125;
  c += (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.125;
  c += (tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0)) + tap(vec2(0.0, 2.0))) * 0.0625;
  c += (tap(vec2(-2.0, -2.0)) + tap(vec2(2.0, -2.0)) + tap(vec2(-2.0, 2.0)) + tap(vec2(2.0, 2.0))) * 0.03125;
  gl_FragColor = vec4(c, 1.0);
}`;

const UP = /* glsl */ `
uniform sampler2D uFrom;
uniform sampler2D uBase;
uniform vec2 uTexel;
uniform float uMix;
varying vec2 vUv;
vec3 tap(vec2 o) { return texture2D(uFrom, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = tap(vec2(0.0)) * 4.0 + (tap(vec2(-1.0, 0.0)) + tap(vec2(1.0, 0.0)) + tap(vec2(0.0, -1.0)) + tap(vec2(0.0, 1.0))) * 2.0
    + tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
  gl_FragColor = vec4(texture2D(uBase, vUv).rgb + c / 16.0 * uMix, 1.0);
}`;

const RAYS = /* glsl */ `
uniform sampler2D uFrom;
uniform vec2 uSun;
varying vec2 vUv;
void main() {
  vec2 d = (uSun - vUv) / 26.0;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 p = vUv + d * jitter;
  vec3 sum = vec3(0.0);
  float w = 1.0;
  for (int i = 0; i < 26; i++) {
    vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));
    sum += min(texture2D(uFrom, p).rgb, 2.5) * w * inside.x * inside.y;
    w *= 0.955;
    p += d;
  }
  gl_FragColor = vec4(sum / 15.0, 1.0);
}`;

const FINISH = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uGlow;
uniform sampler2D uRays;
uniform vec2 uSize;
uniform float uTime;
uniform vec4 uFilm;   // Glühen, Rand, Korn, Sättigung
uniform vec4 uMore;   // Strahlen, Regen, Fernsehbild, abgerissen
uniform float uCold;
uniform vec2 uEye;
uniform float uFlakes;
uniform vec2 uSharp;   // Schärfe, Belichtung
varying vec2 vUv;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float drops(vec2 uv, float size, float speed, float slant) {
  uv.x += uv.y * slant;
  uv *= vec2(size * uSize.x / uSize.y, size * 0.13);
  float lane = floor(uv.x);
  uv.y += uTime * speed * (0.8 + 0.4 * hash(vec2(lane, 3.0))) + hash(vec2(lane, 9.0)) * 17.0;
  vec2 cell = vec2(lane, floor(uv.y));
  vec2 f = vec2(fract(uv.x) - 0.5, fract(uv.y));
  float on = step(0.72, hash(cell + 1.7));
  float x = (hash(cell) - 0.5) * 0.7;
  return on * smoothstep(0.075, 0.0, abs(f.x - x)) * smoothstep(0.0, 0.25, f.y) * smoothstep(0.95, 0.35, f.y);
}
// Flocken: treiben langsam, taumeln, jede Schicht mit eigener Grösse
float drift(vec2 uv, float size, float speed, float slant) {
  uv *= vec2(size * uSize.x / uSize.y, size);
  uv += vec2(uTime * slant, uTime * speed);
  vec2 cell = floor(uv);
  vec2 f = fract(uv) - 0.5;
  float seed = hash(cell);
  vec2 at = (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6 + 0.12 * vec2(sin(uTime * (1.0 + seed) + seed * 40.0), 0.0);
  return step(0.55, hash(cell + 11.3)) * smoothstep(0.10 + 0.06 * seed, 0.02, length((f - at) * vec2(1.0, 1.0 + 0.5 * seed)));
}
void main() {
  vec2 uv = vUv;
  float tv = uMore.z;
  float line = floor(vUv.y * 262.0);
  float torn = uMore.w;
  if (tv > 0.001) {
    // Zeilen zittern, beim Abriss kippt das Bild weg
    float shake = (hash(vec2(line, floor(uTime * 30.0))) - 0.5) * (0.0012 + 0.05 * torn);
    float bar = smoothstep(0.04, 0.0, abs(fract(vUv.y - uTime * 0.31) - 0.5) - 0.02);
    uv.x += tv * (shake + bar * 0.0035 + torn * 0.09 * sin(vUv.y * 9.0 + uTime * 40.0));
    uv.y = mix(uv.y, fract(uv.y + torn * uTime * 2.3), tv * step(0.35, torn));
    // Kissen der Bildröhre
    vec2 c = uv - 0.5;
    uv = mix(uv, 0.5 + c * (1.0 + 0.10 * dot(c, c)), tv);
  }
  vec3 col = texture2D(uScene, uv).rgb;
  if (tv < 0.5) {
    // nachschärfen: feine Kanten kräftiger, harte Kanten und Rauschen kaum
    vec2 px = 1.0 / uSize;
    vec3 n = texture2D(uScene, uv + vec2(0.0, px.y)).rgb;
    vec3 s = texture2D(uScene, uv - vec2(0.0, px.y)).rgb;
    vec3 e = texture2D(uScene, uv + vec2(px.x, 0.0)).rgb;
    vec3 w = texture2D(uScene, uv - vec2(px.x, 0.0)).rgb;
    vec3 k = vec3(0.3, 0.55, 0.15);
    // gestaucht rechnen, sonst bekommen helle Punkte einen dunklen Rand
    vec4 around = vec4(dot(n, k), dot(s, k), dot(e, k), dot(w, k)) * uSharp.y;
    around /= 1.0 + around;
    float mid = dot(col, k) * uSharp.y;
    mid /= 1.0 + mid;
    float low = min(mid, min(min(around.x, around.y), min(around.z, around.w)));
    float high = max(mid, max(max(around.x, around.y), max(around.z, around.w)));
    float amount = uSharp.x * sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-4), 0.0, 1.0));
    float to = clamp(mid + (mid * 4.0 - around.x - around.y - around.z - around.w) * amount, low * 0.8, min(high * 1.15, 0.99));
    col *= (to / max(1.0 - to, 0.01)) / max(mid / max(1.0 - mid, 0.01), 1e-4);
  }
  if (uEye.x > 0.0) {
    // Umrisse kräftiger: Was sich von seiner Umgebung abhebt, hebt sich mehr ab
    vec2 px = 5.0 / uSize;
    vec3 near = (texture2D(uScene, uv + px).rgb + texture2D(uScene, uv - px).rgb + texture2D(uScene, uv + vec2(px.x, -px.y)).rgb + texture2D(uScene, uv - vec2(px.x, -px.y)).rgb) * 0.25;
    col = clamp(col + (col - near) * 0.45 * uEye.x, col * 0.45, col * 1.9 + 0.002);
  }
  col += texture2D(uGlow, uv).rgb * uFilm.x;
  col += texture2D(uRays, uv).rgb * uMore.x;
  if (uMore.y > 0.0) {
    float d = drops(uv, 46.0, 8.0, 0.10) * 0.34 + drops(uv + 0.37, 84.0, 13.0, 0.12) * 0.3 + drops(uv + 0.71, 140.0, 19.0, 0.14) * 0.26;
    float l = dot(texture2D(uGlow, uv).rgb + col * 0.7, vec3(0.3333));
    col += d * uMore.y * (0.05 + 0.5 * l);
  }
  if (uFlakes != 0.0) {
    float d = drift(uv, 13.0, 1.5, 0.9) * 0.5 + drift(uv + 0.31, 25.0, 1.9, 1.3) * 0.42 + drift(uv + 0.67, 46.0, 2.4, 2.1) * 0.34;
    float l = dot(texture2D(uGlow, uv).rgb + col * 0.6, vec3(0.3333));
    // Schnee nimmt das Licht an, Asche schluckt es
    col = uFlakes > 0.0 ? col + d * uFlakes * (0.06 + 0.75 * l) : col * (1.0 - 0.55 * d * -uFlakes);
  }
  // Wärmebild: Himmel und Meer dunkel, heiss bleibt nur, was viel heller ist
  col *= 1.0 - 0.72 * uCold;
  vec2 c = vUv - 0.5;
  float edge = dot(c, c) * 2.0;
  col *= 1.0 - uFilm.y * (1.0 - 0.7 * uEye.x) * edge * (0.55 + 0.45 * edge);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  // Filmfarbe: entsättigt, kühle Schatten, warme Lichter
  float l = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 g = mix(vec3(l), gl_FragColor.rgb, uFilm.w);
  g *= mix(vec3(0.955, 1.0, 1.035), vec3(1.025, 1.0, 0.95), smoothstep(0.02, 0.6, l));
  if (tv > 0.001) {
    float grey = pow(clamp(l * 1.25, 0.0, 1.0), 0.86);
    // die Kamera regelt nach: Schatten hoch, Lichter laufen weich aus
    grey = mix(grey, 0.96 * pow(1.0 - exp(-uEye.y * l), 0.74), uEye.x);
    grey *= 0.86 + 0.14 * cos(vUv.y * 262.0 * 6.2831853);
    grey += (hash(gl_FragCoord.xy * 0.5 + fract(uTime) * 311.0) - 0.5) * (0.05 + 0.9 * torn);
    grey *= 1.0 - (1.1 - 0.65 * uEye.x) * edge * edge;
    vec2 rim = smoothstep(vec2(0.0), vec2(0.012), uv) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - uv);
    grey *= rim.x * rim.y;
    g = mix(g, vec3(0.93, 1.0, 0.95) * max(grey, 0.0), tv);
  }
  gl_FragColor.rgb = g;
  #include <colorspace_fragment>
  float noise = hash(gl_FragCoord.xy + floor(uTime * 24.0) * vec2(17.0, 59.0)) - 0.5;
  gl_FragColor.rgb += noise * uFilm.z * (0.035 + 0.05 * (1.0 - l)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0;
}`;

export function createPost(renderer: WebGLRenderer): Post {
  const triangle = new BufferGeometry();
  triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const stage = new Scene();
  const quad = new Mesh(triangle);
  quad.frustumCulled = false;
  stage.add(quad);
  const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, toneMapped = false) =>
    new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped });
  const buffer = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });

  // halb so gross wie vier 16-Bit-Kanäle: spart auf einem Bildschirm mit feinen Punkten rund 3 ms je Bild
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const packed = !!gl.getExtension('EXT_color_buffer_float') && (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES) as Int32Array | null)?.[0]! >= 4;
  const picture = new WebGLRenderTarget(1, 1, {
    ...(packed ? { format: RGBFormat, type: UnsignedInt101111Type } : { type: HalfFloatType }),
    samples: 4, depthBuffer: true, resolveDepthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false
  });
  const small = Array.from({ length: LEVELS }, () => buffer());
  const wide = Array.from({ length: LEVELS - 1 }, () => buffer());
  const rays = buffer();
  const down = pass(DOWN, { uFrom: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } });
  const up = pass(UP, { uFrom: { value: null }, uBase: { value: null }, uTexel: { value: new Vector2() }, uMix: { value: 1 } });
  const shine = pass(RAYS, { uFrom: { value: null }, uSun: { value: new Vector2() } });
  const finish = pass(FINISH, {
    uScene: { value: picture.texture }, uGlow: { value: wide[0]!.texture }, uRays: { value: rays.texture }, uSize: { value: new Vector2(1, 1) },
    uTime: { value: 0 }, uFilm: { value: new Vector4() }, uMore: { value: new Vector4() }, uCold: { value: 0 }, uEye: { value: new Vector2() }, uFlakes: { value: 0 }, uSharp: { value: new Vector2() }
  }, true);
  const size = new Vector2();
  let levels: number = LEVELS;

  const draw = (material: ShaderMaterial, to: WebGLRenderTarget | null) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(stage, lens);
  };

  const post: Post = {
    resize() {
      renderer.getDrawingBufferSize(size);
      picture.setSize(size.x, size.y);
      (finish.uniforms.uSize!.value as Vector2).copy(size);
      small.forEach((t, i) => {
        const w = Math.max(2, size.x >> (i + 1));
        const h = Math.max(2, size.y >> (i + 1));
        t.setSize(w, h);
        wide[i]?.setSize(w, h);
        if (i === 1) rays.setSize(w, h);
      });
    },
    setLean(lean) {
      const [samples, steps] = THRIFT[lean] ?? THRIFT[0];
      levels = steps;
      if (picture.samples === samples) return;
      picture.samples = samples;
      // der Speicher wird beim nächsten Bild mit der neuen Glättung angelegt
      picture.dispose();
    },
    render(scene, camera, film, time) {
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      const auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      let from = picture;
      for (const [i, to] of small.slice(0, levels).entries()) {
        down.uniforms.uFrom!.value = from.texture;
        (down.uniforms.uTexel!.value as Vector2).set(1 / from.width, 1 / from.height);
        down.uniforms.uFirst!.value = i === 0 ? 1 : 0;
        draw(down, to);
        from = to;
      }
      for (let i = levels - 2; i >= 0; i--) {
        up.uniforms.uFrom!.value = from.texture;
        up.uniforms.uBase!.value = small[i]!.texture;
        (up.uniforms.uTexel!.value as Vector2).set(1 / from.width, 1 / from.height);
        up.uniforms.uMix!.value = SPREAD;
        draw(up, wide[i]!);
        from = wide[i]!;
      }
      const sun = film.sun && film.sun.z > 0.01 ? film.sun : null;
      if (sun) {
        shine.uniforms.uFrom!.value = small[1]!.texture;
        (shine.uniforms.uSun!.value as Vector2).set(sun.x, sun.y);
        draw(shine, rays);
      }
      (finish.uniforms.uFilm!.value as Vector4).set(film.bloom * (glowOf(LEVELS) / glowOf(levels)), film.edge, film.grain, film.color);
      (finish.uniforms.uMore!.value as Vector4).set(sun ? sun.z : 0, film.rain ?? 0, film.tv ?? 0, film.torn ?? 0);
      finish.uniforms.uCold!.value = film.heat ?? 0;
      (finish.uniforms.uEye!.value as Vector2).set(film.eye ?? 0, film.gain ?? 3);
      finish.uniforms.uFlakes!.value = film.flakes ?? 0;
      (finish.uniforms.uSharp!.value as Vector2).set(0.3, film.exposure);
      finish.uniforms.uTime!.value = time % 1000;
      const before = renderer.toneMappingExposure;
      renderer.toneMappingExposure = film.exposure;
      draw(finish, null);
      renderer.toneMappingExposure = before;
      renderer.shadowMap.autoUpdate = auto;
    }
  };
  post.resize();
  return post;
}
