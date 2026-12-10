import { t } from '../i18n'
import type { DifficultyId } from '../npc/roster'

/** The battle's own HUD: health, the wave, the boss's bar, red flashes and arrows toward whoever hit. */

export const DIFFICULTY_NAME: Record<DifficultyId, () => string> = {
  easy: () => t('Mudah', 'Easy'),
  normal: () => t('Normal', 'Normal'),
  hard: () => t('Sulit', 'Hard'),
}
export const BOSS_NAME = () => t('Raksasa Rune', 'Rune Colossus')

/** The wave chip's text. `wave` 1-based (the last one is the boss), `rest` seconds left of a break. */
export function waveLabel(wave: number, total: number, left: number, rest: number, hasBoss = true): string {
  const boss = hasBoss && wave === total
  if (rest > 0) return boss ? t(`Bos datang dalam ${Math.ceil(rest)}`, `Boss in ${Math.ceil(rest)}`) : t(`Gelombang ${wave} dalam ${Math.ceil(rest)}`, `Wave ${wave} in ${Math.ceil(rest)}`)
  if (boss) return t(`Pertarungan bos · ${left} musuh`, `Boss fight · ${left} enemies`)
  const of = hasBoss ? total - 1 : total
  return t(`Gelombang ${wave}/${of} · ${left} musuh`, `Wave ${wave}/${of} · ${left} enemies`)
}

/**
 * Where on screen a blow came from, as an angle (rad) clockwise from straight up: 0 ahead, π/2 to the right.
 * `yaw` is the view's yaw (forward = (−sin yaw, −cos yaw)).
 */
export function hurtAngle(yaw: number, p: { x: number; z: number }, from: { x: number; z: number }): number {
  const dx = from.x - p.x
  const dz = from.z - p.z
  const fx = -Math.sin(yaw)
  const fz = -Math.cos(yaw)
  // Right of the view is (cos yaw, −sin yaw).
  const rx = Math.cos(yaw)
  const rz = -Math.sin(yaw)
  return Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz)
}

const CSS = `
.tb-hp{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:5;width:min(320px,40vw);padding:8px 14px 10px;border-radius:14px;background:var(--panel,rgba(12,10,24,.7));border:1px solid var(--line,rgba(255,255,255,.12));font:700 12px system-ui,sans-serif;color:var(--mute,#bbb);letter-spacing:.06em}
.tb-hp-top{display:flex;justify-content:space-between;text-transform:uppercase}
.tb-hp-top b{color:#fff;letter-spacing:0}
.tb-hp-bar{height:10px;margin-top:6px;border-radius:5px;background:rgba(255,255,255,.1);overflow:hidden;position:relative}
.tb-hp-fill{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#ff4a3a,#ffb347 45%,#7dff8a);transition:width .15s}
.tb-hp-lag{position:absolute;inset:0 auto 0 0;background:rgba(255,255,255,.55);transition:width .6s .25s}
.tb-hp.low .tb-hp-bar{animation:tb-pulse .6s ease-in-out infinite alternate}
.tb-wave{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:6;padding:7px 18px;border-radius:999px;background:var(--panel,rgba(12,10,24,.7));border:1px solid var(--line,rgba(255,255,255,.12));color:#fff;font:800 14px system-ui,sans-serif;letter-spacing:.03em;white-space:nowrap;pointer-events:none}
.tb-boss{position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:6;width:min(560px,60vw);text-align:center;pointer-events:none;display:none}
.tb-boss.on{display:block;animation:tb-in .4s ease-out both}
.tb-boss-name{font:900 15px system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#ffd7c8;text-shadow:0 0 12px #ff5a3a,0 2px 3px #000}
.tb-boss-bar{height:12px;margin-top:5px;border-radius:6px;background:rgba(20,8,8,.75);border:1px solid rgba(255,120,90,.5);overflow:hidden;position:relative}
.tb-boss-fill{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#8a1a10,#ff5a3a 60%,#ffb347);transition:width .2s}
.tb-boss-bar i{position:absolute;top:0;bottom:0;width:2px;background:rgba(0,0,0,.6)}
.tb-vig{position:fixed;inset:0;z-index:4;pointer-events:none;box-shadow:inset 0 0 160px 40px rgba(255,20,10,.85);opacity:0;transition:opacity .5s}
.tb-dir{position:fixed;left:50%;top:50%;z-index:5;width:0;height:0;pointer-events:none}
.tb-dir i{position:absolute;left:-60px;top:-30vh;width:120px;height:22px;border-radius:50%;border-top:6px solid rgba(255,60,40,.95);filter:drop-shadow(0 0 8px #ff3a1a);animation:tb-fade 1.1s ease-out both}
.tb-call{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:7;text-align:center;pointer-events:none;font:900 italic 54px/1 system-ui,'Arial Black',sans-serif;color:#fff;text-shadow:0 0 22px var(--a,#4dffd2),0 4px 0 rgba(0,0,0,.5);animation:tb-call 2.2s ease-out both}
.tb-call small{display:block;margin-top:10px;font:800 18px system-ui,sans-serif;font-style:normal;letter-spacing:.12em;text-transform:uppercase;color:var(--a,#4dffd2)}
@keyframes tb-pulse{from{box-shadow:0 0 0 rgba(255,60,40,0)}to{box-shadow:0 0 14px rgba(255,60,40,.9)}}
@keyframes tb-in{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translate(-50%,0)}}
@keyframes tb-fade{from{opacity:1}to{opacity:0}}
@keyframes tb-call{0%{opacity:0;transform:translate(-50%,-50%) scale(1.4)}12%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%)}}
`

