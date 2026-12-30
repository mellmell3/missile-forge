/** Himmel, Meer, Licht und Dunst; setMood() wechselt Tageszeit und Wetter. */
import { Color, DirectionalLight, FogExp2, HemisphereLight, Vector3 } from 'three';
import type { CreateEnvironment } from '../contracts.ts';
import type { RegionId } from '../core/regions.ts';
import { createOcean, createTiles } from './ocean.ts';
import { apply, moodUniforms, WEATHER, weatherOf, type Mood, type Weather } from './moods.ts';
import { Baker, createSky, sunAt } from './sky.ts';

/** Bildpunkte der Schattenkarte: im Gefecht, über der ganzen Basis */
const SHADOW_SIZE = 2048;
const WIDE_SIZE = 4096;

export const createEnvironment: CreateEnvironment = (renderer, scene) => {
  const baker = new Baker(renderer);
  const tiles = createTiles(renderer, baker);
  baker.dispose();
  const mood = moodUniforms();
  const sunDirection = sunAt(9, new Vector3());
  const sky = createSky(renderer, tiles.foam.texture, mood, sunDirection);
  const ocean = createOcean(tiles, sky.cube, mood);
  const fogColor = new Color();
  const before = { fog: scene.fog, environment: scene.environment, background: scene.background };
  const fog = new FogExp2(0, 0.0001);
  scene.fog = fog;
  scene.background = null;

  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  // Aufhellung, damit die Schattenseite grauer Schiffe lesbar bleibt
  const fill = new HemisphereLight();
  scene.add(sky.dome, ocean.mesh, sun, sun.target, fill);

  const right = new Vector3();
  const up = new Vector3();
  const eye = new Vector3();
  let focus = -1;
  let size = SHADOW_SIZE;
  /** Teiler für schwache Rechner */
  let share = 1;

  let now = '';
  let weather: Weather = WEATHER.dusk;

  const environment = {
    get envMap() { return sky.envMap; },
    sunDirection,
    fogColor,

    get weather() { return weather; },

    setMood(next: Mood, region: RegionId = 'home') {
      if (`${next} ${region}` === now) return;
      now = `${next} ${region}`;
      const w = (weather = weatherOf(next, region));
      apply(mood, w);
      sunAt(w.height, sunDirection, w.from);
      mood.uSunAz.value.set(sunDirection.x, sunDirection.z).normalize();
      right.crossVectors(new Vector3(0, 1, 0), sunDirection).normalize();
      up.crossVectors(sunDirection, right);
      sun.color.setRGB(...w.sun);
      sun.intensity = w.power;
      fill.color.setRGB(...w.sky);
      fill.groundColor.setRGB(...w.ground);
      fill.intensity = w.fill;
      fog.color.setRGB(...w.fog);
      fogColor.copy(fog.color);
      fog.density = w.haze;
      ocean.setHaze(w.haze);
      sky.bake();
      scene.environment = sky.envMap;
    },

    focusShadow(center: Vector3, radius: number) {
      const camera = sun.shadow.camera;
      if (radius !== focus) {
        focus = radius;
        const wanted = (radius > 300 ? WIDE_SIZE : SHADOW_SIZE) / share;
        if (wanted !== size) {
          size = wanted;
          sun.shadow.mapSize.set(size, size);
          sun.shadow.map?.dispose();
          sun.shadow.map = null;
        }
        camera.left = camera.bottom = -radius;
        camera.right = camera.top = radius;
        camera.near = 1;
        camera.far = radius * 4;
        camera.updateProjectionMatrix();
        const texel = (2 * radius) / size;
        sun.shadow.normalBias = texel * 1.5;
        sun.shadow.bias = -0.0006;
        sun.shadow.radius = 1.6;
      }
      // auf ganze Bildpunkte der Schattenkarte einrasten, sonst zittern die Ränder
      const texel = (2 * radius) / size;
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

    setLean(lean: number) {
      share = lean ? 2 : 1;
      // die nächste Ausrichtung baut die Karte neu
      focus = -1;
    },
    setFine: ocean.setFine,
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
  environment.setMood('dusk');
  environment.focusShadow(new Vector3(), 120);
  return environment;
};
