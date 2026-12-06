import * as THREE from 'three'
import { expect, test } from 'vitest'
import { decideFall } from '../../src/slicing/fallRules'

const box = (minY: number, maxY: number) => new THREE.Box3(new THREE.Vector3(-1, minY, -1), new THREE.Vector3(1, maxY, 1))

test('horizontal cut of a tower: upper half falls, lower stays', () => {
  expect(decideFall(box(10, 30), box(0, 10))).toEqual({ aDynamic: true, bDynamic: false, pushApart: false })
})

test('order does not matter: lower as a stays static', () => {
  expect(decideFall(box(0, 10), box(10, 30))).toEqual({ aDynamic: false, bDynamic: true, pushApart: false })
})

test('vertical cut: both halves touch ground → both dynamic and pushed apart', () => {
  expect(decideFall(box(0, 30), box(0, 30))).toEqual({ aDynamic: true, bDynamic: true, pushApart: true })
})

test('a piece already in the air: both halves fall, no push', () => {
  expect(decideFall(box(5, 8), box(8, 10))).toEqual({ aDynamic: true, bDynamic: true, pushApart: false })
})

test('ground contact within eps counts as touching', () => {
  expect(decideFall(box(0.04, 10), box(10, 20)).aDynamic).toBe(false)
})
