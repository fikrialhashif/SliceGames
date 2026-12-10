import { expect, test } from 'vitest'
import { hitNpc, makeNpc, RISE_S, stepNpc, type Npc, type NpcEvent } from '../../src/npc/brain'
import { ENEMIES } from '../../src/npc/roster'

const DT = 1 / 30
/** Run `n` for `secs` against a player at `p` (which may move each frame), collecting events. */
function run(n: Npc, secs: number, p: { x: number; z: number } | ((t: number) => { x: number; z: number }), t0 = 0) {
  const ev: NpcEvent[] = []
  for (let t = t0; t < t0 + secs; t += DT) ev.push(...stepNpc(n, DT, t, typeof p === 'function' ? p(t) : p))
  return ev
}
const risen = (kind: Parameters<typeof makeNpc>[0], x: number, z: number) => {
  const n = makeNpc(kind, x, z, 0, 1)
  run(n, RISE_S + 0.05, { x: 1000, z: 1000 })
  return n
}

test('it rises from the ground first and cannot be hurt meanwhile', () => {
  const n = makeNpc('soldier', 0, -20, 0, 1)
  expect(n.state).toBe('rise')
  expect(hitNpc(n, 50, null, 0.1)).toBe(false)
  expect(n.hp).toBe(ENEMIES.soldier.hp)
  run(n, RISE_S + 0.05, { x: 0, z: 0 })
  expect(n.state).not.toBe('rise')
})

test('a melee enemy walks up, telegraphs, then lands the blow if the player stayed', () => {
  const n = risen('soldier', 0, -15)
  const ev = run(n, 8, { x: 0, z: 0 }, 2)
  const firstWind = ev.findIndex((e) => e.type === 'windup')
  const firstHit = ev.findIndex((e) => e.type === 'hit')
  expect(firstWind).toBeGreaterThanOrEqual(0)
  expect(firstHit).toBeGreaterThan(firstWind)
  expect(ev.find((e) => e.type === 'hit')).toMatchObject({ damage: ENEMIES.soldier.damage })
  expect(Math.hypot(n.x, n.z)).toBeLessThan(ENEMIES.soldier.reach + 0.1)
})

test('stepping out of reach during the windup makes the blow miss', () => {
  const n = risen('soldier', 0, -3)
  let away = false
  const ev: NpcEvent[] = []
  for (let t = 2; t < 2 + ENEMIES.soldier.windup + 0.6; t += DT) {
    const e = stepNpc(n, DT, t, away ? { x: 0, z: 12 } : { x: 0, z: 0 })
    if (e.some((x) => x.type === 'windup')) away = true
    ev.push(...e)
  }
  expect(ev.some((e) => e.type === 'windup')).toBe(true)
  expect(ev.some((e) => e.type === 'hit')).toBe(false)
})

test('an archer keeps its distance and looses arrows aimed at the player', () => {
  const n = risen('archer', 0, -40)
  const ev = run(n, 10, { x: 0, z: 0 }, 2)
  const shot = ev.find((e) => e.type === 'shoot')
  expect(shot).toBeDefined()
  if (shot?.type === 'shoot') {
    expect(Math.hypot(shot.to.x, shot.to.z)).toBeLessThan(0.01)
    expect(shot.damage).toBe(ENEMIES.archer.damage)
  }
  const d = Math.hypot(n.x, n.z)
  expect(d).toBeGreaterThan(ENEMIES.archer.reach * 0.4)
  expect(d).toBeLessThanOrEqual(ENEMIES.archer.reach + 0.5)
  // Too close: it backs off.
  const near = risen('archer', 0, -4)
  run(near, 2, { x: 0, z: 0 }, 2)
  expect(Math.hypot(near.x, near.z)).toBeGreaterThan(4)
})

test('a boar charges along a locked line: it hits a player who stands, misses one who sidesteps', () => {
  const a = risen('boar', 0, -12)
  expect(run(a, 4, { x: 0, z: 0 }, 2).some((e) => e.type === 'hit')).toBe(true)
  const b = risen('boar', 0, -12)
  let moved = false
  const ev: NpcEvent[] = []
  for (let t = 2; t < 5; t += DT) {
    const e = stepNpc(b, DT, t, moved ? { x: 6, z: 0 } : { x: 0, z: 0 })
    if (e.some((x) => x.type === 'charge')) moved = true
    ev.push(...e)
  }
  expect(ev.some((e) => e.type === 'charge')).toBe(true)
  expect(ev.some((e) => e.type === 'hit')).toBe(false)
})

test('flyers hover above the ground and dive at the player', () => {
  const n = risen('hawk', 0, -20)
  run(n, 1, { x: 0, z: 0 }, 2)
  expect(n.y).toBeGreaterThan(3)
  const ev = run(n, 8, { x: 0, z: 0 }, 3)
  expect(ev.some((e) => e.type === 'hit')).toBe(true)
})

test('a heavy hit staggers and cancels the windup; enough damage knocks it out', () => {
  const n = risen('soldier', 0, -2)
  const ev = run(n, 0.2, { x: 0, z: 0 }, 2)
  expect(ev.some((e) => e.type === 'windup')).toBe(true)
  expect(hitNpc(n, 20, { x: 0, z: -8 }, 2.3)).toBe(false)
  expect(n.state).toBe('stagger')
  expect(run(n, 0.3, { x: 0, z: 0 }, 2.3).some((e) => e.type === 'hit')).toBe(false)
  expect(n.z).toBeLessThan(-2)
  expect(hitNpc(n, 1000, null, 3)).toBe(true)
  expect(n.state).toBe('dead')
  expect(hitNpc(n, 10, null, 3.1)).toBe(false)
})

test('difficulty scales enemy health', () => {
  expect(makeNpc('golem', 0, 0, 0, 1.25).maxHp).toBeCloseTo(ENEMIES.golem.hp * 1.25)
})

test('the boss throws rocks from afar and announces each third of its health lost', () => {
  const b = risen('boss', 0, -45)
  const ev = run(b, 8, { x: 0, z: 0 }, 2)
  expect(ev.some((e) => e.type === 'shoot')).toBe(true)
  const phases: number[] = []
  for (let i = 0; i < 12 && b.state !== 'dead'; i++) {
    hitNpc(b, 150, null, 20 + i)
    phases.push(...run(b, 0.1, { x: 0, z: 0 }, 20 + i).filter((e) => e.type === 'phase').map((e) => (e.type === 'phase' ? e.phase : 0)))
  }
  expect(phases).toEqual([2, 3])
})
