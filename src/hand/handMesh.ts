import * as THREE from 'three'

/**
 * A realistic hand surface without any model file: the hand's anatomy (finger
 * bones, palm, thumb muscle, knuckles, wrist) is described as a signed
 * distance field in a rest pose, melted into one smooth closed skin by
 * surface nets, then bound to 21 bones so it can follow MediaPipe landmarks
 * every frame (CPU skinning in HandModel).
 */

export type Sdf = (x: number, y: number, z: number) => number

export interface Polygon {
  positions: Float32Array
  indices: Uint32Array
}

/**
 * Surface nets: one vertex per grid cell the surface crosses (at the mean of
 * the edge crossings), one quad per grid edge with a sign change. Faces wind
 * counter-clockwise seen from outside (positive SDF).
 */
export function surfaceNets(sdf: Sdf, min: THREE.Vector3, max: THREE.Vector3, step: number): Polygon {
  const nx = Math.ceil((max.x - min.x) / step) + 1
  const ny = Math.ceil((max.y - min.y) / step) + 1
  const nz = Math.ceil((max.z - min.z) / step) + 1
  const f = new Float32Array(nx * ny * nz)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  // Coarse pass first; far from the surface the coarse value is good enough
  // (a distance field changes by at most the distance moved), so the full
  // field is only evaluated in a thin band around the surface.
  const C = 4
  const mx = Math.ceil((nx - 1) / C) + 1
  const my = Math.ceil((ny - 1) / C) + 1
  const mz = Math.ceil((nz - 1) / C) + 1
  const coarse = new Float32Array(mx * my * mz)
  for (let k = 0; k < mz; k++)
    for (let j = 0; j < my; j++)
      for (let i = 0; i < mx; i++) coarse[i + mx * (j + my * k)] = sdf(min.x + i * C * step, min.y + j * C * step, min.z + k * C * step)
  const band = C * step * 1.2 + step
  for (let k = 0; k < nz; k++) {
    const z = min.z + k * step
    const ck = Math.round(k / C)
    for (let j = 0; j < ny; j++) {
      const y = min.y + j * step
      const cj = Math.round(j / C)
      for (let i = 0; i < nx; i++) {
        const v = coarse[Math.round(i / C) + mx * (cj + my * ck)]
        f[at(i, j, k)] = Math.abs(v) > band ? v : sdf(min.x + i * step, y, z)
      }
    }
  }
  const cx = nx - 1
  const cy = ny - 1
  const cz = nz - 1
  const cell = new Int32Array(cx * cy * cz).fill(-1)
  const cellAt = (i: number, j: number, k: number) => i + cx * (j + cy * k)
  const pos: number[] = []
  const corner = new Float32Array(8)
  for (let k = 0; k < cz; k++) {
    for (let j = 0; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        let mask = 0
        for (let c = 0; c < 8; c++) {
          const v = f[at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]
          corner[c] = v
          if (v < 0) mask |= 1 << c
        }
        if (mask === 0 || mask === 255) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let count = 0
        for (let c = 0; c < 8; c++) {
          for (const bit of [1, 2, 4]) {
            if (c & bit) continue
            const d = c | bit
            const a = corner[c]
            const b = corner[d]
            if (a < 0 === b < 0) continue
            const t = a / (a - b)
            sx += (c & 1) + (bit === 1 ? t : 0)
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0)
            sz += ((c >> 2) & 1) + (bit === 4 ? t : 0)
            count++
          }
        }
        cell[cellAt(i, j, k)] = pos.length / 3
        pos.push(min.x + (i + sx / count) * step, min.y + (j + sy / count) * step, min.z + (k + sz / count) * step)
      }
    }
  }
  const idx: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) idx.push(a, d, c, a, c, b)
    else idx.push(a, b, c, a, c, d)
  }
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const inside = f[at(i, j, k)] < 0
        // Edge along x: the four cells around it, counter-clockwise seen from +x (y, z).
        if (i < cx && j > 0 && k > 0 && j < ny - 1 && k < nz - 1 && inside !== f[at(i + 1, j, k)] < 0) {
          quad(cell[cellAt(i, j - 1, k - 1)], cell[cellAt(i, j, k - 1)], cell[cellAt(i, j, k)], cell[cellAt(i, j - 1, k)], !inside)
        }
        // Edge along y: cells around it in (z, x).
        if (j < cy && i > 0 && k > 0 && i < nx - 1 && k < nz - 1 && inside !== f[at(i, j + 1, k)] < 0) {
          quad(cell[cellAt(i - 1, j, k - 1)], cell[cellAt(i - 1, j, k)], cell[cellAt(i, j, k)], cell[cellAt(i, j, k - 1)], !inside)
        }
        // Edge along z: cells around it in (x, y).
        if (k < cz && i > 0 && j > 0 && i < nx - 1 && j < ny - 1 && inside !== f[at(i, j, k + 1)] < 0) {
          quad(cell[cellAt(i - 1, j - 1, k)], cell[cellAt(i, j - 1, k)], cell[cellAt(i, j, k)], cell[cellAt(i - 1, j, k)], !inside)
        }
      }
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) }
}

