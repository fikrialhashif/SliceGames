import { fmt, t } from '../i18n'
import { SKILLS } from '../skills'
import { formatDay, type RunEntry } from '../world/leaderboard'
import { WEATHERS } from '../world/weather'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** The top-five list of one board; `me` (an entry's `at`) is highlighted. */
export function boardHtml(rows: readonly RunEntry[], me?: number): string {
  if (rows.length === 0) return `<p class="tt-run-empty">${t('Belum ada rekor. Mainkan mode ini untuk mengisinya.', 'No records yet. Play this mode to fill it in.')}</p>`
  return `<ol class="tt-runs">${rows
    .map((r, i) => {
      const spell = r.fav ? SKILLS.find((s) => s.id === r.fav)!.label : '—'
      const weather = WEATHERS.find((w) => w.id === r.weather)?.name ?? r.weather
      const meta = [formatDay(r.at), `${Math.floor(r.ratio * 100)}% ${t('hancur', 'destroyed')}`, `Combo ${r.combo}`, spell, weather]
      return `<li class="tt-run${r.at === me ? ' me' : ''} p${i + 1}"><b class="tt-run-n">${i + 1}</b><div><p><span class="tt-run-name">${r.name ? esc(r.name) : `<i>${t('Tanpa nama', 'No name')}</i>`}</span><strong>${fmt(r.score)}</strong></p><small>${meta.map(esc).join(' · ')}</small></div></li>`
    })
    .join('')}</ol>`
}
