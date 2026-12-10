import { describe, expect, test } from 'vitest'
import { battleEndLayers, bossRoarLayers, enemyDownLayers, enemyShotLayers, playerHurtLayers, waveHornLayers, windupLayers, collapseLayers, menuLayers, outputGain, gunImpactLayers, gunReadyLayers, gunShotLayers, grietaBlastLayers, grietaFizzleLayers, grietaPullLayers, grietaReleaseLayers, holeBlastLayers, astralSummonLayers, meteorWhistleLayers, meteorBlastLayers, holeImplodeLayers, holeOpenLayers, holeSwallowLayers, holeTearLayers, layerEnd, runeBoomLayers, sliceLayers, whooshLayers, whooshSampleParams, type SoundLayer } from '../../src/audio/sound'

const end = (ls: SoundLayer[]) => Math.max(...ls.map(layerEnd))
const loud = (ls: SoundLayer[]) => ls.reduce((s, l) => s + l.gain, 0)

test('the swing is a bright, airy hiss of about a third of a second', () => {
  for (const v of [2, 6, 12]) {
    const w = whooshLayers(v)
    expect(end(w)).toBeGreaterThan(0.28)
    expect(end(w)).toBeLessThan(0.45)
    for (const l of w) expect(l.source).toBe('noise')
    expect(Math.max(...w.map((l) => Math.max(l.freqFrom, l.freqTo)))).toBeGreaterThanOrEqual(9000)
  }
})

test('faster swings are louder and a little snappier', () => {
  expect(loud(whooshLayers(12))).toBeGreaterThan(loud(whooshLayers(2)))
  expect(end(whooshLayers(12))).toBeLessThanOrEqual(end(whooshLayers(2)))
})

test('whoosh stays safe for any speed', () => {
  for (const v of [0, 1, 50, 1000, Number.NaN]) {
    const w = whooshLayers(v)
    for (const l of w) {
      expect(l.gain).toBeGreaterThan(0)
      expect(l.gain).toBeLessThanOrEqual(1)
    }
    expect(end(w)).toBeLessThan(0.5)
  }
})

test('a hit starts with a sharp crack made of a few very short bursts', () => {
  const h = sliceLayers(1)
  const bursts = h.filter((l) => l.attack <= 0.002 && l.attack + l.decay < 0.08)
  expect(bursts.length).toBeGreaterThanOrEqual(2)
  expect(new Set(bursts.map((l) => l.delay)).size).toBeGreaterThanOrEqual(2)
  expect(Math.min(...bursts.map((l) => l.delay))).toBe(0)
})

test('a slice hit is made only of filtered noise (no ringing tones that sound like a sword clash)', () => {
  for (const n of [1, 3, 5]) for (const l of sliceLayers(n)) expect(l.source).toBe('noise')
})

test('more objects cut sound fuller but never clip', () => {
  expect(loud(sliceLayers(4))).toBeGreaterThan(loud(sliceLayers(1)))
  for (const l of sliceLayers(10)) expect(l.gain).toBeLessThanOrEqual(1)
})

test('a collapse rumbles for over a second, longer and louder for bigger pieces', () => {
  const big = collapseLayers(30)
  const small = collapseLayers(2)
  expect(end(big)).toBeGreaterThanOrEqual(1.3)
  expect(end(big)).toBeLessThan(2.2)
  expect(end(big)).toBeGreaterThan(end(small))
  expect(loud(big)).toBeGreaterThan(loud(small))
  for (const l of [...big, ...small]) expect(l.gain).toBeLessThanOrEqual(1)
})

test('a collapse has crumbling bursts spread over time and only deep tones', () => {
  const c = collapseLayers(20)
  const crumbs = c.filter((l) => l.source === 'noise' && l.attack + l.decay < 0.2)
  expect(crumbs.length).toBeGreaterThanOrEqual(4)
  expect(Math.max(...crumbs.map((l) => l.delay))).toBeGreaterThan(0.5)
  for (const l of c) if (l.source === 'sine') expect(Math.max(l.freqFrom, l.freqTo)).toBeLessThan(100)
})

test('the recorded swing gets louder and a touch higher for faster swipes, within safe limits', () => {
  const slow = whooshSampleParams(2, 0.5)
  const fast = whooshSampleParams(12, 0.5)
  expect(fast.gain).toBeGreaterThan(slow.gain)
  expect(fast.rate).toBeGreaterThan(slow.rate)
  for (const v of [0, 50, Number.NaN])
    for (const r of [0, 1]) {
      const p = whooshSampleParams(v, r)
      expect(p.gain).toBeGreaterThan(0)
      expect(p.gain).toBeLessThanOrEqual(1)
      expect(p.rate).toBeGreaterThanOrEqual(0.9)
      expect(p.rate).toBeLessThanOrEqual(1.15)
    }
})