/** MediaPipe topology: parent of each landmark 1..20. */
export const PARENT = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19]

/** Bones 0..19 end at landmarks 1..20; bone 20 is the wrist stub (`to` = -1) that follows the forearm. */
export const HAND_BONES: { from: number; to: number }[] = [
  ...PARENT.slice(1).map((p, k) => ({ from: p, to: k + 1 })),
  { from: 0, to: -1 },
]
export const WRIST_BONE = 20
const STUB_LEN = 0.07

/**
 * Skin radius (m) around each landmark: slender adult fingers tapering to the
 * tips; the thumb is the thickest finger, the pinky the thinnest.
 */
export const RADIUS = [
  0.022, // wrist
  0.0155, 0.0118, 0.0101, 0.009, // thumb (CMC, MCP, IP, tip)
  0.0098, 0.009, 0.008, 0.0072, // index
  0.01, 0.0093, 0.0082, 0.0074, // middle
  0.0095, 0.0088, 0.0078, 0.007, // ring
  0.0085, 0.0078, 0.007, 0.0064, // pinky
]

/** Rest pose (m), hand space as HandModel draws it: palm toward +z, fingers +y, thumb on +x. */
export const REST: THREE.Vector3[] = (() => {
  const s = 0.0105 // cm of an average adult hand → m, so wrist→middle knuckle is 0.1 m
  const pts: THREE.Vector3[] = [new THREE.Vector3()]
  const thumb: [number, number, number][] = [[2.4, 2.6, 0.7], [4.6, 5.0, 1.3], [6.2, 7.2, 1.5], [7.5, 9.2, 1.5]]
  for (const [x, y, z] of thumb) pts.push(new THREE.Vector3(x * s, y * s, z * s))
  // [mcp x, mcp y, spread (deg toward +x), proximal, middle, distal] in cm
  const fingers: [number, number, number, number, number, number][] = [
    [2.5, 9.0, 7, 4.0, 2.5, 2.0],
    [0.8, 9.5, 1, 4.5, 3.0, 2.5],
    [-0.8, 9.0, -5, 4.2, 2.8, 2.3],
    [-2.3, 8.0, -12, 3.3, 2.2, 2.1],
  ]
  for (const [mx, my, deg, a, b, c] of fingers) {
    const dir = new THREE.Vector3(Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180), 0)
    // A relaxed hand: each joint bends a little toward the palm (+z).
    let p = new THREE.Vector3(mx * s, my * s, 0)
    pts.push(p.clone())
    let bend = 0
    for (const len of [a, b, c]) {
      bend += 0.06
      const d = dir.clone().multiplyScalar(Math.cos(bend)).add(new THREE.Vector3(0, 0, Math.sin(bend)))
      p = p.clone().addScaledVector(d, len * s)
      pts.push(p)
    }
  }
  return pts
})()

