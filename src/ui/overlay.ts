import type { WebcamError } from '../camera/webcam'
import { DEFAULT_THRESHOLDS, type Thresholds } from '../tracking/calibration'
import { GUN_THUMB_OUT } from '../config'
import { thumbOut } from '../tracking/gun'
import { fingerRatios } from '../tracking/sign'
import type { Landmark, Vec2 } from '../types'

const MESSAGES: Record<WebcamError, string> = {
  denied: 'Izin kamera ditolak. Izinkan kamera di browser lalu klik Coba lagi.',
  'no-camera': 'Kamera tidak ditemukan.',
  insecure: 'Kamera butuh HTTPS.',
  unknown: 'Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera lalu klik Coba lagi.',
}

const CSS = `
.tj-panel{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(20,24,32,.82);color:#f3f0e8;font:16px/1.5 system-ui,sans-serif;z-index:10}
.tj-card{max-width:460px;padding:28px 32px;text-align:center}
.tj-card h1{margin:0 0 12px;font-size:40px;letter-spacing:.02em}
.tj-card p{margin:8px 0}
.tj-btn{margin-top:18px;padding:12px 32px;font:600 18px system-ui,sans-serif;border:0;border-radius:8px;background:#f2b33d;color:#1b1b1b;cursor:pointer}
.tj-btn:focus-visible{outline:3px solid #fff;outline-offset:2px}
.tj-preview{position:fixed;left:12px;bottom:12px;width:320px;height:240px;object-fit:cover;border-radius:6px;transform:scaleX(-1);border:2px solid rgba(255,255,255,.6);z-index:5}
.tj-skeleton{position:fixed;left:14px;bottom:14px;width:320px;height:240px;transform:scaleX(-1);z-index:6;pointer-events:none}
.tj-slash{position:fixed;inset:0;pointer-events:none;z-index:4}
.tj-hidden{display:none!important}
.tj-help{position:fixed;right:12px;bottom:12px;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.45);color:#eee;font:12px/1.4 system-ui,sans-serif;z-index:5}
.tj-help kbd{font:600 11px ui-monospace,monospace;background:#eee;color:#222;border-radius:3px;padding:0 4px}
.tj-sign-img{display:block;margin:4px auto 0;width:120px;height:140px}
.tj-banner{position:fixed;left:50%;top:56px;transform:translateX(-50%);min-width:320px;padding:12px 18px;border-radius:10px;background:rgba(20,24,32,.85);color:#f3f0e8;font:15px/1.4 system-ui,sans-serif;text-align:center;z-index:7}
.tj-hint{position:fixed;left:50%;bottom:16vh;transform:translateX(-50%);max-width:70vw;padding:8px 18px;border-radius:999px;background:rgba(20,24,32,.55);color:#fff;font:600 18px/1.3 system-ui,sans-serif;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.6);z-index:5;pointer-events:none;transition:opacity .2s}
.tj-hint.go{font-size:30px;letter-spacing:.06em;color:#ffe9a8;background:rgba(20,24,32,.35)}
.tj-flash{position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(circle at 50% 45%,rgba(248,236,255,.95),rgba(176,96,255,.55) 45%,rgba(120,40,220,0) 80%)}
.tj-flash.fire{background:radial-gradient(circle at 50% 50%,rgba(255,240,200,0) 35%,rgba(255,150,40,.45) 75%,rgba(255,90,10,.75))}
.tj-bar{height:6px;margin-top:8px;border-radius:3px;background:#444;overflow:hidden}
.tj-bar>i{display:block;height:100%;background:#f2b33d}
.tj-fps{position:fixed;right:12px;top:12px;white-space:pre;line-height:1.4;padding:4px 10px;border-radius:6px;background:rgba(0,0,0,.55);color:#eee;font:12px ui-monospace,monospace;z-index:6}
.tj-debug{position:fixed;left:12px;bottom:262px;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.6);color:#eee;font:12px/1.5 ui-monospace,monospace;z-index:6;white-space:pre}
.tj-sign{position:fixed;top:12px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:999px;font:600 14px system-ui,sans-serif;background:rgba(0,0,0,.45);color:#bbb;z-index:5}
.tj-sign.on{background:#f2b33d;color:#1b1b1b;box-shadow:0 0 16px #f2b33d}
.tj-skills{position:fixed;left:12px;top:12px;display:flex;gap:6px;z-index:5;font:600 13px system-ui,sans-serif}
.tj-skills span{padding:5px 10px;border-radius:8px;background:rgba(0,0,0,.45);color:#bbb}
.tj-skills span.on{background:#f2b33d;color:#1b1b1b;box-shadow:0 0 12px #f2b33d}
.tj-skills kbd{font:600 11px ui-monospace,monospace;background:rgba(255,255,255,.85);color:#222;border-radius:3px;padding:0 4px;margin-right:5px}
.tj-cross{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border:2px solid rgba(255,255,255,.85);border-radius:50%;pointer-events:none;z-index:4;box-shadow:0 0 6px rgba(0,0,0,.5)}
.tj-cross::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff}
.tj-cross.hot{border-color:#ffab3d;box-shadow:0 0 12px #ff8a1f}
.tj-cross.hot::after{background:#ffab3d}
`