test('the recorded swing varies slightly so repeats do not sound identical', () => {
  expect(whooshSampleParams(6, 0).rate).not.toBe(whooshSampleParams(6, 1).rate)
})

test('the rune boom is a deep, sudden blast that rolls on for about a second', () => {
  const b = runeBoomLayers(20)
  expect(Math.min(...b.map((l) => l.delay))).toBe(0)
  const sub = b.filter((l) => l.source === 'sine')
  expect(sub.length).toBeGreaterThan(0)
  for (const l of sub) {
    expect(Math.max(l.freqFrom, l.freqTo)).toBeLessThan(120)
    expect(l.attack).toBeLessThanOrEqual(0.01)
  }
  expect(Math.max(...b.map(layerEnd))).toBeGreaterThanOrEqual(1)
  expect(Math.max(...b.map(layerEnd))).toBeLessThan(2.5)
})

test('a bigger rune booms louder, never clipping', () => {
  expect(loud(runeBoomLayers(35))).toBeGreaterThan(loud(runeBoomLayers(3)))
  for (const l of runeBoomLayers(1000)) expect(l.gain).toBeLessThanOrEqual(1)
})

const dry = (ls: SoundLayer[]) => ls.filter((l) => l.delay < 0.05)
const tones = (ls: SoundLayer[]) => ls.filter((l) => l.source === 'sine')

test('shot: instant click, a buzzy laser zap gliding down, a sub kick', () => {
  const l = gunShotLayers(0.5)
  expect(l.some((x) => x.source === 'noise' && x.delay === 0 && x.attack <= 0.002 && layerEnd(x) < 0.05)).toBe(true)
  const zap = tones(l).find((x) => x.wave && x.wave !== 'sine' && x.freqFrom > 1200)!
  expect(zap).toBeTruthy()
  expect(zap.freqTo).toBeLessThan(zap.freqFrom / 4)
  expect(zap.lowpass).toBeGreaterThan(0)
  expect(tones(l).some((x) => x.freqTo < 70)).toBe(true)
  for (const x of l) expect(x.gain).toBeLessThanOrEqual(1)
})

test('shot: a tight dry hit followed by quieter echoes bouncing off the buildings', () => {
  const l = gunShotLayers(0.5)
  expect(end(dry(l))).toBeLessThan(0.35)
  const echoes = l.filter((x) => x.delay >= 0.08)
  expect(new Set(echoes.map((x) => x.delay)).size).toBeGreaterThanOrEqual(2)
  expect(Math.max(...echoes.map((x) => x.gain))).toBeLessThan(Math.max(...dry(l).map((x) => x.gain)))
  expect(end(l)).toBeLessThan(1.2)
})

test('shots vary a little so rapid fire does not sound copy-pasted', () => {
  const zap = (r: number) => tones(gunShotLayers(r)).find((x) => x.wave === 'sawtooth')!.freqFrom
  expect(zap(0)).not.toBe(zap(1))
  expect(Math.abs(zap(0) - zap(1)) / zap(0.5)).toBeLessThan(0.2)
})

test('ready: a short soft rising charge-up chime', () => {
  const l = gunReadyLayers()
  expect(end(l)).toBeLessThan(0.45)
  expect(loud(l)).toBeLessThan(0.7)
  expect(tones(l).every((x) => x.freqTo > x.freqFrom)).toBe(true)
})

test('impact: crack, a deep boom, crumbling debris and a hot sizzle', () => {
  const l = gunImpactLayers(false, 0.5)
  expect(l.some((x) => x.source === 'noise' && x.delay === 0 && x.attack <= 0.002)).toBe(true)
  const boom = tones(l).find((x) => x.freqTo < 50)!
  expect(layerEnd(boom)).toBeGreaterThan(0.35)
  const crumbs = l.filter((x) => x.source === 'noise' && x.attack + x.decay < 0.12 && x.delay > 0)
  expect(crumbs.length).toBeGreaterThanOrEqual(4)
  expect(new Set(crumbs.map((x) => x.delay)).size).toBeGreaterThanOrEqual(3)
  expect(Math.max(...crumbs.map((x) => x.delay))).toBeGreaterThan(0.15)
  expect(l.some((x) => x.source === 'noise' && x.filter === 'highpass' && x.decay >= 0.25)).toBe(true)
})

