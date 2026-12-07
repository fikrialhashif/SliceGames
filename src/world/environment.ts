import * as THREE from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import type { MapId, QualityProfile } from '../settings'
import type { Cuttable } from '../types'
import { generateCity, roadCentres } from './city'
import { Birds, Smoke, Traffic } from './life'
import { NightSky, roadsterMesh, skylineRing, SkyTraffic, StuntSmoke } from './neon'
import { Clouds, mountainRing, SkyDome, sunDirection, sunDisc } from './sky'

export const CITY_SEED = 1337

/** Everything a map puts in the scene: sky, light, city and the things that move on their own. */
export interface Environment {
  map: MapId
  /** the city (ground first), static until cut */
  objects: Cuttable[]
  /** cars on the roads and in the sky: kinematic, cuttable */
  movers: Cuttable[]
  /** the shadow-casting light and the direction towards it */
  sun: THREE.DirectionalLight
  sunDir: THREE.Vector3
  /** animate sky, traffic, birds, smoke; `player` is where cars brake for */
  update(dt: number, camera: THREE.Camera, player: THREE.Vector3): void
  /**
   * Load the map's photographed HDRI sky: image-based light and reflections for
   * every surface (and, by day, the visible sky). Await it before compiling
   * shaders: adding an environment later recompiles every material.
   */
  loadSky(renderer: THREE.WebGLRenderer): Promise<void>
}

/** Average colour (linear) of the HDRI's row about 3° above the horizon. `data` is RGBA half floats. */
export function horizonColor(data: Uint16Array, w: number, h: number): THREE.Color {
  const y = Math.min(h / 2 - 1, Math.max(0, Math.floor(h / 2 - (3 / 180) * h))) // row 0 is straight up
  const c = new THREE.Color(0, 0, 0)
  const f = THREE.DataUtils.fromHalfFloat
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    c.r += f(data[i])
    c.g += f(data[i + 1])
    c.b += f(data[i + 2])
  }
  return c.multiplyScalar(1 / w)
}

interface SkyPlan {
  file: string
  /** show the photo as the sky too (else only light and reflections) */
  background: boolean
  /** turn the photo about the vertical so its sun matches the shadow light */
  rotationY: number
  envIntensity: number
  /** hidden once the photo sky is up */
  replaces: THREE.Object3D[]
  hemisphere: THREE.HemisphereLight
  hemiAfter: number
}

