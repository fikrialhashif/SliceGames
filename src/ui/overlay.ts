import type { WebcamError } from '../camera/webcam'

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
.tj-preview{position:fixed;left:12px;bottom:12px;width:200px;border-radius:6px;transform:scaleX(-1);border:2px solid rgba(255,255,255,.6);z-index:5}
.tj-sign{position:fixed;top:12px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:999px;font:600 14px system-ui,sans-serif;background:rgba(0,0,0,.45);color:#bbb;z-index:5}
.tj-sign.on{background:#f2b33d;color:#1b1b1b;box-shadow:0 0 16px #f2b33d}
`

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

export function setSignActive(active: boolean): void {
  if (!sign) {
    sign = document.createElement('div')
    sign.className = 'tj-sign'
    ensureRoot().appendChild(sign)
  }
  sign.classList.toggle('on', active)
  sign.textContent = active ? 'Siap menebas' : 'Buat sign'
}

/** Small mirrored camera preview, bottom-left. */
export function attachPreview(video: HTMLVideoElement): void {
  video.classList.add('tj-preview')
  ensureRoot().appendChild(video)
}