test('a breaking hit is a bigger, longer blast with a rumble', () => {
  const small = gunImpactLayers(false, 0.5)
  const big = gunImpactLayers(true, 0.5)
  expect(loud(big)).toBeGreaterThan(loud(small))
  expect(end(big)).toBeGreaterThan(1.2)
  for (const x of big) expect(x.gain).toBeLessThanOrEqual(1)
})

test('output gain follows the volume setting (0..1, base 0.8) and mute', () => {
  expect(outputGain(1, false)).toBeCloseTo(0.8)
  expect(outputGain(0.5, false)).toBeCloseTo(0.4)
  expect(outputGain(0, false)).toBe(0)
  expect(outputGain(1, true)).toBe(0)
  expect(outputGain(3, false)).toBeCloseTo(0.8)
  expect(outputGain(-1, false)).toBe(0)
})

test('menu sounds: a tiny tick for moving, a bright rising chime for choosing, a deep swell for start', () => {
  const move = menuLayers('move')
  const pick = menuLayers('select')
  const start = menuLayers('start')
  expect(end(move)).toBeLessThan(0.15)
  expect(loud(move)).toBeLessThan(loud(pick))
  expect(end(pick)).toBeLessThan(0.5)
  expect(tones(pick).some((x) => x.freqTo > x.freqFrom)).toBe(true)
  expect(end(start)).toBeGreaterThan(0.8)
  expect(tones(start).some((x) => x.freqTo < 120)).toBe(true)
})

test('black hole opening: a deep downward suck of air and a sub drop', () => {
  const o = holeOpenLayers()
  expect(end(o)).toBeGreaterThan(0.8)
  expect(o.some((l) => l.source === 'noise' && l.freqTo < l.freqFrom)).toBe(true)
  expect(o.some((l) => l.source === 'sine' && l.freqTo <= 40)).toBe(true)
  // Heavy, but no single layer can clip.
  expect(loud(o)).toBeLessThan(4)
  for (const l of o) expect(l.gain).toBeLessThanOrEqual(1)
})

test('black hole blast: a huge boom that rolls on for seconds, never clipping', () => {
  const b = holeBlastLayers()
  expect(end(b)).toBeGreaterThan(3)
  expect(b.some((l) => l.source === 'sine' && l.freqTo <= 30)).toBe(true)
  expect(b.some((l) => l.source === 'noise' && l.decay > 1.5)).toBe(true)
  expect(loud(b)).toBeLessThan(3.5)
  for (const l of b) expect(l.gain).toBeLessThanOrEqual(1)
})

test('black hole implosion: a sucking riser that swells into the blast', () => {
  const i = holeImplodeLayers()
  expect(i.some((l) => l.freqTo > l.freqFrom * 3)).toBe(true)
  for (const l of i) expect(l.attack).toBeGreaterThan(l.decay)
  expect(end(i)).toBeLessThan(0.5)
})

test('black hole opening hits hard: a sudden thump on top of the suck', () => {
  expect(holeOpenLayers().some((l) => l.source === 'sine' && l.attack < 0.01 && l.gain >= 0.8)).toBe(true)
})

test('swallowing gulps downward; tearing loose cracks and groans; bigger is longer', () => {
  const g = holeSwallowLayers(4)
  expect(g.every((l) => l.freqTo < l.freqFrom)).toBe(true)
  expect(end(holeSwallowLayers(30))).toBeGreaterThan(end(holeSwallowLayers(2)))
  const t = holeTearLayers(20)
  expect(t.some((l) => l.source === 'noise' && l.attack < 0.01)).toBe(true)
  expect(end(t)).toBeGreaterThan(end(holeTearLayers(2)))
  for (const l of [...g, ...t]) expect(l.gain).toBeLessThanOrEqual(1)
})

test('thunder: a close strike cracks then rolls for seconds; far thunder only rumbles, softer', async () => {
  const { thunderLayers } = await import('../../src/audio/sound')
  const near = thunderLayers(1)
  const far = thunderLayers(0.5)
  const end = (ls: SoundLayer[]) => Math.max(...ls.map(layerEnd))
  expect(end(near)).toBeGreaterThan(2.5)
  expect(end(near)).toBeLessThan(5)
  for (const l of near) expect(l.attack + l.decay).toBeLessThan(1.9) // the noise buffer is 2 s long
  const bright = (ls: SoundLayer[]) => ls.some((l) => l.source === 'noise' && l.freqFrom >= 2000)
  expect(bright(near)).toBe(true)
  expect(bright(far)).toBe(false)
  const peak = (ls: SoundLayer[]) => Math.max(...ls.map((l) => l.gain))
  expect(peak(far)).toBeLessThan(peak(near))
})

