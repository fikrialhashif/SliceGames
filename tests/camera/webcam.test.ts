import { expect, test } from 'vitest'
import { cameraErrorReason, needsFallback, videoAspect, WEBCAM_CONSTRAINTS, WEBCAM_FALLBACK } from '../../src/camera/webcam'

const err = (name: string) => Object.assign(new Error(name), { name })

test('permission errors map to denied', () => {
  expect(cameraErrorReason(err('NotAllowedError'))).toBe('denied')
  expect(cameraErrorReason(err('SecurityError'))).toBe('denied')
})

test('missing device maps to no-camera', () => {
  expect(cameraErrorReason(err('NotFoundError'))).toBe('no-camera')
  expect(cameraErrorReason(err('OverconstrainedError'))).toBe('no-camera')
})

test('anything else maps to unknown', () => {
  expect(cameraErrorReason(err('NotReadableError'))).toBe('unknown')
  expect(cameraErrorReason('weird')).toBe('unknown')
})

test('webcam asks for HD at 60 fps (shorter exposure, less blur on fast swipes)', () => {
  const v = WEBCAM_CONSTRAINTS.video as MediaTrackConstraints
  expect(v.frameRate).toEqual({ ideal: 60 })
  expect(v.width).toEqual({ ideal: 1280 })
  expect(v.height).toEqual({ ideal: 720 })
})

test('a webcam that cannot give HD at 60 fps drops to 640×480 to stay smooth', () => {
  expect(needsFallback({ width: 1280, height: 720, frameRate: 30 })).toBe(true)
  expect(needsFallback({ width: 1280, height: 720, frameRate: 60 })).toBe(false)
  expect(needsFallback({ width: 1280, height: 720 })).toBe(false) // browser does not say: keep HD
  expect(needsFallback({ width: 640, height: 480, frameRate: 30 })).toBe(false) // already small
  const f = WEBCAM_FALLBACK as MediaTrackConstraints
  expect(f.width).toEqual({ ideal: 640 })
  expect(f.frameRate).toEqual({ ideal: 60 })
})

test('the preview and 3D hand follow the real video shape', () => {
  expect(videoAspect(1280, 720)).toBeCloseTo(16 / 9)
  expect(videoAspect(640, 480)).toBeCloseTo(4 / 3)
  expect(videoAspect(0, 0)).toBeCloseTo(4 / 3) // not known yet
})
