/**
 * Brückenkamera: Schwarzweissbild von der Kamera am Feuerleitgerät. Das Bild kommt aus der echten Spielwelt,
 * hier bekommt es Zeilen, Rauschen und die gewölbte Röhre.
 */
import { CanvasTexture, HalfFloatType, Mesh, PlaneGeometry, ShaderMaterial, WebGLRenderTarget } from 'three';
import { TV } from './furniture.ts';
import { LABEL } from './glass.ts';

const [W, H] = [1024, 768];
export interface TvState {
  /** 0 = nur Rauschen */
  on: number;
  gain: number;
  /** Zeilen im Bild: links oben, rechts oben, unten */
  text: readonly [string, string, string];
}

export class Tv {
  readonly target = new WebGLRenderTarget(960, 720, { type: HalfFloatType, samples: 4 });
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private canvas = document.createElement('canvas');
  private words: CanvasTexture;
  private said = '';
  private on = 0;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.words = new CanvasTexture(this.canvas);
    this.mesh = new Mesh(new PlaneGeometry(TV.w, TV.h), new ShaderMaterial({
      uniforms: { uPic: { value: this.target.texture }, uText: { value: this.words }, uTime: { value: 0 }, uOn: { value: 0 }, uGain: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
varying vec2 vUv;
uniform sampler2D uPic, uText;
uniform float uTime, uOn, uGain;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  // gewölbte Röhre mit runden Ecken
  vec2 c = q * (1.0 + 0.035 * dot(q.yx, q.yx));
  vec2 e = smoothstep(vec2(1.0), vec2(0.965), abs(c));
  vec2 uv = c * 0.5 + 0.5;
  float line = floor(uv.y * 300.0);
  float t = floor(uTime * 24.0);
  // Zeilen zittern ein wenig
  uv.x += (hash(vec2(line, t)) - 0.5) * 0.0016 + 0.0009 * sin(uv.y * 40.0 + uTime * 3.0);
  vec2 px = vec2(1.0 / 640.0, 0.0);
  vec3 pic = texture2D(uPic, uv).rgb * 0.5 + texture2D(uPic, uv + px).rgb * 0.25 + texture2D(uPic, uv - px).rgb * 0.25;
  float ghost = dot(texture2D(uPic, uv - vec2(0.012, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
  float l = (dot(pic, vec3(0.32, 0.56, 0.12)) + 0.07 * ghost) * uGain;
  l = l * 1.5 / (l + 0.6);
  l = pow(clamp(l, 0.0, 1.4), 1.7);
  float grain = hash(vec2(floor(uv.x * 640.0), line) + t * 0.37);
  float snow = 0.12 + 0.75 * grain * grain;
  l = mix(snow, l * (0.93 + 0.14 * grain) + 0.035 * grain, uOn);
  // Balken, der langsam nach oben läuft
  l *= 1.0 + 0.09 * smoothstep(0.12, 0.0, abs(fract(uv.y - uTime * 0.09) - 0.5)) ;
  l *= 0.86 + 0.14 * sin(uv.y * 300.0 * 6.2832);
  vec2 text = texture2D(uText, uv).rg;
  l = mix(l * (1.0 - 0.85 * text.g), 1.1, text.r);
  l *= e.x * e.y * (1.0 - 0.32 * dot(q * 0.8, q * 0.8));
  gl_FragColor = vec4(vec3(0.86, 0.95, 1.0) * max(l, 0.0) * 0.92 + 0.006, 1.0);
}`
    }));
  }
  update(time: number, dt: number, s: TvState): void {
    const { uniforms: u } = this.mesh.material;
    this.on += (s.on - this.on) * (1 - Math.exp(-dt * 9));
    u.uTime!.value = time % 1000;
    u.uOn!.value = this.on;
    u.uGain!.value = s.gain;
    const said = s.text.join('|');
    if (said === this.said) return;
    this.said = said;
    const c = this.canvas.getContext('2d')!;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    c.font = `400 40px ${LABEL}`;
    c.textBaseline = 'middle';
    // rot = Schrift, grün = dunkles Feld dahinter
    const put = (text: string, x: number, y: number, anchor: number) => {
      if (!text) return;
      const w = c.measureText(text).width;
      c.fillStyle = '#0f0';
      c.fillRect(x - w * anchor - 12, y - 29, w + 24, 52);
      c.fillStyle = '#ff0';
      c.fillText(text, x - w * anchor, y);
    };
    put(s.text[0], 66, 70, 0);
    put(s.text[1], W - 66, 70, 1);
    put(s.text[2], W / 2, H - 62, 0.5);
    c.strokeStyle = '#f00';
    // Fadenkreuz mit Lücke in der Mitte
    c.lineWidth = 2;
    c.globalAlpha = 0.55;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      c.beginPath();
      c.moveTo(W / 2 + dx * 150, H / 2 + dy * 150);
      c.lineTo(W / 2 + dx * 205, H / 2 + dy * 205);
      c.stroke();
    }
    c.globalAlpha = 1;
    this.words.needsUpdate = true;
  }
}