test('movement sounds: soft footsteps (heavier when running), a jump puff, a landing thud that grows with the fall, a dash rush', async () => {
  const { moveLayers } = await import('../../src/audio/sound')
  const loud = (l: SoundLayer[]) => l.reduce((a, x) => a + x.gain, 0)
  const step = moveLayers('step', 0, 0.3)
  const run = moveLayers('run', 0, 0.3)
  expect(step.length).toBeGreaterThan(0)
  expect(loud(step)).toBeLessThan(0.5)
  expect(loud(run)).toBeGreaterThan(loud(step))
  // Two footsteps are not identical.
  expect(moveLayers('step', 0, 0.1)[0].freqFrom).not.toBe(moveLayers('step', 0, 0.9)[0].freqFrom)
  expect(loud(moveLayers('land', 12, 0.5))).toBeGreaterThan(loud(moveLayers('land', 5, 0.5)))
  expect(Math.max(...moveLayers('dash', 0, 0.5).map(layerEnd))).toBeGreaterThan(0.2)
  expect(moveLayers('jump', 0, 0.5).length).toBeGreaterThan(0)
})

describe('Grieta Abisal sounds', () => {
  const peak = (ls: SoundLayer[]) => Math.max(...ls.map((l) => l.gain))
  const end = (ls: SoundLayer[]) => Math.max(...ls.map(layerEnd))
  const lowest = (ls: SoundLayer[]) => Math.min(...ls.filter((l) => l.source === 'sine').map((l) => Math.min(l.freqFrom, l.freqTo)))

  test('release: a bass kick and a rushing whistle; a bigger orb hits harder', () => {
    const small = grietaReleaseLayers(0.2)
    const big = grietaReleaseLayers(1)
    expect(lowest(big)).toBeLessThan(60)
    expect(peak(big)).toBeGreaterThan(peak(small))
    expect(big.some((l) => l.source === 'noise' && l.freqFrom < l.freqTo)).toBe(true)
  })

  test('pull before the blast: everything rises into the point, short', () => {
    const p = grietaPullLayers(1)
    expect(end(p)).toBeLessThan(0.4)
    for (const l of p) expect(l.freqTo).toBeGreaterThan(l.freqFrom)
  })

  test('blast: sub-bass boom, sharp crack, long rumble and a city echo; bigger is longer and louder', () => {
    const big = grietaBlastLayers(1, 20)
    const small = grietaBlastLayers(0.2, 20)
    expect(lowest(big)).toBeLessThan(35)
    expect(end(big)).toBeGreaterThan(end(small))
    expect(end(big)).toBeGreaterThan(2.5)
    expect(peak(big)).toBeGreaterThan(peak(small))
    // A crack: a very fast bright layer.
    expect(big.some((l) => l.source === 'noise' && l.freqFrom > 3000 && l.attack < 0.01)).toBe(true)
    // Echoes come back later off the buildings.
    expect(big.filter((l) => l.delay >= 0.25).length).toBeGreaterThanOrEqual(2)
  })

  test('far away: duller and quieter, but still a boom', () => {
    const near = grietaBlastLayers(1, 10)
    const far = grietaBlastLayers(1, 70)
    const bright = (ls: SoundLayer[]) => ls.filter((l) => l.source === 'noise' && l.freqFrom > 3000).reduce((a, l) => a + l.gain, 0)
    expect(bright(far)).toBeLessThan(bright(near))
    expect(peak(far)).toBeLessThan(peak(near))
    expect(lowest(far)).toBeLessThan(35)
  })

  test('fizzle: a soft falling hiss', () => {
    const f = grietaFizzleLayers()
    expect(peak(f)).toBeLessThan(0.5)
    for (const l of f) expect(l.freqTo).toBeLessThan(l.freqFrom)
  })
})

