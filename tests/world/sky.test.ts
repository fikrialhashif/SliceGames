import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Clouds, mountainRing, shadowKey, SkyDome, sunDirection, sunDisc } from '../../src/world/sky'

const SUN = sunDirection(20, 35)

test('sun direction is a unit vector at the given elevation', () => {
  expect(SUN.length()).toBeCloseTo(1, 6)
  expect(Math.asin(SUN.y) * (180 / Math.PI)).toBeCloseTo(20, 4)
})

test('sky dome: deep blue overhead, warm horizon towards the sun, cooler horizon away from it', () => {
  const dome = new SkyDome(SUN)
  const col = (dir: THREE.Vector3) => dome.colorAt(dir.clone().normalize())
  const top = col(new THREE.Vector3(0, 1, 0))
  const toward = col(new THREE.Vector3(SUN.x, 0.02, SUN.z))
  const away = col(new THREE.Vector3(-SUN.x, 0.02, -SUN.z))
  expect(top.b).toBeGreaterThan(top.r)
  expect(toward.r).toBeGreaterThan(toward.b)
  expect(toward.r).toBeGreaterThan(away.r)
  const m = dome.mesh.material as THREE.MeshBasicMaterial
  expect(m.fog).toBe(false)
  expect(m.depthWrite).toBe(false)
})

test('sky dome follows the camera and stays inside the far plane', () => {
  const dome = new SkyDome(SUN)
  const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 600)
  cam.position.set(12, 1.7, -40)
  dome.update(cam)
  expect(dome.mesh.position.x).toBe(12)
  expect(dome.mesh.position.z).toBe(-40)
  dome.mesh.geometry.computeBoundingSphere()
  expect(dome.mesh.geometry.boundingSphere!.radius).toBeLessThan(cam.far)
})

test('sun disc sits in the sun direction, unfogged and bright enough to bloom', () => {
  const sun = sunDisc(SUN, 500)
  expect(sun.position.clone().normalize().dot(SUN)).toBeCloseTo(1, 4)
  const m = sun.material as THREE.MeshBasicMaterial
  expect(m.fog).toBe(false)
  expect(m.color.r).toBeGreaterThan(1)
})

test('mountains ring the city beyond the fog, low-poly and unfogged', () => {
  const mtn = mountainRing(7)
  const pos = mtn.geometry.attributes.position
  let maxY = 0
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i))
    expect(r).toBeGreaterThan(220)
    expect(r).toBeLessThan(360)
    maxY = Math.max(maxY, pos.getY(i))
  }
  expect(maxY).toBeGreaterThan(30)
  expect(maxY).toBeLessThan(110)
  const m = mtn.material as THREE.MeshStandardMaterial
  expect(m.fog).toBe(false)
  expect(m.flatShading).toBe(true)
  // seeded
  expect(Array.from(mountainRing(7).geometry.attributes.position.array)).toEqual(Array.from(pos.array))
})

test('clouds float high up and drift with the wind, wrapping around the city', () => {
  const scene = new THREE.Scene()
  const clouds = new Clouds(scene, 3, 12)
  expect(clouds.meshes).toHaveLength(12)
  for (const c of clouds.meshes) {
    expect(c.parent).toBe(scene)
    expect(c.position.y).toBeGreaterThan(50)
    expect(c.position.y).toBeLessThan(110)
  }
  const before = clouds.meshes.map((c) => c.position.clone())
  clouds.update(1)
  const moved = clouds.meshes.map((c, i) => c.position.clone().sub(before[i]))
  for (const d of moved) {
    expect(d.length()).toBeGreaterThan(0.5)
    expect(d.y).toBe(0)
  }
  for (let k = 0; k < 2000; k++) clouds.update(1)
  for (const c of clouds.meshes) {
    expect(Math.abs(c.position.x)).toBeLessThanOrEqual(clouds.range + 1e-6)
    expect(Math.abs(c.position.z)).toBeLessThanOrEqual(clouds.range + 1e-6)
  }
})

test('shadow map is re-rendered only when the snapped centre moves or something is falling', () => {
  const a = shadowKey(3, 4, 20)
  expect(shadowKey(9, 11, 20)).toBe(a)
  expect(shadowKey(25, 4, 20)).not.toBe(a)
})
