import * as THREE from 'three'
import { expect, test } from 'vitest'
import { inReach } from '../../src/slicing/targets'
import type { Cuttable } from '../../src/types'

function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}
function box(x: number, z: number, cuttable = true): Cuttable {
  const m = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4).translate(0, 5, 0))
  m.position.set(x, 0, z)
  m.updateMatrixWorld()
  return { mesh: m, cuttable, dynamic: false }
}

test('objects in front and within reach are targets', () => {
  const near = box(0, -20)
  expect(inReach(cam(), [near], 50)).toEqual([near])
})

test('objects beyond reach, behind, off-screen or not cuttable are not', () => {
  const objs = [box(0, -80), box(0, 20), box(-40, -5), box(0, -10, false)]
  expect(inReach(cam(), objs, 50)).toEqual([])
})
