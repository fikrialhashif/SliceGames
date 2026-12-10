import { MAPS, type MapId } from '../settings'
import { SKILLS } from '../skills'
import { favoriteSkill, formatDuration, type RunStats } from '../world/runStats'
import { fmt, t } from '../i18n'
import type { BattleDifficulty } from '../world/challenge'
import { BOSS_NAME, DIFFICULTY_NAME } from './battleHud'

export type ResultsData = {
  map: MapId
  /** Destruction meter 0..1. */
  ratio: number
  score: number
  /** The map's best score before this city. */
  prevBest: number
  stats: RunStats
  /** Opened on its own at RESULTS_AT (rather than from the pause menu). */
  auto: boolean
  /** Length of the timed challenge that just ended, if it was one. */
  challenge?: number
  /** Free play: missions finished in this city, and the map's stars. */
  missions?: { finished: number; stars: number; total: number }
  /** Place on this map/mode's leaderboard (1–5), when the game made it. */
  rank?: number | null
  /** Name shown in the name field (the last one typed). */
  name?: string
  /** Reruntuhan Rune: how the battle went (`over` null while it is still on). `wave` is the current one, 1-based. */
  battle?: { over: 'won' | 'lost' | null; wave: number; total: number; difficulty: BattleDifficulty; defeated: number }
}

const CSS = `
.tj-res .tj-pause-card{width:min(640px,94vw)}
.tj-res-rank{display:flex;align-items:center;gap:12px;margin:-6px 0 14px;padding:8px 12px;border-radius:10px;background:color-mix(in srgb,var(--a) 14%,transparent);border:1px solid color-mix(in srgb,var(--a) 50%,transparent)}
.tj-res-rank b{font:900 italic 16px system-ui,sans-serif;color:var(--a);white-space:nowrap}
.tj-res-rank label{display:flex;align-items:center;gap:8px;flex:1;color:var(--mute);font-weight:700;font-size:13px}
.tj-res-rank input{flex:1;min-width:0;padding:7px 10px;border-radius:8px;border:1px solid var(--line);background:rgba(0,0,0,.35);color:var(--ink);font:700 15px system-ui,sans-serif}
.tj-res-rank input:focus{outline:2px solid var(--a);outline-offset:1px}
.tj-res-score{display:flex;align-items:baseline;gap:12px;margin:4px 0 14px}
.tj-res-score b{font:800 44px/1 system-ui,sans-serif;background:linear-gradient(100deg,var(--a),var(--b));-webkit-background-clip:text;background-clip:text;color:transparent}
.tj-res-score span{color:var(--mute);font-weight:700}
.tj-res-score span.new{color:var(--a);text-transform:uppercase;letter-spacing:.08em;animation:tj-res-glow 1.4s ease-in-out infinite}
@keyframes tj-res-glow{50%{opacity:.6}}
.tj-res-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}
.tj-res-grid div{padding:10px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid var(--line)}
.tj-res-grid small{display:block;color:var(--mute);font-size:12px}
.tj-res-grid b{font:800 22px system-ui,sans-serif}
.tj-res-miss{display:flex;justify-content:space-between;align-items:center;margin:-4px 0 14px;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid var(--line);font-weight:700}
.tj-res-miss .star{color:var(--a);font-weight:800;letter-spacing:.04em}
.tj-res-cols{display:grid;grid-template-columns:1.4fr 1fr;gap:16px;margin-bottom:16px}
.tj-res ul{list-style:none;margin:0;padding:0}
.tj-res li{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:8px}
.tj-res li b{flex:1;font-weight:600}
.tj-res li span{font-weight:800}
.tj-res li.fav{background:linear-gradient(100deg,color-mix(in srgb,var(--a) 28%,transparent),color-mix(in srgb,var(--b) 18%,transparent))}
.tj-res li em{font-style:normal;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--a)}
.tj-res-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tj-res-acts .tj-pause-act{grid-column:auto}
@media (max-height:560px){.tj-res-score b{font-size:34px}.tj-res-grid div{padding:6px 10px}.tj-res-grid b{font-size:18px}.tj-res li{padding:3px 8px}}
@media (prefers-reduced-motion:reduce){.tj-res-score span.new{animation:none}}
@media (max-width:640px){.tj-res-grid{grid-template-columns:repeat(2,1fr)}.tj-res-cols{grid-template-columns:1fr}}
`

