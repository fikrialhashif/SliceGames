// Hand-built 21-point MediaPipe-style landmark sets using average adult
// bone lengths (cm → normalized units at 0.01/cm). Fingers point up the image
// (−y); a curled finger folds toward the camera (−z) and back into the palm.
import type { Landmark } from '../../src/types'

type FingerState = 'ext' | 'curl'
const S = 0.01
const WRIST = { x: 0.5, y: 0.8, z: 0 }

// [mcp x offset, mcp y offset, proximal, middle, distal] in cm
const FINGERS: [number, number, number, number, number][] = [
  [-2.5, -9.0, 4.0, 2.5, 2.0], // index
  [-0.8, -9.5, 4.5, 3.0, 2.5], // middle
  [0.8, -9.0, 4.2, 2.8, 2.3], // ring
  [2.3, -8.0, 3.3, 2.2, 2.1], // pinky
]

function finger([ox, oy, a, b, c]: [number, number, number, number, number], state: FingerState): Landmark[] {
  const mcp = { x: ox, y: oy, z: 0 }
  let pip, dip, tip
  if (state === 'ext') {
    pip = { x: ox, y: oy - a, z: 0 }
    dip = { x: ox, y: oy - a - b, z: 0 }
    tip = { x: ox, y: oy - a - b - c, z: 0 }
  } else {
    pip = { x: ox, y: oy, z: -a }
    dip = { x: ox, y: oy + b, z: -a }
    tip = { x: ox, y: oy + b, z: -a + c }
  }
  return [mcp, pip, dip, tip].map((p) => ({ x: WRIST.x + p.x * S, y: WRIST.y + p.y * S, z: p.z * S }))
}

function hand(states: [FingerState, FingerState, FingerState, FingerState]): Landmark[] {
  const thumb: Landmark[] = [
    { x: 0.47, y: 0.77, z: 0 },
    { x: 0.45, y: 0.74, z: 0 },
    { x: 0.44, y: 0.71, z: 0 },
    { x: 0.43, y: 0.69, z: 0 },
  ]
  return [{ ...WRIST }, ...thumb, ...FINGERS.flatMap((f, i) => finger(f, states[i]))]
}

export const SLASH_SIGN = hand(['ext', 'ext', 'curl', 'curl'])
export const OPEN_PALM = hand(['ext', 'ext', 'ext', 'ext'])
export const FIST = hand(['curl', 'curl', 'curl', 'curl'])
export const POINT_ONE = hand(['ext', 'curl', 'curl', 'curl'])
