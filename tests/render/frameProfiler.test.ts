import { expect, test } from 'vitest'
import { FrameProfiler } from '../../src/render/frameProfiler'

/** Fake clock: each call to `spend` advances time. */
function clock() {
  let t = 0
  return { now: () => t, spend: (ms: number) => (t += ms) }
}

test('reports average and worst time per section and per frame', () => {
  const c = clock()
  const p = new FrameProfiler(c.now)
  for (const ms of [2, 6]) {
    p.frameStart()
    c.spend(ms)
    p.mark('detect')
    c.spend(1)
    p.mark('render')
    p.frameEnd()
  }
  const r = p.summary()
  expect(r.sections.detect).toEqual({ avg: 4, max: 6 })
  expect(r.sections.render).toEqual({ avg: 1, max: 1 })
  expect(r.frame).toEqual({ avg: 5, max: 7 })
  expect(r.frames).toBe(2)
})

test('a section that did not run in some frames averages over the frames it ran', () => {
  const c = clock()
  const p = new FrameProfiler(c.now)
  p.frameStart()
  c.spend(10)
  p.mark('cut')
  p.frameEnd()
  p.frameStart()
  p.frameEnd()
  expect(p.summary().sections.cut).toEqual({ avg: 10, max: 10 })
})

test('summary resets the window', () => {
  const c = clock()
  const p = new FrameProfiler(c.now)
  p.frameStart()
  c.spend(3)
  p.mark('a')
  p.frameEnd()
  p.summary()
  const r = p.summary()
  expect(r.frames).toBe(0)
  expect(r.sections).toEqual({})
})

test('formats a short readout listing the slowest sections first', () => {
  const c = clock()
  const p = new FrameProfiler(c.now)
  p.frameStart()
  c.spend(1)
  p.mark('fisika')
  c.spend(9)
  p.mark('deteksi')
  p.frameEnd()
  const text = FrameProfiler.format(p.summary())
  expect(text.indexOf('deteksi')).toBeLessThan(text.indexOf('fisika'))
  expect(text).toContain('9.0')
})
