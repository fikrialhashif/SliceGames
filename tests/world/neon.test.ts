import * as THREE from 'three'
import { expect, test } from 'vitest'
import { CITY_SIZE } from '../../src/config'
import { generateCity, roadCentres } from '../../src/world/city'
import { Traffic } from '../../src/world/life'
import { FLYER_ALT, NightSky, roadsterMesh, skylineRing, SkyTraffic, stuntPose } from '../../src/world/neon'
import { CAR_SIZE } from '../../src/world/street'

const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
const mats = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]

test('stunt pose: a hop that starts and lands on the road with one full turn in the air', () => {
  for (const trick of ['roll', 'spin', 'flip'] as const) {
    const a = stuntPose(0, trick)
    const mid = stuntPose(0.5, trick)
    const b = stuntPose(1, trick)
    expect(a.y).toBeCloseTo(0)
    expect(b.y).toBeCloseTo(0)
    expect(mid.y).toBeGreaterThan(3)
    const turn = (p: ReturnType<typeof stuntPose>) => p.roll + p.yaw + p.pitch
    expect(turn(a)).toBeCloseTo(0)
    expect(Math.abs(turn(b))).toBeCloseTo(2 * Math.PI)
    expect(Math.abs(turn(mid))).toBeGreaterThan(1)
  }
  expect(stuntPose(0.5, 'roll').roll).not.toBe(0)
  expect(stuntPose(0.5, 'spin').yaw).not.toBe(0)
  expect(stuntPose(0.5, 'flip').pitch).not.toBe(0)
  expect(stuntPose(-1, 'roll').y).toBe(0)
  expect(stuntPose(2, 'roll').y).toBe(0)
})

test('roadster: a low two-seat sports car with neon underglow, nose along +x', () => {
  const m = roadsterMesh(() => 0.3)
  const b = new THREE.Box3().setFromObject(m)
  const size = b.getSize(new THREE.Vector3())
  expect(size.y).toBeLessThan(1.3)
  expect(size.y).toBeLessThan(CAR_SIZE.height)
  expect(size.x).toBeGreaterThan(3.6)
  expect(size.x).toBeGreaterThan(size.z * 1.8)
  expect(b.min.y).toBeGreaterThan(-1e-6)
  expect(mats(m).some((x) => x.emissiveIntensity > 0.5 && lum(x.emissive) > 0.2)).toBe(true)
})

test('neon traffic: roadsters jump and turn over in the air now and then, and land again', () => {
  const scene = new THREE.Scene()
  const t = new Traffic(scene, 3, roadCentres(), 8, () => {}, { make: roadsterMesh, stunts: true })
  const far = new THREE.Vector3(1e4, 0, 1e4)
  let maxY = 0
  let tilted = false
  for (let i = 0; i < 60 * 30; i++) {
    t.update(1 / 60, far)
    for (const o of t.objects) {
      maxY = Math.max(maxY, o.mesh.position.y)
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(o.mesh.quaternion)
      if (up.y < 0.2) tilted = true
    }
  }
  expect(maxY).toBeGreaterThan(3)
  expect(tilted).toBe(true)
  // all eventually back on the road
  for (let i = 0; i < 60 * 3; i++) t.update(1 / 60, far)
  const grounded = t.objects.filter((o) => o.mesh.position.y < 0.01).length
  expect(grounded).toBeGreaterThan(t.objects.length / 2)
})

test('plain traffic never jumps', () => {
  const t = new Traffic(new THREE.Scene(), 3, roadCentres(), 8)
  for (let i = 0; i < 60 * 20; i++) t.update(1 / 60, new THREE.Vector3(1e4, 0, 1e4))
  expect(t.objects.every((o) => o.mesh.position.y === 0)).toBe(true)
})

