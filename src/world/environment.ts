import * as THREE from 'three'
import type { MapId, QualityProfile } from '../settings'
import type { Cuttable } from '../types'
import { generateCity, roadCentres } from './city'
import { Birds, Smoke, Traffic } from './life'
import { NightSky, roadsterMesh, skylineRing, SkyTraffic, starField, StuntSmoke } from './neon'
import { Clouds, mountainRing, sunDirection, sunDisc } from './sky'
import { mulberry32 } from './city'
import { Atmosphere, type AtmosphereHooks, type AtmosphereParts } from './atmosphere'
import { CycleSky } from './cycleSky'
import type { WeatherId } from './weather'
import { CraneWork, seaMeshes, Ships } from './harbor'
import { buildArena } from './arena'
import { generateRuins } from './ruins'

export const CITY_SEED = 1337

/** Everything a map puts in the scene: sky, light, city and the things that move on their own. */
export interface Environment {
  map: MapId
  /** the city (ground first), static until cut */
  objects: Cuttable[]
  /** cars on the roads and in the sky: kinematic, cuttable */
  movers: Cuttable[]
  /** the shadow-casting light and the direction towards it (moves with the time of day) */
  sun: THREE.DirectionalLight
  sunDir: THREE.Vector3
  /** time of day and weather */
  atmosphere: Atmosphere
  /** animate sky, traffic, birds, smoke; `player` is where cars brake for */
  update(dt: number, camera: THREE.Camera, player: THREE.Vector3): void
}

/** Build map `map` into `scene`. `onMove` reports every moving car (for kinematic physics bodies). */
export function buildEnvironment(
  map: MapId,
  scene: THREE.Scene,
  quality: QualityProfile,
  onMove: (mesh: THREE.Mesh) => void = () => {},
  opts: {
    weather?: WeatherId
    timeFlows?: boolean
    hooks?: AtmosphereHooks
    /** A moving thing came loose (a crane's load when its crane falls): make it fall freely. */
    onRelease?: (o: Cuttable) => void
    /** Ruang Latihan: the training plaza under the map's sky instead of the city, with nothing driving about. */
    arena?: boolean
  } = {},
): Environment {
  const updates: ((dt: number, camera: THREE.Camera, player: THREE.Vector3) => void)[] = []
  let sunDir: THREE.Vector3
  let sun: THREE.DirectionalLight
  const movers: Cuttable[] = []

  const sky = new CycleSky(map)
  let hemi: THREE.HemisphereLight
  let parts: Omit<AtmosphereParts, 'ground'>
  if (map === 'neon') {
    const night = new NightSky(CITY_SEED)
    // The day sky is drawn over the night one's stars and moon (renderOrder -9) as it fades in.
    sky.mesh.renderOrder = -8.5
    scene.add(night.mesh, sky.mesh)
    const haze = night.hazeColor()
    scene.background = haze
    scene.fog = new THREE.Fog(haze, 35, 210)
    scene.add(skylineRing(CITY_SEED))
    hemi = new THREE.HemisphereLight(0x8a7cff, 0x2a1834, 0.95)
    // cool moonlight from behind-left, matching the moon in the sky
    sunDir = new THREE.Vector3(-0.55, 0.62, 0.56).normalize()
    sun = new THREE.DirectionalLight(0xa8b8ff, 1.1)
    parts = { map, sun, hemi, sky, nightSky: night, fog: { near: 35, far: 210 } }
    updates.push((_, camera) => night.update(camera))
  } else {
    // Kota Senja: golden hour, low sun ahead-right of the starting view. Kota Pelabuhan: the same land, by the sea.
    sunDir = sunDirection(21, -55)
    const disc = sunDisc(sunDir, 420)
    const stars = starField(mulberry32(CITY_SEED + 7))
    sky.mesh.add(disc, stars)
    scene.add(sky.mesh)
    scene.background = new THREE.Color()
    // Soft haze: far blocks melt into the horizon colour; mountains and clouds sit beyond it, unfogged.
    // Reruntuhan Rune lies in a misty valley: the haze closes in sooner.
    const fog = map === 'reruntuhan' && !opts.arena ? { near: 28, far: 175 } : { near: 50, far: 230 }
    scene.fog = new THREE.Fog(0xffffff, fog.near, fog.far)
    const mountains = mountainRing(CITY_SEED)
    scene.add(mountains)
    const clouds = new Clouds(scene, CITY_SEED)
    hemi = new THREE.HemisphereLight(0xffe4c8, 0x5d5468, 1.15)
    sun = new THREE.DirectionalLight(0xffcf96, 2.7)
    // Gulls over the harbour, dark birds over the senja city.
    const birds = opts.arena ? new Birds(scene, CITY_SEED, 3) : map === 'pelabuhan' ? new Birds(scene, CITY_SEED, 4, 6, 0xf2f2ee) : new Birds(scene, CITY_SEED)
    if (map === 'pelabuhan' && !opts.arena) for (const m of seaMeshes()) scene.add(m)
    parts = { map, sun, hemi, sky, sunDisc: disc, stars, mountains, fog }
    updates.push((dt) => {
      clouds.update(dt)
      birds.update(dt)
    })
  }
  scene.add(hemi)
  scene.add(sun, sun.target)

  const objects = opts.arena ? buildArena(scene) : map === 'reruntuhan' ? generateRuins(CITY_SEED, scene) : generateCity(CITY_SEED, scene, map)
  for (const o of objects) {
    o.mesh.receiveShadow = true
    o.mesh.castShadow = o.mesh.userData.kind !== 'ground'
  }
  let traffic: Traffic | null = null
  if (opts.arena || map === 'reruntuhan') {
    // The plaza and the ruins stay quiet: no cars, ships or chimney smoke.
  } else if (map === 'neon') {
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
  if (traffic) movers.push(...traffic.objects)
  if (map === 'pelabuhan' && !opts.arena) {
    const ships = new Ships(scene, mulberry32(CITY_SEED + 11), 4, onMove)
    const cranes = objects.filter((o) => o.mesh.userData.kind === 'crane')
    const work = new CraneWork(scene, cranes, mulberry32(CITY_SEED + 13), onMove, opts.onRelease)
    movers.push(...ships.objects, ...work.objects)
    updates.push((dt) => {
      ships.update(dt)
      work.update(dt)
    })
  }
  const p = quality.shadows ? 1 : quality.bloom ? 0.7 : 0.4
  const atmosphere = new Atmosphere(scene, { ...parts, ground: objects[0].mesh }, opts.weather ?? 'clear', p, opts.hooks, opts.timeFlows ?? true)
  sunDir = atmosphere.lightDir
  if (traffic) {
    const cars = traffic
    const smoke = new Smoke(scene, objects)
    updates.push((dt, _, player) => {
      cars.update(dt, player)
      smoke.update(dt)
    })
  }

  return {
    map,
    objects,
    movers,
    sun,
    sunDir,
    atmosphere,
    update(dt, camera, player) {
      for (const u of updates) u(dt, camera, player)
      atmosphere.update(dt, camera)
    },
  }
}
