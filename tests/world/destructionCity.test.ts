import * as THREE from 'three'
import { expect, test } from 'vitest'
import { QUALITY, type MapId } from '../../src/settings'
import { buildEnvironment } from '../../src/world/environment'
import { standingVolume } from '../../src/world/destruction'

for (const map of ['senja', 'neon'] as MapId[]) {
  test(`${map}: the meter is cheap to measure and no single object is most of the city`, () => {
    const env = buildEnvironment(map, new THREE.Scene(), QUALITY.low)
    const objs = [...env.objects, ...env.movers]
    standingVolume(objs)
    const t = performance.now()
    const total = standingVolume(objs)
    expect(performance.now() - t).toBeLessThan(8)
    expect(total).toBeGreaterThan(0)
    const biggest = Math.max(...objs.map((o) => standingVolume([o])))
    expect(biggest / total).toBeLessThan(0.15)
  })
}