test('flying cars cross the sky from many directions, stay over the city and can be shot down', () => {
  const scene = new THREE.Scene()
  const moved: THREE.Mesh[] = []
  const f = new SkyTraffic(scene, 9, 20, (m) => moved.push(m))
  expect(f.objects).toHaveLength(20)
  const headings = new Set<number>()
  for (const o of f.objects) {
    expect(o.cuttable).toBe(true)
    expect(o.mesh.userData.kind).toBe('car')
    expect(o.mesh.userData.moving).toBe(true)
    expect(o.mesh.userData.flying).toBe(true)
    expect(o.mesh.position.y).toBeGreaterThanOrEqual(FLYER_ALT.min)
    expect(o.mesh.position.y).toBeLessThanOrEqual(FLYER_ALT.max + 1)
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(o.mesh.quaternion)
    headings.add(Math.round(Math.atan2(fwd.z, fwd.x) / (Math.PI / 4)))
  }
  expect(headings.size).toBeGreaterThanOrEqual(5)
  const before = f.objects.map((o) => o.mesh.position.clone())
  f.update(0.5)
  expect(f.objects.every((o, i) => o.mesh.position.distanceTo(before[i]) > 5)).toBe(true)
  expect(moved.length).toBe(20)
  for (let i = 0; i < 600; i++) f.update(0.1)
  for (const o of f.objects) expect(Math.hypot(o.mesh.position.x, o.mesh.position.z)).toBeLessThan(CITY_SIZE)
  // shot down: no longer moving, the sky traffic lets go of it
  const hit = f.objects[0]
  hit.mesh.userData.moving = false
  f.update(0.1)
  expect(f.objects).not.toContain(hit)
})

test('night sky: dark zenith, glowing violet horizon and stars', () => {
  const sky = new NightSky(4)
  const zen = sky.colorAt(new THREE.Vector3(0, 1, 0))
  const hor = sky.colorAt(new THREE.Vector3(1, 0.01, 0))
  expect(lum(zen)).toBeLessThan(0.02)
  expect(lum(hor)).toBeGreaterThan(lum(zen) * 3)
  expect(hor.b + hor.r).toBeGreaterThan(hor.g * 2)
  expect(sky.stars.geometry.attributes.position.count).toBeGreaterThan(300)
  const p = new THREE.Vector3()
  const pos = sky.stars.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) expect(p.fromBufferAttribute(pos, i).y).toBeGreaterThan(0)
})

test('distant skyline ring with lit windows beyond the city, not fogged', () => {
  const g = skylineRing(2)
  const b = new THREE.Box3().setFromObject(g)
  expect(b.max.x).toBeGreaterThan(220)
  let lit = false
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      for (const m of mats(o)) {
        expect(m.fog).toBe(false)
        if (m.emissiveIntensity > 0 && lum(m.emissive) > 0) lit = true
      }
      const pos = o.geometry.attributes.position
      const v = new THREE.Vector3()
      for (let i = 0; i < pos.count; i += 7) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
        expect(Math.hypot(v.x, v.z)).toBeGreaterThan(200)
      }
    }
  })
  expect(lit).toBe(true)
})

test('neon city: dark towers trimmed with glowing neon, dark streets, coloured lamps', () => {
  const day = generateCity(7, new THREE.Scene())
  const night = generateCity(7, new THREE.Scene(), 'neon')
  const towers = night.filter((o) => o.mesh.userData.kind === 'building' || o.mesh.userData.kind === 'apartment')
  expect(towers.length).toBeGreaterThan(10)
  const neon = towers.filter((o) => mats(o.mesh).some((m) => m.emissiveIntensity >= 1 && !m.emissiveMap && lum(m.emissive) > 0.1))
  expect(neon.length).toBe(towers.length)
  const dayWall = mats(day.find((o) => o.mesh.userData.kind === 'building')!.mesh)[0]
  const nightWall = mats(towers[0].mesh)[0]
  expect(lum(nightWall.color)).toBeLessThan(lum(dayWall.color))
  const road = (c: typeof day) => mats(c[0].mesh)[1].color
  expect(lum(road(night))).toBeLessThan(lum(road(day)))
  const lamp = night.find((o) => o.mesh.userData.prop === 'lamp')!
  const head = mats(lamp.mesh)[1]
  expect(head.emissive.r === head.emissive.g && head.emissive.g === head.emissive.b).toBe(false)
  // billboards: some towers carry a glowing sign
  expect(towers.some((o) => o.mesh.userData.sign === true)).toBe(true)
})

