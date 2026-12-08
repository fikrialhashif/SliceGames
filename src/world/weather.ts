import * as THREE from 'three'
import type { Cuttable } from '../types'

export type WeatherId = 'clear' | 'rain' | 'storm' | 'fog' | 'snow'

/** Weathers in menu order, with their names and a short note. */
export const WEATHERS: { id: WeatherId; name: string; note: string }[] = [
  { id: 'clear', name: 'Cerah', note: 'Langit bersih.' },
  { id: 'rain', name: 'Hujan', note: 'Hujan turun, jalan basah mengkilap.' },
  { id: 'storm', name: 'Badai Petir', note: 'Hujan deras; petir sesekali menyambar gedung (bonus poin).' },
  { id: 'fog', name: 'Kabut', note: 'Kabut tebal; gedung jauh memudar.' },
  { id: 'snow', name: 'Salju', note: 'Salju turun pelan, cahaya lebih dingin.' },
]

export function isWeatherId(v: unknown): v is WeatherId {
  return WEATHERS.some((w) => w.id === v)
}

export type WeatherLook = {
  /** How overcast the sky is, 0..1 (dims the sun, greys the sky). */
  cloud: number
  /** Multiplies the map's fog distances. */
  fogScale: number
  /** Rain and snow amount, 0..2 (1 = normal). */
  rain: number
  snow: number
  lightning: boolean
  /** Wet streets: shinier, darker ground. */
  wet: number
}

export const WEATHER_LOOK: Record<WeatherId, WeatherLook> = {
  clear: { cloud: 0, fogScale: 1, rain: 0, snow: 0, lightning: false, wet: 0 },
  rain: { cloud: 0.78, fogScale: 0.7, rain: 1, snow: 0, lightning: false, wet: 1 },
  storm: { cloud: 0.9, fogScale: 0.55, rain: 1.7, snow: 0, lightning: true, wet: 1 },
  fog: { cloud: 0.7, fogScale: 0.2, rain: 0, snow: 0, lightning: false, wet: 0.3 },
  snow: { cloud: 0.5, fogScale: 0.6, rain: 0, snow: 1, lightning: false, wet: 0 },
}

/** First flash after 3–6 s, then one every 5–12 s; 60% of them strike the city. */
export class LightningClock {
  private next: number
  private readonly rand: () => number

  constructor(rand: () => number) {
    this.rand = rand
    this.next = 3 + rand() * 3
  }

  update(dt: number): { strike: boolean } | null {
    this.next -= dt
    if (this.next > 0) return null
    this.next = 5 + this.rand() * 7
    return { strike: this.rand() < 0.6 }
  }
}

const NEAR = 20
const FAR = 140
/** cos of the widest angle off the view direction a strike may land. */
const CONE = Math.cos((55 * Math.PI) / 180)
const pos = new THREE.Vector3()

/** A standing building ahead of `eye` (within reach and view) for lightning to hit, or null. */
export function pickStrike(objects: readonly Cuttable[], eye: THREE.Vector3, forward: THREE.Vector3, rand: () => number): Cuttable | null {
  const fwd = forward.clone().setY(0).normalize()
  const ok: Cuttable[] = []
  for (const o of objects) {
    const kind = o.mesh.userData.kind
    if ((kind !== 'building' && kind !== 'apartment') || o.dynamic || !o.cuttable || o.mesh.parent === null) continue
    o.mesh.getWorldPosition(pos)
    const dx = pos.x - eye.x
    const dz = pos.z - eye.z
    const d = Math.hypot(dx, dz)
    if (d < NEAR || d > FAR) continue
    if ((dx * fwd.x + dz * fwd.z) / d < CONE) continue
    ok.push(o)
  }
  return ok.length ? ok[Math.floor(rand() * ok.length)] : null
}
