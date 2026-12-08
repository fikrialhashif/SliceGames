import type { Check } from '../tracking/coach'

/** What the Ruang Latihan panel shows. */
export interface TrainingView {
  lessons: { id: string; title: string; count: number; goal: number; passed: boolean; current: boolean }[]
  /** How to do the current lesson. */
  text: string
  /** Live finger checks for the current lesson. */
  checks: Check[]
  hint: string
  ready: boolean
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Panel HTML: the lesson list, then the current lesson's instruction and finger checks. */
export function trainingHtml(v: TrainingView): string {
  const passed = v.lessons.filter((l) => l.passed).length
  const all = passed === v.lessons.length
  const rows = v.lessons
    .map((l) => {
      const cls = [l.passed ? 'done' : '', l.current ? 'cur' : ''].filter(Boolean).join(' ')
      return `<li class="${cls}"><b>${l.passed ? '✓' : '○'}</b><p>${esc(l.title)}</p><small>${l.count}/${l.goal}</small></li>`
    })
    .join('')
  const checks = v.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${esc(c.label)}</li>`).join('')
  return `<div class="tj-tr-h">Ruang Latihan <span>${passed}/${v.lessons.length} lulus</span></div>
<ul class="tj-tr-list">${rows}</ul>
${all ? '<div class="tj-tr-grad">★ Lulus Latihan</div>' : ''}
<p class="tj-tr-text">${esc(v.text)}</p>
<div class="tj-tr-sub">Cek jari</div>
<ul class="tj-tr-checks">${checks}</ul>
<div class="tj-tr-hint${v.ready ? ' ready' : ''}">${esc(v.hint)}</div>`
}
