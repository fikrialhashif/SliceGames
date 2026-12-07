import * as THREE from 'three'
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

  if (map === 'neon') {
    const sky = new NightSky(CITY_SEED)
    scene.add(sky.mesh)
    const haze = sky.hazeColor()
    scene.background = haze
    scene.fog = new THREE.Fog(haze, 35, 210)
    scene.add(skylineRing(CITY_SEED))
    scene.add(new THREE.HemisphereLight(0x8a7cff, 0x2a1834, 0.95))
    // cool moonlight from behind-left, matching the moon in the sky
    sunDir = new THREE.Vector3(-0.55, 0.62, 0.56).normalize()
    sun = new THREE.DirectionalLight(0xa8b8ff, 1.1)
    updates.push((_, camera) => sky.update(camera))
  } else {
    sunDir = sunDirection(21, -55) // golden hour: low sun ahead-right of the starting view
    const sky = new SkyDome(sunDir)
    sky.mesh.add(sunDisc(sunDir, 420))
    scene.add(sky.mesh)
    const haze = sky.hazeColor()
    scene.background = haze
    // Soft haze: far blocks melt into the horizon colour; mountains and clouds sit beyond it, unfogged.
    scene.fog = new THREE.Fog(haze, 50, 230)
    scene.add(mountainRing(CITY_SEED))
    const clouds = new Clouds(scene, CITY_SEED)
    scene.add(new THREE.HemisphereLight(0xffe4c8, 0x5d5468, 1.15))
    sun = new THREE.DirectionalLight(0xffcf96, 2.7)
    const birds = new Birds(scene, CITY_SEED)
    updates.push((dt, camera) => {
      clouds.update(dt)
      birds.update(dt)
      sky.update(camera)
    })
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
  }
}
