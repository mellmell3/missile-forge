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

const DEG = Math.PI / 180;
/** Das Licht steht links vorn, aus Sicht des Abschusses (Blick nach -Z). */
const SUN_AZIMUTH = 31 * DEG;
const SUN_HEIGHT = 9 * DEG;
export const SUN_DIRECTION = new Vector3(
  -Math.sin(SUN_AZIMUTH) * Math.cos(SUN_HEIGHT),
  Math.sin(SUN_HEIGHT),
  -Math.cos(SUN_AZIMUTH) * Math.cos(SUN_HEIGHT)
);

const f = (n: number) => n.toFixed(5);

/** Farbe am Horizont je Richtung. Himmel und Meer benutzen dieselbe, darum gibt es keine Naht. */
export const HORIZON_GLSL = /* glsl */ `
const vec2 SUN_AZ = vec2(${f(-Math.sin(SUN_AZIMUTH))}, ${f(-Math.cos(SUN_AZIMUTH))});
vec3 horizonColor(vec2 d) {
  float c = max(0.0, 0.5 + 0.5 * dot(d, SUN_AZ));
  float c2 = c * c;
  float wide = c2 * c2 * c2;
  float core = pow(c, 46.0);
  return vec3(0.135, 0.163, 0.190) + vec3(0.30, 0.175, 0.085) * wide + vec3(0.46, 0.24, 0.085) * core;
}
`;

