/**
 * Himmel: Sturmwolken werden beim Start einmal auf der Grafikkarte berechnet (Strahl durch eine
 * Wolkenschicht) und als Bild gespeichert. Danach kostet er pro Bildpunkt nur noch ein Nachschlagen.
 */
import {
  BackSide, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, CubeCamera, Data3DTexture, HalfFloatType,
  LinearFilter, LinearMipmapLinearFilter, Mesh, NoToneMapping, OrthographicCamera, PMREMGenerator, RedFormat,
  RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, UnsignedByteType, Vector3, WebGLCubeRenderTarget,
  WebGLRenderTarget, type CubeTexture, type Texture, type WebGLRenderer
} from 'three';
import type { MoodUniforms } from './moods.ts';

const DEG = Math.PI / 180;
/** Das Licht steht links vorn, aus Sicht des Abschusses (Blick nach -Z). */
const SUN_AZIMUTH = 31 * DEG;
export const sunAt = (degrees: number, out: Vector3, from?: number): Vector3 => {
  const h = degrees * DEG;
  const a = from === undefined ? SUN_AZIMUTH : from * DEG;
  return out.set(-Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
};

/** Farbe am Horizont je Richtung. Himmel und Meer benutzen dieselbe, darum gibt es keine Naht. */
export const HORIZON_GLSL = /* glsl */ `
uniform vec3 uBase, uWide, uCore;
/** Richtung zur Sonne in der Ebene */
uniform vec2 uSunAz;
#define SUN_AZ uSunAz
vec3 horizonColor(vec2 d) {
  float c = max(0.0, 0.5 + 0.5 * dot(d, SUN_AZ));
  float c2 = c * c;
  float wide = c2 * c2 * c2;
  float core = pow(c, 46.0);
  return uBase + uWide * wide + uCore * core;
}
`;

/** Streut dunkle Verläufe um weniger als eine Farbstufe, damit keine Streifen entstehen. */
export const DITHER_GLSL = /* glsl */ `
float ditherNoise(vec2 p) {
  return (fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}
/** so grob rundet das Bildformat der Filmstufe (6 Bit für Rot und Grün, 5 für Blau) */
vec3 ditherPacked(vec2 p) {
  return 1.0 + ditherNoise(p) * 255.0 * vec3(0.0156, 0.0156, 0.0312);
}
`;

const PASS_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Rechnet Bilder auf der Grafikkarte: ein Dreieck über die ganze Fläche. */
export class Baker {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly triangle = new BufferGeometry();

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    this.triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  }

  /** tiles: Streifen, damit ein Handy an grossen Bildern nicht zu lange am Stück rechnet */
  bake(target: WebGLRenderTarget, fragmentShader: string, uniforms: Record<string, { value: unknown }> = {}, tiles = 1): void {
    const material = new ShaderMaterial({
      vertexShader: PASS_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false
    });
    const mesh = new Mesh(this.triangle, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const before = this.renderer.getRenderTarget();
    const width = Math.ceil(target.width / tiles);
    const mipmaps = target.texture.generateMipmaps;
    target.scissorTest = tiles > 1;
    for (let i = 0; i < tiles; i++) {
      if (tiles > 1) target.scissor.set(i * width, 0, width, target.height);
      target.texture.generateMipmaps = mipmaps && i === tiles - 1;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, this.camera);
    }
    target.scissorTest = false;
    this.renderer.setRenderTarget(before);
    this.scene.remove(mesh);
    material.dispose();
  }

  dispose(): void {
    this.triangle.dispose();
  }
}

/** Kleiner Zufallszahlen-Geber mit festem Anfang: der Himmel sieht immer gleich aus. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noiseVolume(): Data3DTexture {
  const n = 64;
  const next = random(11);
  const data = new Uint8Array(n * n * n);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(next() * 256);
  const texture = new Data3DTexture(data, n, n, n);
  texture.format = RedFormat;
  texture.type = UnsignedByteType;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Bildhöhe v = Wurzel der Höhe über dem Horizont: dort, wo man hinschaut, liegen mehr Bildpunkte. */
