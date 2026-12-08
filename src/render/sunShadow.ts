import * as THREE from 'three'
import { shadowKey } from '../world/sky'

const STEP = 20
const HALF = 75
const DIST = 200
const FAR_AWAY = 1e4

/**
 * Sun shadows that cost (almost) nothing while nothing moves: the shadow map is
 * rendered only when the player crosses a grid step or pieces are moving.
 * Disabling keeps castShadow (toggling it recompiles every shader) and instead
 * aims the shadow camera at empty space once, which leaves an empty map.
 */
export class SunShadow {
  private readonly light: THREE.DirectionalLight
  private readonly dir: THREE.Vector3
  private readonly requestUpdate: () => void
  private key = ''
  private on = true

  constructor(light: THREE.DirectionalLight, sunDir: THREE.Vector3, requestUpdate: () => void) {
    this.light = light
    this.dir = sunDir.clone().normalize()
    this.requestUpdate = requestUpdate
    light.castShadow = true
    const cam = light.shadow.camera
    cam.left = cam.bottom = -HALF
    cam.right = cam.top = HALF
    cam.near = 1
    cam.far = DIST * 2
    cam.updateProjectionMatrix()
    light.shadow.mapSize.set(2048, 2048)
    light.shadow.bias = -0.0004
    light.shadow.normalBias = 0.04
  }

  get enabled(): boolean {
    return this.on
  }

  set enabled(v: boolean) {
    if (v === this.on) return
    this.on = v
    this.key = ''
    if (!v) {
      this.aim(FAR_AWAY, FAR_AWAY)
      this.requestUpdate()
    }
  }

  /** The sun (or moon) moved: aim the light along `dir` and re-render the map on the next update. */
  setDir(dir: THREE.Vector3): void {
    this.dir.copy(dir).normalize()
    this.key = ''
    if (!this.on) {
      this.light.position.copy(this.light.target.position).addScaledVector(this.dir, DIST)
      this.light.updateMatrixWorld()
    }
  }

  /** Call every frame with the player position; `moving` = dynamic pieces are in motion. */
  update(x: number, z: number, moving: boolean): void {
    if (!this.on) return
    const key = shadowKey(x, z, STEP)
    if (key !== this.key) {
      this.key = key
      this.aim((Math.floor(x / STEP) + 0.5) * STEP, (Math.floor(z / STEP) + 0.5) * STEP)
      this.requestUpdate()
    } else if (moving) this.requestUpdate()
  }

  private aim(x: number, z: number): void {
    this.light.target.position.set(x, 0, z)
    this.light.position.copy(this.light.target.position).addScaledVector(this.dir, DIST)
    this.light.target.updateMatrixWorld()
    this.light.updateMatrixWorld()
  }
}
