import { CHALLENGE_OFF, FREE_PLAY, TRAINING, type GameMode, isBattleDifficulty, isChallengeSeconds } from '../world/challenge'
import { FEATURE_INFO, type Features, SENSITIVITY_MAX, SENSITIVITY_MIN } from '../settings'
import { t } from '../i18n'

/** What Esc does in game: close the menu, skip a running calibration, or open the menu. */
export function escapeAction(paused: boolean, calibrating: boolean): 'resume' | 'skip-calibration' | 'pause' {
  if (paused) return 'resume'
  return calibrating ? 'skip-calibration' : 'pause'
}

type FlagStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const AUTOSTART_KEY = 'tebas-jari.autostart'

/** "Ulangi": the next page load goes straight into a fresh game in `mode`, skipping the title once. */
export function requestAutostart(s: FlagStore, mode: GameMode = FREE_PLAY): void {
  try {
    s.setItem(AUTOSTART_KEY, mode.kind === 'timed' ? `timed:${mode.seconds}` : mode.kind === 'training' ? 'training' : mode.kind === 'battle' ? `battle:${mode.difficulty}` : mode.kind === 'story' ? `story:${mode.chapter}:${mode.difficulty}` : '1')
  } catch {
    /* storage unavailable: the reload shows the title instead */
  }
}

/** The mode to start in, once after requestAutostart (and clears the request); null for the title. */
export function takeAutostart(s: FlagStore): GameMode | null {
  try {
    const v = s.getItem(AUTOSTART_KEY)
    if (v === null) return null
    s.removeItem(AUTOSTART_KEY)
    if (v === 'training') return TRAINING
    const story = /^story:([1-5]):(\w+)$/.exec(v)
    if (story) {
      const d = story[2]
      return { kind: 'story', chapter: Number(story[1]) as 1 | 2 | 3 | 4 | 5, difficulty: isBattleDifficulty(d) ? d : 'normal' }
    }
    const diff = v.startsWith('battle:') ? v.slice(7) : null
    if (isBattleDifficulty(diff)) return { kind: 'battle', difficulty: diff }
    const secs = Number(v.startsWith('timed:') ? v.slice(6) : NaN)
    return isChallengeSeconds(secs) ? { kind: 'timed', seconds: secs } : FREE_PLAY
  } catch {
    return null
  }
}