describe('Lluvia Astral sounds', () => {
  const peak = (ls: SoundLayer[]) => Math.max(...ls.map((l) => l.gain))
  const end = (ls: SoundLayer[]) => Math.max(...ls.map(layerEnd))
  const lowest = (ls: SoundLayer[]) => Math.min(...ls.filter((l) => l.source === 'sine').map((l) => Math.min(l.freqFrom, l.freqTo)))

  test('summoning: a chord that rises in, note after note, over a deep sky rumble', () => {
    const s = astralSummonLayers()
    const notes = s.filter((l) => l.source === 'sine' && l.freqFrom > 80)
    expect(notes.length).toBeGreaterThanOrEqual(4)
    for (const n of notes) expect(n.freqTo).toBeGreaterThanOrEqual(n.freqFrom)
    expect(new Set(notes.map((n) => n.delay)).size).toBeGreaterThanOrEqual(3)
    expect(s.some((l) => l.source === 'noise' && l.filter === 'lowpass' && l.freqFrom < 300 && l.decay > 1)).toBe(true)
    expect(end(s)).toBeGreaterThan(1.8)
  })

  test('whistle: falls in pitch, swells until it lands, louder when it lands near', () => {
    const near = meteorWhistleLayers(25, 0.85, false)
    const far = meteorWhistleLayers(110, 0.85, false)
    for (const l of near) expect(l.freqTo).toBeLessThan(l.freqFrom)
    expect(peak(near)).toBeGreaterThan(peak(far))
    // Loudest right as it lands.
    for (const l of near) expect(l.delay + l.attack).toBeGreaterThan(0.85 * 0.6)
    expect(end(near)).toBeLessThan(0.85 + 0.4)
    const big = meteorWhistleLayers(50, 1.35, true)
    expect(lowest(big)).toBeLessThan(lowest(meteorWhistleLayers(50, 0.85, false)))
  })

  test('impact: sub-bass, crack, rumble and echo; the finale is the most powerful by far', () => {
    const small = meteorBlastLayers(false, 40)
    const big = meteorBlastLayers(true, 40)
    expect(lowest(small)).toBeLessThan(40)
    expect(small.some((l) => l.source === 'noise' && l.freqFrom > 3000 && l.attack < 0.01)).toBe(true)
    expect(small.filter((l) => l.delay >= 0.25).length).toBeGreaterThanOrEqual(1)
    expect(peak(big)).toBeGreaterThan(peak(small))
    expect(end(big)).toBeGreaterThan(end(small) + 1)
    expect(lowest(big)).toBeLessThan(lowest(small))
  })

  test('a far impact is duller and quieter', () => {
    const near = meteorBlastLayers(false, 25)
    const far = meteorBlastLayers(false, 110)
    const bright = (ls: SoundLayer[]) => ls.filter((l) => l.source === 'noise' && l.freqFrom > 3000).reduce((a, l) => a + l.gain, 0)
    expect(bright(far)).toBeLessThan(bright(near))
    expect(peak(far)).toBeLessThan(peak(near))
  })
})

describe('battle sounds', () => {
  const peak = (ls: SoundLayer[]) => Math.max(...ls.map((l) => l.gain))
  test('the boss horn is longer and deeper than a wave horn', () => {
    const end = (ls: SoundLayer[]) => Math.max(...ls.map(layerEnd))
    expect(end(waveHornLayers(true))).toBeGreaterThan(end(waveHornLayers(false)))
    expect(Math.min(...waveHornLayers(true).map((l) => l.freqTo))).toBeLessThan(Math.min(...waveHornLayers(false).map((l) => l.freqTo)))
  })
  test('near things are louder; harder hits sound heavier; nothing clips', () => {
    expect(peak(windupLayers(1, false))).toBeGreaterThan(peak(windupLayers(0, false)))
    expect(peak(enemyShotLayers(false, 1))).toBeGreaterThan(peak(enemyShotLayers(false, 0)))
    expect(peak(playerHurtLayers(0.3))).toBeGreaterThan(peak(playerHurtLayers(0.02)))
    expect(enemyDownLayers(true, 1).length).toBeGreaterThan(enemyDownLayers(false, 1).length)
    for (const ls of [waveHornLayers(true), bossRoarLayers(), battleEndLayers(true), battleEndLayers(false), playerHurtLayers(1), enemyDownLayers(true, 1)]) expect(peak(ls)).toBeLessThanOrEqual(1)
  })
  test('winning rises, losing falls', () => {
    const w = battleEndLayers(true)
    expect(w[w.length - 1].freqFrom).toBeGreaterThan(w[0].freqFrom)
    for (const l of battleEndLayers(false)) expect(l.freqTo).toBeLessThan(l.freqFrom)
  })
})