// Back of a right hand making the slash sign: index + middle up, ring + pinky folded.
const SIGN_SVG = `<svg class="tj-sign-img" viewBox="0 0 120 140" aria-label="Contoh sign: telunjuk dan jari tengah lurus, jari manis dan kelingking ditekuk">
  <g fill="#e0ac85" stroke="#8a5a3c" stroke-width="3" stroke-linejoin="round">
    <rect x="30" y="66" width="60" height="58" rx="16"/>
    <rect x="38" y="10" width="16" height="66" rx="8"/>
    <rect x="57" y="4" width="16" height="72" rx="8"/>
    <rect x="72" y="62" width="15" height="22" rx="7"/>
    <rect x="86" y="68" width="13" height="19" rx="6"/>
    <path d="M32 92 Q12 84 14 66 Q16 58 24 62 L36 80 Z"/>
  </g>
  <g fill="#ffd25a"><circle cx="46" cy="14" r="6"/><circle cx="65" cy="8" r="6"/></g>
</svg>`

let root: HTMLDivElement | null = null
let panel: HTMLDivElement | null = null
let sign: HTMLDivElement | null = null

function ensureRoot(): HTMLDivElement {
  if (!root) {
    const style = document.createElement('style')
    style.textContent = CSS
    document.head.appendChild(style)
    root = document.createElement('div')
    document.body.appendChild(root)
  }
  return root
}

function showPanel(html: string, button?: { label: string; onClick: () => void }): void {
  hide()
  panel = document.createElement('div')
  panel.className = 'tj-panel'
  const card = document.createElement('div')
  card.className = 'tj-card'
  card.innerHTML = html
  if (button) {
    const b = document.createElement('button')
    b.className = 'tj-btn'
    b.textContent = button.label
    b.addEventListener('click', button.onClick, { once: true })
    card.appendChild(b)
    queueMicrotask(() => b.focus())
  }
  panel.appendChild(card)
  ensureRoot().appendChild(panel)
}

/** Remove any full-screen panel. */
export function hide(): void {
  panel?.remove()
  panel = null
}

export function showStart(onStart: () => void): void {
  showPanel(
    `<h1>Tebas Jari</h1>
     ${SIGN_SVG}
     <p>Angkat tangan kanan di depan kamera.</p>
     <p>Telunjuk + jari tengah lurus, jari manis + kelingking ditekuk, lalu kibaskan cepat untuk menebas.</p>
     <p>W/S maju-mundur, A/D putar badan.</p>`,
    { label: 'Mulai', onClick: onStart },
  )
}

export function showLoading(text: string): void {
  showPanel(`<p>${text}</p>`)
}

export function showError(reason: WebcamError, onRetry: () => void): void {
  showPanel(`<p>${MESSAGES[reason]}</p>`, { label: 'Coba lagi', onClick: onRetry })
}

export function setSignActive(active: boolean, readyText = 'Siap menebas'): void {
  if (!sign) {
    sign = document.createElement('div')
    sign.className = 'tj-sign'
    ensureRoot().appendChild(sign)
  }
  sign.classList.toggle('on', active)
  sign.textContent = active ? readyText : 'Buat sign'
}

/** Small mirrored camera preview, bottom-left. */
export function attachPreview(video: HTMLVideoElement): void {
  video.classList.add('tj-preview')
  ensureRoot().appendChild(video)
}

// Bones between MediaPipe hand landmarks.
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]
const FINGERS = [
  { key: 'index', label: 'telunjuk  ', joints: [5, 6, 7, 8], want: 'lurus' },
  { key: 'middle', label: 'tengah    ', joints: [9, 10, 11, 12], want: 'lurus' },
  { key: 'ring', label: 'manis     ', joints: [13, 14, 15, 16], want: 'tekuk' },
  { key: 'pinky', label: 'kelingking', joints: [17, 18, 19, 20], want: 'tekuk' },
] as const

let debugVisible = false
let skeleton: HTMLCanvasElement | null = null
let debug: HTMLDivElement | null = null

let th: Thresholds = DEFAULT_THRESHOLDS

/** Thresholds used to colour the skeleton and print the readout. */
export function setThresholds(t: Thresholds): void {
  th = t
}

function fingerState(r: number): 'lurus' | 'tekuk' | '?' {
  if (r >= th.extend) return 'lurus'
  if (r < th.curl) return 'tekuk'
  return '?'
}

