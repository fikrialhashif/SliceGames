import * as THREE from 'three'
import { expect, test } from 'vitest'
import { makeNpc } from '../../src/npc/brain'
import { NpcView } from '../../src/npc/npcView'
import type { EnemyKind } from '../../src/npc/roster'

const KINDS: EnemyKind[] = ['golem', 'slime', 'slimelet', 'bat', 'soldier', 'archer', 'wolf', 'boar', 'hawk', 'boss']

test('every kind gets a body that follows it, and is gone a moment after it falls', () => {
  const scene = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera()
  const v = new NpcView(scene)
  const npcs = KINDS.map((k, i) => makeNpc(k, i * 4, -10, 0, 1))
  const base = scene.children.length
  v.update(npcs, [], 0, 1 / 30, cam)
  expect(scene.children.length).toBeGreaterThanOrEqual(base + KINDS.length * 3)
  const golem = npcs[0]
  golem.x = 7
  v.update(npcs, [], 0.1, 1 / 30, cam)
  expect(v.rootOf(golem)!.position.x).toBe(7)
  // Taller enemies have taller bodies.
  const height = (n: (typeof npcs)[number]) => new THREE.Box3().setFromObject(v.rootOf(n)!).getSize(new THREE.Vector3()).y
  for (const n of npcs) n.state = 'chase'
  v.update(npcs, [], 0.2, 1 / 30, cam)
  expect(height(npcs[9])).toBeGreaterThan(height(npcs[0]) * 2)
  expect(height(npcs[4])).toBeGreaterThan(height(npcs[2]))
  v.fall(golem, 1)
  v.update(npcs.slice(1), [], 1.2, 1 / 30, cam)
  expect(v.rootOf(golem)).not.toBeNull()
  v.update(npcs.slice(1), [], 2, 1 / 30, cam)
  expect(v.rootOf(golem)).toBeNull()
  v.clear()
  expect(scene.children.length).toBe(base)
})

test('arrows fly with a landing ring and are cleared when they land', () => {
  const scene = new THREE.Scene()
  const v = new NpcView(scene)
  const p = { from: { x: 0, y: 1.5, z: -20 }, to: { x: 0, z: 0 }, t0: 0, dur: 1, damage: 10, rock: false }
  const base = scene.children.length
  v.update([], [p], 0.5, 1 / 30, new THREE.PerspectiveCamera())
  expect(scene.children.length).toBe(base + 2)
  v.update([], [], 1.1, 1 / 30, new THREE.PerspectiveCamera())
  expect(scene.children.length).toBe(base)
})
