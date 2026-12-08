import * as THREE from 'three'

/** Half width of the box of drops around the camera (m), and its height. */
const HALF = 32
const HEIGHT = 36
const RAIN_DROPS = 2600
const SNOW_FLAKES = 2200
const RAIN_SPEED = 24
const SNOW_SPEED = 1.4
const STREAK = 0.9
const WIND = new THREE.Vector3(2.5, 0, 1)

const wrap = (v: number, c: number, half: number) => c + ((((v - c + half) % (2 * half)) + 2 * half) % (2 * half)) - half

function flakeTexture(): THREE.DataTexture {
  const n = 16
  const data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2)
      const a = Math.max(0, 1 - r * r)
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4)
    }
  const t = new THREE.DataTexture(data, n, n)
  t.needsUpdate = true
  return t
}

/** Rain streaks or snow flakes filling a box that follows the camera. */
export class Precipitation {
  readonly object: THREE.LineSegments | THREE.Points
  readonly count: number
  private readonly kind: 'rain' | 'snow'
  /** Drop positions (world), one per drop. */
  private readonly p: Float32Array
  private readonly phase: Float32Array
  private t = 0
  private placed = false

  /** `amount` from the weather (0 = none), `quality` 0..1 thins it out on slow machines. */
  constructor(scene: THREE.Scene, kind: 'rain' | 'snow', amount: number, quality: number) {
    this.kind = kind
    this.count = Math.round((kind === 'rain' ? RAIN_DROPS : SNOW_FLAKES) * amount * quality)
    this.p = new Float32Array(this.count * 3)
    this.phase = new Float32Array(this.count)
    for (let i = 0; i < this.count; i++) {
      this.p.set([(Math.random() * 2 - 1) * HALF, Math.random() * HEIGHT, (Math.random() * 2 - 1) * HALF], i * 3)
      this.phase[i] = Math.random() * Math.PI * 2
    }
    const g = new THREE.BufferGeometry()
    if (kind === 'rain') {
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 6), 3))
      this.object = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xb4c4d8, transparent: true, opacity: 0.38, depthWrite: false }))
    } else {
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3))
      this.object = new THREE.Points(
        g,
        new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, map: flakeTexture(), transparent: true, opacity: 0.95, depthWrite: false }),
      )
    }
    this.object.frustumCulled = false
    this.object.renderOrder = 5
    this.object.visible = this.count > 0
    scene.add(this.object)
  }

  /** Position of drop `i` (for tests). */
  sample(i: number): THREE.Vector3 {
    return new THREE.Vector3().fromArray(this.p, i * 3)
  }

  update(dt: number, camera: THREE.Camera): void {
    if (this.count === 0) return
    this.t += dt
    const c = camera.position
    const p = this.p
    if (!this.placed) {
      for (let i = 0; i < this.count; i++) {
        p[i * 3] += c.x
        p[i * 3 + 1] += c.y - HEIGHT * 0.35
        p[i * 3 + 2] += c.z
      }
      this.placed = true
    }
    const rain = this.kind === 'rain'
    const fall = (rain ? RAIN_SPEED : SNOW_SPEED) * dt
    const pos = this.object.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    const bottom = c.y - HEIGHT * 0.35
    for (let i = 0; i < this.count; i++) {
      const k = i * 3
      let x = p[k]
      let y = p[k + 1] - fall
      let z = p[k + 2]
      if (rain) {
        x += WIND.x * dt
        z += WIND.z * dt
      } else {
        x += Math.sin(this.t * 0.9 + this.phase[i]) * 0.6 * dt
        z += Math.cos(this.t * 0.7 + this.phase[i]) * 0.6 * dt
      }
      if (y < bottom) y += HEIGHT
      else if (y > bottom + HEIGHT) y -= HEIGHT
      x = wrap(x, c.x, HALF)
      z = wrap(z, c.z, HALF)
      p[k] = x
      p[k + 1] = y
      p[k + 2] = z
      if (rain) {
        const j = i * 6
        arr[j] = x
        arr[j + 1] = y
        arr[j + 2] = z
        arr[j + 3] = x - (WIND.x / RAIN_SPEED) * STREAK
        arr[j + 4] = y + STREAK
        arr[j + 5] = z - (WIND.z / RAIN_SPEED) * STREAK
      } else arr.set([x, y, z], k)
    }
    pos.needsUpdate = true
  }

  dispose(): void {
    this.object.removeFromParent()
    this.object.geometry.dispose()
    ;(this.object.material as THREE.Material).dispose()
  }
}