const SKY_FRAGMENT = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uHigh, uClear, uGlow, uHeart, uShade, uThin, uLit, uFront;
uniform vec4 uClouds;
varying vec2 vUv;
${HORIZON_GLSL}

// Entfernungen in km
const float BASE = 1.05;
const float TOP = 3.3;
const int STEPS = 110;

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 t = p - i;
  return texture(uNoise, (i + t * t * (3.0 - 2.0 * t) + 0.5) / 64.0).r;
}
float fbm(vec3 p, int octaves) {
  float sum = 0.0;
  float a = 0.5;
  float norm = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += a * noise(p);
    norm += a;
    a *= 0.55;
    p = mat3(0.80, 0.60, 0.0, -0.60, 0.80, 0.0, 0.0, 0.0, 1.0) * p.xzy * 2.03 + 17.3;
  }
  return sum / norm;
}

/** Dichte der Sturmwolken. Zum Licht hin reisst die Decke auf. */
float density(vec3 p, int octaves) {
  float along = dot(p.xz, SUN_AZ);
  float big = noise(vec3(p.xz * 0.16, 7.3));
  float edge = uClouds.x + (noise(vec3(p.xz * 0.21, 3.1)) - 0.5) * 9.0;
  float cover = 1.0 - smoothstep(edge - 5.0, edge + 2.0, along);
  float base = BASE + 0.75 * (big - 0.35);
  float h = (p.y - base) / (TOP - base);
  if (h < -0.12 || h > 1.0 || cover <= 0.0) return 0.0;
  // Quellen: Verzerrung macht die runden, hängenden Bäuche
  vec3 q = p * vec3(0.62, 0.95, 0.62);
  float warp = noise(q * 0.8 + 4.0) - 0.5;
  float shape = fbm(q + vec3(warp, warp * 1.4, -warp), octaves);
  float profile = smoothstep(-0.12, 0.30, h) * (1.0 - smoothstep(0.72, 1.0, h));
  return clamp((shape - 1.0 + (0.34 + uClouds.y + 0.44 * profile) * cover) * 9.0, 0.0, 1.0);
}

/** Klarer Streifen hinter den Wolken */
vec3 clearSky(vec3 rd, float el) {
  vec2 d = normalize(rd.xz);
  vec3 low = horizonColor(d);
  float c = max(0.0, 0.5 + 0.5 * dot(d, SUN_AZ));
  vec3 high = mix(uHigh, uClear, pow(c, 9.0));
  vec3 col = mix(low, high, smoothstep(0.0, 0.13, el));
  // Glut, wo die Sonne hinter dem Dunst steht
  float side = acos(clamp(dot(d, SUN_AZ), -1.0, 1.0));
  float glow = exp(-side * side * 9.0 - pow((el - 0.030) * 24.0, 2.0));
  float heart = exp(-side * side * 60.0 - pow((el - 0.034) * 42.0, 2.0));
  col += uGlow * glow + uHeart * heart;
  // ferne, flache Wolkenbänke vor der Glut
  float bars = fbm(vec3(d.x * 7.0, el * 95.0, d.y * 7.0), 4);
  float mask = smoothstep(0.50, 0.66, bars) * smoothstep(0.006, 0.025, el);
  col = mix(col, col * 0.34 + uShade * 1.1, mask * 0.8);
  return col;
}