export class BattleHud {
  private readonly root: HTMLDivElement
  private readonly hp: HTMLDivElement
  private readonly hpFill: HTMLDivElement
  private readonly hpLag: HTMLDivElement
  private readonly hpNum: HTMLElement
  private readonly wave: HTMLDivElement
  private readonly boss: HTMLDivElement
  private readonly bossFill: HTMLDivElement
  private readonly vig: HTMLDivElement
  private readonly dir: HTMLDivElement
  private vigLevel = 0

  constructor(difficulty: DifficultyId) {
    if (!document.getElementById('tb-style')) {
      const st = document.createElement('style')
      st.id = 'tb-style'
      st.textContent = CSS
      document.head.append(st)
    }
    this.root = document.createElement('div')
    this.root.className = 'tb-root'
    this.root.innerHTML = `
      <div class="tb-hp"><div class="tb-hp-top"><span>${t('Nyawa', 'Health')} · ${DIFFICULTY_NAME[difficulty]()}</span><b></b></div><div class="tb-hp-bar"><div class="tb-hp-lag"></div><div class="tb-hp-fill"></div></div></div>
      <div class="tb-wave"></div>
      <div class="tb-boss"><div class="tb-boss-name">${BOSS_NAME()}</div><div class="tb-boss-bar"><div class="tb-boss-fill"></div><i style="left:33.3%"></i><i style="left:66.6%"></i></div></div>
      <div class="tb-vig"></div><div class="tb-dir"></div>`
    document.body.append(this.root)
    const q = <T extends Element>(s: string) => this.root.querySelector(s) as T
    this.hp = q('.tb-hp')
    this.hpFill = q('.tb-hp-fill')
    this.hpLag = q('.tb-hp-lag')
    this.hpNum = q('.tb-hp-top b')
    this.wave = q('.tb-wave')
    this.boss = q('.tb-boss')
    this.bossFill = q('.tb-boss-fill')
    this.vig = q('.tb-vig')
    this.dir = q('.tb-dir')
  }

  setHealth(hp: number, max: number): void {
    const k = Math.max(0, hp / max)
    this.hpFill.style.width = `${k * 100}%`
    this.hpLag.style.width = `${k * 100}%`
    this.hpNum.textContent = `${Math.ceil(hp)} / ${max}`
    this.hp.classList.toggle('low', k < 0.3)
    // A red edge that stays while health is low.
    this.vig.style.opacity = String(Math.max(this.vigLevel, k < 0.3 ? 0.35 * (1 - k / 0.3) : 0))
  }

  setWave(text: string): void {
    if (this.wave.textContent !== text) this.wave.textContent = text
  }

  setBoss(k: number | null): void {
    this.boss.classList.toggle('on', k !== null)
    if (k !== null) this.bossFill.style.width = `${Math.max(0, k) * 100}%`
  }

  /** The player was hit from screen angle `angle` (see hurtAngle), losing `share` of max health. */
  hurt(angle: number, share: number): void {
    this.vigLevel = Math.min(0.9, 0.35 + share * 3)
    this.vig.style.transition = 'none'
    this.vig.style.opacity = String(this.vigLevel)
    void this.vig.offsetWidth
    this.vig.style.transition = ''
    setTimeout(() => {
      this.vigLevel = 0
    }, 60)
    const i = document.createElement('i')
    i.style.transform = `rotate(${angle}rad)`
    i.style.transformOrigin = '60px 30vh'
    this.dir.append(i)
    setTimeout(() => i.remove(), 1200)
  }

  /** A big call in the middle of the screen: "Gelombang 2", "Menang!". */
  call(title: string, sub = ''): void {
    const el = document.createElement('div')
    el.className = 'tb-call'
    el.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`
    this.root.append(el)
    setTimeout(() => el.remove(), 2300)
  }

  show(on: boolean): void {
    this.root.style.display = on ? '' : 'none'
  }

  remove(): void {
    this.root.remove()
  }
}