/**
 * Draw the tracked hand as a skeleton over the camera preview, each sign finger
 * green when in the right pose and red when not, plus a readout of the
 * straightness ratios used by the sign classifier.
 */
export function drawHand(hand: { landmarks: Landmark[]; handedness: 'Left' | 'Right' } | null, signActive: boolean): void {
  if (!skeleton) {
    skeleton = document.createElement('canvas')
    skeleton.className = 'tj-skeleton'
    skeleton.width = 640
    skeleton.height = 480
    debug = document.createElement('div')
    debug.className = debugVisible ? 'tj-debug' : 'tj-debug tj-hidden'
    ensureRoot().append(skeleton, debug)
  }
  const ctx = skeleton.getContext('2d')!
  const W = skeleton.width
  const H = skeleton.height
  ctx.clearRect(0, 0, W, H)
  if (!hand) {
    debug!.textContent = 'Tangan tidak terlihat'
    return
  }
  const lm = hand.landmarks
  const pt = (i: number) => [lm[i].x * W, lm[i].y * H] as const
  const ratios = fingerRatios(lm)
  // Bone colour: per sign finger, green when in the wanted pose, red when not; palm/thumb white.
  const boneColour = new Map<string, string>()
  for (const f of FINGERS) {
    const c = fingerState(ratios[f.key]) === f.want ? '#5fdc6a' : '#ff5a5a'
    for (let i = 0; i < 3; i++) boneColour.set(`${f.joints[i]}-${f.joints[i + 1]}`, c)
  }

  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  for (const [a, b] of BONES) {
    ctx.strokeStyle = boneColour.get(`${a}-${b}`) ?? '#ffffff'
    const [ax, ay] = pt(a)
    const [bx, by] = pt(b)
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  for (let i = 0; i < 21; i++) {
    const [x, y] = pt(i)
    const tip = signActive && (i === 8 || i === 12)
    ctx.fillStyle = tip ? '#f2b33d' : '#ffffff'
    ctx.shadowColor = '#f2b33d'
    ctx.shadowBlur = tip ? 24 : 0
    ctx.beginPath()
    ctx.arc(x, y, tip ? 10 : 5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0

  const handLabel = hand.handedness === 'Right' ? 'kanan ✓' : 'kiri ✗ (pakai tangan kanan)'
  const lines = FINGERS.map((f) => {
    const r = ratios[f.key]
    const st = fingerState(r)
    return `${f.label} ${r.toFixed(2)} ${st.padEnd(5)} ${st === f.want ? '✓' : '✗ perlu ' + f.want}`
  })
  const thumb = thumbOut(lm)
  const thumbLine = `jempol  ${thumb.toFixed(2)} ${thumb >= GUN_THUMB_OUT ? 'tegak' : 'lipat'} (pistol ≥ ${GUN_THUMB_OUT.toFixed(2)})`
  debug!.textContent = `Tangan: ${handLabel}\n${lines.join('\n')}\n${thumbLine}\nlurus ≥ ${th.extend.toFixed(2)}, tekuk < ${th.curl.toFixed(2)}`
}

let slashCanvas: HTMLCanvasElement | null = null
let slashes: { from: Vec2; to: Vec2; born: number }[] = []
const SLASH_LIFE_MS = 350

/** Remember a swipe so drawSlashes can draw a short fading streak along it. */
export function addSlash(from: Vec2, to: Vec2, nowMs: number): void {
  slashes.push({ from, to, born: nowMs })
}

/** Draw fading slash streaks (screen NDC → pixels) over the game. Call every frame. */
export function drawSlashes(nowMs: number): void {
  if (!slashCanvas) {
    slashCanvas = document.createElement('canvas')
    slashCanvas.className = 'tj-slash'
    ensureRoot().appendChild(slashCanvas)
  }
  const c = slashCanvas
  if (c.width !== innerWidth || c.height !== innerHeight) {
    c.width = innerWidth
    c.height = innerHeight
  }
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, c.width, c.height)
  slashes = slashes.filter((s) => nowMs - s.born < SLASH_LIFE_MS)
  const px = (p: Vec2) => [((p.x + 1) / 2) * c.width, ((1 - p.y) / 2) * c.height] as const
  for (const s of slashes) {
    const k = 1 - (nowMs - s.born) / SLASH_LIFE_MS
    const [ax, ay] = px(s.from)
    const [bx, by] = px(s.to)
    ctx.strokeStyle = `rgba(255, 236, 170, ${k})`
    ctx.shadowColor = '#ffd25a'
    ctx.shadowBlur = 20
    ctx.lineWidth = 2 + 10 * k
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
}

let fpsBox: HTMLDivElement | null = null

/** Show tracking (camera frames processed) and render frames per second. */
export function setFps(trackingFps: number, renderFps: number, detail = ''): void {
  if (!fpsBox) {
    fpsBox = document.createElement('div')
    fpsBox.className = debugVisible ? 'tj-fps' : 'tj-fps tj-hidden'
    ensureRoot().appendChild(fpsBox)
  }
  fpsBox.textContent = `tracking ${trackingFps} fps · render ${renderFps} fps${detail ? `\n${detail}` : ''}`
}

/** Show/hide the debug readouts (finger ratios, FPS). Hidden by default. */
export function setDebugVisible(v: boolean): void {
  debugVisible = v
  debug?.classList.toggle('tj-hidden', !v)
  fpsBox?.classList.toggle('tj-hidden', !v)
}

export function isDebugVisible(): boolean {
  return debugVisible
}

/** Small key legend, bottom-right. */
export function showHelp(): void {
  const el = document.createElement('div')
  el.className = 'tj-help'
  el.innerHTML = '<kbd>W</kbd><kbd>S</kbd> maju/mundur · <kbd>A</kbd><kbd>D</kbd> putar · <kbd>1</kbd><kbd>2</kbd> skill · <kbd>M</kbd> suara · <kbd>C</kbd> kalibrasi · <kbd>H</kbd> info · <kbd>B</kbd> efek cahaya'
  ensureRoot().appendChild(el)
}

let banner: HTMLDivElement | null = null
let bannerTimer = 0

/** Non-blocking message under the sign pill; progress 0..1 draws a bar; null hides it. */
let flashBox: HTMLDivElement | null = null

/** Brief flash over the view (strength 0..1), fading out by itself: white-violet (rune) or an orange edge glow (fire). */
export function flashScreen(strength: number, tint: 'rune' | 'fire' = 'rune'): void {
  if (!flashBox) {
    flashBox = document.createElement('div')
    flashBox.className = 'tj-flash'
    ensureRoot().appendChild(flashBox)
  }
  const f = flashBox
  f.classList.toggle('fire', tint === 'fire')
  f.style.transition = 'none'
  f.style.opacity = String(Math.min(1, Math.max(0, strength)))
  void f.offsetWidth // restart the transition from the new opacity
  f.style.transition = 'opacity .4s ease-out'
  f.style.opacity = '0'
}

let hintBox: HTMLDivElement | null = null
let hintText: string | null = null

/** Short instruction near the bottom centre; null hides it. Cheap to call every frame. */
export function showHint(text: string | null): void {
  if (text === hintText) return
  hintText = text
  if (!hintBox) {
    hintBox = document.createElement('div')
    hintBox.className = 'tj-hint'
    ensureRoot().appendChild(hintBox)
  }
  hintBox.textContent = text ?? ''
  hintBox.classList.toggle('tj-hidden', text === null)
  hintBox.classList.toggle('go', text === 'Kibas!')
}

export function showBanner(text: string | null, progress?: number, hideAfterMs?: number): void {
  if (!banner) {
    banner = document.createElement('div')
    banner.className = 'tj-banner'
    ensureRoot().appendChild(banner)
  }
  clearTimeout(bannerTimer)
  banner.classList.toggle('tj-hidden', text === null)
  if (text === null) return
  banner.textContent = text
  if (progress !== undefined) {
    const bar = document.createElement('div')
    bar.className = 'tj-bar'
    const fill = document.createElement('i')
    fill.style.width = `${Math.round(progress * 100)}%`
    bar.appendChild(fill)
    banner.appendChild(bar)
  }
  if (hideAfterMs) bannerTimer = window.setTimeout(() => showBanner(null), hideAfterMs)
}

let skillBar: HTMLDivElement | null = null

/** Skill chips, top-left: the active one lit. */
export function setSkills(skills: { key: string; label: string; active: boolean }[]): void {
  if (!skillBar) {
    skillBar = document.createElement('div')
    skillBar.className = 'tj-skills'
    ensureRoot().appendChild(skillBar)
  }
  skillBar.innerHTML = skills.map((s) => `<span class="${s.active ? 'on' : ''}"><kbd>${s.key}</kbd>${s.label}</span>`).join('')
}

let cross: HTMLDivElement | null = null

/** Gun crosshair at a screen NDC point (null hides it); `hot` when something is in the line of fire. */
export function drawCrosshair(aim: Vec2 | null, hot: boolean): void {
  if (!cross) {
    cross = document.createElement('div')
    cross.className = 'tj-cross'
    ensureRoot().appendChild(cross)
  }
  cross.classList.toggle('tj-hidden', aim === null)
  if (!aim) return
  cross.classList.toggle('hot', hot)
  cross.style.left = `${((aim.x + 1) / 2) * 100}vw`
  cross.style.top = `${((1 - aim.y) / 2) * 100}vh`
}
