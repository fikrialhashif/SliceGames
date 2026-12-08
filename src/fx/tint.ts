import * as THREE from 'three'

// Rec. 709 luma weights (linear RGB).
const WR = 0.2126
const WG = 0.7152
const WB = 0.0722

/** Hue rotation by `deg` with saturation `sat` (1 = unchanged), as a 3×3 matrix on linear RGB. Keeps luma, works on HDR. */
export function tintMatrix(deg: number, sat: number, out = new THREE.Matrix3()): THREE.Matrix3 {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  // Standard luma-preserving hue rotation.
  const h = [
    WR + c * (1 - WR) - s * WR, WG - c * WG - s * WG, WB - c * WB + s * (1 - WB),
    WR - c * WR + s * 0.143, WG + c * (1 - WG) + s * 0.14, WB - c * WB - s * 0.283,
    WR - c * WR - s * (1 - WR), WG - c * WG + s * WG, WB + c * (1 - WB) + s * WB,
  ]
  // Saturation: blend toward grey of the same luma.
  const m = new Array<number>(9)
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 3; k++) {
      const grey = [WR, WG, WB][k]
      m[r * 3 + k] = grey + sat * (h[r * 3 + k] - grey)
    }
  }
  return out.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8])
}

/**
 * A recolouring shared by many effects: each tracked colour remembers its
 * original and is rewritten from it whenever the tint changes. Shaders can
 * use `matrix` as a uniform.
 */
export class Tint {
  readonly matrix = new THREE.Matrix3()
  /** Uniform for shaders: `uniform mat3 uTint; gl_FragColor.rgb = uTint * gl_FragColor.rgb;` */
  readonly uniform = { value: this.matrix }
  private readonly tracked: { base: THREE.Color; out: THREE.Color }[] = []
  private deg = 0
  private sat = 1

  /** Follow this colour (edited in place); returns it. */
  track(c: THREE.Color): THREE.Color {
    this.tracked.push({ base: c.clone(), out: c })
    this.apply(c, this.tracked[this.tracked.length - 1].base)
    return c
  }

  trackMaterial<M extends THREE.Material & { color: THREE.Color }>(m: M): M {
    this.track(m.color)
    return m
  }

  /** Recolour a built-in material's whole output (texture and vertex colours too) on the GPU. */
  patch<M extends THREE.Material>(m: M): M {
    const uniform = this.uniform
    const prev = m.onBeforeCompile.bind(m)
    m.onBeforeCompile = (shader, renderer) => {
      prev(shader, renderer)
      shader.uniforms.uTint = uniform
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform mat3 uTint;\nvoid main() {')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n\tgl_FragColor.rgb = max(uTint * gl_FragColor.rgb, vec3(0.0));')
    }
    const key = m.customProgramCacheKey.bind(m)
    m.customProgramCacheKey = () => `${key()}|tint`
    return m
  }

  set(deg: number, sat: number): void {
    if (deg === this.deg && sat === this.sat) return
    this.deg = deg
    this.sat = sat
    tintMatrix(deg, sat, this.matrix)
    for (const t of this.tracked) this.apply(t.out, t.base)
  }

  private apply(out: THREE.Color, base: THREE.Color): void {
    const e = this.matrix.elements // column-major
    const { r, g, b } = base
    out.setRGB(e[0] * r + e[3] * g + e[6] * b, e[1] * r + e[4] * g + e[7] * b, e[2] * r + e[5] * g + e[8] * b)
  }
}

/** The CSS colour `hex` becomes under a tint (for menu swatches). */
export function tintHex(hex: number, deg: number, sat: number): string {
  const c = new THREE.Color(hex)
  const t = new Tint()
  t.track(c)
  t.set(deg, sat)
  c.r = Math.max(0, Math.min(1, c.r))
  c.g = Math.max(0, Math.min(1, c.g))
  c.b = Math.max(0, Math.min(1, c.b))
  return `#${c.getHexString()}`
}
