import { expect, test } from 'vitest'
import { cameraErrorReason } from '../../src/camera/webcam'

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
