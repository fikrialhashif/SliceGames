import * as THREE from 'three'
import { expect, test } from 'vitest'
import { QUALITY, type MapId } from '../../src/settings'
import { buildEnvironment } from '../../src/world/environment'
import { standingVolume } from '../../src/world/destruction'

for (const map of ['senja', 'neon'] as MapId[]) {
  test(`${map}: the meter is cheap to measure and no single object is most of the city`, () => {
    const env = buildEnvironment(map, new THREE.Scene(), QUALITY.low)
    const objs = [...env.objects, ...env.movers]
    // Warm up, then take the median of several runs: one slow run under machine load is no regression.
    standingVolume(objs)
    const times: number[] = []
    let total = 0
    for (let i = 0; i < 7; i++) {
      const t = performance.now()
      total = standingVolume(objs)
      times.push(performance.now() - t)
    }
    times.sort((a, b) => a - b)
    expect(times[3]).toBeLessThan(8)
    expect(total).toBeGreaterThan(0)
    const biggest = Math.max(...objs.map((o) => standingVolume([o])))
    expect(biggest / total).toBeLessThan(0.15)
  })
}
