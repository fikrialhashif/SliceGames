import { expect, test } from 'vitest'
import { trainingHtml, type TrainingView } from '../../src/ui/trainingPanel'

const view = (over: Partial<TrainingView> = {}): TrainingView => ({
  lessons: [
    { id: 'slice', title: 'Corte Arcano', count: 3, goal: 3, passed: true, current: false },
    { id: 'gun', title: 'Bala Ígnea', count: 2, goal: 5, passed: false, current: true },
  ],
  text: 'Telunjuk lurus, jempol keluar.',
  checks: [
    { label: 'Telunjuk lurus', ok: true },
    { label: 'Jari manis ditekuk', ok: false },
  ],
  hint: 'Jari manis belum ditekuk',
  ready: false,
  ...over,
})

test('lesson list: passed lessons ticked, the current one marked, progress as count/goal', () => {
  const h = trainingHtml(view())
  expect(h).toMatch(/class="done[^"]*"[^>]*>.*✓.*Corte Arcano.*3\/3/s)
  expect(h).toMatch(/class="[^"]*cur[^"]*"[^>]*>.*Bala Ígnea.*2\/5/s)
  expect(h).toContain('1/2 lulus')
})

test('finger checks are green or red, with the hint of what to fix', () => {
  const h = trainingHtml(view())
  expect(h).toMatch(/class="ok"[^>]*>✓ Telunjuk lurus/)
  expect(h).toMatch(/class="no"[^>]*>✗ Jari manis ditekuk/)
  expect(h).toMatch(/class="tj-tr-hint"[^>]*>Jari manis belum ditekuk/)
  expect(h).toContain('Telunjuk lurus, jempol keluar.')
  expect(trainingHtml(view({ ready: true, hint: 'Bentuk pas!' }))).toMatch(/class="tj-tr-hint ready"/)
})

test('every lesson passed shows the Lulus Latihan line', () => {
  const h = trainingHtml(view({ lessons: view().lessons.map((l) => ({ ...l, passed: true })) }))
  expect(h).toContain('Lulus Latihan')
})

test('text is escaped', () => {
  expect(trainingHtml(view({ hint: '<b>x</b>' }))).toContain('&lt;b&gt;x&lt;/b&gt;')
})
