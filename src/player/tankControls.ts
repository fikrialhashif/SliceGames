export type PlayerState = { x: number; z: number; yaw: number }
export type Keys = { w: boolean; a: boolean; s: boolean; d: boolean }

/** Tank controls: W/S move along facing, A/D rotate. Yaw 0 faces −Z; A increases yaw. Pure. */
export function updatePlayer(p: PlayerState, k: Keys, dt: number, speed = 5, turnRate = 2): PlayerState {
  const turn = (k.a ? 1 : 0) - (k.d ? 1 : 0)
  const move = (k.w ? 1 : 0) - (k.s ? 1 : 0)
  if (turn === 0 && move === 0) return { ...p }
  const yaw = p.yaw + turn * turnRate * dt
  const step = move * speed * dt
  return { x: p.x - Math.sin(yaw) * step, z: p.z - Math.cos(yaw) * step, yaw }
}

const CODES: Record<string, keyof Keys> = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }

/** Live key state updated by keydown/keyup (by physical key code); all released on blur. */
export function bindKeys(target: Window): Keys {
  const keys: Keys = { w: false, a: false, s: false, d: false }
  target.addEventListener('keydown', (e) => {
    const k = CODES[e.code]
    if (k) keys[k] = true
  })
  target.addEventListener('keyup', (e) => {
    const k = CODES[e.code]
    if (k) keys[k] = false
  })
  target.addEventListener('blur', () => {
    keys.w = keys.a = keys.s = keys.d = false
  })
  return keys
}
