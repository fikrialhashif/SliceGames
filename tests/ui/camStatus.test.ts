import { describe, expect, it } from 'vitest'
import { camStatus } from '../../src/ui/camStatus'

describe('camStatus', () => {
  it('searches while no hand is seen', () => {
    expect(camStatus({ hand: 'none', sign: false, skill: 'slice', calibrating: false })).toEqual({ mode: 'search', text: 'Mencari tangan' })
  })

  it('warns about the left hand', () => {
    expect(camStatus({ hand: 'left', sign: true, skill: 'slice', calibrating: false }).mode).toBe('wrong')
  })

  it('locks onto the right hand and asks for the skill sign', () => {
    expect(camStatus({ hand: 'right', sign: false, skill: 'slice', calibrating: false })).toEqual({ mode: 'locked', text: 'Satukan jempol + telunjuk' })
    expect(camStatus({ hand: 'right', sign: false, skill: 'gun', calibrating: false })).toEqual({ mode: 'locked', text: 'Buat pistol' })
  })

  it('is ready when the sign is held', () => {
    expect(camStatus({ hand: 'right', sign: true, skill: 'slice', calibrating: false })).toEqual({ mode: 'ready', text: 'Tarik, lalu lepas' })
    expect(camStatus({ hand: 'right', sign: true, skill: 'gun', calibrating: false })).toEqual({ mode: 'ready', text: 'Siap menembak' })
  })

  it('shows calibration first, unless the hand is missing', () => {
    expect(camStatus({ hand: 'right', sign: true, skill: 'slice', calibrating: true })).toEqual({ mode: 'calib', text: 'Kalibrasi' })
    expect(camStatus({ hand: 'none', sign: false, skill: 'slice', calibrating: true }).mode).toBe('search')
  })

  it('black hole: asks for an open palm, shows the charge, then how to stop it', () => {
    const b = { hand: 'right' as const, sign: false, skill: 'hole' as const, calibrating: false }
    expect(camStatus(b)).toEqual({ mode: 'locked', text: 'Buka telapak tangan' })
    expect(camStatus({ ...b, hole: { phase: 'charging', progress: 0.45 } })).toEqual({ mode: 'ready', text: 'Vacío Eterno 45%' })
    expect(camStatus({ ...b, hole: { phase: 'active', progress: 1 } })).toEqual({ mode: 'ready', text: 'Genggam untuk meledakkan' })
    expect(camStatus({ ...b, skill: 'slice', hole: { phase: 'active', progress: 1 } }).text).toBe('Genggam untuk meledakkan')
  })

  it('Angkat and Hentak say what to do and when they are ready', () => {
    const l = { hand: 'right' as const, sign: false, skill: 'lift' as const, calibrating: false }
    expect(camStatus(l)).toEqual({ mode: 'locked', text: 'Jepit untuk mengangkat' })
    expect(camStatus({ ...l, sign: true })).toEqual({ mode: 'ready', text: 'Mengangkat' })
    const p = { hand: 'right' as const, sign: false, skill: 'push' as const, calibrating: false }
    expect(camStatus(p)).toEqual({ mode: 'locked', text: 'Buka telapak tangan' })
    expect(camStatus({ ...p, sign: true })).toEqual({ mode: 'ready', text: 'Dorong ke kamera!' })
  })
  it('left-handed play: the right hand is the wrong one', () => {
    const b = { hand: 'right' as const, sign: false, skill: 'slice' as const, calibrating: false, playHand: 'left' as const }
    expect(camStatus(b)).toEqual({ mode: 'wrong', text: 'Pakai tangan kiri' })
    expect(camStatus({ ...b, hand: 'left' }).mode).not.toBe('wrong')
  })
})
