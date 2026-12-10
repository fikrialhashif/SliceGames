import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Battle, type BattleFrame } from '../../src/npc/battle'
import { makeNpc, RISE_S } from '../../src/npc/brain'
import { REST_S } from '../../src/npc/waves'
import { RUIN_GATES } from '../../src/world/ruins'

const DT = 1 / 30
const P = { x: 0, z: 0 }
function run(b: Battle, from: number, secs: number, p: { x: number; z: number } | ((t: number) => { x: number; z: number }) = P) {
  const frames: BattleFrame[] = []
  for (let t = from; t < from + secs; t += DT) frames.push(b.update(DT, t, typeof p === 'function' ? p(t) : p, []))
  return frames
}
/** A battle with one risen enemy of `kind` at (x, z), waves held off. */
function one(kind: Parameters<typeof makeNpc>[0], x: number, z: number) {
  const b = new Battle('normal', () => 0.5, { waves: [] })
  const n = b.place(kind, x, z)
  run(b, 0, RISE_S + 0.05, { x: 500, z: 500 })
  return { b, n }
}

test('after the rest, the first wave rises from the rune gates', () => {
  const b = new Battle('normal', () => 0.5)
  const before = run(b, 0, REST_S - 0.2)
  expect(before.some((f) => f.spawned.length)).toBe(false)
  let started = false
  let spawned = 0
  for (let t = REST_S - 0.2; t < REST_S + 3; t += DT) {
    const f = b.update(DT, t, P, [])
    started ||= f.waveStarted === 1
    for (const n of f.spawned) {
      spawned++
      expect(Math.min(...RUIN_GATES.map((g) => Math.hypot(g.x - n.x, g.z - n.z)))).toBeLessThan(3)
    }
  }
  expect(started).toBe(true)
  expect(spawned).toBeGreaterThan(2)
})

test('a blast hurts what is inside, more at the centre, shoves it out, and reports each defeat once', () => {
  const b = new Battle('normal', () => 0.5, { waves: [] })
  const near = b.place('soldier', 1, -20)
  const edge = b.place('soldier', 6, -20)
  const out = b.place('soldier', 20, -20)
  run(b, 0, RISE_S + 0.05, { x: 500, z: 500 })
  const hit = b.blast({ x: 0, y: 0, z: -20 }, 8, 'grieta', 0.5, 2)
  expect(hit).toContain(near)
  expect(hit).toContain(edge)
  expect(hit).not.toContain(out)
  expect(near.maxHp - near.hp).toBeGreaterThan(edge.maxHp - edge.hp)
  expect(out.hp).toBe(out.maxHp)
  b.blast({ x: 0, y: 0, z: -20 }, 8, 'astral', 3, 2.1)
  const f = run(b, 2.1, 0.1)
  const defeated = f.flatMap((x) => x.defeated)
  expect(defeated.map((d) => d.npc)).toContain(near)
  expect(defeated.find((d) => d.npc === near)?.by).toBe('astral')
  expect(run(b, 2.3, 0.2).flatMap((x) => x.defeated)).toHaveLength(0)
  expect(b.npcs).not.toContain(near)
})

test('a bolt ray stops at the nearest enemy on its line', () => {
  const b = new Battle('normal', () => 0.5, { waves: [] })
  const front = b.place('soldier', 0, -10)
  b.place('soldier', 0, -20)
  b.place('soldier', 5, -5)
  run(b, 0, RISE_S + 0.05, { x: 500, z: 500 })
  const hit = b.ray(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0, 0, -1), 100)
  expect(hit?.npc).toBe(front)
  expect(hit?.dist).toBeGreaterThan(8)
  expect(hit?.dist).toBeLessThan(10)
  expect(b.ray(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(1, 0, 0), 100)).toBeNull()
})

test('a push cone shoves and hurts enemies in front, not behind', () => {
  const b = new Battle('normal', () => 0.5, { waves: [] })
  const ahead = b.place('wolf', 0, -6)
  const behind = b.place('wolf', 0, 6)
  run(b, 0, RISE_S + 0.05, { x: 500, z: 500 })
  const got = b.cone({ x: 0, z: 0 }, { x: 0, z: -1 }, 20, Math.cos(0.6), 'push', 1, 2)
  expect(got).toEqual([ahead])
  expect(ahead.vz).toBeLessThan(-3)
  expect(behind.hp).toBe(behind.maxHp)
})

