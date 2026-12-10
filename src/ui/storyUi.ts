import { t } from '../i18n'
import { ECO } from '../world/story'

/**
 * Mode Cerita on screen: Eco's short remarks while playing, the card at a chapter's end (or a fall), and the
 * epilogue's choice between the two endings.
 */

const CSS = `
.ts-eco{position:fixed;left:50%;bottom:96px;z-index:7;display:flex;gap:12px;align-items:center;max-width:min(640px,80vw);padding:10px 18px 10px 12px;border-radius:16px;background:rgba(10,12,26,.78);border:1px solid rgba(120,255,220,.35);box-shadow:0 0 30px -8px rgba(90,255,210,.6);color:#f2fffb;font:600 16px/1.35 system-ui,sans-serif;transform:translate(-50%,12px);opacity:0;transition:opacity .35s,transform .35s;pointer-events:none}
.ts-eco.on{opacity:1;transform:translate(-50%,0)}
.ts-eco i{flex:none;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#7dffe0 35%,#1aa88a 70%,rgba(20,120,100,0) 72%);animation:ts-pulse 1.1s ease-in-out infinite alternate}
.ts-eco b{display:block;font:800 11px system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#7dffe0}
@keyframes ts-pulse{from{transform:scale(.9);filter:brightness(.9)}to{transform:scale(1.08);filter:brightness(1.25)}}
.ts-veil{position:fixed;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;background:rgba(6,6,16,.6);backdrop-filter:blur(5px);animation:ts-in .35s ease-out both;font:16px/1.45 system-ui,sans-serif;color:#f4f1ff}
@keyframes ts-in{from{opacity:0}to{opacity:1}}
.ts-card{width:min(560px,90vw);padding:26px 28px 22px;border-radius:20px;background:linear-gradient(160deg,rgba(26,24,48,.96),rgba(12,12,26,.96));border:1px solid rgba(255,255,255,.14);box-shadow:0 30px 80px -20px #000;text-align:center}
.ts-card small{display:block;font:800 12px system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#7dffe0}
.ts-card h2{margin:6px 0 4px;font:900 italic 32px/1.1 system-ui,sans-serif;letter-spacing:.02em}
.ts-card p{margin:0 0 14px;color:#c9c4e6}
.ts-new{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:4px 0 18px}
.ts-new span{padding:7px 14px;border-radius:999px;background:rgba(125,255,224,.12);border:1px solid rgba(125,255,224,.5);font-weight:800;color:#d8fff5;animation:ts-pop .5s .2s cubic-bezier(.2,1.6,.4,1) both}
@keyframes ts-pop{from{transform:scale(.4);opacity:0}to{transform:scale(1);opacity:1}}
.ts-btns{display:grid;gap:8px}
.ts-btns button,.ts-choice button{padding:12px 16px;border-radius:12px;border:2px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;font:800 15px system-ui,sans-serif;cursor:pointer;transition:border-color .15s,transform .15s}
.ts-btns button:first-child{background:linear-gradient(90deg,rgba(80,255,210,.25),rgba(80,160,255,.2));border-color:rgba(125,255,224,.6)}
.ts-btns button:hover,.ts-btns button:focus-visible,.ts-choice button:hover,.ts-choice button:focus-visible{outline:none;border-color:#7dffe0;transform:translateY(-2px)}
.ts-choice{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px}
.ts-choice button{display:flex;flex-direction:column;gap:6px;text-align:left;padding:16px}
.ts-choice button kbd{align-self:flex-start;padding:1px 7px;border-radius:5px;background:rgba(255,255,255,.12);font:800 12px system-ui,sans-serif}
.ts-choice button b{font:900 italic 19px/1.15 system-ui,sans-serif}
.ts-choice button span{font-weight:500;color:#c9c4e6;font-size:14px}
.ts-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 18px}
.ts-stats div{padding:8px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}
.ts-stats em{display:block;font-style:normal;font-size:12px;color:#a9a3c9}
.ts-stats strong{font:900 20px system-ui,sans-serif}
@media (prefers-reduced-motion:reduce){.ts-eco,.ts-veil,.ts-new span,.ts-eco i{animation:none!important;transition:none!important}}
`

