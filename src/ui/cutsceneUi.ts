import { t } from '../i18n'
import type { CutFrame } from '../world/cutscene'

/** Each black bar's height at full (% of the screen height). */
const BAR_PCT = 11
/** Hold a fist this long (s) to skip. */
export const FIST_SKIP_S = 0.3

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export type CutView = { shown: boolean; bar: number; caption: string; captionClass: 'title' | 'story'; captionAlpha: number; skip: string }

/** What the cutscene layer shows for a frame. */
export function cutsceneView(f: CutFrame): CutView {
  const c = f.caption
  return {
    shown: f.bars > 0.001 || (c !== null && f.captionAlpha > 0),
    bar: BAR_PCT * Math.min(1, Math.max(0, f.bars)),
    caption: c ? `<b>${esc(c.title)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}` : '',
    captionClass: c?.story ? 'story' : 'title',
    captionAlpha: c ? f.captionAlpha : 0,
    skip: t('Lewati ▸ Spasi / Enter / Esc · kepalkan tangan', 'Skip ▸ Space / Enter / Esc · make a fist'),
  }
}

/** Skip by fist: one made after the cutscene began (an open hand or no hand first), held FIST_SKIP_S. */
export class FistSkip {
  private armed = false
  private since: number | null = null
  private fired = false

  reset(): void {
    this.armed = false
    this.since = null
    this.fired = false
  }

  push(pose: string | null, now: number): boolean {
    if (pose !== 'fist') {
      this.armed = true
      this.since = null
      this.fired = false
      return false
    }
    if (!this.armed || this.fired) return false
    if (this.since === null) this.since = now
    if (now - this.since < FIST_SKIP_S) return false
    this.fired = true
    return true
  }
}

const CSS = `
.tj-cut{position:fixed;inset:0;pointer-events:none;z-index:8}
.tj-cut-bar{position:absolute;left:0;right:0;height:0;background:#000}
.tj-cut-bar.top{top:0}.tj-cut-bar.bot{bottom:0}
.tj-cut-cap{position:absolute;left:50%;transform:translateX(-50%);text-align:center;color:#f6f0ff;text-shadow:0 2px 18px rgba(0,0,0,.85),0 0 30px rgba(255,170,80,.35);opacity:0;width:min(90vw,900px)}
.tj-cut-cap.title{top:30%}
.tj-cut-cap.title b{display:block;font:italic 600 clamp(30px,5vw,58px)/1.1 Georgia,'Times New Roman',serif;letter-spacing:.06em}
.tj-cut-cap.title small{display:block;margin-top:8px;font:600 clamp(13px,1.6vw,18px)/1.3 system-ui,sans-serif;letter-spacing:.32em;text-transform:uppercase;color:#ffd39a}
.tj-cut-cap.story{bottom:calc(11vh + 26px);width:auto;max-width:min(86vw,820px);display:flex;flex-direction:column-reverse;align-items:center;padding:10px 24px 12px;border-radius:14px;background:rgba(6,6,16,.58)}
.tj-cut-cap.story small{font:800 12px system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#7dffe0;margin-bottom:2px}
.tj-cut-cap.story b{font:italic 500 clamp(18px,2.4vw,28px)/1.45 Georgia,'Times New Roman',serif;letter-spacing:.02em}
.tj-cut-skip{position:absolute;right:22px;bottom:calc(var(--bar) * 0.5 - 9px);font:600 12px system-ui,sans-serif;letter-spacing:.08em;color:rgba(255,255,255,.62);white-space:nowrap}
`

/** The cutscene layer: black bars, caption and the skip hint, above the (hidden) HUD. */
export class CutsceneUi {
  private el: HTMLDivElement | null = null
  private top!: HTMLDivElement
  private bot!: HTMLDivElement
  private cap!: HTMLDivElement
  private skip!: HTMLDivElement
  private last = ''

  private ensure(): HTMLDivElement {
    if (this.el) return this.el
    const style = document.createElement('style')
    style.textContent = CSS
    document.head.appendChild(style)
    const el = document.createElement('div')
    el.className = 'tj-cut'
    el.innerHTML = '<div class="tj-cut-bar top"></div><div class="tj-cut-bar bot"></div><div class="tj-cut-cap"></div><div class="tj-cut-skip"></div>'
    this.top = el.querySelector('.top')!
    this.bot = el.querySelector('.bot')!
    this.cap = el.querySelector('.tj-cut-cap')!
    this.skip = el.querySelector('.tj-cut-skip')!
    document.body.appendChild(el)
    this.el = el
    return el
  }

  show(f: CutFrame): void {
    const v = cutsceneView(f)
    const el = this.ensure()
    el.style.display = v.shown ? '' : 'none'
    if (!v.shown) return
    el.style.setProperty('--bar', `${v.bar}vh`)
    this.top.style.height = this.bot.style.height = `${v.bar}vh`
    const key = v.captionClass + v.caption
    if (key !== this.last) {
      this.cap.className = `tj-cut-cap ${v.captionClass}`
      this.cap.innerHTML = v.caption
      this.last = key
    }
    this.cap.style.opacity = String(v.captionAlpha)
    this.skip.textContent = v.skip
    this.skip.style.opacity = String(Math.min(1, f.bars))
  }

  hide(): void {
    if (this.el) this.el.style.display = 'none'
  }
}
