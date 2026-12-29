/**
 * Blick von hoch oben: Wolkendecke, Meer, Land, Lufthülle und Sterne, gerechnet aus Kugel und Sichtstrahl.
 * Örtlicher Raum: +X Flugrichtung, +Y oben, +Z nach Süden (rechts vom Kurs). Kilometer.
 */
import {
  BackSide, CanvasTexture, Color, DirectionalLight, HemisphereLight, LinearFilter, Matrix3, Matrix4, Mesh, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial,
  SphereGeometry, Vector3, type PerspectiveCamera, type Texture, type WebGLRenderer
} from 'three';
import { landMask } from './land.ts';

const SKY = /* glsl */ `
#define R 6371.0
#define H 8.0
const vec3 BETA = vec3(0.05, 0.112, 0.262);
/** Weg durch die Luft von Höhe h in Richtung mu, in Vielfachen der senkrechten Säule */
float column(float h, float mu) {
  float x = R / H;
  float y = h / H;
  float c = sqrt(1.5708 * (x + y));
  if (mu >= 0.0) return c / (c * mu + 1.0) * exp(-y);
  float x0 = sqrt(max(0.0, 1.0 - mu * mu)) * (x + y);
  return max(0.0, 2.0 * sqrt(1.5708 * x0) * exp(min(6.0, x - x0)) - c / (1.0 - c * mu) * exp(-y));
}
vec3 sunlight(float h, float mu) { return exp(-(BETA + 0.012) * min(90.0, column(h, mu))); }
`;
const FRAGMENT = /* glsl */ `
uniform vec3 uCam;      // Ort der Kamera über Grund: Flugstrecke, Höhe, quer
uniform vec3 uSun;
uniform mat3 uEarth;    // örtlich → erdfest
uniform mat3 uFrame;    // Kamera → örtlich
uniform vec2 uLens;
uniform float uPixel;
uniform float uTime;
uniform float uDeck;    // geschlossene Decke am Startplatz
uniform sampler2D uLand;
varying vec2 vPos;
${SKY}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
/** Lagen von gross nach klein; was kleiner ist als ein Bildpunkt, fällt weg */
float layers(vec2 p, float size, float foot, int count) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < count; i++) {
    float see = smoothstep(0.35, 1.6, size / foot);
    sum += amp * mix(0.5, noise(p / size + float(i) * 17.3), see);
    p = TURN * p;
    size *= 0.44;
    amp *= 0.53;
  }
  return sum;
}
float cloud(vec2 p, float foot, int count) {
  vec2 warp = vec2(noise(p / 310.0 + 3.1), noise(p / 270.0 + 9.7)) - 0.5;
  vec2 q = p + warp * 240.0;
  float big = noise(q / 420.0) * 0.6 + noise(q / 150.0 + 5.0) * 0.4;
  float near = uDeck * exp(-dot(p, p) / 26000.0);
  float cover = mix(0.87 - 0.62 * big, 0.2, near);
  return layers(q * vec2(1.0, 1.25), 46.0, foot, count) - cover;
}
void main() {
  vec3 rd = normalize(uFrame * vec3(vPos * uLens, -1.0));
  float h = uCam.y;
  float mu = rd.y;
  float r = R + h;
  float around = dot(rd, uSun);
  float phase = 0.75 * (1.0 + around * around);
  float disc = r * r * mu * mu - h * (2.0 * R + h);
  vec3 color;
  if (mu < 0.0 && disc > 0.0) {
    float t = h * (2.0 * R + h) / (-r * mu + sqrt(disc));
    vec3 up = vec3(rd.x * t, r + mu * t, rd.z * t) / R;
    float face = max(0.02, -dot(rd, up));
    float foot = t * uPixel / face;
    float day = dot(up, uSun);
    vec3 light = pow(sunlight(0.0, day), vec3(0.42)) * smoothstep(-0.12, 0.05, day);
    vec2 at = vec2(uCam.x + rd.x * t, uCam.z + rd.z * t);

    // Grund: Land mit zerklüfteter Küste, sonst Meer
    vec3 e = uEarth * up;
    vec2 map = vec2(atan(e.y, e.x) / 6.28319 + 0.5, 0.5 + asin(clamp(e.z, -1.0, 1.0)) / 3.14159);
    float shore = texture2D(uLand, map).r + (layers(at, 90.0, foot, 5) - 0.48) * 0.75;
    float land = smoothstep(0.42, 0.52, shore);
    float lat = abs(asin(clamp(e.z, -1.0, 1.0)));
    float dry = smoothstep(0.14, 0.3, lat) * smoothstep(0.72, 0.5, lat) * smoothstep(0.35, 0.6, noise(at / 700.0 + 2.0) + 0.12);
    float rough = layers(at + 40.0, 60.0, foot, 5);
    vec3 soil = mix(vec3(0.036, 0.062, 0.03), vec3(0.24, 0.175, 0.105), dry) * (0.55 + rough);
    soil = mix(soil, vec3(0.7), smoothstep(1.1, 1.25, lat + rough * 0.2));
    vec3 deep = vec3(0.007, 0.021, 0.04);
    vec3 mirror = reflect(rd, up);
    float shine = max(0.0, dot(mirror, uSun));
    vec3 sea = deep * (0.7 + day) + (pow(shine, 60.0) * 0.5 + pow(shine, 7.0) * 0.045) * light;
    vec3 base = mix(sea, soil * (day * 1.1 + 0.06) * light, land);

    // Wolken: Licht aus dem Unterschied zur sonnennahen Seite
    vec2 toSun = normalize(uSun.xz + 1e-4);
    float d = cloud(at, foot, 8);
    float lift = max(0.7, foot * 1.5);
    float side = cloud(at + toSun * lift, foot, 7) - d;
    float wide = cloud(at + toSun * 9.0, max(foot, 3.0), 4) - cloud(at, max(foot, 3.0), 4);
    float veil = smoothstep(-0.02 * smoothstep(2.0, 14.0, foot), mix(0.13, 0.3, smoothstep(1.5, 14.0, foot)), d);
    float glow = clamp(0.6 + d * 0.5 - side * 2.9 - wide * 1.1, 0.1, 1.2);
    vec3 white = (vec3(0.86, 0.87, 0.88) * glow * (0.12 + 0.95 * max(0.0, day)) * light + vec3(0.055, 0.075, 0.1) * smoothstep(-0.1, 0.4, day));
    // Schatten der Wolken auf dem Grund
    float dim = smoothstep(0.0, 0.2, cloud(at + toSun * 5.0, max(foot, 1.0), 6));
    base *= 1.0 - 0.6 * dim;
    base = mix(base, white, veil * 0.97);

    // Luft davor
    float tau = max(0.0, column(0.0, face) - column(h, -mu));
    vec3 through = exp(-BETA * tau);
    color = base * through + light * (1.0 - through) * phase * 0.34 * smoothstep(-0.1, 0.25, day + 0.1);
  } else {
    float tau = column(h, mu);
    vec3 through = exp(-BETA * tau);
    // tiefster Punkt des Strahls: dort entscheidet sich, ob Tag ist
    float s = max(0.0, -r * mu);
    vec3 low = vec3(rd.x * s, r + mu * s, rd.z * s);
    float day = dot(normalize(low), uSun);
    float hm = max(0.0, length(low) - R);
    vec3 light = sunlight(min(hm, 30.0), day) * smoothstep(-0.14, 0.04, day);
    color = light * (1.0 - through) * phase * 0.34;
    // Sterne, nur wo der Himmel schwarz ist
    vec2 grid = vec2(atan(rd.z, rd.x) * 90.0, rd.y * 90.0);
    vec2 cell = floor(grid);
    float one = hash(cell + 31.0);
    vec2 spot = vec2(hash(cell + 3.0), hash(cell + 8.0)) * 0.7 + 0.15;
    float star = step(0.93, one) * smoothstep(0.09, 0.02, length((grid - cell - spot) * vec2(sqrt(max(0.05, 1.0 - rd.y * rd.y)), 1.0)));
    color += star * (one - 0.93) * 6.0 * exp(-tau * 14.0);
    vec3 rays = sunlight(h, uSun.y);
    color += rays * (smoothstep(0.99994, 0.99998, around) * 60.0 + pow(max(0.0, around), 900.0) * 1.6 + pow(max(0.0, around), 60.0) * 0.07);
  }
  gl_FragColor = vec4(max(color, 0.0) * 3.1, 1.0);
}`;
const VERTEX = /* glsl */ `
varying vec2 vPos;
void main() {
  vPos = position.xy;
  gl_Position = vec4(position.xy, 0.99999, 1.0);
}`;

