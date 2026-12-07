import * as THREE from 'three'

/** Length of the slow-motion camera move (s)… */
export const CINE_S = 2.2
/** …and the quiet time after one before the next can start (s). */
export const CINE_COOLDOWN_S = 6
/** World speed at the deepest point. */
const SLOWEST = 0.25
/** Camera swing at the peak (m): aside, up and back from the collapse. */
const SIDE = 4
const UP = 2.2
const BACK = 3
const EASE_IN_S = 0.45
const EASE_OUT_S = 0.6

const smooth = (x: number) => x * x * (3 - 2 * x)

/**
 * Cinematic for a big collapse: time slows and the view swings aside, up and
 * back for a moment so the fall can be seen, then returns. The offset is for
 * the rendered view only (applied after gameplay maths, like the shake).
 */
export class Cinematic {
  private start = -Infinity
  private readonly swing = new THREE.Vector3()
  private readonly out = { timeScale: 1, offset: new THREE.Vector3() }

  get active(): boolean {
    return this.start > -Infinity && this.out.timeScale < 1
  }

  /** Start one looking at `focus` from `eye`; false while one plays or during the cooldown. */
  trigger(focus: THREE.Vector3, eye: THREE.Vector3, t: number): boolean {
    if (t - this.start < CINE_S + CINE_COOLDOWN_S) return false
    const toward = focus.clone().sub(eye).setY(0)
    if (toward.lengthSq() < 1e-6) toward.set(0, 0, -1)
    toward.normalize()
    const side = new THREE.Vector3(-toward.z, 0, toward.x)
    this.swing.copy(side).multiplyScalar(SIDE).addScaledVector(toward, -BACK).setY(UP)
    this.start = t
    return true
  }

  /** Time scale and view offset at time t. */
  update(t: number): { timeScale: number; offset: THREE.Vector3 } {
    const a = t - this.start
    if (!(a >= 0 && a < CINE_S)) {
      this.out.timeScale = 1
      this.out.offset.set(0, 0, 0)
      return this.out
    }
    const env = a < EASE_IN_S ? smooth(a / EASE_IN_S) : a > CINE_S - EASE_OUT_S ? smooth((CINE_S - a) / EASE_OUT_S) : 1
    this.out.timeScale = 1 - (1 - SLOWEST) * env
    this.out.offset.copy(this.swing).multiplyScalar(env)
    return this.out
  }
}