async function loadSkyPhoto(renderer: THREE.WebGLRenderer, scene: THREE.Scene, plan: SkyPlan): Promise<void> {
  const tex = await new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}hdri/${plan.file}`)
  tex.mapping = THREE.EquirectangularReflectionMapping
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(tex).texture
  pmrem.dispose()
  scene.environmentRotation.set(0, plan.rotationY, 0)
  scene.environmentIntensity = plan.envIntensity
  plan.hemisphere.intensity = plan.hemiAfter
  if (plan.background) {
    scene.background = tex
    scene.backgroundRotation.set(0, plan.rotationY, 0)
    const img = tex.image as { data: Uint16Array; width: number; height: number }
    if (img.data instanceof Uint16Array && scene.fog) {
      ;(scene.fog as THREE.Fog).color.copy(horizonColor(img.data, img.width, img.height))
    }
    for (const o of plan.replaces) o.visible = false
  } else {
    tex.dispose()
  }
}

/** Build map `map` into `scene`. `onMove` reports every moving car (for kinematic physics bodies). */
export function buildEnvironment(
  map: MapId,
  scene: THREE.Scene,
  quality: QualityProfile,
  onMove: (mesh: THREE.Mesh) => void = () => {},
): Environment {
  const updates: ((dt: number, camera: THREE.Camera, player: THREE.Vector3) => void)[] = []
  let sunDir: THREE.Vector3
  let sun: THREE.DirectionalLight
  let traffic: Traffic
  const movers: Cuttable[] = []
  let sky: SkyPlan

  if (map === 'neon') {
    const night = new NightSky(CITY_SEED)
    scene.add(night.mesh)
    const haze = night.hazeColor()
    scene.background = haze
    scene.fog = new THREE.Fog(haze, 35, 210)
    scene.add(skylineRing(CITY_SEED))
    const hemi = new THREE.HemisphereLight(0x8a7cff, 0x2a1834, 0.95)
    scene.add(hemi)
    // night city photo: only for light and reflections (wet roads, glass, car paint)
    sky = { file: 'rooftop_night_1k.hdr', background: false, rotationY: 0, envIntensity: 0.55, replaces: [], hemisphere: hemi, hemiAfter: 0.6 }
    // cool moonlight from behind-left, matching the moon in the sky
    sunDir = new THREE.Vector3(-0.55, 0.62, 0.56).normalize()
    sun = new THREE.DirectionalLight(0xa8b8ff, 1.1)
    updates.push((_, camera) => night.update(camera))
  } else {
    sunDir = sunDirection(16, -55) // golden hour: low sun ahead-right of the starting view
    const dome = new SkyDome(sunDir)
    dome.mesh.add(sunDisc(sunDir, 420))
    scene.add(dome.mesh)
    const haze = dome.hazeColor()
    scene.background = haze
    // Soft haze: far blocks melt into the horizon colour; mountains and clouds sit beyond it, unfogged.
    scene.fog = new THREE.Fog(haze, 50, 230)
    scene.add(mountainRing(CITY_SEED))
    const clouds = new Clouds(scene, CITY_SEED)
    const hemi = new THREE.HemisphereLight(0xffe4c8, 0x5d5468, 1.15)
    scene.add(hemi)
    sun = new THREE.DirectionalLight(0xffbf80, 3.4)
    const birds = new Birds(scene, CITY_SEED)
    updates.push((dt, camera) => {
      clouds.update(dt)
      birds.update(dt)
      dome.update(camera)
    })
    // Photographed sunset sky; its sun sits at azimuth 36°, turned to match ours (-55°).
    sky = {
      file: 'industrial_sunset_02_puresky_2k.hdr',
      background: true,
      rotationY: THREE.MathUtils.degToRad(-91),
      envIntensity: 0.6,
      replaces: [dome.mesh, ...clouds.meshes],
      hemisphere: hemi,
      hemiAfter: 0.35,
    }
  }
  scene.add(sun, sun.target)

  const objects = generateCity(CITY_SEED, scene, map)
  for (const o of objects) {
    o.mesh.receiveShadow = true
    o.mesh.castShadow = o.mesh.userData.kind !== 'ground'
  }
  if (map === 'neon') {
    // Roadsters hop and turn over on air jets that blow out smoke.
    const jetSmoke = new StuntSmoke(scene)
    traffic = new Traffic(scene, CITY_SEED, roadCentres(), quality.traffic, onMove, {
      make: roadsterMesh,
      stunts: true,
      onThrust: (m, jets, dt) => jetSmoke.emit(m, jets, dt),
    })
    updates.push((dt) => jetSmoke.update(dt))
    const flyers = new SkyTraffic(scene, CITY_SEED, quality.flyers, onMove)
    movers.push(...flyers.objects)
    updates.push((dt) => flyers.update(dt))
  } else {
    traffic = new Traffic(scene, CITY_SEED, roadCentres(), quality.traffic, onMove)
  }
  movers.push(...traffic.objects)
  const smoke = new Smoke(scene, objects)
  updates.push((dt, _, player) => {
    traffic.update(dt, player)
    smoke.update(dt)
  })

  return {
    map,
    objects,
    movers,
    sun,
    sunDir,
    update(dt, camera, player) {
      for (const u of updates) u(dt, camera, player)
    },
    loadSky: (renderer) => loadSkyPhoto(renderer, scene, sky),
  }
}