export interface BoneFrame {
  origin: THREE.Vector3
  q: THREE.Quaternion
  len: number
}

const FLIP_Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI)

/**
 * Bone frames from landmarks: the palm frame (across, up, palm normal) is
 * carried down each finger by the smallest rotation per bone, so a frame's y
 * runs along its bone and twist stays stable. The wrist stub points along
 * `armDir` (or straight down from the palm when null).
 */
export function boneFrames(L: THREE.Vector3[], armDir: THREE.Vector3 | null, out?: BoneFrame[]): BoneFrame[] {
  const frames = out ?? HAND_BONES.map(() => ({ origin: new THREE.Vector3(), q: new THREE.Quaternion(), len: 1 }))
  const n = L[5].clone().sub(L[0]).cross(L[17].clone().sub(L[0])).normalize()
  const up = L[9].clone().sub(L[0])
  up.addScaledVector(n, -up.dot(n)).normalize()
  const across = up.clone().cross(n)
  const palmQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, n))
  const axes: THREE.Vector3[] = []
  const tmp = new THREE.Quaternion()
  HAND_BONES.forEach((b, k) => {
    const f = frames[k]
    f.origin.copy(L[b.from])
    if (b.to < 0) {
      const down = up.clone().negate()
      const dir = armDir ? armDir.clone().normalize() : down
      f.q.copy(tmp.setFromUnitVectors(down, dir)).multiply(palmQ).multiply(FLIP_Z)
      f.len = STUB_LEN
      axes.push(dir)
      return
    }
    const v = L[b.to].clone().sub(L[b.from])
    f.len = Math.max(v.length(), 1e-6)
    const axis = v.divideScalar(f.len)
    axes.push(axis)
    if (b.from === 0) f.q.copy(tmp.setFromUnitVectors(up, axis)).multiply(palmQ)
    else {
      const pk = b.from - 1
      f.q.copy(tmp.setFromUnitVectors(axes[pk], axis)).multiply(frames[pk].q)
    }
  })
  return frames
}

/** Polynomial smooth minimum: blends two surfaces with a fillet of size k. */
function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Distance to a capsule whose radius tapers linearly from ra (at a) to rb (at b). */
function cone(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz || 1)))
  const dx = apx - abx * t
  const dy = apy - aby * t
  const dz = apz - abz * t
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)
}

interface Part {
  a: THREE.Vector3
  b: THREE.Vector3
  ra: number
  rb: number
}

