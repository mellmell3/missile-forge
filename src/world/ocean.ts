/**
 * Meer: ein Gitter mit Stufen (nah fein, fern grob, bis zum Horizont), das der Kamera folgt.
 * Die Dünung kommt aus core/waves.ts, alles Kleinere aus gebackenen Kacheln. Kielwasser und Schaumflecken
 * rechnet derselbe Shader, darum bleibt es bei einem einzigen Zeichenaufruf.
 */
import {
  BufferAttribute, BufferGeometry, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping,
  ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, type CubeTexture, type WebGLRenderer
} from 'three';
import { WAVES, WAVES_GLSL } from '../core/waves.ts';
import type { MoodUniforms } from './moods.ts';
import { DITHER_GLSL, HORIZON_GLSL, type Baker } from './sky.ts';

const FOAM_MAX = 12;
const FOAM_LIFE = 12;
/** Stützstellen der Mittellinie des Kielwassers */
const CURVE = 16;
const HISTORY = 96;

const f = (n: number) => n.toFixed(6);
const vec3 = (values: number[]) => `vec3(${values.map(f).join(', ')})`;

/** Wind treibt in Laufrichtung der Dünung. */
const WIND_ANGLE = (205 * Math.PI) / 180;

/**
 * Dieselben Wellen wie waveAt(), aber jede einzelne wird ausgeblendet, sobald sie kleiner als ein Bildpunkt ist.
 * xy = Steigung, z = Höhe, w = verlorene Streuung (macht das Wasser dort matter statt flimmernd).
 */
const FILTERED_WAVES_GLSL = `
vec4 wavesFiltered(vec2 q, float t) {
  vec4 r = vec4(0.0);
${[WAVES.slice(0, 3), WAVES.slice(3, 6)].map((w) => {
  const pick = (get: (v: (typeof w)[number]) => number) => vec3(w.map(get));
  return `  {
    vec3 a = ${pick((v) => v.k * v.dx)} * q.x + ${pick((v) => v.k * v.dz)} * q.y + ${pick((v) => v.w)} * t + ${pick((v) => v.p)};
    vec3 width = fwidth(a);
    vec3 keep = exp(-0.22 * width * width);
    const vec3 slope = ${pick((v) => v.a * v.k)};
    vec3 c = cos(a) * keep * slope;
    r.xy += vec2(dot(c, ${pick((v) => v.dx)}), dot(c, ${pick((v) => v.dz)}));
    r.z += dot(sin(a) * keep, ${pick((v) => v.a)});
    r.w += dot(slope * slope, 1.0 - keep * keep);
  }`;
}).join('\n')}
  r.w *= 0.5;
  return r;
}
`;

