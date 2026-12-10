import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Battle } from '../../src/npc/battle'
import { RISE_S } from '../../src/npc/brain'
import { BattleDirector, type DirectorHooks, type HudLike } from '../../src/npc/director'

const hud: HudLike = { setHealth() {}, setWave() {}, setBoss() {}, hurt() {}, call() {}, show() {}, remove() {} }
function setup() {
  const scored: { size: number; kind: string; by: string }[] = []
  const missions: unknown[] = []
  const ended: boolean[] = []
  const hooks: DirectorHooks = {
    scored: (size, _t, kind, by) => scored.push({ size, kind, by }),
    mission: (e) => missions.push(e),
    sound: null,
    shake() {},
    flash() {},
    dust() {},
    debris() {},
    ended: (w) => ended.push(w),
  }
  const battle = new Battle('normal', () => 0.5, { waves: [] })
  const d = new BattleDirector(new THREE.Scene(), 'normal', hooks, hud, battle)
  const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 600)
  cam.position.set(0, 1.6, 0)
  cam.updateMatrixWorld()
  return { d, battle, cam, scored, missions, ended }
}
const rise = (d: BattleDirector, cam: THREE.Camera) => {
  for (let t = 0; t < RISE_S + 0.1; t += 1 / 30) d.update(1 / 30, t, cam, 0, [])
}

test('a Corte stroke across an enemy on screen cuts it; one beside the stroke is spared', () => {
  const { d, battle, cam } = setup()
  const ahead = battle.place('soldier', 0, -10)
  const aside = battle.place('soldier', 8, -10)
  rise(d, cam)
  battle.npcs.forEach((n) => (n.x = n === ahead ? 0 : 8))
  // A level stroke through the middle of the screen, left half only.
  expect(d.slice({ x: -0.3, y: -0.05 }, { x: 0.15, y: -0.05 }, cam, 2)).toBe(1)
  expect(ahead.hp).toBeLessThan(ahead.maxHp)
  expect(aside.hp).toBe(aside.maxHp)
})

test('Lumen picks up the small enemy under the pinch, not a golem', () => {
  const { d, battle, cam } = setup()
  const wolf = battle.place('wolf', 0, -8)
  const golem = battle.place('golem', 4, -12)
  rise(d, cam)
  wolf.x = 0
  wolf.z = -8
  golem.x = 4
  golem.z = -12
  const golemOnScreen = new THREE.Vector3(golem.x, golem.y + 1.6, golem.z).project(cam)
  expect(d.grabAt({ x: golemOnScreen.x, y: golemOnScreen.y }, cam)).toBeNull()
  const wolfOnScreen = new THREE.Vector3(0, 0.5, -8).project(cam)
  expect(d.grabAt({ x: wolfOnScreen.x, y: wolfOnScreen.y }, cam)).toBe(wolf)
  d.holdAt(wolf, { x: 0, y: 0 }, cam)
  expect(Math.hypot(wolf.x, wolf.z)).toBeCloseTo(6, 0)
})

test('a defeat scores, counts for missions and the tally; the battle end is passed on', () => {
  const { d, battle, cam, scored, missions } = setup()
  const n = battle.place('archer', 0, -10)
  rise(d, cam)
  d.blast({ x: 0, y: 0, z: -10 }, 6, 'grieta', 5, 2)
  d.update(1 / 30, 2.05, cam, 0, [])
  expect(d.defeated).toBe(1)
  expect(scored).toEqual([{ size: n.spec.points, kind: 'archer', by: 'grieta' }])
  expect(missions).toContainEqual({ type: 'defeat', enemy: 'archer', by: 'grieta' })
})

test('the player falling ends the battle as lost', () => {
  const { d, battle, cam, ended } = setup()
  battle.place('golem', 0, -2.5)
  for (let t = 0; t < 200 && ended.length === 0; t += 1 / 30) d.update(1 / 30, t, cam, 0, [])
  expect(ended).toEqual([false])
  expect(d.results().over).toBe('lost')
})
