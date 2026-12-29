import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';

/** Der eine Renderer für Werkstatt und Flug (auch auf den Prüfseiten in dev/) */
export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  // die Kanten glättet die Filmstufe; hier noch einmal zu glätten kostet nur Zeit
  const renderer = new WebGLRenderer({ canvas, antialias: false,  powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  return renderer;
}