const CSS = `
.tj-gear{position:fixed;right:16px;top:16px;z-index:8;display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--panel);border:1px solid var(--line);color:var(--ink);cursor:pointer;transition:transform .2s,border-color .2s}
.tj-gear[hidden]{display:none}
.tj-gear:hover{border-color:var(--a);transform:rotate(30deg)}
.tj-gear:focus-visible{outline:3px solid #fff;outline-offset:2px}
.tj-gear svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tj-pause{position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:rgba(8,7,18,.62);backdrop-filter:blur(6px);animation:tj-fade .18s ease-out both}
.tj-pause-card{width:min(720px,94vw);max-height:calc(100vh - 24px);overflow:auto;padding:22px 26px 18px;border-radius:18px;background:rgba(16,13,32,.94);border:1px solid var(--line);border-top:3px solid var(--a);box-shadow:0 24px 60px -20px rgba(0,0,0,.8);color:var(--ink);font:15px/1.4 system-ui,'Segoe UI',sans-serif}
.tj-pause-card h2{margin:0;font:900 26px/1.1 system-ui,sans-serif;letter-spacing:.02em}
.tj-pause-card .sub{margin:4px 0 16px;color:var(--mute);font-size:13px}
.tj-pause-card .tj-btn{width:100%;margin:0 0 8px}
.tj-pause-results{display:block;width:100%;margin:0 0 18px}
.tj-pause-cols{display:grid;grid-template-columns:1fr 1fr;gap:0 28px}
@media (max-width:700px){.tj-pause-cols{grid-template-columns:1fr}}
.tj-switch{display:flex;align-items:flex-start;gap:10px;margin:0 0 10px;cursor:pointer}
.tj-switch input{appearance:none;flex:none;width:36px;height:20px;margin:1px 0 0;border-radius:999px;background:rgba(255,255,255,.16);position:relative;cursor:pointer;transition:background .2s}
.tj-switch input::after{content:'';position:absolute;left:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .2s}
.tj-switch input:checked{background:linear-gradient(100deg,var(--a),var(--b))}
.tj-switch input:checked::after{transform:translateX(16px)}
.tj-switch input:focus-visible{outline:3px solid #fff;outline-offset:2px}
.tj-switch b{display:block;font-weight:700}
.tj-switch small{display:block;color:var(--mute);font-size:12px;line-height:1.35}
.tj-pause-act:disabled{opacity:.4;cursor:default}
.tj-pause-sec{margin:0 0 8px;color:var(--mute);font:800 11px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.tj-pause-row{margin:0 0 14px}
.tj-pause-row label{display:flex;justify-content:space-between;font-weight:650;margin-bottom:6px}
.tj-pause-row output{color:var(--a);font-variant-numeric:tabular-nums}
.tj-pause-row input{width:100%;accent-color:var(--a)}
.tj-pause-row p{margin:4px 0 0;color:var(--mute);font-size:12px}
.tj-pause-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 14px}
.tj-pause-act{padding:10px 8px;border-radius:10px;background:rgba(255,255,255,.07);border:1px solid var(--line);color:var(--ink);font:700 13.5px system-ui,sans-serif;cursor:pointer;transition:border-color .2s,background .2s}
.tj-pause-act:hover{border-color:var(--a);background:rgba(255,255,255,.12)}
.tj-pause-act:focus-visible{outline:3px solid #fff;outline-offset:2px}
.tj-pause-act.quit{grid-column:1/-1;border-color:rgba(255,77,94,.45);color:#ffb3bb}
.tj-pause-act.quit:hover{border-color:var(--bad);background:rgba(255,77,94,.14)}
.tj-pause-act.sure{border-color:var(--bad);background:rgba(255,77,94,.22);color:#fff}
.tj-pause-note{color:var(--mute);font-size:12px}
.tj-pause-foot{margin:0;text-align:center;color:var(--mute);font-size:12px}
.tj-pause-foot kbd{display:inline-grid;place-items:center;min-width:26px;height:18px;padding:0 4px;border-radius:5px;background:rgba(255,255,255,.12);color:var(--ink);font:700 10.5px system-ui,sans-serif}
@keyframes tj-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.tj-pause{animation:none}.tj-gear[hidden]{display:none}
.tj-gear:hover{transform:none}}
`

const GEAR =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'

export interface PauseMenuOptions {
  volume: number
  sensitivity: number
  onOpen: () => void
  onClose: () => void
  onVolume: (v: number) => void
  onSensitivity: (s: number) => void
  onRecalibrate: () => void
  onRestart: () => void
  onQuit: () => void
  features: Features
  onFeature: (key: keyof Features, on: boolean) => void
  onPhoto: () => void
  onReplayTutorial: () => void
  onResults: () => void
  /** Length of the running timed challenge: no results button, photo mode, tutorial or cinematic. */
  challenge?: number
  /** Ruang Latihan: no results, photo mode, tutorial or cinematic either. */
  training?: boolean
  /** Mode Cerita: the chapter being played (its name shows; no results, restart replays the chapter). */
  story?: string
}

/** In-game settings: a gear button (top right) that pauses the game and opens a small menu. */
export class PauseMenu {
  private panel: HTMLDivElement | null = null
  private readonly gear: HTMLButtonElement
  private readonly mount: (el: HTMLElement) => void
  private readonly opts: PauseMenuOptions
  private volume: number
  private sensitivity: number

