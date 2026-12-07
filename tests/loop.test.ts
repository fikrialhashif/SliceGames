import { expect, test } from 'vitest'
import { startLoop } from '../src/loop'

test('the loop keeps running after a frame throws', () => {
  const queue: ((t: number) => void)[] = []
  const raf = (f: (t: number) => void) => queue.push(f)
  const errors: unknown[] = []
  let frames = 0
  startLoop((t) => {
    frames++
    if (t === 2) throw new Error('boom')
  }, raf, (e) => errors.push(e))
  for (let t = 1; t <= 4; t++) queue.shift()!(t)
  expect(frames).toBe(4)
  expect(errors).toHaveLength(1)
})
