import { expect, test } from 'vitest'
import { titleOrbit } from '../../src/ui/orbit'

test('title camera circles the city slowly, high above the streets, looking at the centre', () => {
  const a = titleOrbit(0)
  const b = titleOrbit(10)
  for (const p of [a, b, titleOrbit(123.4)]) {
    const r = Math.hypot(p.position.x, p.position.z)
    expect(r).toBeGreaterThan(55)
    expect(r).toBeLessThan(95)
    expect(p.position.y).toBeGreaterThan(16)
    expect(p.position.y).toBeLessThan(40)
    expect(Math.hypot(p.target.x, p.target.z)).toBeLessThan(15)
    expect(p.target.y).toBeLessThan(p.position.y)
  }
  const ang = (p: typeof a) => Math.atan2(p.position.z, p.position.x)
  const turned = Math.abs(ang(b) - ang(a))
  expect(turned).toBeGreaterThan(0.2) // visibly moving
  expect(turned).toBeLessThan(1.2) // but slow: < ~7°/s
})
