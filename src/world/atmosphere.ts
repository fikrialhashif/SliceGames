import * as THREE from 'three'
import { LightningFx } from '../fx/lightningFx'
import { Precipitation } from '../fx/precipitation'
import type { MapId } from '../settings'
import { setCityGlow } from './city'
import { CycleSky } from './cycleSky'
import { DayClock, type DayLook } from './dayCycle'
import type { NightSky } from './neon'
import { CLOUD_MAT, sunDirection } from './sky'
import { LightningClock, WEATHER_LOOK, type WeatherId, type WeatherLook } from './weather'

/** What the game does with lightning: where it may strike (a point on a building) and what follows. */
export type AtmosphereHooks = {
  pickStrike?: (camera: THREE.Camera) => THREE.Vector3 | null
  onStrike?: (at: THREE.Vector3) => void
  /** Thunder `delay` seconds from now, `loud` 0..1. */
  onThunder?: (delay: number, loud: number) => void
}

/** Self-lit tint of the clouds: warm dusk for the cities, a cool morning white for the harbor. */
const CLOUD_TINT: Record<MapId, number> = { senja: 0x8a6a5c, neon: 0x8a6a5c, pelabuhan: 0x7c8898, reruntuhan: 0x76847e }

/** The parts of a map the atmosphere drives. */
export type AtmosphereParts = {
  map: MapId
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  sky: CycleSky
  /** Neon: the starry night dome shown behind the (then transparent) day sky. */
  nightSky?: NightSky
  sunDisc?: THREE.Object3D
  stars?: THREE.Points
  mountains?: THREE.Mesh
  ground?: THREE.Mesh
  fog: { near: number; far: number }
}

type Light = { color: THREE.Color; intensity: number }
type Lights = { sun: Light; sky: THREE.Color; groundCol: THREE.Color; hemi: number }
const lights = (sun: number, si: number, sky: number, ground: number, hemi: number): Lights => ({
  sun: { color: new THREE.Color(sun), intensity: si },
  sky: new THREE.Color(sky),
  groundCol: new THREE.Color(ground),
  hemi,
})
const GOLD = lights(0xffcf96, 2.7, 0xffe4c8, 0x5d5468, 1.15)
// A high sun lights flat ground far more than a low one, so midday needs less intensity than golden hour.
const DAY = lights(0xfff1de, 1.45, 0xdde9ff, 0x6b6656, 0.95)
const NIGHT: Record<MapId, Lights> = {
  senja: lights(0x9fb0e8, 0.4, 0x3a4680, 0x15141f, 0.5),
  neon: lights(0xa8b8ff, 1.1, 0x8a7cff, 0x2a1834, 0.95),
  pelabuhan: lights(0x9fb4ec, 0.4, 0x37508a, 0x121822, 0.5),
  reruntuhan: lights(0x9fd8d0, 0.42, 0x2f5a5a, 0x101a16, 0.55),
}
/** Where the light comes from at night (the neon moon sits there in its sky). */
const MOON: Record<MapId, THREE.Vector3> = {
  senja: new THREE.Vector3(0.45, 0.68, -0.58).normalize(),
  neon: new THREE.Vector3(-0.55, 0.62, 0.56).normalize(),
  pelabuhan: new THREE.Vector3(0.3, 0.7, -0.65).normalize(),
  reruntuhan: new THREE.Vector3(-0.4, 0.72, -0.56).normalize(),
}
const SNOW_LIGHT = new THREE.Color(0xdfe8ff)
const SNOW_GROUND = new THREE.Color(0xe9eef4)
const SKY_STEP = 0.0012
const DIR_STEP = 0.006

const mixLights = (a: Lights, b: Lights, k: number): Lights => ({
  sun: { color: a.sun.color.clone().lerp(b.sun.color, k), intensity: a.sun.intensity + (b.sun.intensity - a.sun.intensity) * k },
  sky: a.sky.clone().lerp(b.sky, k),
  groundCol: a.groundCol.clone().lerp(b.groundCol, k),
  hemi: a.hemi + (b.hemi - a.hemi) * k,
})

/**
 * Time of day and weather for one map: moves the sun (and the shadows), recolours the sky, lights, fog and
 * city glow, makes it rain or snow, and throws lightning in a storm.
 */
