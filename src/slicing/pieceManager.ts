import type * as THREE from 'three'
import { MAX_DYNAMIC_PIECES, PIECE_FADE_S, PIECE_LIFETIME_S } from '../config'

/** Keeps the number and age of falling pieces bounded; oldest removed first. */
export class PieceManager {
  private readonly max: number
  private readonly lifetime: number
  private readonly onRemove: (m: THREE.Mesh) => void
  private readonly onFade: (m: THREE.Mesh, k: number) => void
  private readonly fade: number
  private pieces: { mesh: THREE.Mesh; born: number }[] = []

  /** onFade(m, k) is called every update during the last `fade` seconds, k going 1 → 0. */
  constructor(
    max = MAX_DYNAMIC_PIECES,
    lifetime = PIECE_LIFETIME_S,
    onRemove: (m: THREE.Mesh) => void = () => {},
    onFade: (m: THREE.Mesh, k: number) => void = () => {},
    fade = PIECE_FADE_S,
  ) {
    this.max = max
    this.lifetime = lifetime
    this.onRemove = onRemove
    this.onFade = onFade
    this.fade = fade
  }

  add(m: THREE.Mesh, tSec: number): void {
    this.pieces.push({ mesh: m, born: tSec })
    while (this.pieces.length > this.max) this.onRemove(this.pieces.shift()!.mesh)
  }

  update(tSec: number): void {
    const keep: typeof this.pieces = []
    for (const p of this.pieces) {
      const left = this.lifetime - (tSec - p.born)
      if (left < 0) {
        this.onRemove(p.mesh)
        continue
      }
      if (left < this.fade) this.onFade(p.mesh, left / this.fade)
      keep.push(p)
    }
    this.pieces = keep
  }

  /** Stop tracking a piece (e.g. it was sliced and replaced) without calling onRemove. */
  forget(m: THREE.Mesh): void {
    this.pieces = this.pieces.filter((p) => p.mesh !== m)
  }

  count(): number {
    return this.pieces.length
  }
}
