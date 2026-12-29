/**
 * Teilchenspeicher: bewegt, sortiert und zeichnet alle Rauch-, Feuer-, Gischt- und Funkenbilder
 * in einem einzigen Zeichenaufruf. Kein Speicherverbrauch pro Bild.
 */
import {
  AddEquation, BufferAttribute, Color, CustomBlending, DynamicDrawUsage, InstancedBufferGeometry,
  InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type Camera
} from 'three';
import { FILL, FLAME, GRID, WISP, type FxTextures } from './fx-atlas.ts';

export const CAPACITY = 1800;
/** «Felder» ohne Atlasbild */
export const SPARK = 16;
export const GLOW = 17;

/** Wind: 6 m/s */
const WIND = new Vector3(0.9, 0, 0.4).normalize().multiplyScalar(6);
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3();
const ACROSS = new Vector3();

/** Ein Teilchen, wie es erzeugt wird. Wird wiederverwendet: reset() → Felder setzen → add(). */
export interface Seed {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Alter beim Start; negativ = wartet noch */
  age: number;
  life: number;
  /** halbe Breite in Metern, am Anfang und am Ende; grow = wie schnell (1/s) */
  size: number; sizeEnd: number; grow: number;
  rot: number; spin: number;
  /** Luftwiderstand (1/s) gegenüber dem Wind, wind = Anteil des Windes */
  drag: number; wind: number;
  /** Beschleunigung nach oben (m/s²) */
  lift: number;
  /** Verwirbelung (m/s²) */
  swirl: number;
  tile: number;
  /** Temperatur 0…1.3 und Abkühlung (1/s) */
  heat: number; cool: number;
  alpha: number;
  /** Einblenden in Sekunden, Ausblenden ab diesem Lebensanteil */
  fadeIn: number; fadeOut: number;
  /** Zerfall am Anfang und am Ende, 0…1 */
  erode: number; erodeEnd: number;
  r: number; g: number; b: number;
  /** 0 = deckend, 1 = nur Licht */
  glow: number;
  /** Verformung des Bildes */
  warp: number;
  /** Längsachse; Länge = axis + axisSize · Grösse + axisSpeed · Tempo (dann entlang der Flugrichtung) */
  ax: number; ay: number; az: number;
  axis: number; axisSize: number; axisSpeed: number;
  /** 0 = egal, 1 = bleibt über dem Wasser, 2 = verschwindet im Wasser */
  water: number;
}
const FIELDS = [
  'x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 'size', 'sizeEnd', 'grow', 'rot', 'spin', 'drag', 'wind', 'lift',
  'swirl', 'tile', 'heat', 'cool', 'alpha', 'fadeIn', 'fadeOut', 'erode', 'erodeEnd', 'r', 'g', 'b', 'glow', 'warp',
  'ax', 'ay', 'az', 'axis', 'axisSize', 'axisSpeed', 'water'
] as const satisfies readonly (keyof Seed)[];
const DEFAULTS: Seed = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 1, sizeEnd: 1, grow: 1, rot: 0, spin: 0, drag: 0, wind: 0, lift: 0,
  swirl: 0, tile: 0, heat: 0, cool: 0, alpha: 1, fadeIn: 0, fadeOut: 0.6, erode: 0, erodeEnd: 0, r: 1, g: 1, b: 1, glow: 0, warp: 0.1,
  ax: 0, ay: 0, az: 0, axis: 0, axisSize: 0, axisSpeed: 0, water: 0
};

// Plätze im Speicher; die ersten 37 wie FIELDS, dazu Zufallszahl und Licht (Sonne, Himmel)
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, SIZE = 8, SIZE_END = 9, GROW = 10, ROT = 11, SPIN = 12,
  DRAG = 13, WINDY = 14, LIFT = 15, SWIRL = 16, TILE = 17, HEAT = 18, COOL = 19, ALPHA = 20, FADE_IN = 21, FADE_OUT = 22,
  ERODE = 23, ERODE_END = 24, R = 25, G = 26, B = 27, GLOWING = 28, WARP = 29, AX = 30, AY = 31, AZ = 32, AXIS = 33,
  AXIS_SIZE = 34, AXIS_SPEED = 35, WATER = 36, RANDOM = 37, SUNLIT = 38, SKYLIT = 39, STRIDE = 40;
