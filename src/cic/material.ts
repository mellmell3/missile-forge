/** Lack, Stahl und Gummi im CIC: Farbe, Rauheit und Schatten kommen aus dem Netz, Schmutz wird gerechnet. */
import { MeshStandardMaterial } from 'three';

export function roomMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nattribute vec4 aExtra;\nvarying vec4 vSurf;\nvarying vec4 vExtra;\nvarying vec3 vAt;\nvarying vec3 vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vExtra = aExtra; vAt = position; vUp = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vSurf; varying vec4 vExtra; varying vec3 vAt; varying vec3 vUp;
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float soft3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gCoat; float gGrime;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
gGrime = soft3(vAt * 3.1) * 0.5 + soft3(vAt * 9.0 + 7.0) * 0.32 + soft3(vAt * 31.0) * 0.18;
gCoat = soft3(vAt * 140.0);
float worn = vSurf.z * smoothstep(0.42, 0.78, gGrime);
diffuseColor.rgb *= mix(1.0, 0.62, worn) * (0.94 + 0.12 * gCoat * vSurf.z);
diffuseColor.rgb *= mix(0.35, 1.0, vExtra.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x + (gGrime - 0.5) * 0.35 * vSurf.z + (gCoat - 0.5) * 0.12, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vExtra.x * 2.2;')
      .replace('#include <aomap_fragment>', 'float shadeIn = vExtra.y;\nreflectedLight.indirectDiffuse *= shadeIn;\nreflectedLight.indirectSpecular *= shadeIn * shadeIn;\nreflectedLight.directSpecular *= smoothstep(0.1, 0.6, shadeIn);');
  };
  return m;
}
