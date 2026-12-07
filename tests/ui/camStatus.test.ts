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
})