/** Werte pro Teilchen auf der Grafikkarte */
const OUT = 22;
/** Schattengitter: Zellen in Metern, Seitenlänge (Zweierpotenz, wiederholt sich) */
const CELL = 2.5;
const CELLS = 128;
/** Verdeckungsgitter über das Bild */
const COLS = 64;
const ROWS = 48;
/** Höher kommt keine Welle */
const WAVE_TOP = 1.6;

export interface Lighting {
  direction: Vector3;
  sun: Color;
  sky: Color;
  ground: Color;
  /** zwei Blitzlichter: Ort und Farbe (schon mit Stärke) */
  flashAt: [Vector3, Vector3];
  flash: [Color, Color];
}

const VERTEX = /* glsl */ `
attribute vec4 aPlace;   // Ort, halbe Breite
attribute vec4 aAxis;    // Längsachse (halbe Länge), Drehung
attribute vec4 aColor;   // Farbe, Deckung
attribute vec4 aLook;    // Feld, Temperatur, Zerfall, Leuchtanteil
attribute vec4 aMore;    // Wasserhöhe, Zufall, Verformung, Alter 0…1
attribute vec2 aShade;   // wie viel Sonne und Himmel durch die anderen Ballen dringt
uniform vec3 uSunDir, uSun, uSky, uGround;
uniform vec3 uFlashAt[2], uFlash[2];
#ifdef USE_FOG
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear, fogFar;
  #endif
#endif
varying vec2 vPos;
varying vec4 vColor;
varying vec4 vLook;
varying vec4 vMore;
varying vec3 vRight, vLeft, vTop, vBottom, vFront, vBack;
varying vec3 vDepth;     // Nebel, Höhe über Wasser, Nähe (0 = direkt vor der Kamera)

vec3 fromSky(float y) { return mix(uGround, uSky * mix(0.3, 1.0, aShade.y), smoothstep(-0.9, 1.0, y)) * 0.2; }
void main() {
  vec3 center = aPlace.xyz;
  float size = aPlace.w;
  vec3 toEye = cameraPosition - center;
  float dist = length(toEye);
  vec3 front = toEye / max(dist, 1e-4);
  bool spark = aLook.x > 15.5 && aLook.x < 16.5;

  // Aufrecht zur Welt statt zur Kamera, sonst rollt der Rauch mit der Rakete mit
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 right = cross(vec3(0.0, 1.0, 0.0), front);
  right = normalize(mix(right, camRight, smoothstep(0.93, 0.995, abs(front.y))));
  vec3 up = cross(front, right);
  float along = size;
  vec3 axis = aAxis.xyz - front * dot(aAxis.xyz, front);
  float axisLength = length(axis);
  if (axisLength > 1e-3) {
    // mit der Länge allmählich zur Achse drehen
    up = axis / axisLength;
    right = cross(up, front);
    along = size + axisLength;
  }
  float c = cos(aAxis.w), s = sin(aAxis.w);
  vec3 r = right * c + up * s;
  vec3 u = up * c - right * s;

  float alpha = aColor.a;
  float close = 1.0;
  if (spark) {
    // Funken nie schmaler als etwa ein Bildpunkt, dafür schwächer
    float least = dist * 0.0015 / projectionMatrix[1][1];
    alpha *= min(1.0, size / least);
    size = max(size, least);
    along = max(along, least);
  } else if (aLook.x < 15.5) {
    // Kurz vor der Kamera auflösen; der Blitz (GLOW) darf dagegen das ganze Bild füllen
    // (Schwaden und Gischt früher, sie kosten sonst viel Fläche)
    float far = aLook.x > 6.5 && aLook.x < 15.5 ? 1.5 : 1.1;
    close = smoothstep(far, far * 3.1, dist / max(size, along * 0.6));
    alpha *= min(1.0, close * 2.5);
  }
  vec3 world = center + r * position.x * size + u * position.y * along;
  vec4 view = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * view;
  // Etwas nach vorne ziehen, damit Schiffswände die Ballen nicht gerade abschneiden
  float pull = min(size * 0.6, dist * 0.4);
  vec4 near = projectionMatrix * vec4(view.xyz * (1.0 - pull / max(dist, 1e-3)), 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
  if (alpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  vPos = position.xy;
  vColor = vec4(aColor.rgb, alpha);
  vLook = aLook;
  vMore = aMore;
  float fog = 0.0;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      fog = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
    #else
      fog = smoothstep(fogNear, fogFar, dist);
    #endif
  #endif
  vDepth = vec3(fog, (world.y - aMore.x) / clamp(size * 0.45, 0.15, 5.0), close);

  // Licht aus den sechs Richtungen des Bildes
  vec3 l = vec3(dot(uSunDir, r), dot(uSunDir, u), dot(uSunDir, front));
  vec3 p = max(l, 0.0), n = max(-l, 0.0);
  p *= p; n *= n;
  vec3 sun = uSun * aShade.x;
  // gegen die Sonne streut Rauch stärker nach vorne
  float through = n.z * (1.0 + 0.5 * n.z);
  vRight = sun * p.x + fromSky(r.y);
  vLeft = sun * n.x + fromSky(-r.y);
  vTop = sun * p.y + fromSky(u.y);
  vBottom = sun * n.y + fromSky(-u.y);
  vFront = sun * p.z + fromSky(front.y);
  vBack = sun * through + fromSky(-front.y);
  for (int i = 0; i < 2; i++) {
    vec3 d = uFlashAt[i] - center;
    float q = dot(d, d) + size * size + 1.0;
    d /= sqrt(q);
    l = vec3(dot(d, r), dot(d, u), dot(d, front));
    p = max(l, 0.0) + 0.12; n = max(-l, 0.0) + 0.12;
    vec3 e = uFlash[i] / q;
    vRight += e * p.x; vLeft += e * n.x; vTop += e * p.y; vBottom += e * n.y; vFront += e * p.z; vBack += e * n.z;
  }
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uLight, uDetail, uNoise;
#ifdef USE_FOG
  uniform vec3 fogColor;
#endif
varying vec2 vPos;
varying vec4 vColor;
varying vec4 vLook;
varying vec4 vMore;
varying vec3 vRight, vLeft, vTop, vBottom, vFront, vBack;
varying vec3 vDepth;

/** Glut: dunkelrot → orange → gelb → weiss */
vec3 ember(float t) {
  t = clamp(t, 0.0, 1.35);
  return 5.0 * t * t * vec3(1.0, min(0.9, 0.1 + 0.42 * t), min(0.8, 0.01 + 0.17 * t * t * t));
}
void main() {
  float cover, light = vLook.w;
  vec3 color, fire = vec3(0.0);
  if (vLook.x < 15.5) {
    vec4 swirl = texture2D(uNoise, vPos * 0.21 + vMore.y * vec2(7.13, 3.71) + vMore.w * vec2(0.05, -0.11));
    vec4 fray = texture2D(uNoise, vPos * 0.83 + vMore.y * vec2(3.17, 9.41) + vMore.w * vec2(-0.09, -0.17));
    vec2 q = clamp(vPos + (swirl.rg - 0.5) * vMore.z + (fray.rg - 0.5) * 0.20, -0.985, 0.985) * 0.5 + 0.5;
    float tile = floor(vLook.x + 0.5);
    vec2 uv = (vec2(mod(tile, ${GRID}.0), floor(tile / ${GRID}.0)) + q) / ${GRID}.0;
    vec4 a = texture2D(uLight, uv);
    // Zerfall frisst zuerst dünne Stellen und Lücken im Rauschen; ganz nahe Ballen zerfallen auch
    float erode = mix(0.9, vLook.z * 0.92, vDepth.z);
    float worn = a.a * mix(1.0, 0.25 + 1.1 * swirl.a, min(1.0, 0.18 + erode * 1.6));
    // ausgefranster Rand statt glatter Kugel
    worn *= mix(0.42 + 1.15 * fray.a, 1.0, smoothstep(0.35, 0.95, a.a));
    // Schwaden bleiben auch innen durchscheinend, Ballen werden schnell dicht
    float soft = tile > 6.5 && tile < 11.5 ? 0.95 : mix(0.78, 0.96, 1.0 - smoothstep(0.05, 0.35, vColor.g));
    cover = smoothstep(erode, erode + mix(mix(1.0, soft, vDepth.z), 0.34, vLook.z), worn);
    cover *= smoothstep(0.0, 1.0, vDepth.y);
    // Leere Ränder früh verlassen
    if (cover * vColor.a < 0.004) discard;
    vec4 b = texture2D(uDetail, uv);
    vec3 lit = vRight * a.r + vLeft * a.g + vTop * a.b + vBottom * b.r + vFront * b.g + vBack * b.b;
    // in dünnem Rauch scheint das Licht durch, Ritzen sind nie ganz schwarz
    // Russ schluckt fast alles: ohne diesen Ausgleich sähe man lauter schwarze Kugeln mit hellem Rand
    float soot = 1.0 - smoothstep(0.05, 0.35, vColor.g);
    lit = mix(lit, (vRight + vLeft + vTop + vBottom + vFront + vBack) * mix(0.17, 0.21, soot), mix(0.30, 0.62, soot));
    color = vColor.rgb * lit * mix(1.18, 0.58, b.a);
    float h = vLook.y;
    if (h > 0.01) {
      // Kuppen kühlen zuerst ab und werden zu Russ, in den Ritzen glüht es weiter
      float t = h * 1.45 - (1.0 - b.a) * (1.15 - 0.62 * h) - 0.06;
      t += (swirl.b - 0.4) * 0.22 * h;
      fire = ember(t);
      color *= mix(1.0, 0.3, clamp(t * 1.4, 0.0, 1.0));
    }
  } else if (vLook.x < 16.5) {
    // Funke: heller Kopf, dünner Schweif
    float w = 1.0 - vPos.x * vPos.x;
    float l = 1.0 - abs(vPos.y);
    cover = w * w * min(1.0, l * 1.6) * step(0.0, vDepth.y + 0.4);
    color = vColor.rgb * (ember(vLook.y) + (vTop + vFront) * (1.0 - light));
  } else {
    // Lichtschein
    float d = min(1.0, length(vPos));
    float k = 1.0 - d;
    cover = k * k * (0.35 + 0.65 * k);
    color = vColor.rgb * vLook.y;
  }
  cover *= vColor.a;
  if (cover < 0.002) discard;
  float clear = 1.0 - vDepth.x;
  color = (color + fire) * clear;
  #ifdef USE_FOG
    color += fogColor * vDepth.x * (1.0 - light);
  #endif
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * cover, cover * (1.0 - light));
}`;