function style(): void {
  if (document.getElementById('ts-style')) return
  const st = document.createElement('style')
  st.id = 'ts-style'
  st.textContent = CSS
  document.head.append(st)
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Eco's remark at the bottom of the screen for a few seconds (a newer one replaces it). */
export class EcoLine {
  private readonly el: HTMLDivElement
  private timer = 0

  constructor() {
    style()
    this.el = document.createElement('div')
    this.el.className = 'ts-eco'
    this.el.setAttribute('role', 'status')
    this.el.setAttribute('aria-live', 'polite')
    this.el.innerHTML = `<i></i><div><b>${ECO}</b><span></span></div>`
    document.body.append(this.el)
  }

  say(text: string, ms = 3800): void {
    this.el.querySelector('span')!.textContent = text
    this.el.classList.add('on')
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.el.classList.remove('on'), ms)
  }

  hide(): void {
    clearTimeout(this.timer)
    this.el.classList.remove('on')
  }

  remove(): void {
    clearTimeout(this.timer)
    this.el.remove()
  }
}

export type CardButton = { label: string; act: () => void }
export interface CardSpec {
  kicker: string
  title: string
  text?: string
  /** names freed this chapter, shown as chips */
  unlocks?: string[]
  stats?: { label: string; value: string }[]
  buttons: CardButton[]
}

/** A card over the game (chapter done, fallen, the end); the first button is focused. */
export function showCard(spec: CardSpec): () => void {
  style()
  const veil = document.createElement('div')
  veil.className = 'ts-veil'
  veil.innerHTML = `<div class="ts-card" role="dialog" aria-modal="true"><small>${esc(spec.kicker)}</small><h2>${esc(spec.title)}</h2>${spec.text ? `<p>${esc(spec.text)}</p>` : ''}${
    spec.unlocks?.length ? `<p>${t('Skill baru terbuka', 'New skill unlocked')}</p><div class="ts-new">${spec.unlocks.map((u) => `<span>✦ ${esc(u)}</span>`).join('')}</div>` : ''
  }${spec.stats?.length ? `<div class="ts-stats">${spec.stats.map((s) => `<div><em>${esc(s.label)}</em><strong>${esc(s.value)}</strong></div>`).join('')}</div>` : ''}<div class="ts-btns">${spec.buttons.map((b, i) => `<button data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`
  document.body.append(veil)
  let gone = false
  const close = () => {
    if (gone) return
    gone = true
    veil.remove()
  }
  for (const btn of veil.querySelectorAll<HTMLButtonElement>('button')) {
    btn.addEventListener('click', () => {
      const b = spec.buttons[Number(btn.dataset.i)]
      close()
      b.act()
    })
  }
  queueMicrotask(() => veil.querySelector<HTMLButtonElement>('button')?.focus())
  return close
}

export type ChoiceOption = { key: string; title: string; text: string }

/** The epilogue's choice: two cards (keys 1 and 2 pick too); resolves with the picked option's key. */
export function showChoice(kicker: string, title: string, options: [ChoiceOption, ChoiceOption]): Promise<string> {
  style()
  return new Promise((resolve) => {
    const veil = document.createElement('div')
    veil.className = 'ts-veil'
    veil.innerHTML = `<div class="ts-card" role="dialog" aria-modal="true"><small>${esc(kicker)}</small><h2>${esc(title)}</h2><div class="ts-choice">${options
      .map((o, i) => `<button data-k="${esc(o.key)}"><kbd>${i + 1}</kbd><b>${esc(o.title)}</b><span>${esc(o.text)}</span></button>`)
      .join('')}</div></div>`
    document.body.append(veil)
    const pick = (k: string) => {
      removeEventListener('keydown', onKey, true)
      veil.remove()
      resolve(k)
    }
    const onKey = (e: KeyboardEvent) => {
      const i = e.code === 'Digit1' || e.code === 'Numpad1' ? 0 : e.code === 'Digit2' || e.code === 'Numpad2' ? 1 : -1
      if (i < 0) return
      e.preventDefault()
      e.stopPropagation()
      pick(options[i === 0 ? 0 : 1].key)
    }
    addEventListener('keydown', onKey, true)
    for (const b of veil.querySelectorAll<HTMLButtonElement>('button')) b.addEventListener('click', () => pick(b.dataset.k!))
    queueMicrotask(() => veil.querySelector<HTMLButtonElement>('button')?.focus())
  })
}