/** Kachel aus vielen kleinen Windwellen: RG = Steigung, B = Steigung² (für die Mattheit), A = Kammhöhe für die Schaumkronen */
const RIPPLE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
const int COUNT = 220;
float rand(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

void wave(int i, out vec2 k, out float slope, out float phase) {
  float n = float(i);
  float u = (n + rand(n + 0.31)) / float(COUNT);
  float cycles = 3.0 * pow(30.0, u);
  // kurze Wellen laufen wirrer als lange
  float g = (rand(n + 7.7) + rand(n + 3.3) + rand(n + 5.1)) / 1.5 - 1.0;
  float angle = g * mix(0.95, 2.1, u);
  k = floor(cycles * vec2(cos(angle), sin(angle)) + 0.5);
  slope = 0.0262 * sqrt(-0.8 * log(0.02 + 0.98 * rand(n + 1.9)) + 0.15);
  phase = 6.2831853 * rand(n + 2.7);
}
/** Spitze Kämme: Wasser wird waagrecht zum Kamm hin geschoben. */
vec2 shift(vec2 uv, int count) {
  vec2 d = vec2(0.0);
  for (int i = 0; i < count; i++) {
    vec2 k; float s; float p;
    wave(i, k, s, p);
    float len = max(length(k), 1.0);
    d += k / len * (s / (6.2831853 * len)) * cos(6.2831853 * dot(k, uv) + p);
  }
  return d;
}
/** Wie stark ein Kamm zusammengeschoben ist */
float crest(vec2 uv) {
  float j = 0.0;
  for (int i = 0; i < 136; i++) {
    vec2 k; float s; float p;
    wave(i, k, s, p);
    j += s * sin(6.2831853 * dot(k, uv) + p);
  }
  return j;
}
void main() {
  vec2 uv = vUv;
  for (int i = 0; i < 3; i++) uv = vUv + 1.15 * shift(uv, 165);
  vec2 slope = vec2(0.0);
  float squeeze = 0.0;
  for (int i = 0; i < COUNT; i++) {
    vec2 k; float s; float p;
    wave(i, k, s, p);
    float a = 6.2831853 * dot(k, uv) + p;
    slope += normalize(k + 1e-4) * s * cos(a);
    squeeze += s * sin(a);
  }
  slope /= max(0.45, 1.0 - squeeze);
  slope = clamp(slope, -1.2, 1.2);
  // Schaum entsteht am Kamm und bleibt hinter der Welle liegen: vorn steil, hinten lang auslaufend
  float foam = 0.0;
  for (int i = 0; i < 12; i++) {
    float back = float(i) / 11.0;
    foam = max(foam, crest(uv + vec2(back * 0.055, 0.0)) - back * 0.30);
  }
  gl_FragColor = vec4(slope, dot(slope, slope), foam);
}
`;

/** Schaumkachel: R = feines Netz aus Blasen, G = wirbeliger Schaum, B und A = grosse weiche Flecken. Alle gleichverteilt um 0.5 */
const FOAM_FRAGMENT = /* glsl */ `
varying vec2 vUv;
vec2 hash2(vec2 p, float seed) {
  p += seed * 17.13;
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
float value(vec2 p, float period, float seed) {
  vec2 i = floor(p);
  vec2 t = p - i;
  t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float a = hash2(mod(i, period), seed).x;
  float b = hash2(mod(i + vec2(1.0, 0.0), period), seed).x;
  float c = hash2(mod(i + vec2(0.0, 1.0), period), seed).x;
  float d = hash2(mod(i + 1.0, period), seed).x;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
float fbm(vec2 uv, float period, int octaves, float seed) {
  float sum = 0.0; float a = 0.5; float norm = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += a * value(uv * period, period, seed + float(i));
    norm += a; a *= 0.56; period *= 2.0;
  }
  return sum / norm;
}
/** Abstand zur Zellwand: ergibt das Netz aus Schaumfäden */
float cells(vec2 uv, float period, float seed) {
  vec2 p = uv * period;
  vec2 i = floor(p);
  float a = 9.0; float b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(float(x), float(y));
    float d = length(c + 0.15 + 0.7 * hash2(mod(c, period), seed) - p);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  return b - a;
}
float even(float v, float middle, float spread) {
  return 0.5 + 0.5 * tanh((v - middle) / spread * 1.05);
}
void main() {
  vec2 uv = vUv;
  vec2 warp = vec2(fbm(uv, 6.0, 4, 1.0), fbm(uv, 6.0, 4, 11.0)) - 0.5;
  float churn = fbm(uv + warp * 0.10, 9.0, 6, 21.0);
  vec2 w = uv + warp * 0.13;
  float net = (1.0 - smoothstep(0.0, 0.42, cells(w, 11.0, 31.0))) * 0.62 + (1.0 - smoothstep(0.0, 0.5, cells(w + 0.37, 27.0, 41.0))) * 0.40;
  net = net * 0.62 + (churn - 0.5) * 1.5 + 0.12;
  float big = fbm(uv, 4.0, 5, 51.0);
  float soft = fbm(uv + warp * 0.05, 5.0, 3, 61.0);
  gl_FragColor = vec4(even(net, 0.42, 0.30), even(churn, 0.5, 0.15), even(big, 0.5, 0.16), even(soft, 0.5, 0.17));
}
`;

const VERTEX = /* glsl */ `
uniform vec3 uCam;
uniform float uTime;
uniform float uFine;
// centroid: am Horizont läge die Bildpunktmitte sonst manchmal hinter dem Dreieck
centroid varying vec3 vWorld;
${WAVES_GLSL}
void main() {
  // position: x und z = Gitterpunkt, y = Maschenweite. Rastet auf ganze Maschen ein, darum schwimmt nichts.
  float cell = position.y;
  vec2 origin = floor(uCam.xz / (2.0 * cell) + 0.5) * 2.0 * cell;
  vec2 q = origin + position.xz * cell;
  float height = waveAt(q * uFine, uTime).x / uFine;
  vWorld = vec3(q.x, height, q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  // reicht immer bis zum Horizont, egal wie weit die Kamera sieht
  gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999);
}
`;

const layer = (name: string, patch: number, turn: number, speed: number) => {
  const a = WIND_ANGLE + (turn * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  return `
const mat2 ${name}_TURN = mat2(${f(ux)}, ${f(uy)}, ${f(-uy)}, ${f(ux)});
vec2 ${name}_uv(vec2 q) { return vec2(dot(q, ${name}_TURN[0]) - ${f(speed)} * uTime, dot(q, ${name}_TURN[1])) / ${f(patch)}; }`;
};

const FRAGMENT = /* glsl */ `
uniform vec3 uCam;
uniform float uTime;
uniform float uFine;
uniform float uFogDensity;
uniform samplerCube uSky;
uniform vec3 uGlitter, uWhite, uGold, uShade, uTint;
uniform vec4 uNight, uClouds;
uniform sampler2D uRipples;
uniform sampler2D uFoam;
uniform vec4 uShip;        // x, z, cos, sin
uniform vec4 uShipSize;    // Länge, Breite, Stärke, Tempo
uniform float uCurve[${CURVE + 1}];
uniform float uTrail;      // Länge des Kielwassers
uniform vec4 uPatches[${FOAM_MAX}]; // x, z, Radius, Alter 0…1
uniform int uPatchCount;
centroid varying vec3 vWorld;

${FILTERED_WAVES_GLSL}
${HORIZON_GLSL}
${DITHER_GLSL}
${layer('NEAR', 6.1, 9, 0.8)}
${layer('MID', 47, -13, 2.4)}
${layer('FAR', 293, 6, 6.5)}
${layer('ALT', 419, -19, 7.4)}


/** Deckung c → Schaum mit Struktur; in der Ferne nur noch die mittlere Deckung */
float foamCover(float c, float pattern, float blur) {
  float sharp = smoothstep(0.95 - c, 1.55 - c, pattern) * min(1.0, c * 4.0);
  // darunter eine milchige Schicht, sonst wirkt der Schaum wie Konfetti
  return mix(0.72 * sharp + 0.34 * c * c, c * 0.8, blur);
}

struct Wake { vec2 slope; float foam; float slick; float hull; float bubbles; };

float hullHalf(float x, float len, float beam) {
  float t = clamp(x / (0.5 * len), -1.0, 1.0);
  float bow = max(0.0, (t - 0.25) / 0.75);
  return 0.5 * beam * (1.0 - bow * bow) * (1.0 - 0.10 * max(0.0, -t));
}

Wake shipWake(vec2 local, float foot, float lace, float churn) {
  Wake w = Wake(vec2(0.0), 0.0, 0.0, 0.0, 0.0);
  float len = uShipSize.x;
  float beam = uShipSize.y;
  float speed = max(uShipSize.w, 1.0);
  float half_ = 0.5 * len;
  float behindStern = -half_ - local.x;

  // Bahn: das Wasser bleibt liegen, wo das Schiff durchgefahren ist
  float at = clamp(behindStern / uTrail, 0.0, 1.0) * ${f(CURVE)};
  int i = min(int(at), ${CURVE - 1});
  float side = local.y - mix(uCurve[i], uCurve[i + 1], at - float(i));
  float y = abs(side);
  float x = half_ - local.x;            // hinter dem Bug
  float hull = hullHalf(local.x, len, beam);

  // Abstand zum Rumpf
  float gap = length(max(vec2(y - hull, abs(local.x) - half_), 0.0));
  float edge = 0.25 + 0.030 * beam;
  w.hull = exp(-gap / (0.22 * beam + 0.3));
  float along = clamp(x / len, 0.0, 1.0);
  float inHull = step(0.0, x) * step(x, len * 1.02);
  float rim = exp(-gap / (edge * (1.0 + 2.2 * along)));
  float foam = rim * 0.85 * inHull;

  if (x > 0.0) {
    // Bugwelle: weisse Arme, die sich vom Rumpf lösen. Schnell für die eigene Länge = mehr Gischt
    float vigor = clamp(0.80 + 0.65 * speed / sqrt(9.81 * len), 0.8, 1.6);
    float arm = hull + 0.30 * x;
    float thick = (0.40 + 0.055 * beam + 0.055 * x) * vigor;
    float d = (y - arm) / thick;
    float armFoam = exp(-d * d * (d > 0.0 ? 2.6 : 0.50)) * exp(-x / ((0.80 * len + 8.0) * vigor));
    foam = max(foam, armFoam * (0.85 + 0.25 * exp(-x / (0.3 * len))));

    // Kelvin-Wellen: genaue Richtung und Phase der stehenden Bug- und Querwellen
    float k0 = 9.81 / (speed * speed);
    float ys = max(y, 0.02 * x + 0.05);
    float disc = x * x - 8.0 * ys * ys;
    float inside = disc > 0.0 ? 1.0 : exp(disc / (x * x * 0.10 + 1.0));
    float root = sqrt(max(disc, 0.0));
    float fade = exp(-x / (uTrail * 0.75)) * smoothstep(0.0, 0.35 * len, x) * inside;
    vec2 slope = vec2(0.0);
    for (int n = 0; n < 2; n++) {
      float tn = (x + (n == 0 ? -root : root)) / (4.0 * ys);
      float s2 = 1.0 + tn * tn;
      float k = k0 * s2;
      float phase = k0 * sqrt(s2) * (ys * tn - x);
      vec2 dir = vec2(1.0, tn) / sqrt(s2);
      float limit = k * max(foot, 0.10 + 0.03 * beam) * 0.80;
      float amount = (n == 0 ? 0.050 : 0.17) * exp(-limit * limit);
      slope += dir * cos(phase) * amount;
      if (n == 1) foam = max(foam, smoothstep(0.2, 1.0, sin(phase)) * exp(-limit * limit * 4.0) * fade * 0.42 * exp(-x / (1.0 * len + 10.0)));
    }
    w.slope = vec2(slope.x, slope.y * sign(side)) * fade;
  }
  if (behindStern > -0.06 * len) {
    // Schraubenwasser: erst dicht und weiss, dann löchrig, am Schluss nur noch eine glatte helle Spur
    float s = max(behindStern, 0.0);
    float width = 0.5 * beam * (0.82 + 0.55 * (1.0 - exp(-s / (1.1 * len)))) + 0.018 * s;
    float rel = y / width;
    float wobble = (churn - 0.5) * 0.30 + (lace - 0.5) * 0.22;
    float core = 1.0 - smoothstep(0.62, 1.12, rel + wobble);
    float border = exp(-pow((rel + wobble - 0.86) * 4.5, 2.0));
    float fresh = exp(-s / (0.9 * len + 8.0));
    float old = exp(-s / (0.40 * uTrail)) * (1.0 - smoothstep(0.70, 1.0, s / uTrail));
    foam = max(foam, (core * (0.62 * fresh + 0.46 * old) + border * 0.36 * old) * (0.62 + 0.76 * churn));
    w.slick = core * old;
    w.bubbles = (1.0 - smoothstep(0.35, 1.45, rel + wobble * 1.6)) * old;
  }
  w.foam = foam;
  return w;
}

/** Wie viel vom Schiff ein Strahl vom Wasser aus trifft (weich). Rumpf und Aufbau als zwei stehende Wände */
float shipInRay(vec2 p, vec3 r, float len, float beam) {
  vec2 dir = vec2(uShip.z * r.x - uShip.w * r.z, uShip.w * r.x + uShip.z * r.z);
  float height = 0.050 * len + 0.7;
  float soft = 0.10 * len;
  float t1 = -p.y / (abs(dir.y) < 1e-3 ? 1e-3 : dir.y);
  float x1 = abs(p.x + dir.x * t1);
  float top1 = height + 0.085 * len * (1.0 - smoothstep(0.10 * len, 0.30 * len, x1));
  float a = step(0.0, t1) * (1.0 - smoothstep(0.5 * len - soft, 0.5 * len, x1)) * (1.0 - smoothstep(top1 * 0.75, top1 * 1.35, r.y * t1));
  float t2 = -p.x / (abs(dir.x) < 1e-3 ? 1e-3 : dir.x);
  float x2 = abs(p.y + dir.y * t2);
  float top2 = height + 0.085 * len;
  float b = step(0.0, t2) * (1.0 - smoothstep(0.35 * beam, 0.6 * beam, x2)) * (1.0 - smoothstep(top2 * 0.75, top2 * 1.35, r.y * t2));
  return max(a, b);
}

void main() {
  // tief stehendes Licht zieht den Glanz lang, hohes macht ihn breit
  vec3 SUN_LOW = normalize(vec3(SUN_AZ.x, 0.05 + 0.5 * uClouds.z, SUN_AZ.y));
  vec2 q = vWorld.xz;
  vec3 toCam = uCam - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 dqx = dFdx(q);
  vec2 dqy = dFdy(q);
  float foot = sqrt(max(dot(dqx, dqx), dot(dqy, dqy)));

  // geschützte Bucht: das ganze Wellenbild ist kleiner
  vec2 p = q * uFine;
  vec4 big = texture2D(uFoam, p / 2870.0 + vec2(0.0011, 0.0004) * uTime);
  vec4 big2 = texture2D(uFoam, vec2(p.y, -p.x) / 1130.0 + vec2(-0.0021, 0.0012) * uTime);

  // Die Dünung ist streng regelmässig: weiter weg übernimmt die Kachel, sonst sähe man Streifen bis zum Horizont
  float near = exp(-dist * dist / 640000.0);
  vec4 swell = wavesFiltered(p, uTime);
  swell.xy *= mix((0.15 + 0.85 * near) * (0.35 + 0.9 * big2.a), 1.0, exp(-dist * dist / 22500.0));
  float gust = big.b * 0.6 + big2.a * 0.4;
  float wind = (0.45 + 0.95 * gust) * uNight.w;

  // kleine Wellen in drei Grössen
  vec4 r1 = texture2D(uRipples, NEAR_uv(p));
  vec4 r2 = texture2D(uRipples, MID_uv(p));
  // Die grosse Kachel gibt es zweimal, verschieden gross und gedreht. Weiche Flecken wechseln ab: keine sichtbare Wiederholung
  vec4 r3 = texture2D(uRipples, FAR_uv(p));
  vec4 r4 = texture2D(uRipples, ALT_uv(p) + 0.41);
  float swap = smoothstep(0.30, 0.70, big2.b * 0.65 + big.a * 0.35);
  r3 = mix(vec4(FAR_TURN * r3.xy, r3.zw), vec4(ALT_TURN * r4.xy, r4.zw), swap);
  // nah kräftiger: Dort sieht man die kleinen Wellen einzeln
  vec3 weight = vec3(mix(vec2(0.52, 0.56), vec2(0.80, 0.86), exp(-dist * dist / 90000.0)), 0.56) * wind;

  // Schaumstruktur, vom Wind leicht gestreckt
  vec4 fa = texture2D(uFoam, MID_uv(p) * vec2(47.0 / 13.0, 47.0 / 9.0));
  vec4 fb = texture2D(uFoam, FAR_uv(p) * vec2(293.0 / 83.0, 293.0 / 47.0) + 0.37);
  float blurA = smoothstep(1.5, 9.0, foot);
  float lace = clamp(mix(fa.r, fb.r, 0.30 + 0.45 * smoothstep(0.15, 1.2, foot)) + 0.25 * (r1.w - 0.25) + 0.30 * r1.x, 0.0, 1.0);
  float churn = fb.g;

  // Schiff und Kielwasser
  vec2 rel = q - uShip.xy;
  vec2 local = vec2(uShip.z * rel.x - uShip.w * rel.y, uShip.w * rel.x + uShip.z * rel.y);
  float strength = uShipSize.z;
  Wake wake = Wake(vec2(0.0), 0.0, 0.0, 0.0, 0.0);
  bool nearShip = strength > 0.001 && local.x < uShipSize.x && local.x > -uShipSize.x - uTrail && abs(local.y) < uTrail * 0.62 + uShipSize.x;
  if (nearShip) wake = shipWake(local, foot, lace, churn);

  float calm = 1.0 - 0.60 * wake.slick * strength;
  vec2 slope = swell.xy
    + (NEAR_TURN * r1.xy) * weight.x * calm
    + (MID_TURN * r2.xy) * weight.y * calm
    + r3.xy * weight.z;
  vec2 wakeWorld = vec2(uShip.z * wake.slope.x + uShip.w * wake.slope.y, -uShip.w * wake.slope.x + uShip.z * wake.slope.y);
  slope += wakeWorld * strength;

  // Was die Verkleinerung an Steigung wegmittelt, wird zu Mattheit: kein Flimmern in der Ferne
  vec3 lost = max(vec3(r1.z - dot(r1.xy, r1.xy), r2.z - dot(r2.xy, r2.xy), r3.z - dot(r3.xy, r3.xy)), 0.0);
  float variance = 0.0012 + dot(lost, weight * weight) * calm + swell.w;
  float sigma = sqrt(variance);

  // Flächen, die vom Auge weg zeigen, sieht man nicht: Neigung zum Auge hin
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  float ndv = dot(N, V);
  N = normalize(N + V * max(0.0, 0.06 - ndv) * 1.3 + vec3(V.x, 0.0, V.z) * sigma * 0.55 * (1.0 - max(ndv, 0.0)));
  ndv = clamp(dot(N, V), 0.02, 1.0);

  float fresnel = 0.05 + 0.95 * pow(1.0 - ndv, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));

  vec3 R = reflect(-V, N);
  R.y = sqrt(R.y * R.y + 0.0016) + 0.25 * sigma;
  R = normalize(R);
  float lod = clamp(log2(256.0 * (0.012 + sigma * 0.9) * 0.64), 0.0, 6.0);
  vec3 mirror = textureCubeLodEXT(uSky, R, lod).rgb;

  // Glitzern unter dem hellen Streifen
  vec3 H = normalize(V + SUN_LOW);
  vec2 off = -H.xz / H.y - slope;
  float s2 = variance + 0.0045;
  float hy2 = H.y * H.y;
  float glint = exp(-dot(off, off) / (2.0 * s2)) / (6.2831853 * s2 * hy2 * hy2);
  float hv = max(dot(H, V), 0.0);
  float fh = 0.02 + 0.98 * pow(1.0 - hv, 5.0);
  float glitter = min(glint * fh / (4.0 * max(ndv, 0.10)), 6.0) * smoothstep(0.15, 0.75, gust);

  float block = 0.0;
  float shade = 0.0;
  if (nearShip && abs(local.x) < 3.0 * uShipSize.x && abs(local.y) < 3.0 * uShipSize.x) {
    float there = min(1.0, strength * 5.0);
    float reachFade = 1.0 - smoothstep(1.0, 3.0, length(local) / uShipSize.x);
    block = shipInRay(local, R, uShipSize.x, uShipSize.y) * there * reachFade;
    shade = shipInRay(local, SUN_LOW, uShipSize.x, uShipSize.y) * there * reachFade;
  }
  mirror = mix(mirror, uShade * 0.7, block * 0.85);
  float contact = wake.hull * min(1.0, strength * 5.0);

  // Wasserkörper: dunkles Blaugrün, in den Kämmen scheint Licht durch
  float height = swell.z * near + (r2.z + r3.z) * 0.6;
  float through = pow(clamp(0.5 + 0.5 * dot(-V.xz, SUN_AZ), 0.0, 1.0), 3.0);
  float crestLight = clamp(0.42 + 0.33 * height, 0.0, 1.4);
  vec3 body = vec3(0.0265, 0.0355, 0.0405) + vec3(0.0150, 0.0245, 0.0260) * crestLight * crestLight * (0.45 + 1.1 * through);
  body += vec3(0.030, 0.060, 0.062) * wake.bubbles * strength;
  body *= uNight.z * uTint;
  // mit dem Licht im Rücken leuchten einem die Wellenflanken entgegen
  float lit = clamp(0.5 + 0.5 * dot(V.xz, SUN_AZ), 0.0, 1.0);
  body *= 1.0 + 0.55 * lit * lit;
  // von oben sieht man die Wellen am Licht, das schräg ins Wasser fällt
  vec2 broad = slope - (0.45 * (MID_TURN * r2.xy) * weight.y + 0.45 * (NEAR_TURN * r1.xy) * weight.x) * calm;
  body *= clamp(1.0 - mix(1.3, 2.0, smoothstep(40.0, 300.0, dist)) * dot(broad, SUN_AZ), 0.35, 2.2) * (1.0 - 0.55 * contact);

  vec3 col = mix(body, mirror * (1.0 - 0.35 * contact), fresnel);
  col += uGlitter * glitter * 0.9 * (1.0 - shade);

  // Schaum: Kronen im Wind, Kielwasser, Einschläge
  // Zwei Kacheln mit unpassenden Grössen zusammen: das Muster wiederholt sich erst nach vielen Kilometern
  float crest = r3.w * 0.75 + r2.w * 0.55 + (gust - 0.5) * 0.27 + (fb.b - 0.5) * 0.16 + 0.05 * swell.z * near + (uNight.w - 1.0) * 0.42;
  float cap = smoothstep(0.35, 0.78, crest);
  // zu klein für einen Bildpunkt: mittlere Deckung statt Flimmern
  float cover = mix(cap * 0.95, 0.035 * smoothstep(0.3, 0.8, gust), smoothstep(6.0, 40.0, foot));
  cover = max(cover * (1.0 - wake.slick * strength), clamp(wake.foam, 0.0, 1.0) * strength);
  for (int i = 0; i < uPatchCount; i++) {
    vec4 spot = uPatches[i];
    vec2 d = q - spot.xy;
    float reach = spot.z * (1.0 + 0.9 * spot.w);
    float r = length(d) / reach;
    if (r > 1.6) continue;
    float ragged = r + (churn - 0.5) * 0.75 + (fa.g - 0.5) * 0.25;
    float left = 1.0 - spot.w;
    float disc = 1.0 - smoothstep(0.42, 1.10, ragged);
    float ring = exp(-pow((ragged - 0.80) * 5.0, 2.0));
    cover = max(cover, (disc * left * left + ring * 0.6 * left) * smoothstep(0.0, 0.12, left));
  }
  float foam = foamCover(cover, lace, blurA);
  vec3 white = uWhite + uGold * max(0.0, 0.35 + dot(N.xz, SUN_AZ) * 1.6) * (1.0 - shade);
  white *= (0.72 + 0.28 * lace) * (1.0 - 0.45 * contact);
  col = mix(col, white, clamp(foam, 0.0, 1.0) * 0.93);

  // Dunst in der Farbe des Horizonts in Blickrichtung
  float haze = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  vec3 far = horizonColor(normalize(-V.xz + vec2(1e-6, 0.0))) * (1.0 - 0.45 * smoothstep(0.0, 0.07, V.y));
  col = mix(col, far, haze);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= ditherPacked(gl_FragCoord.xy);
}
`;

/** Quadratische Ringe; jeder ist doppelt so grob wie der innere und überlappt ihn etwas. */
function buildGrid(size: number, levels: number, firstCell: number): BufferGeometry {
  const half = size / 2;
  const row = size + 1;
  const positions = new Float32Array(row * row * levels * 3);
  const index: number[] = [];
  let p = 0;
  for (let level = 0; level < levels; level++) {
    const cell = firstCell * 2 ** level;
    const start = level * row * row;
    const hole = level === 0 ? 0 : half / 2 - 2;
    for (let z = -half; z <= half; z++) {
      for (let x = -half; x <= half; x++) {
        positions[p++] = x;
        positions[p++] = cell;
        positions[p++] = z;
        if (x === half || z === half) continue;
        if (x >= -hole && x < hole && z >= -hole && z < hole) continue;
        const a = start + (z + half) * row + x + half;
        index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  return geometry;
}

export interface Ocean {
  mesh: Mesh;
  setHaze(density: number): void;
  setFine(times: number): void;
  setWake(x: number, z: number, heading: number, length: number, beam: number, strength: number): void;
  addFoam(x: number, z: number, radius: number): void;
  update(time: number, dt: number, eye: Vector3): void;
  dispose(): void;
}

/** Zwei gebackene Kacheln: kleine Wellen und Schaum */
export interface Tiles { ripples: WebGLRenderTarget; foam: WebGLRenderTarget }

export function createTiles(renderer: WebGLRenderer, baker: Baker): Tiles {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tile = (type: typeof HalfFloatType | typeof UnsignedByteType) => new WebGLRenderTarget(512, 512, {
    type, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy
  });
  const ripples = tile(HalfFloatType);
  baker.bake(ripples, RIPPLE_FRAGMENT, {}, 4);
  const foam = tile(UnsignedByteType);
  baker.bake(foam, FOAM_FRAGMENT);
  return { ripples, foam };
}

/** Übernimmt die Kacheln und gibt sie in dispose() frei. */
export function createOcean(tiles: Tiles, sky: CubeTexture, mood: MoodUniforms): Ocean {
  const { ripples, foam } = tiles;

  const ship = new Vector4(0, 0, 1, 0);
  const shipSize = new Vector4(1, 1, 0, 1);
  const curve = new Float32Array(CURVE + 1);
  const patches = Array.from({ length: FOAM_MAX }, () => new Vector4(0, 0, 1, 1));
  const uniforms = {
    uCam: { value: new Vector3() },
    uTime: { value: 0 },
    ...mood,
    uFogDensity: { value: 0.0001 },
    uFine: { value: 1 },
    uSky: { value: sky },
    uRipples: { value: ripples.texture },
    uFoam: { value: foam.texture },
    uShip: { value: ship },
    uShipSize: { value: shipSize },
    uCurve: { value: curve },
    uTrail: { value: 100 },
    uPatches: { value: patches },
    uPatchCount: { value: 0 }
  };
  const geometry = buildGrid(64, 12, 1);
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Meer';
  mesh.frustumCulled = false;
  // nach den Schiffen, damit verdecktes Wasser nichts kostet
  mesh.renderOrder = 900;

  // Schaumflecken: Ringspeicher (x, z, Radius, Alter in s)
  const spots = Array.from({ length: FOAM_MAX }, () => new Vector4(0, 0, 0, Infinity));
  let nextSpot = 0;

  // Weg des Schiffs: Ringspeicher aus Weltpunkten
  const path = new Vector2();
  const pathX = new Float32Array(HISTORY);
  const pathZ = new Float32Array(HISTORY);
  let head = 0;
  let known = false;
  let heading = 0;
  let step = 1;
  let wanted = 0;
  let lastX = 0;
  let lastZ = 0;
  let travelled = 0;

  /** Neues Schiff oder Sprung: gerade Bahn nach hinten annehmen */
  function resetPath(x: number, z: number): void {
    for (let i = 0; i < HISTORY; i++) {
      const back = (HISTORY - 1 - i) * step;
      pathX[i] = x - Math.cos(heading) * back;
      pathZ[i] = z + Math.sin(heading) * back;
    }
    head = HISTORY - 1;
    path.set(x, z);
  }

  /** Seitliche Abweichung der gefahrenen Bahn, gleichmässig hinter dem Heck abgetastet */
  function updateCurve(): void {
    const c = ship.z;
    const s = ship.w;
    const stern = -shipSize.x / 2;
    const gap = uniforms.uTrail.value / CURVE;
    let ax = 0;
    let ay = 0;
    let i = 0;
    curve[0] = 0;
    for (let n = 0; n < HISTORY && i <= CURVE; n++) {
      const k = (head - n + HISTORY) % HISTORY;
      const dx = pathX[k]! - ship.x;
      const dz = pathZ[k]! - ship.y;
      const bx = c * dx - s * dz;
      const by = s * dx + c * dz;
      while (i <= CURVE && bx <= stern - i * gap) {
        const goal = stern - i * gap;
        const u = ax - bx > 1e-6 ? (ax - goal) / (ax - bx) : 1;
        curve[i] = ay + (by - ay) * u;
        i++;
      }
      ax = bx;
      ay = by;
    }
    for (; i <= CURVE; i++) curve[i] = ay;
  }

  return {
    mesh,
    setHaze: (density) => (uniforms.uFogDensity.value = density),
    setFine: (times) => (uniforms.uFine.value = times),

    setWake(x, z, newHeading, length, beam, strength) {
      heading = newHeading;
      const trail = 5.5 * length + 45;
      const jumped = !known || Math.hypot(x - lastX, z - lastZ) > Math.max(30, length) || trail !== uniforms.uTrail.value;
      uniforms.uTrail.value = trail;
      step = (trail + length) / (HISTORY - 8);
      shipSize.x = length;
      shipSize.y = beam;
      if (jumped) {
        resetPath(x, z);
        // bis das Tempo gemessen ist: übliche Fahrt
        shipSize.w = 9;
        travelled = 0;
        shipSize.z = strength;
        // neuer Einsatz: alte Schaumflecken gehören nicht mehr hierher
        if (known) for (let i = 0; i < FOAM_MAX; i++) spots[i]!.w = Infinity;
        known = true;
      } else {
        travelled += Math.hypot(x - lastX, z - lastZ);
        if (Math.hypot(x - path.x, z - path.y) >= step) {
          head = (head + 1) % HISTORY;
          pathX[head] = x;
          pathZ[head] = z;
          path.set(x, z);
        }
      }
      lastX = x;
      lastZ = z;
      wanted = strength;
      ship.set(x, z, Math.cos(newHeading), Math.sin(newHeading));
      updateCurve();
    },

    addFoam(x, z, radius) {
      spots[nextSpot]!.set(x, z, radius, 0);
      nextSpot = (nextSpot + 1) % FOAM_MAX;
    },

    update(time, dt, eye) {
      uniforms.uCam.value.copy(eye);
      uniforms.uTime.value = time;
      if (dt > 0) {
        // stärker sofort, schwächer nur langsam: Schaum verschwindet nicht schlagartig
        const s = shipSize.z;
        shipSize.z = wanted >= s ? wanted : Math.max(wanted, s - Math.max(0.12, s * 0.8) * dt);
        if (travelled > 0) {
          const measured = Math.min(40, travelled / dt);
          shipSize.w += (measured - shipSize.w) * (1 - Math.exp(-dt / 0.6));
        }
        travelled = 0;
      }
      let count = 0;
      for (let i = 0; i < FOAM_MAX; i++) {
        const spot = spots[i]!;
        if (spot.w >= FOAM_LIFE) continue;
        spot.w += dt;
        if (spot.w >= FOAM_LIFE) continue;
        patches[count++]!.set(spot.x, spot.y, spot.z, spot.w / FOAM_LIFE);
      }
      uniforms.uPatchCount.value = count;
    },

    dispose() {
      geometry.dispose();
      material.dispose();
      ripples.dispose();
      foam.dispose();
    }
  };
}