function handParts(): { palm: Part[]; fingers: Part[][] } {
  const L = REST
  const across = new THREE.Vector3(1, 0, 0)
  const up = new THREE.Vector3(0, 1, 0)
  const n = new THREE.Vector3(0, 0, 1)
  const at = (o: THREE.Vector3, x: number, y: number, z = 0) => o.clone().addScaledVector(across, x).addScaledVector(up, y).addScaledVector(n, z)
  const palm: Part[] = []
  // Metacarpals fan out from a carpal base that is already a few cm wide.
  const bases: [number, number][] = [[5, 0.014], [9, 0.004], [13, -0.006], [17, -0.015]]
  for (const [mcp, x] of bases) palm.push({ a: at(L[0], x, 0.012), b: at(L[mcp], 0, -0.004), ra: 0.0128, rb: 0.0112 })
  // Carpals and wrist (two parallel rods make the wrist wider than deep).
  palm.push({ a: at(L[0], -0.017, 0.014), b: at(L[0], 0.017, 0.014), ra: 0.0145, rb: 0.0145 })
  for (const x of [-0.009, 0.009]) palm.push({ a: at(L[0], x, 0.01), b: at(L[0], x, -STUB_LEN), ra: 0.0165, rb: 0.0168 })
  // Thenar muscle under the thumb and hypothenar along the pinky edge, both bulging to the palm side.
  palm.push({ a: at(L[0], 0.012, 0.012, 0.003), b: at(L[1], 0, 0, 0.003), ra: 0.015, rb: RADIUS[1] })
  palm.push({ a: at(L[1], 0, 0, 0.002), b: L[2].clone(), ra: RADIUS[1] * 0.95, rb: RADIUS[2] })
  palm.push({ a: at(L[0], -0.019, 0.02, 0.003), b: at(L[17].clone().lerp(L[0], 0.25), -0.004, 0, 0.003), ra: 0.0125, rb: 0.011 })
  // Knuckles bulge on the back of the hand.
  for (const mcp of [5, 9, 13, 17]) palm.push({ a: at(L[mcp], 0, -0.002, -0.0035), b: at(L[mcp], 0, -0.002, -0.0035), ra: RADIUS[mcp] * 0.98, rb: RADIUS[mcp] * 0.98 })
  const chain = (ids: number[]) => ids.slice(1).map((id, k) => ({ a: L[ids[k]], b: L[id], ra: RADIUS[ids[k]], rb: RADIUS[id] }))
  const fingers = [chain([2, 3, 4]), chain([5, 6, 7, 8]), chain([9, 10, 11, 12]), chain([13, 14, 15, 16]), chain([17, 18, 19, 20])]
  return { palm, fingers }
}

function handSdf(): Sdf {
  const { palm, fingers } = handParts()
  // Bounding sphere per part: when even its nearest possible point is farther
  // than the blend size, the smooth min would return the current value anyway.
  type Bound = Part & { cx: number; cy: number; cz: number; R: number }
  const bound = (q: Part): Bound => {
    const c = q.a.clone().add(q.b).multiplyScalar(0.5)
    return { ...q, cx: c.x, cy: c.y, cz: c.z, R: q.a.distanceTo(q.b) / 2 + Math.max(q.ra, q.rb) }
  }
  const palmB = palm.map(bound)
  const fingerB = fingers.map((c) => c.map(bound))
  const chainB = fingerB.map((c) => {
    const pts = c.flatMap((q) => [q.a, q.b])
    const sphere = new THREE.Sphere().setFromPoints(pts)
    return { cx: sphere.center.x, cy: sphere.center.y, cz: sphere.center.z, R: sphere.radius + Math.max(...c.map((q) => Math.max(q.ra, q.rb))) }
  })
  const p = new THREE.Vector3()
  const PALM_K = 0.011
  const FINGER_K = 0.007
  return (x, y, z) => {
    p.set(x, y, z)
    let d = Infinity
    for (const q of palmB) {
      const ex = x - q.cx, ey = y - q.cy, ez = z - q.cz
      const lim = d + PALM_K + q.R
      if (ex * ex + ey * ey + ez * ez >= lim * lim) continue
      d = smin(d, cone(p, q.a, q.b, q.ra, q.rb), PALM_K)
    }
    for (let c = 0; c < fingerB.length; c++) {
      const cb = chainB[c]
      const ex = x - cb.cx, ey = y - cb.cy, ez = z - cb.cz
      const lim = d + FINGER_K + cb.R
      if (ex * ex + ey * ey + ez * ez >= lim * lim) continue
      let fd = Infinity
      // Joined segments share the joint radius, so a plain min stays smooth (a blend would ring every joint).
      for (const q of fingerB[c]) fd = Math.min(fd, cone(p, q.a, q.b, q.ra, q.rb))
      d = smin(d, fd, FINGER_K)
    }
    return d
  }
}

