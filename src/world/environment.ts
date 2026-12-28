/** Himmel, Meer, Licht und Dunst: düstere Abenddämmerung mit einem warmen Streifen am Horizont. */
import { Color, DirectionalLight, FogExp2, HemisphereLight, Vector3 } from 'three';
import type { CreateEnvironment } from '../contracts.ts';
import { createOcean, createTiles } from './ocean.ts';
import { Baker, createSky, SUN_DIRECTION } from './sky.ts';

/** In 3 km Entfernung ist knapp ein Zehntel Dunst. */
const FOG_DENSITY = 0.0001;
const SHADOW_SIZE = 1024;

export const createEnvironment: CreateEnvironment = (renderer, scene) => {
  const baker = new Baker(renderer);
  const tiles = createTiles(renderer, baker);
  const sky = createSky(renderer, baker, tiles.foam.texture);
  const ocean = createOcean(tiles, sky.cube, FOG_DENSITY);
  baker.dispose();

  const sunDirection = SUN_DIRECTION.clone();
  const fogColor = new Color(0.185, 0.2, 0.218);
  const before = { fog: scene.fog, environment: scene.environment, background: scene.background };
  scene.fog = new FogExp2(fogColor, FOG_DENSITY);
  scene.environment = sky.envMap;
  scene.background = null;

  const sun = new DirectionalLight(new Color(1, 0.77, 0.58), 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  // Aufhellung, damit die Schattenseite grauer Schiffe lesbar bleibt
  const fill = new HemisphereLight(new Color(0.66, 0.73, 0.80), new Color(0.20, 0.24, 0.27), 1.35);
  scene.add(sky.dome, ocean.mesh, sun, sun.target, fill);

  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), sunDirection).normalize();
  const up = new Vector3().crossVectors(sunDirection, right);
  const eye = new Vector3();
  let focus = -1;

  const environment = {
    envMap: sky.envMap,
    sunDirection,
    fogColor,

    focusShadow(center: Vector3, radius: number) {
      const camera = sun.shadow.camera;
      if (radius !== focus) {
        focus = radius;
        camera.left = camera.bottom = -radius;
        camera.right = camera.top = radius;
        camera.near = 1;
        camera.far = radius * 4;
        camera.updateProjectionMatrix();
        const texel = (2 * radius) / SHADOW_SIZE;
        sun.shadow.normalBias = texel * 1.5;
        sun.shadow.bias = -0.0006;
        sun.shadow.radius = 1.6;
      }
      // auf ganze Bildpunkte der Schattenkarte einrasten, sonst zittern die Ränder
      const texel = (2 * radius) / SHADOW_SIZE;
      const u = center.dot(right);
      const v = center.dot(up);
      sun.target.position
        .copy(center)
        .addScaledVector(right, Math.round(u / texel) * texel - u)
        .addScaledVector(up, Math.round(v / texel) * texel - v);
      sun.position.copy(sun.target.position).addScaledVector(sunDirection, radius * 2);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
    },

    setWake: ocean.setWake,
    addFoam: ocean.addFoam,

    update(time: number, dt: number, camera: { getWorldPosition(v: Vector3): Vector3 }) {
      camera.getWorldPosition(eye);
      sky.update(time);
      ocean.update(time, dt, eye);
    },

    dispose() {
      scene.remove(sky.dome, ocean.mesh, sun, sun.target, fill);
      scene.fog = before.fog;
      scene.environment = before.environment;
      scene.background = before.background;
      sun.dispose();
      fill.dispose();
      ocean.dispose();
      sky.dispose();
    }
  };
  environment.focusShadow(new Vector3(), 120);
  return environment;
};
