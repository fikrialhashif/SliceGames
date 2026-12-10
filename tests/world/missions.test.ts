import { expect, test } from 'vitest'
import { ACTIVE_MISSIONS, loadMissions, MISSIONS, MissionBook, saveMissions } from '../../src/world/missions'

function memory() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

test('each map has its own list of 13 missions with unique ids, text and a bonus', () => {
  for (const map of ['senja', 'neon', 'pelabuhan'] as const) {
    const list = MISSIONS[map]
    expect(list).toHaveLength(13)
    expect(new Set(list.map((m) => m.id)).size).toBe(13)
    for (const m of list) {
      expect(m.text.length).toBeGreaterThan(5)
      expect(m.bonus).toBeGreaterThan(0)
      expect(m.goal).toBeGreaterThan(0)
    }
  }
  expect(MISSIONS.senja.map((m) => m.id)).not.toEqual(MISSIONS.neon.map((m) => m.id))
})

test('three missions are active; finishing one brings in the next', () => {
  const b = new MissionBook('senja')
  expect(ACTIVE_MISSIONS).toBe(3)
  const first = b.active.map((m) => m.id)
  expect(first).toEqual(MISSIONS.senja.slice(0, 3).map((m) => m.id))
  // Senja's first mission: knock down 10 trees.
  let done: string[] = []
  for (let i = 0; i < 10; i++) done = done.concat(b.feed({ type: 'knock', kind: 'tree', by: 'slice' }).map((m) => m.id))
  expect(done).toEqual([first[0]])
  expect(b.stars).toBe(1)
  expect(b.active.map((m) => m.id)).toEqual(MISSIONS.senja.slice(1, 4).map((m) => m.id))
})

test('counting missions add up; record missions keep the best value', () => {
  const b = new MissionBook('senja')
  b.feed({ type: 'knock', kind: 'tree', by: 'gun' })
  b.feed({ type: 'knock', kind: 'tree', by: 'gun' })
  expect(b.active[0].progress).toBe(2)
  const combo = b.active.find((m) => m.id === 'senja-combo10')!
  b.feed({ type: 'combo', count: 6 })
  b.feed({ type: 'combo', count: 4 })
  expect(b.active.find((m) => m.id === combo.id)!.progress).toBe(6)
  expect(b.feed({ type: 'combo', count: 10 }).map((m) => m.id)).toEqual(['senja-combo10'])
})

test('only matching events count: the right thing, the right skill', () => {
  const b = new MissionBook('senja')
  const slice3 = () => b.active.find((m) => m.id === 'senja-slice-buildings')!
  b.feed({ type: 'knock', kind: 'building', by: 'gun' })
  b.feed({ type: 'knock', kind: 'car', by: 'slice' })
  expect(slice3().progress).toBe(0)
  b.feed({ type: 'knock', kind: 'apartment', by: 'slice' })
  expect(slice3().progress).toBe(1)
})

test('missions that are not active do not move', () => {
  const b = new MissionBook('senja')
  b.feed({ type: 'alarm' })
  b.feed({ type: 'alarm' })
  expect(b.stars).toBe(0)
  expect(b.progressOf('senja-alarms')).toBe(0)
})

test('progress and finished missions are saved per map and survive bad storage', () => {
  const st = memory()
  const b = new MissionBook('senja')
  for (let i = 0; i < 12; i++) b.feed({ type: 'knock', kind: 'tree', by: 'slice' })
  b.feed({ type: 'combo', count: 7 })
  expect(b.dirty).toBe(true)
  saveMissions(st, b)
  expect(b.dirty).toBe(false)
  const again = new MissionBook('senja', loadMissions(st, 'senja'))
  expect(again.stars).toBe(1)
  expect(again.progressOf('senja-combo10')).toBe(7)
  expect(new MissionBook('neon', loadMissions(st, 'neon')).stars).toBe(0)
  st.setItem('tebas-jari.missions.senja', '{nonsense')
  expect(new MissionBook('senja', loadMissions(st, 'senja')).stars).toBe(0)
  const broken = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
  expect(loadMissions(broken, 'senja')).toEqual({ done: [], progress: {} })
  expect(() => saveMissions(broken, b)).not.toThrow()
})

test('with every mission done nothing is active and stars are full', () => {
  const all = { done: MISSIONS.neon.map((m) => m.id), progress: {} }
  const b = new MissionBook('neon', all)
  expect(b.active).toEqual([])
  expect(b.stars).toBe(13)
  expect(b.total).toBe(13)
})

test('Kota Pelabuhan has its own harbour missions: containers, ships, cranes', () => {
  const b = new MissionBook('pelabuhan')
  const all = MISSIONS.pelabuhan
  expect(new Set(all.map((m) => m.id)).size).toBe(13)
  expect(all.every((m) => m.id.startsWith('pelabuhan-'))).toBe(true)
  const counts = (kind: string, by: 'slice' | 'gun' = 'slice') =>
    all.filter((m) => m.count({ type: 'knock', kind, by }) > 0).map((m) => m.id)
  expect(counts('container').length).toBeGreaterThan(0)
  expect(counts('ship').length).toBeGreaterThan(0)
  expect(counts('crane').length).toBeGreaterThan(0)
  // The first active one moves with containers.
  const before = b.active[0].progress
  b.feed({ type: 'knock', kind: 'container', by: 'gun' })
  expect(b.active[0].progress).toBe(before + 1)
})

test('Grieta Abisal has a mission on every map: throws, knocks, and the most from one blast', () => {
  // Only active missions count: finish every other one first.
  const only = (map: 'senja' | 'neon' | 'pelabuhan', id: string) => new MissionBook(map, { done: MISSIONS[map].map((m) => m.id).filter((x) => x !== id), progress: {} })
  const senja = only('senja', 'senja-grieta')
  for (let i = 0; i < 2; i++) senja.feed({ type: 'cast', spell: 'grieta' })
  expect(senja.progressOf('senja-grieta')).toBe(2)
  const neon = only('neon', 'neon-grieta')
  neon.feed({ type: 'knock', kind: 'car', by: 'grieta' })
  neon.feed({ type: 'knock', kind: 'car', by: 'gun' })
  expect(neon.progressOf('neon-grieta')).toBe(1)
  const port = only('pelabuhan', 'pelabuhan-grieta5')
  port.feed({ type: 'grieta', things: 3 })
  port.feed({ type: 'grieta', things: 2 })
  expect(port.progressOf('pelabuhan-grieta5')).toBe(3)
})

test('Reruntuhan Rune missions count defeats, waves and a Hard win', () => {
  const ids = MISSIONS.reruntuhan.map((m) => m.id)
  expect(ids).toHaveLength(13)
  const def = (id: string) => MISSIONS.reruntuhan.find((m) => m.id === id)!
  expect(def('reruntuhan-wolves').count({ type: 'defeat', enemy: 'wolf', by: 'gun' })).toBe(1)
  expect(def('reruntuhan-wolves').count({ type: 'knock', kind: 'tree', by: 'gun' })).toBe(0)
  expect(def('reruntuhan-archers').count({ type: 'defeat', enemy: 'archer', by: 'slice' })).toBe(0)
  expect(def('reruntuhan-wave3').count({ type: 'wave', wave: 4, unhurt: false })).toBe(4)
  expect(def('reruntuhan-unhurt').count({ type: 'wave', wave: 2, unhurt: true })).toBe(1)
  expect(def('reruntuhan-hard').count({ type: 'victory', difficulty: 'normal' })).toBe(0)
  expect(def('reruntuhan-hard').count({ type: 'victory', difficulty: 'hard' })).toBe(1)
})
