import type { BadgeTier } from '../world/badges'
import { t } from '../i18n'

/** Tier colours: rim light, rim dark, face. */
export const TIER_COLORS: Record<BadgeTier, [string, string, string]> = {
  bronze: ['#f3b27a', '#8a4a24', '#3a2218'],
  silver: ['#f2f5fb', '#7d8597', '#262a36'],
  gold: ['#ffe48a', '#b07a12', '#3a2a0c'],
}

export const TIER_NAME: Record<BadgeTier, string> = {
  get bronze() {
    return t('Perunggu', 'Bronze')
  },
  get silver() {
    return t('Perak', 'Silver')
  },
  get gold() {
    return t('Emas', 'Gold')
  },
}

let uid = 0

/** A badge: a hexagon in its tier's metal with a line icon; `earned` false draws it greyed out. */
export function badgeSvg(tier: BadgeTier, icon: string, earned: boolean): string {
  const id = `tjb${uid++}`
  const [hi, lo, face] = earned ? TIER_COLORS[tier] : ['#6c6880', '#34313f', '#1c1a26']
  const hex = (r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2
      return `${(32 + Math.cos(a) * r).toFixed(2)},${(32 + Math.sin(a) * r).toFixed(2)}`
    }).join(' ')
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset="1" stop-color="${lo}"/></linearGradient></defs>
<polygon points="${hex(30)}" fill="url(#${id})"/><polygon points="${hex(25)}" fill="${face}"/><polygon points="${hex(22.5)}" fill="none" stroke="url(#${id})" stroke-width="1" opacity=".7"/>
<g transform="translate(18 18) scale(1.1667)" fill="none" stroke="${earned ? hi : '#8a86a0'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</g></svg>`
}