test('enemy blows lower the player health; at zero the battle is lost', () => {
  const { b } = one('golem', 0, -2.5)
  let lost = false
  let hurt = 0
  for (let t = 2; t < 200 && !lost; t += DT) {
    const f = b.update(DT, t, P, [])
    hurt += f.hurt.length
    lost = f.lost
  }
  expect(hurt).toBeGreaterThan(0)
  expect(lost).toBe(true)
  expect(b.health.down).toBe(true)
})

test('arrows land where the player stood: standing still is hit, stepping aside dodges', () => {
  const a = one('archer', 0, -20)
  const hits = run(a.b, 2, 4).flatMap((f) => f.hurt)
  expect(hits.length).toBeGreaterThan(0)
  let shotAt = Infinity
  const d2 = one('archer', 0, -20)
  const frames: BattleFrame[] = []
  for (let t = 2; t < 6; t += DT) {
    const f = d2.b.update(DT, t, t > shotAt ? { x: 4, z: 0 } : P, [])
    if (f.shots.length && shotAt === Infinity) shotAt = t
    frames.push(f)
  }
  expect(shotAt).toBeLessThan(Infinity)
  const firstLanding = frames.findIndex((f) => f.landed.length > 0)
  expect(firstLanding).toBeGreaterThan(0)
  expect(frames.slice(0, firstLanding + 1).some((f) => f.hurt.length)).toBe(false)
})

test('a slime that is cut splits in two small ones', () => {
  const { b, n } = one('slime', 0, -10)
  b.damage(n, 'slice', 10, null, 3)
  const f = run(b, 3, 0.1)
  expect(f.flatMap((x) => x.defeated).map((d) => d.npc)).toContain(n)
  const kids = b.npcs.filter((x) => x.kind === 'slimelet')
  expect(kids).toHaveLength(2)
  expect(f.flatMap((x) => x.spawned).filter((x) => x.kind === 'slimelet')).toHaveLength(2)
})

test('the boss calls help when it loses a third of its health', () => {
  const { b, n } = one('boss', 0, -40)
  const waiting = b.runner.waiting
  b.damage(n, 'astral', (n.maxHp * 0.4) / 95, null, 3)
  const f = run(b, 3, 0.2)
  expect(f.some((x) => x.phase === 2)).toBe(true)
  expect(b.runner.waiting).toBeGreaterThan(waiting)
})

test('enemies do not stack on one another', () => {
  const b = new Battle('normal', () => 0.5, { waves: [] })
  const a = b.place('soldier', 0, -10)
  const c = b.place('soldier', 0, -10)
  run(b, 0, RISE_S + 0.5, { x: 0, z: 30 })
  expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeGreaterThan(0.6)
})

test('lifted enemies follow the hand, and a hard throw hurts them on landing', () => {
  const { b, n } = one('wolf', 0, -6)
  expect(b.grab(n)).toBe(true)
  b.holdAt(n, { x: 1, y: 3, z: -4 })
  run(b, 2, 0.2)
  expect(n.y).toBeCloseTo(3)
  b.throwNpc(n, { x: 0, y: 6, z: -18 })
  const f = run(b, 2.2, 3)
  expect(f.some((x) => x.lands.length)).toBe(true)
  expect(n.hp).toBeLessThan(n.maxHp)
  const { b: b2, n: golem } = one('golem', 0, -6)
  expect(b2.grab(golem)).toBe(false)
})

test('custom spawn points: enemies come out at the given gates instead of the ruins’ gates', () => {
  const gates = [{ x: 100, z: 100 }]
  const b = new Battle('normal', () => 0.5, { waves: [{ boss: false, spawns: ['wolf', 'soldier'] }], gates })
  let n = 0
  for (const f of run(b, 0, REST_S + 2)) {
    for (const s of f.spawned) {
      n++
      expect(Math.hypot(s.x - 100, s.z - 100)).toBeLessThan(8)
    }
  }
  expect(n).toBe(2)
})
