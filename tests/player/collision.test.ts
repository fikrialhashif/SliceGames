import * as THREE from 'three'
import { expect, test } from 'vitest'
import { collide, obstacleBoxes, type Rect } from '../../src/player/collision'
import type { Cuttable } from '../../src/types'

const wall: Rect = { minX: -5, maxX: 5, minZ: -12, maxZ: -10 }

test('walking into a wall stops at player radius from it', () => {
  const p = collide({ x: 0, z: -9.8 }, 0.4, [wall])
  expect(p.z).toBeCloseTo(-9.6)
  expect(p.x).toBeCloseTo(0)
})

test('sliding along a wall keeps the sideways motion', () => {
  const p = collide({ x: 2, z: -9.9 }, 0.4, [wall])
  expect(p.x).toBeCloseTo(2)
  expect(p.z).toBeCloseTo(-9.6)
})

test('free space is untouched', () => {
  expect(collide({ x: 0, z: 0 }, 0.4, [wall])).toEqual({ x: 0, z: 0 })
})

test('corner pushes out diagonally', () => {
  const p = collide({ x: 5.2, z: -9.8 }, 0.4, [wall])
  expect(Math.hypot(p.x - 5, p.z + 10)).toBeCloseTo(0.4)
})

function obj(kind: string, x: number, z: number, opts: Partial<Cuttable> = {}): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 6).translate(0, 5, 0))
  m.position.set(x, 0, z)
  m.userData.kind = kind
  m.updateMatrixWorld()
  return { mesh: m, cuttable: true, dynamic: false, ...opts }
}

test('obstacles are static buildings/apartments and small tree trunks, not ground or falling pieces', () => {
  const boxes = obstacleBoxes([
    obj('building', 10, 10),
    obj('tree', 0, 20),
    obj('ground', 0, 0, { cuttable: false }),
    obj('building', 30, 30, { dynamic: true }),
  ])
  expect(boxes).toHaveLength(2)
  expect(boxes[0]).toEqual({ minX: 7, maxX: 13, minZ: 7, maxZ: 13 })
  expect(boxes[1].maxX - boxes[1].minX).toBeLessThan(1)
})

test('parked cars block the player; small street props do not', () => {
  const boxes = obstacleBoxes([obj('car', 10, 10), obj('prop', 0, 20)])
  expect(boxes).toHaveLength(1)
  expect(boxes[0]).toEqual({ minX: 7, maxX: 13, minZ: 7, maxZ: 13 })
})

test('cars driving in traffic are not fixed obstacles', () => {
  const moving = obj('car', 10, 10)
  moving.mesh.userData.moving = true
  expect(obstacleBoxes([moving])).toHaveLength(0)
})
