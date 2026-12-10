import { expect, test } from 'vitest'
import { DIFFICULTIES } from '../../src/npc/roster'
import { MAX_ALIVE, planWaves, REST_S, WaveRunner, WAVES } from '../../src/npc/waves'

const total = (w: ReturnType<typeof planWaves>[number]) => w.spawns.length

test('five waves that grow, then the boss wave', () => {
  const ws = planWaves(DIFFICULTIES.normal)
  expect(ws).toHaveLength(WAVES)
  expect(ws.slice(0, 5).every((w) => !w.boss)).toBe(true)
  expect(ws[5].boss).toBe(true)
  expect(ws[5].spawns[0]).toBe('boss')
  for (let i = 1; i < 5; i++) expect(total(ws[i])).toBeGreaterThan(total(ws[i - 1]))
  // The bestiary shows up across the waves.
  const all = new Set(ws.flatMap((w) => w.spawns))
  for (const k of ['golem', 'slime', 'bat', 'soldier', 'archer', 'wolf', 'boar', 'hawk', 'boss']) expect(all.has(k as never)).toBe(true)
})

test('difficulty changes the numbers but always one boss', () => {
  const e = planWaves(DIFFICULTIES.easy)
  const h = planWaves(DIFFICULTIES.hard)
  expect(total(e[2])).toBeLessThan(total(h[2]))
  for (const ws of [e, h]) expect(ws[5].spawns.filter((k) => k === 'boss')).toHaveLength(1)
  for (const w of e) expect(total(w)).toBeGreaterThan(0)
})

test('a rest, then the wave spawns a few at a time, capped; cleared → next wave; boss down → won', () => {
  const r = new WaveRunner(planWaves(DIFFICULTIES.normal))
  let alive = 0
  let t = 0
  const started: number[] = []
  let won = false
  let maxAlive = 0
  for (; t < 2000 && !won; t += 0.1) {
    const u = r.update(t, alive)
    if (u.started !== null) started.push(u.started)
    alive += u.spawn.length
    maxAlive = Math.max(maxAlive, alive)
    // The player knocks one out every half second.
    if (alive > 0 && Math.round(t * 10) % 5 === 0) alive--
    won = u.won
  }
  expect(won).toBe(true)
  expect(started).toEqual([1, 2, 3, 4, 5, 6])
  expect(maxAlive).toBeLessThanOrEqual(MAX_ALIVE)
  expect(r.phase).toBe('won')
})

test('the first wave starts after the rest; nothing spawns while resting', () => {
  const r = new WaveRunner(planWaves(DIFFICULTIES.normal))
  expect(r.update(0, 0).spawn).toHaveLength(0)
  expect(r.update(REST_S - 0.1, 0).spawn).toHaveLength(0)
  const u = r.update(REST_S + 0.01, 0)
  expect(u.started).toBe(1)
  expect(u.spawn.length).toBeGreaterThan(0)
})

test('extra enemies (the boss calling help) join the current wave', () => {
  const r = new WaveRunner([{ boss: true, spawns: ['boss'] }])
  r.update(0, 0)
  r.update(REST_S + 0.01, 0)
  r.add(['golem', 'slime'])
  const got: string[] = []
  for (let t = REST_S + 0.1; t < REST_S + 5; t += 0.1) got.push(...r.update(t, 1).spawn)
  expect(got).toEqual(['golem', 'slime'])
  expect(r.update(REST_S + 6, 1).won).toBe(false)
  expect(r.update(REST_S + 7, 0).won).toBe(true)
})

test('no waves: nothing happens', () => {
  const r = new WaveRunner([])
  expect(r.update(100, 0)).toEqual({ spawn: [], started: null, cleared: null, won: false })
})

test('hasBoss: whether the plan ends on a boss wave', async () => {
  const { WaveRunner, planWaves } = await import('../../src/npc/waves')
  const { DIFFICULTIES } = await import('../../src/npc/roster')
  expect(new WaveRunner(planWaves(DIFFICULTIES.normal)).hasBoss).toBe(true)
  expect(new WaveRunner([{ boss: false, spawns: ['wolf'] }]).hasBoss).toBe(false)
})
