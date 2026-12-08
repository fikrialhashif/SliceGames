import { DOUBLE_TAP_S, type HeldKey, type MoveKeys } from './movement'

/** The four tank keys: W/S move along the facing, A/D turn. */
export type Keys = { w: boolean; a: boolean; s: boolean; d: boolean }

const CODES: Record<string, HeldKey> = {
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyQ: 'q',
  KeyE: 'e',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  Space: 'jump',
  KeyZ: 'crouch',
}

/** Live key state updated by keydown/keyup (by physical key code); all released on blur. */
export function bindKeys(target: Window): MoveKeys {
  const keys: MoveKeys = { w: false, a: false, s: false, d: false, q: false, e: false, run: false, jump: false, crouch: false, dashTaps: 0, jumpPresses: 0 }
  let lastShift = -Infinity
  const set = (e: KeyboardEvent, down: boolean) => {
    const k = CODES[e.code]
    if (!k) return
    keys[k] = down
    // Space would scroll the page or press whichever button has focus (held key repeats included).
    if (k === 'jump') e.preventDefault()
    if (!down || e.repeat) return
    // Count fresh presses: a tap can start and end between two frames.
    if (k === 'jump') keys.jumpPresses++
    // A Shift double tap, timed from the key events themselves so slow frames cannot stretch it.
    if (k === 'run') {
      if (e.timeStamp - lastShift <= DOUBLE_TAP_S * 1000) {
        keys.dashTaps++
        lastShift = -Infinity
      } else lastShift = e.timeStamp
    }
  }
  target.addEventListener('keydown', (e) => set(e, true))
  target.addEventListener('keyup', (e) => set(e, false))
  target.addEventListener('blur', () => {
    for (const k of Object.values(CODES)) keys[k] = false
  })
  return keys
}