  /** `mount` adds an element to the HUD layer. */
  constructor(mount: (el: HTMLElement) => void, opts: PauseMenuOptions) {
    this.mount = mount
    this.opts = opts
    this.volume = opts.volume
    this.sensitivity = opts.sensitivity
    const style = document.createElement('style')
    style.textContent = CSS
    document.head.appendChild(style)
    this.gear = document.createElement('button')
    this.gear.className = 'tj-gear'
    this.gear.innerHTML = GEAR
    this.gear.setAttribute('aria-label', t('Pengaturan (Esc)', 'Settings (Esc)'))
    this.gear.title = t('Pengaturan (Esc)', 'Settings (Esc)')
    this.gear.addEventListener('click', () => this.open())
    mount(this.gear)
  }

  get isOpen(): boolean {
    return this.panel !== null
  }

  open(): void {
    if (this.panel) return
    const vol = Math.round(this.volume * 100)
    const sens = Math.round(this.sensitivity * 100)
    const ch = this.opts.challenge
    const tr = this.opts.training === true
    const st = this.opts.story
    const off = !!ch || tr
    const p = document.createElement('div')
    p.className = 'tj-pause'
    p.innerHTML = `<div class="tj-pause-card" role="dialog" aria-modal="true" aria-labelledby="tj-pause-title">
  <h2 id="tj-pause-title">${t('Jeda', 'Paused')}</h2>
  <p class="sub">${st ? t(`${st} · berhenti sementara.`, `${st} · paused.`) : ch ? t(`Tantangan ${ch} detik · waktu ikut berhenti.`, `${ch}-second challenge · the clock is stopped too.`) : tr ? t('Ruang Latihan · berhenti sementara.', 'Training Room · paused.') : t('Game berhenti sementara.', 'The game is paused.')}</p>
  <button class="tj-btn" data-resume>${t('Lanjutkan', 'Resume')}</button>
  ${off || st ? '' : `<button class="tj-pause-act tj-pause-results" data-results>${t('Lihat hasil', 'See results')}</button>`}
  <div class="tj-pause-cols"><div>
  <p class="tj-pause-sec">${t('Pengaturan', 'Settings')}</p>
  <div class="tj-pause-row"><label for="tj-p-vol">${t('Volume suara', 'Sound volume')} <output>${vol}%</output></label>
    <input id="tj-p-vol" type="range" min="0" max="100" step="5" value="${vol}"></div>
  <div class="tj-pause-row"><label for="tj-p-sens">${t('Sensitivitas gestur', 'Gesture sensitivity')} <output>${sens}%</output></label>
    <input id="tj-p-sens" type="range" min="${SENSITIVITY_MIN * 100}" max="${SENSITIVITY_MAX * 100}" step="10" value="${sens}">
    <p>${t('Lebih tinggi = hentakan tembak kecil sudah terhitung.', 'Higher = small shooting flicks already count.')}</p></div>
  <div class="tj-pause-acts">
    <button class="tj-pause-act" data-recal>${t('Kalibrasi ulang', 'Recalibrate')}</button>
    <button class="tj-pause-act" data-restart>${st ? t('Ulangi babak', 'Restart chapter') : ch ? t('Ulangi tantangan', 'Retry challenge') : tr ? t('Ulangi latihan', 'Restart training') : t('Ulangi kota', 'New city')}</button>
    <button class="tj-pause-act quit" data-quit>${t('Kembali ke Menu Utama', 'Back to Main Menu')}</button>
  </div>
  </div><div>
  <p class="tj-pause-sec">${t('Fitur', 'Features')}</p>
  ${FEATURE_INFO.filter((f) => !off || !CHALLENGE_OFF.includes(f.key)).map(
    (f) => `<label class="tj-switch"><input type="checkbox" data-feature="${f.key}"${this.opts.features[f.key] ? ' checked' : ''}><span><b>${f.label}</b><small>${f.note}</small></span></label>`,
  ).join('')}
  ${
    off
      ? `<p class="tj-pause-row"><small class="tj-pause-note">${tr ? t('Tutorial, mode foto dan replay sinematik mati selama latihan.', 'Tutorial, photo mode and cinematic replay are off during training.') : t('Tutorial, mode foto dan replay sinematik mati selama tantangan.', 'Tutorial, photo mode and cinematic replay are off during a challenge.')}</small></p>`
      : `<div class="tj-pause-acts">
    <button class="tj-pause-act" data-photo${this.opts.features.photoMode ? '' : ' disabled'}>${t('Mode foto (P)', 'Photo mode (P)')}</button>
    <button class="tj-pause-act" data-tutorial>${t('Ulangi tutorial', 'Replay tutorial')}</button>
  </div>`
  }
  </div></div>
  <p class="tj-pause-foot"><kbd>Esc</kbd> ${t('untuk lanjut', 'to continue')}</p>
</div>`
    const volIn = p.querySelector<HTMLInputElement>('#tj-p-vol')!
    volIn.addEventListener('input', () => {
      this.volume = Number(volIn.value) / 100
      volIn.previousElementSibling!.querySelector('output')!.textContent = `${volIn.value}%`
      this.opts.onVolume(this.volume)
    })
    const sensIn = p.querySelector<HTMLInputElement>('#tj-p-sens')!
    sensIn.addEventListener('input', () => {
      this.sensitivity = Number(sensIn.value) / 100
      sensIn.previousElementSibling!.querySelector('output')!.textContent = `${sensIn.value}%`
      this.opts.onSensitivity(this.sensitivity)
    })
    const photoBtn = p.querySelector<HTMLButtonElement>('[data-photo]')
    for (const box of p.querySelectorAll<HTMLInputElement>('[data-feature]')) {
      box.addEventListener('change', () => {
        const key = box.dataset.feature as keyof Features
        this.opts.features[key] = box.checked
        if (key === 'photoMode' && photoBtn) photoBtn.disabled = !box.checked
        this.opts.onFeature(key, box.checked)
      })
    }
    photoBtn?.addEventListener('click', () => {
      this.close()
      this.opts.onPhoto()
    })
    p.querySelector('[data-tutorial]')?.addEventListener('click', () => {
      this.close()
      this.opts.onReplayTutorial()
    })
    p.querySelector('[data-resume]')!.addEventListener('click', () => this.close())
    p.querySelector('[data-results]')?.addEventListener('click', () => {
      this.close()
      this.opts.onResults()
    })
    p.querySelector('[data-recal]')!.addEventListener('click', () => {
      this.close()
      this.opts.onRecalibrate()
    })
    confirmTwice(p.querySelector('[data-restart]')!, ch ? t('Yakin? Tantangan diulang', 'Sure? The challenge restarts') : tr ? t('Yakin? Latihan diulang', 'Sure? Training restarts') : t('Yakin? Kota diulang', 'Sure? The city restarts'), () => this.opts.onRestart())
    confirmTwice(p.querySelector('[data-quit]')!, t('Yakin? Klik lagi untuk keluar', 'Sure? Click again to leave'), () => this.opts.onQuit())
    // Clicking the dimmed backdrop also resumes.
    p.addEventListener('click', (e) => {
      if (e.target === p) this.close()
    })
    this.panel = p
    this.mount(p)
    this.gear.hidden = true
    this.opts.onOpen()
    queueMicrotask(() => p.querySelector<HTMLButtonElement>('[data-resume]')?.focus())
  }

  close(): void {
    if (!this.panel) return
    this.panel.remove()
    this.panel = null
    this.gear.hidden = false
    this.opts.onClose()
    // Keep keyboard focus off the menu so game keys work at once.
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
}

/** Leaving or restarting loses the broken city: the first click asks, a second one within 3 s confirms. */
function confirmTwice(b: HTMLButtonElement, ask: string, act: () => void): void {
  const label = b.textContent
  let timer = 0
  b.addEventListener('click', () => {
    if (b.classList.contains('sure')) {
      clearTimeout(timer)
      act()
      return
    }
    b.classList.add('sure')
    b.textContent = ask
    timer = window.setTimeout(() => {
      b.classList.remove('sure')
      b.textContent = label
    }, 3000)
  })
}