const n = (v: number) => fmt(v)
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** The results card's content (title, stats, spells, what fell). */
export function resultsHtml(d: ResultsData): string {
  const mapName = MAPS.find((m) => m.id === d.map)?.name ?? d.map
  const pct = `${Math.floor(d.ratio * 100)}%`
  const s = d.stats
  const fav = favoriteSkill(s.casts)
  const newBest = d.score > d.prevBest
  const spells = SKILLS.map(
    (k) => `<li${k.id === fav ? ' class="fav"' : ''}><b>${k.label}</b><span>${s.casts[k.id]}×</span>${k.id === fav ? `<em>${t('Favorit', 'Favorite')}</em>` : ''}</li>`,
  ).join('')
  const b = d.battle
  const waves = b ? b.total - 1 : 0
  const cleared = b ? (b.over === 'won' ? t(`${waves}/${waves} + bos`, `${waves}/${waves} + boss`) : `${Math.min(waves, b.wave - 1)}/${waves}`) : ''
  const battleHead = b
    ? `<h2 id="tj-res-title">${
        b.over === 'won'
          ? t('Menang!', 'Victory!')
          : b.over === 'lost'
            ? b.wave >= b.total
              ? t(`Tumbang melawan ${BOSS_NAME()}`, `Fell to the ${BOSS_NAME()}`)
              : t(`Tumbang di gelombang ${b.wave}`, `Fell in wave ${b.wave}`)
            : t('Hasil sementara', 'Results so far')
      }</h2>
  <p class="sub">${mapName} · ${DIFFICULTY_NAME[b.difficulty]()}</p>`
    : ''
  const head = b
    ? battleHead
    : d.challenge
    ? `<h2 id="tj-res-title">${t('Waktu habis!', 'Time\'s up!')}</h2>
  <p class="sub">${t(`Tantangan ${d.challenge} detik`, `${d.challenge}-second challenge`)} · ${mapName}</p>`
    : `<h2 id="tj-res-title">${d.auto ? t(`${mapName} hancur!`, `${mapName} destroyed!`) : t('Hasil sementara', 'Results so far')}</h2>
  <p class="sub">${d.auto ? t('Kota sudah porak-poranda. Lanjut menghancurkan sisanya, atau mulai kota baru.', 'The city is in ruins. Keep wrecking what is left, or start a new city.') : `${mapName} · ${t('game dijeda', 'game paused')}`}</p>`
  return `${head}
  <div class="tj-res-score"><b>${n(d.score)}</b>${newBest ? `<span class="new">${t('Rekor baru!', 'New record!')}</span>` : `<span>${t('Rekor', 'Best')} ${n(d.prevBest)}</span>`}</div>
  ${
    d.rank
      ? `<div class="tj-res-rank"><b>★ ${t('Papan rekor', 'Leaderboard')} #${d.rank}</b><label>${t('Nama', 'Name')}<input data-name type="text" maxlength="12" autocomplete="nickname" spellcheck="false" placeholder="${t('Tulis namamu', 'Type your name')}" value="${esc(d.name ?? '')}"></label></div>`
      : ''
  }
  <div class="tj-res-grid">
    ${
      b
        ? `<div><small>${t('Musuh dikalahkan', 'Enemies defeated')}</small><b>${n(b.defeated)}</b></div>
    <div><small>${t('Gelombang', 'Waves')}</small><b>${cleared}</b></div>`
        : `<div><small>${t('Kehancuran', 'Destruction')}</small><b>${pct}</b></div>`
    }
    <div><small>${t('Waktu', 'Time')}</small><b>${formatDuration(d.challenge ?? s.playS)}</b></div>
    <div><small>${t('Combo tertinggi', 'Best combo')}</small><b>${n(s.bestCombo)}</b></div>
    ${b ? '' : `<div><small>Mantra Ganda</small><b>${n(s.mantraGanda)}</b></div>`}
  </div>
  ${d.missions ? `<p class="tj-res-miss"><span>${t('Misi selesai', 'Missions done')} <b>${d.missions.finished}</b></span><span class="star">★ ${d.missions.stars}/${d.missions.total}</span></p>` : ''}
  <div class="tj-res-cols">
    <div><p class="tj-pause-sec">${t('Mantra dipakai', 'Spells cast')}</p><ul>${spells}</ul></div>
    <div><p class="tj-pause-sec">${t('Yang roboh', 'Knocked down')}</p><ul>
      <li><b>${t('Gedung', 'Buildings')}</b><span>${n(s.knocked.building)}</span></li>
      <li><b>${t('Pohon', 'Trees')}</b><span>${n(s.knocked.tree)}</span></li>
      <li><b>${t('Lainnya', 'Other')}</b><span>${n(s.knocked.other)}</span></li>
    </ul></div>
  </div>`
}

export interface ResultsOptions {
  onOpen: () => void
  onContinue: () => void
  onRestart: () => void
  onQuit: () => void
  /** The player typed a name for this game's leaderboard row. */
  onName?: (name: string) => void
}

/** Results card over the paused game: keep wrecking, a new city, or the main menu. */
export class ResultsScreen {
  private panel: HTMLDivElement | null = null
  private readonly mount: (el: HTMLElement) => void
  private readonly opts: ResultsOptions

  constructor(mount: (el: HTMLElement) => void, opts: ResultsOptions) {
    this.mount = mount
    this.opts = opts
    const style = document.createElement('style')
    style.textContent = CSS
    document.head.appendChild(style)
  }

  /** A challenge's results have no way back into the city (time is up). */
  private final = false

  get isOpen(): boolean {
    return this.panel !== null
  }

  open(d: ResultsData): void {
    if (this.panel) return
    const p = document.createElement('div')
    p.className = 'tj-pause tj-res'
    p.innerHTML = `<div class="tj-pause-card" role="dialog" aria-modal="true" aria-labelledby="tj-res-title">
  ${resultsHtml(d)}
  ${
    d.challenge || d.battle?.over
      ? `<div class="tj-res-acts">
    <button class="tj-pause-act" data-restart>${d.battle ? t('Bertarung lagi', 'Fight again') : t('Ulangi tantangan', 'Retry challenge')}</button>
    <button class="tj-pause-act quit" data-quit>${t('Menu utama', 'Main menu')}</button>
  </div>`
      : `<button class="tj-btn" data-continue>${t('Lanjut menghancurkan', 'Keep wrecking')}</button>
  <div class="tj-res-acts">
    <button class="tj-pause-act" data-restart>${t('Ulangi kota', 'New city')}</button>
    <button class="tj-pause-act quit" data-quit>${t('Menu utama', 'Main menu')}</button>
  </div>
  <p class="tj-pause-foot"><kbd>Esc</kbd> ${t('untuk lanjut', 'to continue')}</p>`
  }
</div>`
    this.final = !!d.challenge || !!d.battle?.over
    p.querySelector('[data-continue]')?.addEventListener('click', () => this.close())
    p.querySelector('[data-restart]')!.addEventListener('click', () => this.opts.onRestart())
    p.querySelector('[data-quit]')!.addEventListener('click', () => this.opts.onQuit())
    const name = p.querySelector<HTMLInputElement>('[data-name]')
    if (name) {
      // Typing must not reach the game's keys (WASD, M, Esc…).
      name.addEventListener('keydown', (e) => {
        e.stopPropagation()
        if (e.key === 'Enter' || e.key === 'Escape') name.blur()
      })
      name.addEventListener('keyup', (e) => e.stopPropagation())
      name.addEventListener('input', () => this.opts.onName?.(name.value))
    }
    this.panel = p
    this.mount(p)
    this.opts.onOpen()
    queueMicrotask(() => p.querySelector<HTMLButtonElement>('[data-continue],[data-restart]')?.focus())
  }

  /** Back to the game. */
  close(): void {
    if (!this.panel || this.final) return
    this.panel.remove()
    this.panel = null
    this.opts.onContinue()
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
}
