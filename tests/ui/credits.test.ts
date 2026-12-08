import { expect, test } from 'vitest'
import { CREDITS, creditsHtml } from '../../src/ui/credits'

test('the developer is named with role and year', () => {
  expect(CREDITS.developer).toEqual({ name: 'FIKRI AL HASHIF', role: 'Desain & Pengembangan', year: 2026 })
  const html = creditsHtml()
  expect(html).toContain('FIKRI AL HASHIF')
  expect(html).toContain('Desain &amp; Pengembangan')
  expect(html).toContain('© 2026')
})

test('third-party work is attributed: the CC BY hand model, the slash sound and every library with its licence', () => {
  const html = creditsHtml()
  expect(html).toContain('Hand Rigged Done')
  expect(html).toContain('Tboneapple')
  expect(html).toContain('CC BY 4.0')
  expect(html).toContain('floraphonic')
  for (const lib of ['three.js', 'Rapier', 'MediaPipe', 'three-bvh-csg', 'three-mesh-bvh']) expect(html).toContain(lib)
  expect(html).toContain('MIT')
  expect(html).toContain('Apache-2.0')
})