/** Sky light under Lluvia Astral's darkened sky. */
const DREAD_LIGHT = new THREE.Color(0x5a3c8c)
const FLARE_TINT = new THREE.Color()

export class Atmosphere {
  readonly clock: DayClock
  /** Unit vector towards the light (the sun, or the moon at night); `lightVersion` counts its moves. */
  readonly lightDir = new THREE.Vector3()
  lightVersion = 0
  private weatherId: WeatherId
  private w: WeatherLook
  private readonly scene: THREE.Scene
  private readonly parts: AtmosphereParts
  private readonly quality: number
  private readonly hooks: AtmosphereHooks
  private readonly bolts: LightningFx
  private fall: Precipitation | null = null
  private lightning: LightningClock | null = null
  private skyPhase = -1
  private skyDirty = true
  private skyDread = 0
  /** Lluvia Astral's darkened sky, 0..1: dims the light, deepens the sky and haze to violet. */
  dread = 0
  /** Meteor light over the city, 0..1, in `flareColor`: brightens and tints the sky light. */
  flare = 0
  readonly flareColor = new THREE.Color(1, 0.55, 0.22)

  constructor(scene: THREE.Scene, parts: AtmosphereParts, weather: WeatherId, quality: number, hooks: AtmosphereHooks = {}, timeFlows = true) {
    this.scene = scene
    this.parts = parts
    this.quality = quality
    this.hooks = hooks
    this.clock = new DayClock(parts.map, timeFlows)
    this.bolts = new LightningFx(scene)
    this.weatherId = weather
    this.w = WEATHER_LOOK[weather]
    this.setWeather(weather)
    this.apply()
  }

  get weather(): WeatherId {
    return this.weatherId
  }

  get look(): DayLook {
    return this.clock.look
  }

  setWeather(id: WeatherId): void {
    this.weatherId = id
    this.w = WEATHER_LOOK[id]
    this.fall?.dispose()
    this.fall = null
    if (this.w.rain > 0) this.fall = new Precipitation(this.scene, 'rain', this.w.rain, this.quality)
    else if (this.w.snow > 0) this.fall = new Precipitation(this.scene, 'snow', this.w.snow, this.quality)
    this.lightning = this.w.lightning ? new LightningClock(Math.random) : null
    this.skyDirty = true
    this.surfaces()
  }

  update(dt: number, camera: THREE.Camera): void {
    this.clock.update(dt)
    this.fall?.update(dt, camera)
    this.bolts.update(dt)
    const e = this.lightning?.update(dt)
    if (e) this.thunderbolt(e.strike, camera)
    this.apply()
    this.parts.sky.update(camera)
  }

  private thunderbolt(strike: boolean, camera: THREE.Camera): void {
    const at = strike ? (this.hooks.pickStrike?.(camera) ?? null) : null
    if (at) {
      this.bolts.strike(at)
      this.hooks.onStrike?.(at)
      this.hooks.onThunder?.(Math.min(0.6, camera.position.distanceTo(at) / 340), 1)
    } else {
      this.bolts.sheet()
      this.hooks.onThunder?.(1 + Math.random() * 1.5, 0.5)
    }
    this.skyDirty = true
  }