export class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Vorlage für add() */
  readonly seed: Seed = { ...DEFAULTS };
  count = 0;
  /** wie stark der Wind weht: 1 = draussen, in der Halle steht der Rauch fast */
  gale = 1;
  private readonly data = new Float32Array(CAPACITY * STRIDE);
  private readonly out = new Float32Array(CAPACITY * OUT);
  private readonly buffer = new InstancedInterleavedBuffer(this.out, OUT, 1);
  private readonly keys = new Uint32Array(CAPACITY);
  private readonly swap = new Uint32Array(CAPACITY);
  private readonly bins = new Uint32Array(256);
  private readonly forward = new Vector3();
  private readonly shadow = new Float32Array(CELLS * CELLS);
  private readonly veil = new Float32Array(COLS * ROWS);
  private readonly lighting: Lighting;
  private readonly random: () => number;
  private cursor = 0;

  private readonly level: (x: number, z: number, time: number) => number;

  constructor(textures: FxTextures, lighting: Lighting, random: () => number, level: (x: number, z: number, time: number) => number) {
    this.random = random;
    this.level = level;
    this.lighting = lighting;
    const geometry = new InstancedBufferGeometry();
    // Achteck statt Quadrat: spart in den Ecken ein Sechstel der Fläche
    const k = Math.tan(Math.PI / 8);
    const ring = [1, k, k, 1, -k, 1, -1, k, -1, -k, -k, -1, k, -1, 1, -k];
    const corners = new Float32Array(8 * 3);
    for (let i = 0; i < 8; i++) corners.set([ring[i * 2]!, ring[i * 2 + 1]!, 0], i * 3);
    geometry.setAttribute('position', new BufferAttribute(corners, 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
    this.buffer.setUsage(DynamicDrawUsage);
    ['aPlace', 'aAxis', 'aColor', 'aLook', 'aMore', 'aShade'].forEach((name, i) =>
      geometry.setAttribute(name, new InterleavedBufferAttribute(this.buffer, i < 5 ? 4 : 2, i * 4)));
    geometry.instanceCount = 0;

    const uniforms = UniformsUtils.clone(UniformsLib.fog) as ShaderMaterial['uniforms'];
    Object.assign(uniforms, {
      uLight: { value: textures.light }, uDetail: { value: textures.detail }, uNoise: { value: textures.noise },
      uSunDir: { value: lighting.direction }, uSun: { value: lighting.sun }, uSky: { value: lighting.sky }, uGround: { value: lighting.ground },
      uFlashAt: { value: lighting.flashAt }, uFlash: { value: lighting.flash }
    });
    const material = new ShaderMaterial({
      name: 'FxParticles', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, fog: true,
      transparent: true, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'fx-particles';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 20;
  }

  /** Vorlage auf Anfang */
  reset(): Seed {
    return Object.assign(this.seed, DEFAULTS);
  }

  /** Legt ein Teilchen nach der Vorlage an. Ist alles belegt, weicht das am weitesten abgelaufene. */
  add(): void {
    let slot = this.count;
    if (slot < CAPACITY) this.count++;
    else slot = this.oldest();
    const d = this.data;
    const o = slot * STRIDE;
    const s = this.seed;
    for (let i = 0; i < FIELDS.length; i++) d[o + i] = s[FIELDS[i]!];
    d[o + RANDOM] = this.random();
    d[o + SUNLIT] = d[o + SKYLIT] = -1;
  }

  private oldest(): number {
    // Stichprobe reicht und bleibt auch bei Hunderten neuer Teilchen billig
    let best = 0;
    let most = -1;
    for (let i = 0; i < 48; i++) {
      this.cursor = (this.cursor + 37) % CAPACITY;
      const o = this.cursor * STRIDE;
      const part = this.data[o + AGE]! / this.data[o + LIFE]!;
      if (part > most) { most = part; best = this.cursor; }
    }
    return best;
  }

  clear(): void {
    this.count = 0;
    this.mesh.geometry.instanceCount = 0;
  }

  update(time: number, dt: number): void {
    if (dt <= 0) return;
    const d = this.data;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      const age = (d[o + AGE]! += dt);
      if (age >= d[o + LIFE]!) {
        this.remove(i--);
        continue;
      }
      if (age <= 0) continue;
      const step = Math.min(dt, age);
      const slow = Math.exp(-d[o + DRAG]! * step);
      const wind = d[o + WINDY]! * this.gale;
      let vx = d[o + VX]!;
      let vy = d[o + VY]!;
      let vz = d[o + VZ]!;
      vx = WIND.x * wind + (vx - WIND.x * wind) * slow;
      vy = vy * slow + d[o + LIFT]! * step;
      vz = WIND.z * wind + (vz - WIND.z * wind) * slow;
      const swirl = d[o + SWIRL]!;
      if (swirl > 0) {
        // Wirbelfeld aus wenigen Wellen, gröber bei grossen Ballen
        const f = 1.9 / (d[o + SIZE_END]! + 1);
        const p = d[o + RANDOM]! * 2.5;
        const a = d[o + X]! * f, b = d[o + Y]! * f - time * 0.9, c = d[o + Z]! * f;
        vx += Math.sin(b + 1.7 * c + p) * swirl * step;
        vy += Math.sin(c + 1.3 * a + p) * swirl * 0.7 * step;
        vz += Math.sin(a + 1.5 * b + p) * swirl * step;
      }
      d[o + VX] = vx; d[o + VY] = vy; d[o + VZ] = vz;
      const x = (d[o + X]! += vx * step);
      const y = (d[o + Y]! += vy * step);
      const z = (d[o + Z]! += vz * step);
      d[o + ROT]! += d[o + SPIN]! * step;
      const water = d[o + WATER]!;
      if (water > 0) {
        const size = this.sizeOf(o, age);
        const reach = water === 1 ? size * 0.45 : -size * 0.3;
        if (y - reach < WAVE_TOP) {
          const gap = y - reach - this.level(x, z, time);
          if (gap < 0) {
            if (water === 2 && vy < 0) { this.remove(i--); continue; }
            if (water === 1) {
              d[o + Y]! -= gap * Math.min(1, step * 20);
              if (vy < 0) d[o + VY] = vy * 0.5;
            }
          }
        }
      }
    }
  }

  /**
   * Gegenseitige Schatten: Teilchen von der Lichtseite her in ein flaches Gitter legen und dabei
   * ablesen, wie viel davor schon liegt. Einmal für die Sonne, einmal für den Himmel, geglättet.
   */
  private shade(dt: number): void {
    const ease = 1 - Math.exp(-dt * 8);
    this.cast(this.lighting.direction, SUNLIT, ease);
    this.cast(UP, SKYLIT, ease);
  }

  private cast(dir: Vector3, slot: number, ease: number): void {
    const d = this.data;
    const grid = this.shadow;
    grid.fill(0);
    // Zwei Achsen quer zum Licht
    const e1 = SIDE.set(dir.z, 0, -dir.x);
    if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0);
    e1.normalize();
    const e2 = ACROSS.crossVectors(dir, e1);
    const keys = this.keys;
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      if (d[o + AGE]! < 0 || d[o + TILE]! > 15) continue;
      const depth = d[o + X]! * dir.x + d[o + Y]! * dir.y + d[o + Z]! * dir.z;
      keys[n++] = (Math.max(0, Math.min(65535, 32768 - depth * 8)) << 16) | i;
    }
    const order = this.sort(n);
    const mask = CELLS - 1;
    for (let k = 0; k < n; k++) {
      const o = (order[k]! & 0xffff) * STRIDE;
      const age = d[o + AGE]!;
      const size = this.sizeOf(o, age);
      const x = d[o + X]!, y = d[o + Y]!, z = d[o + Z]!;
      const u = (x * e1.x + y * e1.y + z * e1.z) / CELL;
      const v = (x * e2.x + y * e2.y + z * e2.z) / CELL;
      const r = (size * 0.8) / CELL;
      const h = r * 0.5;
      const tau = (2 * this.dark(u, v) + this.dark(u + h, v) + this.dark(u - h, v) + this.dark(u, v + h) + this.dark(u, v - h)) / 6;
      const lit = 0.03 + 0.97 * Math.exp(-tau);
      const old = d[o + slot]!;
      d[o + slot] = old < 0 ? lit : old + (lit - old) * ease;
      // Eigener Schatten für alle dahinter
      const part = age / d[o + LIFE]!;
      const thick = d[o + ALPHA]! * (1 - part * part) * (1 - d[o + GLOWING]!) * 0.8;
      if (r < 0.7) {
        grid[((Math.floor(v) & mask) * CELLS) + (Math.floor(u) & mask)]! += thick * r * r * 2;
        continue;
      }
      const r2 = r * r;
      for (let b = Math.ceil(v - r); b <= v + r; b++) {
        const row = (b & mask) * CELLS;
        const db = (b - v) * (b - v);
        for (let a = Math.ceil(u - r); a <= u + r; a++) {
          const q = 1 - (db + (a - u) * (a - u)) / r2;
          if (q > 0) grid[row + (a & mask)]! += thick * Math.min(1, q * 2);
        }
      }
    }
  }

  private dark(u: number, v: number): number {
    return this.shadow[(Math.floor(v) & (CELLS - 1)) * CELLS + (Math.floor(u) & (CELLS - 1))]!;
  }

  private sizeOf(o: number, age: number): number {
    const d = this.data;
    const end = d[o + SIZE_END]!;
    return end + (d[o + SIZE]! - end) * Math.exp(-d[o + GROW]! * age);
  }

  private remove(i: number): void {
    const last = --this.count;
    if (i !== last) this.data.copyWithin(i * STRIDE, last * STRIDE, (last + 1) * STRIDE);
  }

  /** Sortiert von hinten nach vorne und füllt den Zwischenspeicher der Grafikkarte. */
  write(time: number, dt: number, camera: Camera): void {
    if (dt > 0) this.shade(dt);
    const d = this.data;
    const eye = camera.matrixWorld.elements;
    const ex = eye[12]!, ey = eye[13]!, ez = eye[14]!;
    const f = this.forward.set(-eye[8]!, -eye[9]!, -eye[10]!).normalize();
    let live = 0;
    // Schlüssel: Tiefe (logarithmisch, 16 Bit, fern zuerst) und Platz (16 Bit)
    const keys = this.keys;
    for (let i = 0; i < this.count; i++) {
      const o = i * STRIDE;
      const age = d[o + AGE]!;
      if (age < 0) continue;
      const depth = (d[o + X]! - ex) * f.x + (d[o + Y]! - ey) * f.y + (d[o + Z]! - ez) * f.z;
      const reach = this.sizeOf(o, age) + d[o + AXIS]! + d[o + AXIS_SIZE]! * d[o + SIZE_END]! + d[o + AXIS_SPEED]! * 60;
      if (depth < -reach) continue;
      const key = 65535 - Math.min(65535, Math.log2(Math.max(0, depth) + 1) * 4600);
      keys[live++] = ((key | 0) << 16) | i;
    }
    const order = this.sort(live);
    const out = this.out;
    const shown = this.cull(order, live, camera);
    let w = -OUT;
    for (let n = shown; n < live; n++) {
      const o = (order[n]! & 0xffff) * STRIDE;
      w += OUT;
      const age = d[o + AGE]!;
      const life = d[o + LIFE]!;
      const part = age / life;
      // die Bilder vor FLAME füllen ihr Feld stärker aus, siehe FILL
      const size = this.sizeOf(o, age) * (d[o + TILE]! < FLAME ? FILL : 1);
      const x = d[o + X]!, y = d[o + Y]!, z = d[o + Z]!;
      let ax = d[o + AX]!, ay = d[o + AY]!, az = d[o + AZ]!;
      const bySpeed = d[o + AXIS_SPEED]!;
      const long = d[o + AXIS]! + d[o + AXIS_SIZE]! * size;
      if (bySpeed > 0) {
        ax = d[o + VX]! * bySpeed; ay = d[o + VY]! * bySpeed; az = d[o + VZ]! * bySpeed;
      } else {
        ax *= long; ay *= long; az *= long;
      }
      const fadeIn = d[o + FADE_IN]!;
      const fadeOut = d[o + FADE_OUT]!;
      let alpha = d[o + ALPHA]!;
      let erode = d[o + ERODE]! + (d[o + ERODE_END]! - d[o + ERODE]!) * part;
      if (age < fadeIn) {
        // Ballen wachsen aus Fetzen heran; halb durchsichtige Glut sähe grau aus
        if (d[o + TILE]! < WISP) erode += (0.9 - erode) * (1 - age / fadeIn);
        else alpha *= age / fadeIn;
      }
      if (part > fadeOut) { const q = (1 - part) / (1 - fadeOut); alpha *= q * (2 - q); }
      if (alpha < 0.012) { w -= OUT; continue; }
      out[w] = x; out[w + 1] = y; out[w + 2] = z; out[w + 3] = size;
      out[w + 4] = ax; out[w + 5] = ay; out[w + 6] = az; out[w + 7] = d[o + ROT]!;
      out[w + 8] = d[o + R]!; out[w + 9] = d[o + G]!; out[w + 10] = d[o + B]!; out[w + 11] = alpha;
      out[w + 12] = d[o + TILE]!;
      out[w + 13] = d[o + HEAT]! * Math.exp(-d[o + COOL]! * age);
      out[w + 14] = erode;
      out[w + 15] = d[o + GLOWING]!;
      out[w + 16] = y - size - long < WAVE_TOP ? this.level(x, z, time) : -1e4;
      out[w + 17] = d[o + RANDOM]!;
      out[w + 18] = d[o + WARP]!;
      out[w + 19] = part;
      out[w + 20] = Math.abs(d[o + SUNLIT]!); out[w + 21] = Math.abs(d[o + SKYLIT]!);
    }
    live = w / OUT + 1;
    this.mesh.geometry.instanceCount = live;
    this.buffer.clearUpdateRanges();
    if (live > 0) {
      this.buffer.addUpdateRange(0, live * OUT);
      this.buffer.needsUpdate = true;
    }
  }

  /**
   * Lässt weg, was neben dem Bild oder ganz hinter dichten Ballen liegt (spart Füllrate auf dem Handy).
   * Geht von vorne nach hinten; die sichtbaren rücken ans Ende von order. Ergebnis: Platz des ersten.
   */
  private cull(order: Uint32Array, live: number, camera: Camera): number {
    const d = this.data;
    const veil = this.veil;
    veil.fill(0);
    const v = camera.matrixWorldInverse.elements;
    const p = camera.projectionMatrix.elements;
    let first = live;
    for (let n = live - 1; n >= 0; n--) {
      const key = order[n]!;
      const o = (key & 0xffff) * STRIDE;
      const x = d[o + X]!, y = d[o + Y]!, z = d[o + Z]!;
      const vz = -(v[2]! * x + v[6]! * y + v[10]! * z + v[14]!);
      const age = d[o + AGE]!;
      const size = this.sizeOf(o, age);
      const tile = d[o + TILE]!;
      const speed = d[o + AXIS_SPEED]!;
      const long = size + d[o + AXIS]! + d[o + AXIS_SIZE]! * size * 2.4 + (speed > 0 ? speed * (Math.abs(d[o + VX]!) + Math.abs(d[o + VY]!) + Math.abs(d[o + VZ]!)) : 0);
      // Zu nah für eine saubere Projektion: immer zeichnen
      if (vz > long * 1.2 + 0.5) {
        const cx = ((v[0]! * x + v[4]! * y + v[8]! * z + v[12]!) * p[0]! / vz * 0.5 + 0.5) * COLS;
        const cy = ((v[1]! * x + v[5]! * y + v[9]! * z + v[13]!) * p[5]! / vz * 0.5 + 0.5) * ROWS;
        const near = (tile < WISP ? 0.82 : 1) / (vz - long * 0.5);
        const rx = long * p[0]! * near * 0.5 * COLS;
        const ry = long * p[5]! * near * 0.5 * ROWS;
        if (cx + rx < 0 || cx - rx > COLS || cy + ry < 0 || cy - ry > ROWS) continue;
        const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(COLS - 1, Math.floor(cx + rx));
        const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(ROWS - 1, Math.floor(cy + ry));
        let hidden = true;
        for (let b = y0; b <= y1 && hidden; b++) for (let a = x0; a <= x1; a++) if (veil[b * COLS + a]! < 1) { hidden = false; break; }
        if (hidden) continue;
        // Dichter Kern verdeckt; Schwaden, Flammen und Gischt zählen nicht
        const part = age / d[o + LIFE]!;
        const erode = d[o + ERODE]! + (d[o + ERODE_END]! - d[o + ERODE]!) * part;
        if (tile < WISP && erode < 0.3 && part < d[o + FADE_OUT]! && age > d[o + FADE_IN]! && vz > size * 4) {
          const r = (0.56 * size * 0.5) / vz;
          const kx = r * p[0]! * COLS, ky = r * p[5]! * ROWS;
          const thick = d[o + ALPHA]! * 0.5;
          for (let b = Math.ceil(cy - ky); b < cy + ky - 1; b++) {
            if (b < 0 || b >= ROWS) continue;
            const half = kx * Math.sqrt(Math.max(0, 1 - ((b + 0.5 - cy) / ky) ** 2));
            for (let a = Math.max(0, Math.ceil(cx - half)); a < Math.min(COLS, cx + half - 1); a++) veil[b * COLS + a]! += thick;
          }
        }
      }
      order[--first] = key;
    }
    return first;
  }

  /** Zwei Durchgänge Radix nach den oberen 16 Bit, stabil */
  private sort(n: number): Uint32Array {
    let from = this.keys;
    let to = this.swap;
    const bins = this.bins;
    for (let shift = 16; shift <= 24; shift += 8) {
      bins.fill(0);
      for (let i = 0; i < n; i++) bins[(from[i]! >>> shift) & 255]!++;
      let sum = 0;
      for (let b = 0; b < 256; b++) { const c = bins[b]!; bins[b] = sum; sum += c; }
      for (let i = 0; i < n; i++) { const k = from[i]!; to[bins[(k >>> shift) & 255]!++] = k; }
      const t = from; from = to; to = t;
    }
    return from;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export { WIND };