export interface HandSkin {
  /** Rest-pose positions and normals. */
  positions: Float32Array
  normals: Float32Array
  indices: Uint32Array
  /** Planar palm coordinates (u: index → pinky side, v: wrist → finger webbing), 0..1. */
  uvs: Float32Array
  /** 0..1 near the index and middle fingertips (sign glow). */
  glow: Float32Array
  /** Up to three bones per vertex and their weights (sum 1). */
  bones: Uint8Array
  weights: Float32Array
  /** Each vertex position / normal in the frame of each of its three bones (y as a fraction of bone length). */
  localPos: Float32Array
  localNormal: Float32Array
}

/** Grid step (m): ~2 mm keeps fingers round while building in well under a second. */
const STEP = 0.002
const BIND_FALLOFF = 0.0022

let cached: HandSkin | null = null

/** Build (once) the rest-pose hand skin and bind it to the bones. */
export function buildHandSkin(): HandSkin {
  if (cached) return cached
  const sdf = handSdf()
  const box = new THREE.Box3().setFromPoints(REST).expandByScalar(0.03)
  box.min.y -= STUB_LEN
  const poly = surfaceNets(sdf, box.min, box.max, STEP)
  const n = poly.positions.length / 3
  const positions = poly.positions
  const normals = new Float32Array(n * 3)
  const e = 0.0004
  const grad = (x: number, y: number, z: number, out: THREE.Vector3) =>
    out.set(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)).divideScalar(2 * e)
  const g = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    let x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2]
    // One Newton step onto the true surface; the SDF gradient there is the normal.
    const d = sdf(x, y, z)
    grad(x, y, z, g)
    const l2 = g.lengthSq() || 1
    x -= (d * g.x) / l2
    y -= (d * g.y) / l2
    z -= (d * g.z) / l2
    positions[3 * i] = x
    positions[3 * i + 1] = y
    positions[3 * i + 2] = z
    g.normalize()
    normals[3 * i] = g.x
    normals[3 * i + 1] = g.y
    normals[3 * i + 2] = g.z
  }

  const caps = HAND_BONES.map((b) =>
    b.to < 0
      ? { a: REST[0], b: REST[0].clone().add(new THREE.Vector3(0, -STUB_LEN, 0)), ra: 0.024, rb: 0.024 }
      : { a: REST[b.from], b: REST[b.to], ra: b.from === 0 ? 0.013 : RADIUS[b.from], rb: RADIUS[b.to] },
  )
  const bones = new Uint8Array(n * 3)
  const weights = new Float32Array(n * 3)
  const uvs = new Float32Array(n * 2)
  const p = new THREE.Vector3()
  const scores = new Float32Array(HAND_BONES.length)
  const order = HAND_BONES.map((_, k) => k)
  for (let i = 0; i < n; i++) {
    p.fromArray(positions, 3 * i)
    for (let k = 0; k < caps.length; k++) {
      const c = caps[k]
      scores[k] = Math.exp(-Math.max(cone(p, c.a, c.b, c.ra, c.rb), 0) / BIND_FALLOFF)
    }
    order.sort((a, b) => scores[b] - scores[a])
    let sum = 0
    for (let k = 0; k < 3; k++) sum += scores[order[k]]
    for (let k = 0; k < 3; k++) {
      bones[3 * i + k] = order[k]
      weights[3 * i + k] = sum > 0 ? scores[order[k]] / sum : k === 0 ? 1 : 0
    }
    uvs[2 * i] = THREE.MathUtils.clamp((0.036 - p.x) / 0.074, 0, 1)
    uvs[2 * i + 1] = THREE.MathUtils.clamp(p.y / 0.108, 0, 1)
  }
  const { localPos, localNormal } = bindToFrames(boneFrames(REST, null), positions, normals, bones, weights)
  const glow = tipGlow(REST, positions)
  cached = { positions, normals, indices: poly.indices, uvs, glow, bones, weights, localPos, localNormal }
  return cached
}

/**
 * Store each vertex (and its normal) in the rest frame of each of its three
 * bones, with y as a fraction of the bone's length so bones may stretch.
 */
