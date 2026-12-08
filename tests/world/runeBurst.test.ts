import * as THREE from 'three'
import { expect, test } from 'vitest'
import { runeAnim, runeGlyphs, runeRadius, RuneBursts, RuneSparks, RUNE_LIFE_S, RUNE_MAX_RADIUS, RUNE_MIN_TILT, RUNE_MIN_RADIUS, type RuneTextures } from '../../src/world/runeBurst'

const shown = (m: THREE.Object3D) => m.visible && m.parent!.visible
const tex = () => new THREE.DataTexture(new Uint8Array(4), 1, 1)
const texs = (): RuneTextures => ({ outer: tex(), band: tex(), inner: tex(), aura: tex(), flare: tex() })
function cam(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400)
  c.position.set(0, 1.7, 0)
  c.updateMatrixWorld()
  return c
}

test('the circle bursts open fast with a little overshoot, keeps spinning, then fades out', () => {
  const a0 = runeAnim(0, RUNE_LIFE_S)
  const a1 = runeAnim(0.15, RUNE_LIFE_S)
  const a2 = runeAnim(RUNE_LIFE_S * 0.9, RUNE_LIFE_S)
  expect(a1.scale).toBeGreaterThan(a0.scale)
  expect(a1.scale).toBeGreaterThan(0.75)
  expect(Math.max(...[0.1, 0.15, 0.2, 0.25].map((t) => runeAnim(t, RUNE_LIFE_S).scale))).toBeGreaterThan(1.02)
  expect(runeAnim(0.6, RUNE_LIFE_S).scale).toBeCloseTo(1, 2)
  expect(a1.opacity).toBeGreaterThan(0.8)
  expect(a2.opacity).toBeLessThan(0.3)
  expect(a2.spin).toBeGreaterThan(a1.spin)
  expect(runeAnim(RUNE_LIFE_S, RUNE_LIFE_S).opacity).toBe(0)
})

test('two shockwaves race out ahead of the circle, the second one later', () => {
  const a = runeAnim(0.2, RUNE_LIFE_S)
  expect(a.wave).toBeGreaterThan(a.scale)
  expect(a.wave2).toBeLessThan(a.wave)
  expect(runeAnim(0.05, RUNE_LIFE_S).wave2Opacity).toBe(0)
  expect(runeAnim(0.3, RUNE_LIFE_S).wave2Opacity).toBeGreaterThan(0)
})

test('the centre flare is a short bright pop; the aura glows on and breathes', () => {
  expect(runeAnim(0.04, RUNE_LIFE_S).flare).toBeGreaterThan(0.8)
  expect(runeAnim(0.6, RUNE_LIFE_S).flare).toBe(0)
  const auras = [0.3, 0.45, 0.6, 0.75].map((t) => runeAnim(t, RUNE_LIFE_S).aura)
  for (const v of auras) expect(v).toBeGreaterThan(0.3)
  expect(Math.max(...auras) - Math.min(...auras)).toBeGreaterThan(0.05)
  expect(runeAnim(RUNE_LIFE_S, RUNE_LIFE_S).aura).toBe(0)
})

test('bigger objects give a bigger circle, within limits', () => {
  expect(runeRadius(40)).toBeGreaterThan(runeRadius(5))
  expect(runeRadius(0)).toBe(RUNE_MIN_RADIUS)
  expect(runeRadius(1000)).toBe(RUNE_MAX_RADIUS)
  expect(runeRadius(35)).toBeGreaterThan(20)
})

test('glyphs are deterministic, varied and stay inside their cell', () => {
  const a = runeGlyphs(7, 12)
  expect(a).toEqual(runeGlyphs(7, 12))
  expect(a).toHaveLength(12)
  expect(new Set(a.map((g) => JSON.stringify(g))).size).toBe(12)
  for (const g of a) {
    expect(g.length).toBeGreaterThanOrEqual(2)
    for (const s of g) for (const v of s) {
      expect(v).toBeGreaterThanOrEqual(-1)
      expect(v).toBeLessThanOrEqual(1)
    }
  }
})

const UP = new THREE.Vector3(0, 1, 0)
const discNormal = (r: RuneBursts) => {
  const m = r.meshes().find((x) => shown(x) && x.parent!.userData.disc)!
  return new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()))
}

test('a burst lies in the cut plane at the cut, golden, and disappears after its life', () => {
  const r = new RuneBursts(new THREE.Scene(), texs())
  const c = cam()
  const at = new THREE.Vector3(3, -8, -15)
  r.spawn(at, 8, UP, c)
  expect(r.count()).toBe(1)
  r.update(0.1, c)
  const m = r.meshes().find(shown)!
  expect(m.getWorldPosition(new THREE.Vector3()).distanceTo(at)).toBeLessThan(1e-6)
  // Seen well enough from the eye: the disc is the cut plane itself.
  expect(Math.abs(discNormal(r).dot(UP))).toBeGreaterThan(0.999)
  for (const x of r.meshes()) {
    const col = (x.material as THREE.MeshBasicMaterial).color
    expect(col.r).toBeGreaterThanOrEqual(col.g)
    expect(col.g).toBeGreaterThan(col.b)
  }
  r.update(RUNE_LIFE_S, c)
  expect(r.count()).toBe(0)
  expect(r.meshes().some(shown)).toBe(false)
})