/** Streut dunkle Verläufe um weniger als eine Farbstufe, damit keine Streifen entstehen. */
export const DITHER_GLSL = /* glsl */ `
float ditherNoise(vec2 p) {
  return (fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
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
  float edge = 15.0 + (noise(vec3(p.xz * 0.21, 3.1)) - 0.5) * 9.0;
  float cover = 1.0 - smoothstep(edge - 5.0, edge + 2.0, along);
  float base = BASE + 0.75 * (big - 0.35);
  float h = (p.y - base) / (TOP - base);
  if (h < -0.12 || h > 1.0 || cover <= 0.0) return 0.0;
  // Quellen: Verzerrung macht die runden, hängenden Bäuche
  vec3 q = p * vec3(0.62, 0.95, 0.62);
  float warp = noise(q * 0.8 + 4.0) - 0.5;
  float shape = fbm(q + vec3(warp, warp * 1.4, -warp), octaves);
  float profile = smoothstep(-0.12, 0.30, h) * (1.0 - smoothstep(0.72, 1.0, h));
  return clamp((shape - 1.0 + (0.34 + 0.44 * profile) * cover) * 9.0, 0.0, 1.0);
}

/** Klarer Streifen hinter den Wolken */
vec3 clearSky(vec3 rd, float el) {
  vec2 d = normalize(rd.xz);
  vec3 low = horizonColor(d);
  float c = max(0.0, 0.5 + 0.5 * dot(d, SUN_AZ));
  vec3 high = mix(vec3(0.125, 0.150, 0.172), vec3(0.62, 0.56, 0.47), pow(c, 9.0));
  vec3 col = mix(low, high, smoothstep(0.0, 0.13, el));
  // Glut, wo die Sonne hinter dem Dunst steht
  float side = acos(clamp(dot(d, SUN_AZ), -1.0, 1.0));
  float glow = exp(-side * side * 9.0 - pow((el - 0.030) * 24.0, 2.0));
  float heart = exp(-side * side * 60.0 - pow((el - 0.034) * 42.0, 2.0));
  col += vec3(0.80, 0.43, 0.19) * glow + vec3(1.7, 1.0, 0.48) * heart;
  // ferne, flache Wolkenbänke vor der Glut
  float bars = fbm(vec3(d.x * 7.0, el * 95.0, d.y * 7.0), 4);
  float mask = smoothstep(0.50, 0.66, bars) * smoothstep(0.006, 0.025, el);
  col = mix(col, col * 0.34 + vec3(0.045, 0.045, 0.052), mask * 0.8);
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
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float seen = 1.0;
  vec3 sum = vec3(0.0);
  // ohne Normieren: im Scheitel laufen alle Richtungen gleich zusammen
  float toward = dot(rd.xz, SUN_AZ);
  float forward = pow(max(toward, 0.0), 6.0);
  vec3 toSun = normalize(vec3(SUN_AZ.x, 0.05, SUN_AZ.y));

  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jitter) * stepLength;
    vec3 p = rd * t;
    float rho = density(p, 6);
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
    vec3 light = mix(vec3(0.040, 0.049, 0.059), vec3(0.195, 0.220, 0.243), sky) * storm;
    light += vec3(0.64, 0.375, 0.22) * sun * reach * reach * (0.20 + 0.95 * forward);
    // gegenüber der Sonne werden die Wolken von vorn angeleuchtet: heller, silbergrau
    float facing = max(0.2 - 0.8 * toward, 0.0);
    light += vec3(0.125, 0.122, 0.122) * facing * exp(-thick * 1.7) * smoothstep(1.5, 9.0, length(p.xz));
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
  col = mix(col, haze * 0.42 + vec3(0.02, 0.024, 0.03), clamp(rain, 0.0, 1.0) * 0.62);

  // schwache Lichtbündel, die vom hellen Punkt wegstrahlen
  float side = atan(d.x * SUN_AZ.y - d.y * SUN_AZ.x, dot(d, SUN_AZ));
  vec2 fromSun = vec2(side, el - 0.045);
  float ray = atan(fromSun.x, fromSun.y + 0.02);
  float beams = smoothstep(0.45, 0.85, noise(vec3(ray * 7.0, 1.5, 33.0))) * exp(-length(fromSun) * 4.2) * smoothstep(0.05, 0.12, el);
  col += vec3(0.095, 0.064, 0.038) * beams;

  // ganz unten nur noch Dunst: gleiche Farbe wie das ferne Meer
  col = mix(haze, col, smoothstep(0.0, 0.014, el));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

/** Glättet das Korn der versetzten Schritte: Mittel über 3 × 3 Punkte */
const SMOOTH_FRAGMENT = /* glsl */ `
uniform sampler2D uImage;
varying vec2 vUv;
void main() {
  vec2 texel = 0.75 / vec2(textureSize(uImage, 0));
  gl_FragColor = 0.25 * (
    texture2D(uImage, vUv + texel * vec2(-1.0, -1.0)) + texture2D(uImage, vUv + texel * vec2(1.0, -1.0)) +
    texture2D(uImage, vUv + texel * vec2(-1.0, 1.0)) + texture2D(uImage, vUv + texel));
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
#ifndef FOR_REFLECTION
uniform sampler2D uDetail;
uniform float uTime;
#endif
varying vec3 vDir;
${HORIZON_GLSL}
${DITHER_GLSL}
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
    uv += (fine.ga - 0.5) * vec2(0.0045, 0.0110) * amount;
    col = textureLod(uSky, uv, 0.0).rgb * (1.0 + (fine.g - 0.5) * 0.16 * amount);
#else
    col = textureLod(uSky, uv, 0.0).rgb;
#endif
  } else {
#ifdef FOR_REFLECTION
    // Untere Hälfte für die Umgebung der Schiffe: dunkles Meer
    col = mix(horizonColor(d) * 0.55, vec3(0.030, 0.042, 0.050), smoothstep(0.0, 0.35, -rd.y));
#else
    col = horizonColor(d);
#endif
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#ifndef FOR_REFLECTION
  gl_FragColor.rgb += ditherNoise(gl_FragCoord.xy);
#endif
}
`;

export interface Sky {
  dome: Mesh;
  /** Himmel als Würfel mit Verkleinerungsstufen, für die Spiegelung im Meer */
  cube: CubeTexture;
  /** vorgefiltert für PBR-Materialien */
  envMap: Texture;
  update(time: number): void;
  dispose(): void;
}

/** detail = Schaumkachel des Meers, gibt den Wolken am Bildschirm feine Fetzen */
export function createSky(renderer: WebGLRenderer, baker: Baker, detail: Texture): Sky {
  const canvas = () => new WebGLRenderTarget(4096, 768, {
    type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter,
    wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false
  });
  const raw = canvas();
  const image = canvas();
  const noise = noiseVolume();
  baker.bake(raw, SKY_FRAGMENT, { uNoise: { value: noise } }, 8);
  baker.bake(image, SMOOTH_FRAGMENT, { uImage: { value: raw.texture } });
  noise.dispose();
  raw.dispose();

  const geometry = new SphereGeometry(1, 48, 24);
  const uTime = { value: 0 };
  const material = new ShaderMaterial({
    vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT,
    uniforms: { uSky: { value: image.texture }, uDetail: { value: detail }, uTime }, side: BackSide, depthWrite: false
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
    vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, uniforms: { uSky: { value: image.texture } },
    side: BackSide, depthWrite: false, toneMapped: false, defines: { FOR_REFLECTION: 1 }
  });
  const scene = new Scene();
  const inside = new Mesh(geometry, reflection);
  inside.frustumCulled = false;
  scene.add(inside);
  const toneMapping = renderer.toneMapping;
  renderer.toneMapping = NoToneMapping;
  new CubeCamera(0.1, 10, target).update(renderer, scene);
  renderer.toneMapping = toneMapping;
  reflection.dispose();

  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(target.texture);
  pmrem.dispose();

  return {
    dome, cube: target.texture, envMap: env.texture,
    update(time) {
      uTime.value = time;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      image.dispose();
      target.dispose();
      env.dispose();
    }
  };
}