export function bindToFrames(
  frames: BoneFrame[],
  positions: Float32Array,
  normals: Float32Array,
  bones: Uint8Array,
  weights: Float32Array,
): { localPos: Float32Array; localNormal: Float32Array } {
  const n = positions.length / 3
  const inv = frames.map((f) => f.q.clone().invert())
  const localPos = new Float32Array(n * 9)
  const localNormal = new Float32Array(n * 9)
  const v = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      if (weights[3 * i + k] === 0) continue
      const b = bones[3 * i + k]
      v.fromArray(positions, 3 * i).sub(frames[b].origin).applyQuaternion(inv[b])
      localPos[9 * i + 3 * k] = v.x
      localPos[9 * i + 3 * k + 1] = v.y / frames[b].len
      localPos[9 * i + 3 * k + 2] = v.z
      v.fromArray(normals, 3 * i).applyQuaternion(inv[b])
      localNormal[9 * i + 3 * k] = v.x
      localNormal[9 * i + 3 * k + 1] = v.y
      localNormal[9 * i + 3 * k + 2] = v.z
    }
  }
  return { localPos, localNormal }
}

/** 0..1 glow weight: 1 at the index and middle fingertips, fading within ~1.5 cm. */
export function tipGlow(rest: THREE.Vector3[], positions: Float32Array): Float32Array {
  const n = positions.length / 3
  const glow = new Float32Array(n)
  const p = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    p.fromArray(positions, 3 * i)
    const d = Math.min(p.distanceTo(rest[8]), p.distanceTo(rest[12]))
    glow[i] = Math.exp(-((d / 0.014) ** 2))
  }
  return glow
}

/** CPU skinning: each vertex is the weighted blend of its place in up to three bone frames. */
export function applySkin(skin: HandSkin, frames: BoneFrame[], P: Float32Array, Q: Float32Array): void {
  const nb = frames.length
  const R = new Float32Array(nb * 9)
  const e = new THREE.Matrix4()
  frames.forEach((f, k) => {
    const m = e.makeRotationFromQuaternion(f.q).elements // column-major
    R[k * 9] = m[0]; R[k * 9 + 1] = m[1]; R[k * 9 + 2] = m[2]
    R[k * 9 + 3] = m[4]; R[k * 9 + 4] = m[5]; R[k * 9 + 5] = m[6]
    R[k * 9 + 6] = m[8]; R[k * 9 + 7] = m[9]; R[k * 9 + 8] = m[10]
  })
  const { bones, weights, localPos, localNormal } = skin
  const count = skin.positions.length / 3
  for (let i = 0; i < count; i++) {
    let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0
    for (let k = 0; k < 3; k++) {
      const wt = weights[3 * i + k]
      if (wt === 0) continue
      const bone = bones[3 * i + k]
      const f = frames[bone]
      const r = bone * 9
      const o = 9 * i + 3 * k
      const lx = localPos[o], ly = localPos[o + 1] * f.len, lz = localPos[o + 2]
      px += wt * (f.origin.x + R[r] * lx + R[r + 3] * ly + R[r + 6] * lz)
      py += wt * (f.origin.y + R[r + 1] * lx + R[r + 4] * ly + R[r + 7] * lz)
      pz += wt * (f.origin.z + R[r + 2] * lx + R[r + 5] * ly + R[r + 8] * lz)
      const ax = localNormal[o], ay = localNormal[o + 1], az = localNormal[o + 2]
      nx += wt * (R[r] * ax + R[r + 3] * ay + R[r + 6] * az)
      ny += wt * (R[r + 1] * ax + R[r + 4] * ay + R[r + 7] * az)
      nz += wt * (R[r + 2] * ax + R[r + 5] * ay + R[r + 8] * az)
    }
    P[3 * i] = px
    P[3 * i + 1] = py
    P[3 * i + 2] = pz
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    Q[3 * i] = nx / nl
    Q[3 * i + 1] = ny / nl
    Q[3 * i + 2] = nz / nl
  }
}
