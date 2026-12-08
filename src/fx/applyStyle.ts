import type { HandModel } from '../hand/handModel'
import { energyColor, holeColor, skinTone, sleeveColor, type Style } from '../style'
import { energyTint, holeTint } from './palette'

/** Pelangi turns this many degrees a second. */
export const RAINBOW_DEG_S = 45

/** Recolour the effects (and the hand, if given) for `style`; `t` (s) turns a cycling colour. Cheap enough per frame. */
export function applyStyle(style: Style, hand: Pick<HandModel, 'setSkinTone' | 'setSleeve'> | null = null, t = 0): void {
  const e = energyColor(style.energy)
  energyTint.set(e.cycle ? (t * RAINBOW_DEG_S) % 360 : e.shift, e.sat)
  const h = holeColor(style.hole)
  holeTint.set(h.shift, h.sat)
  hand?.setSkinTone(skinTone(style.skin).hex)
  hand?.setSleeve(sleeveColor(style.sleeve).hex)
}

/** Whether `style` changes over time (call applyStyle every frame). */
export const styleCycles = (style: Style) => energyColor(style.energy).cycle === true
