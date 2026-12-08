import { expect, test } from 'vitest'
import { AUTO_DOWN_FPS, AUTO_UP_FPS, AutoQuality, qualityLadder } from '../../src/render/autoQuality'
import { QUALITY } from '../../src/settings'

test('targets about 50 FPS: steps down under 45, back up over 58', () => {
  expect(AUTO_DOWN_FPS).toBe(45)
  expect(AUTO_UP_FPS).toBe(58)
})

test('the ladder drops shadows, then bloom, then resolution, never above the chosen quality', () => {
  expect(qualityLadder(QUALITY.high, 2)).toEqual([
    { pixelRatio: 2, bloom: true, shadows: true },
    { pixelRatio: 2, bloom: true, shadows: false },
    { pixelRatio: 2, bloom: false, shadows: false },
    { pixelRatio: 1.5, bloom: false, shadows: false },
    { pixelRatio: 1.25, bloom: false, shadows: false },
    { pixelRatio: 1, bloom: false, shadows: false },
    { pixelRatio: 0.75, bloom: false, shadows: false },
  ])
  // A 1× screen never renders above 1×; "low" has no effects to drop.
  expect(qualityLadder(QUALITY.high, 1)[0]).toEqual({ pixelRatio: 1, bloom: true, shadows: true })
  expect(qualityLadder(QUALITY.low, 2)).toEqual([
    { pixelRatio: 1, bloom: false, shadows: false },
    { pixelRatio: 0.75, bloom: false, shadows: false },
  ])
})

function feed(a: AutoQuality, fps: number, secs: number) {
  const changes = []
  for (let i = 0; i < secs; i++) {
    const c = a.feed(fps)
    if (c) changes.push(c)
  }
  return changes
}

test('after a short warm-up, 3 slow seconds step down one level at a time', () => {
  const a = new AutoQuality(qualityLadder(QUALITY.high, 2))
  expect(feed(a, 20, 2)).toEqual([]) // warm-up (loading, first frames)
  expect(feed(a, 20, 2)).toEqual([])
  expect(feed(a, 20, 1)).toEqual([{ pixelRatio: 2, bloom: true, shadows: false }])
  expect(feed(a, 20, 3)).toEqual([{ pixelRatio: 2, bloom: false, shadows: false }])
  // A fast second in between restarts the count.
  expect(feed(a, 20, 2)).toEqual([])
  expect(feed(a, 50, 1)).toEqual([])
  expect(feed(a, 20, 2)).toEqual([])
})

test('8 smooth seconds step back up, never above the top', () => {
  const ladder = qualityLadder(QUALITY.medium, 2)
  const a = new AutoQuality(ladder)
  feed(a, 20, 2 + 3)
  expect(a.level).toEqual(ladder[1])
  expect(feed(a, 60, 7)).toEqual([])
  expect(feed(a, 60, 1)).toEqual([ladder[0]])
  expect(feed(a, 60, 30)).toEqual([])
})

test('the bottom level stays put however slow', () => {
  const ladder = qualityLadder(QUALITY.low, 1)
  const a = new AutoQuality(ladder)
  feed(a, 5, 60)
  expect(a.level).toEqual(ladder[ladder.length - 1])
})

test('a step up that turns out too slow waits twice as long before trying again', () => {
  const ladder = qualityLadder(QUALITY.high, 2)
  const a = new AutoQuality(ladder)
  feed(a, 20, 2 + 3) // down to level 1
  feed(a, 60, 8) // up to level 0
  expect(a.level).toEqual(ladder[0])
  feed(a, 20, 3) // too slow again: down
  expect(a.level).toEqual(ladder[1])
  expect(feed(a, 60, 15)).toEqual([])
  expect(feed(a, 60, 1)).toEqual([ladder[0]])
})

test('once the player picks effects with B, only the resolution is adjusted', () => {
  const ladder = qualityLadder(QUALITY.high, 2)
  const a = new AutoQuality(ladder)
  feed(a, 20, 2 + 3)
  a.lockEffects()
  // Locked at "bloom on, no shadows": every level keeps those, only the resolution moves.
  expect(feed(a, 20, 3)).toEqual([{ pixelRatio: 1.5, bloom: true, shadows: false }])
  expect(feed(a, 60, 8)).toEqual([{ pixelRatio: 2, bloom: true, shadows: false }])
  // Effects of a level are only a suggestion now: the game keeps the player's choice.
  expect(a.effectsLocked).toBe(true)
})

test('switched off, it never changes anything', () => {
  const a = new AutoQuality(qualityLadder(QUALITY.high, 2))
  a.enabled = false
  expect(feed(a, 5, 30)).toEqual([])
})