void main() {
  float az = (vUv.x - 0.5) * 6.2831853;
  float el = vUv.y * vUv.y * 1.5707963;
  vec3 rd = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
  vec2 d = vec2(cos(az), sin(az));
  vec3 haze = horizonColor(d);
  vec3 behind = clearSky(rd, el);

  float up = max(rd.y, 0.012);
  float t0 = (BASE - 0.55) / up;
  float t1 = min(TOP / up, t0 + 13.0);
  float stepLength = (t1 - t0) / float(STEPS);
  // echtes Rauschen: ein regelmässiges Muster sieht man vergrössert als Karo in dunklen Wolken
  vec3 seed = fract(gl_FragCoord.xyx * vec3(0.1031, 0.1030, 0.0973));
  seed += dot(seed, seed.yzx + 33.33);
  float jitter = fract((seed.x + seed.y) * seed.z);
  float seen = 1.0;
  vec3 sum = vec3(0.0);
  // ohne Normieren: im Scheitel laufen alle Richtungen gleich zusammen
  float toward = dot(rd.xz, SUN_AZ);
  float forward = pow(max(toward, 0.0), 6.0);
  vec3 toSun = normalize(vec3(SUN_AZ.x, uClouds.z, SUN_AZ.y));

  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jitter) * stepLength;
    vec3 p = rd * t;
    float rho = density(p, 7);
    if (rho <= 0.003) continue;
    // Licht vom Spalt am Horizont, fast waagrecht von unten in die Bäuche
    float thick = density(p + toSun * 0.14, 4) * 0.2 + density(p + toSun * 0.42, 3) * 0.4 + density(p + toSun * 1.1, 2) * 0.9;
    float sun = exp(-thick * 5.2);
    float along = dot(p.xz, SUN_AZ);
    float reach = smoothstep(-9.0, 14.0, along);
    // Tageslicht sickert von oben durch dünne Stellen
    float above = density(p + vec3(0.0, 0.5, 0.0), 3) * 0.7 + density(p + vec3(0.0, 1.2, 0.0), 2) * 0.9;
    float sky = exp(-above * 2.6);
    float storm = mix(0.65, 1.0, smoothstep(1.0, 11.0, length(p.xz)));
    vec3 light = mix(uShade, uThin, sky) * storm;
    // hohe Sonne trifft alle Wolken, tiefe nur die in ihrer Nähe
    float high = smoothstep(0.2, 0.9, uClouds.z);
    light += uLit * sun * mix(reach * reach * (0.20 + 0.95 * forward), 0.55, high);
    // gegenüber der Sonne werden die Wolken von vorn angeleuchtet: heller, silbergrau
    float facing = max(0.2 - 0.8 * toward, 0.0);
    light += uFront * facing * exp(-thick * 1.7) * smoothstep(1.5, 9.0, length(p.xz));
    float fogged = 1.0 - exp(-pow(t / 26.0, 1.6));
    light = mix(light, haze, fogged);
    float a = 1.0 - exp(-rho * stepLength * 6.5);
    sum += light * a * seen;
    seen *= 1.0 - a;
    if (seen < 0.01) break;
  }
  vec3 col = sum + behind * seen;

  // Regenschleier unter den Wolken
  float veil = noise(vec3(d * 3.1, 9.0));
  float streak = noise(vec3(d * 38.0 + el * 14.0, 21.0));
  float rain = smoothstep(0.52, 0.80, veil) * (0.75 + 0.5 * streak) * (1.0 - smoothstep(0.03, 0.17, el));
  col = mix(col, haze * 0.42 + uShade * 0.5, clamp(rain, 0.0, 1.0) * uClouds.w);

  // schwache Lichtbündel, die vom hellen Punkt wegstrahlen
  float side = atan(d.x * SUN_AZ.y - d.y * SUN_AZ.x, dot(d, SUN_AZ));
  vec2 fromSun = vec2(side, el - 0.045);
  float ray = atan(fromSun.x, fromSun.y + 0.02);
  float beams = smoothstep(0.45, 0.85, noise(vec3(ray * 7.0, 1.5, 33.0))) * exp(-length(fromSun) * 4.2) * smoothstep(0.05, 0.12, el);
  col += uGlow * 0.15 * beams;

  // ganz unten nur noch Dunst: gleiche Farbe wie das ferne Meer
  float open = smoothstep(0.0, 0.014, el);
  col = mix(haze, col, open);
  // Durchsicht für Mond und Sterne
  gl_FragColor = vec4(max(col, 0.0), seen * open * (1.0 - 0.8 * clamp(rain, 0.0, 1.0)));
}
`;

/** Glättet das Korn der versetzten Schritte: weiches Mittel über 5 × 5 Punkte */
const SMOOTH_FRAGMENT = /* glsl */ `
uniform sampler2D uImage;
varying vec2 vUv;
void main() {
  vec2 texel = 1.0 / vec2(textureSize(uImage, 0));
  vec4 sum = vec4(0.0);
  float all = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    float w = exp(-0.42 * float(x * x + y * y));
    sum += w * texture2D(uImage, vUv + texel * vec2(x, y));
    all += w;
  }
  gl_FragColor = sum / all;
}
`;

const DOME_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

const DOME_FRAGMENT = /* glsl */ `
uniform sampler2D uSky;
uniform vec4 uNight;
uniform vec3 uMoon;
#ifndef FOR_REFLECTION
uniform sampler2D uDetail;
uniform float uTime;
#endif
varying vec3 vDir;
${HORIZON_GLSL}
${DITHER_GLSL}
vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
/** Ein Stern je Würfelzelle auf der Himmelskugel, wenige hell, viele schwach */
float starField(vec3 rd, float cells) {
  vec3 q = rd * cells;
  vec3 i = floor(q);
  vec3 h = hash3(i);
  if (h.z < 0.86) return 0.0;
  float d = length(q - i - 0.2 - 0.6 * h);
  float bright = pow(hash3(i + 7.0).x, 7.0) * 2.2 + 0.10;
  return bright * smoothstep(0.11, 0.02, d);
}
void main() {
  vec3 rd = normalize(vDir);
  vec2 d = normalize(rd.xz + vec2(1e-6, 0.0));
  vec3 col;
  if (rd.y > 0.0) {
    float v = sqrt(asin(min(rd.y, 1.0)) / 1.5707963);
    vec2 uv = vec2(atan(rd.z, rd.x) / 6.2831853 + 0.5, v);
#ifndef FOR_REFLECTION
    // Feine Fetzen: eine Kachel auf Wolkenhöhe verbiegt das weiche Bild ein wenig und zieht ganz langsam mit
    vec2 plane = rd.xz / (rd.y + 0.10);
    vec4 fine = texture2D(uDetail, plane * 0.23 + vec2(0.00031, 0.00017) * uTime);
    float amount = smoothstep(0.05, 0.22, rd.y);
    vec4 finer = texture2D(uDetail, plane.yx * 0.81 - vec2(0.00022, 0.00041) * uTime);
    uv += ((fine.ga - 0.5) * vec2(0.0045, 0.0110) + (finer.ga - 0.5) * vec2(0.0016, 0.0042)) * amount;
    vec4 cloud = textureLod(uSky, uv, 0.0);
    // nur in den Wolken, der klare Himmel bleibt glatt
    float inCloud = 1.0 - smoothstep(0.5, 1.0, cloud.a);
    col = cloud.rgb * (1.0 + ((fine.g - 0.5) * 0.16 + (finer.g - 0.5) * 0.13 * inCloud) * amount);
    if (uNight.x > 0.0) col += vec3(0.62, 0.70, 0.82) * 0.55 * uNight.x * cloud.a * (starField(rd, 150.0) + starField(rd.zxy, 90.0)) * smoothstep(0.02, 0.25, rd.y);
#else
    vec4 cloud = textureLod(uSky, uv, 0.0);
    col = cloud.rgb;
#endif
    if (uNight.y > 0.0) {
      // Mondscheibe mit Flecken, dahinter ein Hof im Dunst
      float away = acos(clamp(dot(rd, uMoon), -1.0, 1.0));
      vec3 side = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0)));
      vec2 face = vec2(dot(rd, side), dot(rd, cross(side, uMoon))) / 0.0125;
      float maria = 0.82 + 0.18 * sin(face.x * 4.1 + sin(face.y * 3.3 + 1.0) * 1.7) * sin(face.y * 3.7 + 0.6);
      float through = 0.15 + 0.85 * cloud.a;
      col += uNight.y * through * (vec3(1.10, 1.14, 1.16) * maria * smoothstep(0.0130, 0.0118, away) + vec3(0.075, 0.088, 0.105) * exp(-away * 15.0) + vec3(0.030, 0.036, 0.045) * exp(-away * 4.5));
    }
  } else {
#ifdef FOR_REFLECTION
    // Untere Hälfte für die Umgebung der Schiffe: dunkles Meer
    col = mix(horizonColor(d) * 0.55, uBase * 0.24, smoothstep(0.0, 0.35, -rd.y));
#else
    col = horizonColor(d);
#endif
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#ifndef FOR_REFLECTION
  gl_FragColor.rgb *= ditherPacked(gl_FragCoord.xy);
#endif
}
`;

export interface Sky {
  dome: Mesh;
  /** Himmel als Würfel mit Verkleinerungsstufen, für die Spiegelung im Meer */
  cube: CubeTexture;
  /** vorgefiltert für PBR-Materialien; nach bake() neu */
  readonly envMap: Texture;
  /** Himmel für die gesetzte Stimmung neu rechnen */
  bake(): void;
  update(time: number): void;
  dispose(): void;
}

/** detail = Schaumkachel des Meers, gibt den Wolken am Bildschirm feine Fetzen; mood = gemeinsame Farben, moon = Richtung */
export function createSky(renderer: WebGLRenderer, detail: Texture, mood: MoodUniforms, moon: Vector3): Sky {
  const canvas = () => new WebGLRenderTarget(6144, 1024, {
    type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter,
    wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false
  });
  const image = canvas();
  const noise = noiseVolume();
  const geometry = new SphereGeometry(1, 48, 24);
  const uTime = { value: 0 };
  const shared = { uSky: { value: image.texture }, uMoon: { value: moon }, uNight: mood.uNight, uBase: mood.uBase, uWide: mood.uWide, uCore: mood.uCore, uSunAz: mood.uSunAz };
  const material = new ShaderMaterial({
    vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT,
    uniforms: { ...shared, uDetail: { value: detail }, uTime }, side: BackSide, depthWrite: false
  });
  const dome = new Mesh(geometry, material);
  dome.name = 'Himmel';
  dome.frustumCulled = false;
  // zuletzt unter den undurchsichtigen: nur wo sonst nichts ist
  dome.renderOrder = 1000;

  const target = new WebGLCubeRenderTarget(256, {
    type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter
  });
  const reflection = new ShaderMaterial({
    vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, uniforms: shared,
    side: BackSide, depthWrite: false, toneMapped: false, defines: { FOR_REFLECTION: 1 }
  });
  const scene = new Scene();
  const inside = new Mesh(geometry, reflection);
  inside.frustumCulled = false;
  scene.add(inside);
  let env: WebGLRenderTarget | null = null;

  const sky: Sky = {
    dome, cube: target.texture,
    get envMap() { return env!.texture; },
    bake() {
      const baker = new Baker(renderer);
      const raw = canvas();
      baker.bake(raw, SKY_FRAGMENT, { ...mood, uNoise: { value: noise } }, 8);
      baker.bake(image, SMOOTH_FRAGMENT, { uImage: { value: raw.texture } });
      raw.dispose();
      baker.dispose();
      const toneMapping = renderer.toneMapping;
      renderer.toneMapping = NoToneMapping;
      new CubeCamera(0.1, 10, target).update(renderer, scene);
      renderer.toneMapping = toneMapping;
      const pmrem = new PMREMGenerator(renderer);
      const next = pmrem.fromCubemap(target.texture);
      pmrem.dispose();
      env?.dispose();
      env = next;
    },
    update(time) {
      uTime.value = time;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      reflection.dispose();
      noise.dispose();
      image.dispose();
      target.dispose();
      env?.dispose();
    }
  };
  return sky;
}