  private apply(): void {
    const p = this.parts
    const l = this.clock.look
    const w = this.w
    const flash = this.bolts.flash

    // Light: the sun (kept a little above the horizon) by day, the moon by night.
    const sun = sunDirection(l.elevation, l.azimuth)
    const lightSun = sunDirection(Math.max(8, l.elevation), l.azimuth)
    const dir = MOON[p.map].clone().lerp(lightSun, l.daylight).normalize()
    if (dir.angleTo(this.lightDir) > DIR_STEP || this.lightDir.lengthSq() === 0) {
      this.lightDir.copy(dir)
      this.lightVersion++
    }
    p.sun.position.copy(p.sun.target.position).addScaledVector(this.lightDir, 200)

    const day = mixLights(DAY, GOLD, l.golden)
    const lit = mixLights(NIGHT[p.map], day, l.daylight)
    p.sun.color.copy(lit.sun.color)
    if (w.snow > 0) p.sun.color.lerp(SNOW_LIGHT, 0.5)
    p.sun.intensity = lit.sun.intensity * (1 - 0.7 * w.cloud)
    p.hemi.color.copy(lit.sky).lerp(new THREE.Color(0x9aa0aa).multiplyScalar(0.3 + 0.7 * l.daylight), w.cloud * 0.6)
    p.hemi.groundColor.copy(lit.groundCol)
    p.hemi.intensity = lit.hemi * (1 - 0.25 * w.cloud) + flash * 1.2
    const dread = Math.min(1, Math.max(0, this.dread))
    if (dread > 0) {
      p.sun.intensity *= 1 - 0.72 * dread
      p.hemi.intensity *= 1 - 0.5 * dread
      p.hemi.color.lerp(DREAD_LIGHT, 0.55 * dread)
    }
    const flare = Math.min(1, Math.max(0, this.flare))
    if (flare > 0) {
      p.hemi.intensity += 1.1 * flare
      p.hemi.color.lerp(FLARE_TINT.copy(this.flareColor), 0.6 * flare)
    }

    // Sky (recoloured when it has visibly changed) and what hangs in it.
    if (this.skyDirty || flash > 0 || Math.abs(dread - this.skyDread) > 0.01 || Math.abs(l.phase - this.skyPhase) > SKY_STEP) {
      p.sky.setLook({ sun, daylight: l.daylight, golden: l.golden, cloud: w.cloud, flash, dread })
      this.skyDread = dread
      this.skyPhase = l.phase
      this.skyDirty = flash > 0
    }
    const clearSky = 1 - w.cloud
    if (p.nightSky) p.sky.opacity = Math.max(l.daylight, w.cloud * 0.92, flash, dread)
    if (p.sunDisc) {
      p.sunDisc.position.copy(sun).multiplyScalar(420)
      p.sunDisc.lookAt(0, 0, 0)
      p.sunDisc.visible = l.elevation > -4 && w.cloud < 0.6
    }
    if (p.stars) (p.stars.material as THREE.PointsMaterial).opacity = 0.9 * l.night * clearSky
    if (p.mountains) {
      const m = p.mountains.material as THREE.MeshStandardMaterial
      m.emissiveIntensity = 0.55 * (0.12 + 0.88 * l.daylight) * (1 - 0.4 * w.cloud)
    }
    CLOUD_MAT.emissive.setHex(CLOUD_TINT[p.map])
    CLOUD_MAT.emissiveIntensity = (0.6 * (0.1 + 0.9 * l.daylight)) * (1 - 0.75 * dread) + flash * 0.5
    CLOUD_MAT.color.setHex(0xfff6ee).lerp(new THREE.Color(0x9a9ea6), w.cloud)

    // Fog and background follow the horizon colour.
    const fog = this.scene.fog as THREE.Fog | null
    const haze = p.sky.hazeColor()
    if (p.nightSky) haze.lerp(p.nightSky.hazeColor(), 1 - Math.max(l.daylight, w.cloud * 0.92, dread))
    if (fog) {
      fog.color.copy(haze)
      fog.near = p.fog.near * w.fogScale
      fog.far = p.fog.far * w.fogScale
    }
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(haze)

    // Windows and signs light up at night, fade at midday.
    const noon = l.daylight * (1 - l.golden)
    setCityGlow(p.map === 'neon' ? 1 - 0.45 * l.daylight : 1 - 0.5 * noon + 0.25 * l.night)
  }

  /** Wet streets in the rain (darker, shinier), whitened ones in the snow. */
  private surfaces(): void {
    const g = this.parts.ground
    if (!g) return
    const mats = (Array.isArray(g.material) ? g.material : [g.material]) as THREE.MeshStandardMaterial[]
    mats.forEach((m, i) => {
      m.userData.base ??= { color: m.color.clone(), roughness: m.roughness, metalness: m.metalness }
      const b = m.userData.base as { color: THREE.Color; roughness: number; metalness: number }
      m.color.copy(b.color)
      m.roughness = b.roughness
      m.metalness = b.metalness
      const wet = this.w.wet
      if (wet > 0 && i !== 0) m.color.multiplyScalar(1 - 0.35 * wet)
      // Only the asphalt (group 1) turns a little glossy: a shinier pavement catches the low sun as a glare.
      if (wet > 0 && i === 1) m.roughness = Math.min(b.roughness, 1 - 0.45 * wet)
      // Snow settles on grass and pavement more than on the road (group 1).
      if (this.w.snow > 0) m.color.lerp(SNOW_GROUND, i === 1 ? 0.3 : 0.65)
    })
  }
}
