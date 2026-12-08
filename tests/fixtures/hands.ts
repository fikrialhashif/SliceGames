// Hand-built 21-point MediaPipe-style landmark sets using average adult
// bone lengths (cm → normalized units at 0.01/cm). Fingers point up the image
// (−y); a curled finger folds toward the camera (−z) and back into the palm.
import { handPose as hand } from '../../src/hand/poses'

export const SLASH_SIGN = hand(['ext', 'ext', 'curl', 'curl'])
export const OPEN_PALM = hand(['ext', 'ext', 'ext', 'ext'])
export const FIST = hand(['curl', 'curl', 'curl', 'curl'])
export const POINT_ONE = hand(['ext', 'curl', 'curl', 'curl'])
export const GUN_SIGN = hand(['ext', 'curl', 'curl', 'curl'], 'up')
/** Pointing with the thumb folded in: not a pistol. */
export const POINT_TUCKED = hand(['ext', 'curl', 'curl', 'curl'], 'tucked')
