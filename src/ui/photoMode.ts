import { t } from '../i18n'
/** File name for a saved photo: gestura-YYYYMMDD-HHMMSS.png (local time). */
export function photoFileName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `gestura-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`
}

const CSS = `
.tj-photo{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:12;display:flex;align-items:center;gap:8px;padding:8px;border-radius:16px;background:rgba(12,10,26,.78);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px);color:#f4f1ff;font:600 13px system-ui,'Segoe UI',sans-serif;box-shadow:0 14px 40px -14px rgba(0,0,0,.8)}
.tj-photo button{white-space:nowrap;display:flex;align-items:center;gap:7px;padding:9px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:inherit;font:700 13.5px system-ui,sans-serif;cursor:pointer}
.tj-photo button:hover{border-color:#fff}
.tj-photo button.main{border:0;background:linear-gradient(100deg,#ffb347,#ff5e3a);color:#16101f}
.tj-photo kbd{display:inline-grid;place-items:center;min-width:20px;height:18px;padding:0 4px;border-radius:5px;background:rgba(255,255,255,.16);font:700 10.5px system-ui,sans-serif}
.tj-photo .main kbd{background:rgba(22,16,31,.2)}
.tj-photo span{white-space:nowrap;padding:0 6px;color:#b9b4d6;font-weight:600}
.tj-photo-flash{position:fixed;inset:0;z-index:11;background:#fff;pointer-events:none;animation:tj-photo-flash .35s ease-out forwards}
@keyframes tj-photo-flash{from{opacity:.85}to{opacity:0}}
`

export interface PhotoBarOptions {
  onSave: () => void
  onToggleHand: () => void
  onExit: () => void
}

/** Photo-mode toolbar (outside the HUD, which is hidden): save, show/hide the hand, leave. */
export class PhotoBar {
  private el: HTMLDivElement | null = null
  private readonly opts: PhotoBarOptions
  private styled = false

  constructor(opts: PhotoBarOptions) {
    this.opts = opts
  }

  get isOpen(): boolean {
    return this.el !== null
  }

  open(handShown: boolean): void {
    if (this.el) return
    if (!this.styled) {
      const style = document.createElement('style')
      style.textContent = CSS
      document.head.appendChild(style)
      this.styled = true
    }
    const el = document.createElement('div')
    el.className = 'tj-photo'
    el.setAttribute('role', 'toolbar')
    el.setAttribute('aria-label', t('Mode foto', 'Photo mode'))
    el.innerHTML = `<button class="main" data-save><kbd>Enter</kbd> ${t('Simpan foto', 'Save photo')}</button>
<button data-hand><kbd>T</kbd> <b></b></button>
<span>${t('A/D putar · W/S jalan · Q/E geser · Z jongkok', 'A/D turn · W/S walk · Q/E strafe · Z crouch')}</span>
<button data-exit><kbd>P</kbd> ${t('Keluar', 'Exit')}</button>`
    el.querySelector('[data-save]')!.addEventListener('click', () => this.opts.onSave())
    el.querySelector('[data-hand]')!.addEventListener('click', () => this.opts.onToggleHand())
    el.querySelector('[data-exit]')!.addEventListener('click', () => this.opts.onExit())
    document.body.appendChild(el)
    this.el = el
    this.setHand(handShown)
  }

  setHand(shown: boolean): void {
    const b = this.el?.querySelector('[data-hand] b')
    if (b) b.textContent = shown ? t('Sembunyikan tangan', 'Hide hand') : t('Tampilkan tangan', 'Show hand')
  }

  /** White camera flash after a save. */
  flash(): void {
    const f = document.createElement('div')
    f.className = 'tj-photo-flash'
    document.body.appendChild(f)
    f.addEventListener('animationend', () => f.remove())
  }

  close(): void {
    this.el?.remove()
    this.el = null
  }
}