test('a disc seen edge-on is tipped toward the eye so it still reads as a circle', () => {
  const r = new RuneBursts(new THREE.Scene(), texs())
  const c = cam()
  const at = new THREE.Vector3(0, 1.7, -20)
  r.spawn(at, 8, UP, c)
  r.update(0.05, c)
  const view = at.clone().sub(c.position).normalize()
  expect(Math.abs(discNormal(r).dot(view))).toBeGreaterThanOrEqual(Math.sin(RUNE_MIN_TILT) - 1e-6)
  // Still close to the cut plane: tipped about the line where the plane crosses the view.
  expect(Math.abs(discNormal(r).dot(UP))).toBeGreaterThan(Math.cos(RUNE_MIN_TILT) - 1e-6)
})

test('the starburst flare faces the eye', () => {
  const r = new RuneBursts(new THREE.Scene(), texs())
  const c = cam()
  r.spawn(new THREE.Vector3(3, -8, -15), 8, UP, c)
  r.update(0.05, c)
  const f = r.meshes().find((x) => shown(x) && !x.parent!.userData.disc)!
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion()))
  expect(n.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(c.quaternion))).toBeGreaterThan(0.999)
})

test('a burst throws sparks; the oldest burst is replaced when the pool is full', () => {
  const r = new RuneBursts(new THREE.Scene(), texs(), 3)
  r.spawn(new THREE.Vector3(), 10, UP, cam())
  expect(r.sparks.count()).toBeGreaterThan(20)
  for (let i = 0; i < 6; i++) r.spawn(new THREE.Vector3(i, 0, 0), 10, UP, cam())
  expect(r.count()).toBe(3)
})

test('warm-up shows every layer so its shaders compile up front', () => {
  const r = new RuneBursts(new THREE.Scene(), texs())
  r.warmUp(true)
  expect(r.meshes().every(shown)).toBe(true)
  expect(r.sparks.mesh.visible).toBe(true)
  r.warmUp(false)
  expect(r.meshes().some(shown)).toBe(false)
})

test('sparks fly outward in the screen plane, slow down, shrink and vanish', () => {
  const s = new RuneSparks(new THREE.Scene(), 100)
  const c = cam()
  const at = new THREE.Vector3(0, 10, -40)
  s.spawn(at, 10, c.quaternion, 30)
  const d0 = s.distances(at)
  s.update(0.2)
  const d1 = s.distances(at)
  expect(d1.reduce((a, b) => a + b) / d1.length).toBeGreaterThan(d0.reduce((a, b) => a + b) / d0.length)
  const fwd = c.getWorldDirection(new THREE.Vector3())
  for (const p of s.positions()) expect(Math.abs(p.clone().sub(at).dot(fwd))).toBeLessThan(2)
  for (let i = 0; i < 30; i++) s.update(0.1)
  expect(s.count()).toBe(0)
})

test('sparks are capped', () => {
  const s = new RuneSparks(new THREE.Scene(), 50)
  for (let i = 0; i < 5; i++) s.spawn(new THREE.Vector3(), 10, cam().quaternion, 30)
  expect(s.count()).toBeLessThanOrEqual(50)
})

test('a burst can be told to stay open longer (sky runes that hold through a meteor rain)', () => {
  const r = new RuneBursts(new THREE.Scene(), texs())
  const c = cam()
  r.spawn(new THREE.Vector3(0, 60, -150), 14, UP, c, 5)
  r.update(3, c)
  expect(r.count()).toBe(1)
  expect(r.meshes().some(shown)).toBe(true)
  r.update(2.1, c)
  expect(r.count()).toBe(0)
  // A plain burst still lives its usual short life in a pool that just held a long one.
  r.spawn(new THREE.Vector3(0, 0, -10), 4, UP, c)
  r.update(RUNE_LIFE_S + 0.01, c)
  expect(r.count()).toBe(0)
})

test('a long-lived rune stays fully lit and only fades in its last moments, like a short one', () => {
  expect(runeAnim(4, 5).opacity).toBe(1)
  expect(runeAnim(4.9, 5).opacity).toBeLessThan(0.3)
  // The usual short burst keeps its timing.
  expect(runeAnim(RUNE_LIFE_S * 0.5, RUNE_LIFE_S).opacity).toBe(1)
  expect(runeAnim(RUNE_LIFE_S * 0.9, RUNE_LIFE_S).opacity).toBeLessThan(0.5)
})