export interface Heights {
  scene: Scene;
  /** Richtung zur Sonne, örtlich */
  sun: Vector3;
  /** Bodenspur: Startplatz (Länge, Breite in rad) und Bahnwinkel seither */
  over(longitude: number, latitude: number, along: number): void;
  /** km: Strecke über Grund und Höhe der Rakete; offset = Kamera minus Rakete in Metern */
  update(range: number, height: number, offset: Vector3, camera: PerspectiveCamera, time: number): void;
  resize(height: number): void;
  dispose(): void;
}

export function createHeights(renderer: WebGLRenderer): Heights {
  const scene = new Scene();
  const map = new CanvasTexture(landMask());
  map.minFilter = map.magFilter = LinearFilter;
  map.generateMipmaps = false;
  const uniforms = {
    uCam: { value: new Vector3(0, 3, 0) }, uSun: { value: new Vector3(0, 1, 0) }, uEarth: { value: new Matrix3() }, uFrame: { value: new Matrix3() },
    uLens: { value: { x: 1, y: 1 } }, uPixel: { value: 0.001 }, uTime: { value: 0 }, uDeck: { value: 1 }, uLand: { value: map }
  };
  const back = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthWrite: false, depthTest: false }));
  back.frustumCulled = false;
  back.renderOrder = -10;
  scene.add(back);

  const light = new DirectionalLight(0xffffff, 4.2);
  const glow = new HemisphereLight();
  scene.add(light, light.target, glow);

  // Spiegelungen: unten die helle Erde, oben Himmel oder Schwärze
  const bake = (top: number, low: number, horizon: number): Texture => {
    const dome = new Mesh(new SphereGeometry(10, 32, 24), new ShaderMaterial({
      side: BackSide, uniforms: { uTop: { value: new Color(top) }, uLow: { value: new Color(low) }, uEdge: { value: new Color(horizon) } },
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uTop;\nuniform vec3 uLow;\nuniform vec3 uEdge;\nvarying vec3 vDir;\nvoid main() { float y = normalize(vDir).y; gl_FragColor = vec4(mix(y > 0.0 ? uTop : uLow, uEdge, exp(-abs(y) * (y > 0.0 ? 9.0 : 3.0))), 1.0); }'
    }));
    const small = new Scene();
    small.add(dome);
    const maker = new PMREMGenerator(renderer);
    const { texture } = maker.fromScene(small, 0.02);
    maker.dispose();
    dome.geometry.dispose();
    dome.material.dispose();
    return texture;
  };
  const skies = [bake(0x35608f, 0xaeb6bd, 0xc9d4dc), bake(0x000001, 0x6f87a0, 0x8fb4d8)] as const;

  const sun = uniforms.uSun.value;
  const turn = new Matrix4();
  const [x, y, z] = [new Vector3(), new Vector3(), new Vector3()];
  let tall = 720;
  return {
    scene, sun,
    over(longitude, latitude, along) {
      const [cl, sl, cb, sb] = [Math.cos(longitude), Math.sin(longitude), Math.cos(latitude), Math.sin(latitude)];
      // Start genau nach Osten: Bahn durch «oben» und «Osten» am Startplatz
      const up = z.set(cb * cl, cb * sl, sb).clone();
      const east = x.set(-sl, cl, 0).clone();
      y.copy(up).multiplyScalar(Math.cos(along)).addScaledVector(east, Math.sin(along));
      x.copy(east).multiplyScalar(Math.cos(along)).addScaledVector(up, -Math.sin(along));
      z.crossVectors(x, y);
      uniforms.uEarth.value.setFromMatrix4(turn.makeBasis(x, y, z));
    },
    update(range, height, offset, camera, time) {
      uniforms.uCam.value.set(range + offset.x / 1000, Math.max(2.42, height + offset.y / 1000), offset.z / 1000);
      uniforms.uFrame.value.setFromMatrix4(camera.matrixWorld);
      const f = Math.tan((camera.fov * Math.PI) / 360);
      uniforms.uLens.value.x = f * camera.aspect;
      uniforms.uLens.value.y = f;
      uniforms.uPixel.value = (2 * f) / tall;
      uniforms.uTime.value = time;
      const thin = Math.min(1, height / 60);
      light.position.copy(sun).multiplyScalar(500);
      light.intensity = 3.6 + 1.2 * thin;
      light.color.setRGB(1, 0.93 + 0.05 * thin, 0.84 + 0.12 * thin);
      glow.color.setRGB(0.34, 0.5, 0.72).multiplyScalar(1 - thin);
      glow.groundColor.setRGB(0.62, 0.7, 0.8);
      glow.intensity = 1.5 - 0.75 * thin;
      scene.environment = skies[height > 45 ? 1 : 0];
      scene.environmentIntensity = height > 45 ? 0.75 : 0.85;
    },
    resize(height) { tall = height; },
    dispose() {
      back.geometry.dispose();
      back.material.dispose();
      map.dispose();
      skies.forEach((t) => t.dispose());
    }
  };
}