import { StuntSmoke, thrustJets } from '../../src/world/neon'

const torque = (jets: ReturnType<typeof thrustJets>) => {
  // thrust is opposite to the exhaust; torque = r × F about the car's centre (0, 0.5, 0)
  const t = new THREE.Vector3()
  for (const j of jets) {
    const r = new THREE.Vector3(j.at[0], j.at[1] - 0.5, j.at[2])
    const f = new THREE.Vector3(...j.dir).multiplyScalar(-j.power)
    t.add(r.cross(f))
  }
  return t
}

test('stunt jets: blast down on take-off, push the car round its trick in the air, cushion the landing', () => {
  for (const trick of ['roll', 'spin', 'flip'] as const) {
    const launch = thrustJets(0.05, trick)
    expect(launch.length).toBeGreaterThanOrEqual(2)
    const down = launch.filter((j) => j.dir[1] < -0.9)
    expect(down.length).toBeGreaterThanOrEqual(2)
    expect(down.every((j) => j.power > 0.5)).toBe(true)

    const mid = thrustJets(0.5, trick)
    expect(mid.length).toBeGreaterThanOrEqual(2)
    const tq = torque(mid)
    const axis = trick === 'roll' ? tq.x : trick === 'spin' ? tq.y : tq.z
    expect(axis).toBeGreaterThan(0.5) // turns the same way stuntPose rotates

    const land = thrustJets(0.95, trick)
    expect(land.some((j) => j.dir[1] < -0.9)).toBe(true)
    for (const j of [...launch, ...mid, ...land]) {
      expect(Math.hypot(...j.dir)).toBeCloseTo(1)
      expect(j.power).toBeGreaterThan(0)
      expect(j.power).toBeLessThanOrEqual(1)
    }
  }
  expect(thrustJets(-0.1, 'roll')).toHaveLength(0)
  expect(thrustJets(1.1, 'roll')).toHaveLength(0)
})

test('stunt smoke: jets puff out smoke along their exhaust that spreads, grows and clears', () => {
  const scene = new THREE.Scene()
  const smoke = new StuntSmoke(scene)
  const car = new THREE.Mesh(new THREE.BoxGeometry())
  car.position.set(10, 0, 5)
  car.updateMatrixWorld()
  for (let i = 0; i < 10; i++) {
    smoke.emit(car, thrustJets(0.05, 'roll'), 1 / 60)
    smoke.update(1 / 60)
  }
  expect(smoke.count).toBeGreaterThan(10)
  const ps = smoke.positions()
  // blown downwards and outwards from the car's nozzles, near the car
  expect(ps.every((p) => p.distanceTo(car.position) < 6)).toBe(true)
  const sizes0 = smoke.sizes()
  for (let i = 0; i < 20; i++) smoke.update(1 / 60)
  expect(Math.max(...smoke.sizes())).toBeGreaterThan(Math.max(...sizes0))
  const spread = smoke.positions().reduce((m, p) => Math.max(m, Math.hypot(p.x - 10, p.z - 5)), 0)
  expect(spread).toBeGreaterThan(1.5)
  for (let i = 0; i < 60 * 5; i++) smoke.update(1 / 60)
  expect(smoke.count).toBe(0)
})

test('stunt traffic reports its jets while a car is in the air', () => {
  const seen: number[] = []
  const t = new Traffic(new THREE.Scene(), 3, roadCentres(), 8, () => {}, {
    make: roadsterMesh,
    stunts: true,
    onThrust: (mesh, jets) => {
      if (jets.length) seen.push(mesh.position.y)
    },
  })
  for (let i = 0; i < 60 * 20; i++) t.update(1 / 60, new THREE.Vector3(1e4, 0, 1e4))
  expect(seen.length).toBeGreaterThan(30)
  expect(Math.max(...seen)).toBeGreaterThan(2)
})
