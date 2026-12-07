import * as THREE from 'three'
import { bindToFrames, boneFrames, type HandSkin, tipGlow } from './handMesh'

/**
 * The realistic hand model ("Hand Rigged Done" by Tboneapple, CC BY 4.0),
 * prepared offline by scripts/prepare_hand.py: mirrored into a right hand,
 * scaled, and its rig re-mapped onto our 21 landmark bones.
 */
/** Attribution required by CC BY 4.0 (shown on the title screen). */
export const HAND_CREDIT = {
  title: 'Hand Rigged Done',
  author: 'Tboneapple',
  source: 'https://sketchfab.com/3d-models/hand-rigged-done-c103842c683148458f9330c69ab1768d',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  changes: 'dicerminkan, diskalakan, rig disesuaikan',
} as const

export interface RiggedHandMeta {
  vertices: number
  indices: number
  /** 21 rest-pose landmarks (m), wrist at the origin. */
  rest: number[][]
  /** Half the width / depth of the model's wrist cut (m), to size the forearm. */
  wristHalfWidth: number
  wristHalfDepth: number
  credit: string
}

export interface RiggedHandData {
  rest: THREE.Vector3[]
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  /** Four bone influences per vertex, already on our bone indices. */
  weights4: Float32Array
  bones4: Uint8Array
  indices: Uint32Array
}

/** Read hand.bin (layout in hand.json): positions, normals, uvs, weights, bones, indices. */
export function parseRiggedHand(meta: RiggedHandMeta, bin: ArrayBuffer): RiggedHandData {
  const n = meta.vertices
  let o = 0
  const f32 = (len: number) => {
    const a = new Float32Array(bin.slice(o, o + len * 4))
    o += len * 4
    return a
  }
  const positions = f32(n * 3)
  const normals = f32(n * 3)
  const uvs = f32(n * 2)
  const weights4 = f32(n * 4)
  const bones4 = new Uint8Array(bin.slice(o, o + n * 4))
  o += n * 4
  const indices = new Uint32Array(bin.slice(o, o + meta.indices * 4))
  const rest = meta.rest.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  return { rest, positions, normals, uvs, weights4, bones4, indices }
}

/** Keep each vertex's three strongest bones (renormalized) and bind it to their rest frames. */
export function bindRiggedHand(d: RiggedHandData): HandSkin {
  const n = d.positions.length / 3
  const bones = new Uint8Array(n * 3)
  const weights = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const order = [0, 1, 2, 3].sort((a, b) => d.weights4[4 * i + b] - d.weights4[4 * i + a])
    let sum = 0
    for (let k = 0; k < 3; k++) sum += d.weights4[4 * i + order[k]]
    for (let k = 0; k < 3; k++) {
      bones[3 * i + k] = d.bones4[4 * i + order[k]]
      weights[3 * i + k] = sum > 0 ? d.weights4[4 * i + order[k]] / sum : k === 0 ? 1 : 0
    }
  }
  const { localPos, localNormal } = bindToFrames(boneFrames(d.rest, null), d.positions, d.normals, bones, weights)
  return {
    positions: d.positions,
    normals: d.normals,
    indices: d.indices,
    uvs: d.uvs,
    glow: tipGlow(d.rest, d.positions),
    bones,
    weights,
    localPos,
    localNormal,
  }
}

export interface RiggedHand {
  skin: HandSkin
  meta: RiggedHandMeta
  map: THREE.Texture
  normalMap: THREE.Texture
  /** Average skin colour of the texture, for the procedural forearm. */
  tone: THREE.Color
}

/** Average colour of the painted (non-black) texels of an image. */
function averageTone(img: CanvasImageSource & { width: number; height: number }): THREE.Color {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0, 64, 64)
  const px = ctx.getImageData(0, 0, 64, 64).data
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] + px[i + 1] + px[i + 2] < 60) continue
    r += px[i]
    g += px[i + 1]
    b += px[i + 2]
    n++
  }
  return n ? new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace) : new THREE.Color(0xeab89a)
}

/** Load the prepared hand from `base` (…/models/hand/) in the browser. */
export async function loadRiggedHand(base: string): Promise<RiggedHand> {
  const [meta, bin] = await Promise.all([
    fetch(`${base}hand.json`).then((r) => r.json() as Promise<RiggedHandMeta>),
    fetch(`${base}hand.bin`).then((r) => r.arrayBuffer()),
  ])
  const loader = new THREE.TextureLoader()
  const [map, normalMap] = await Promise.all([loader.loadAsync(`${base}skin.jpg`), loader.loadAsync(`${base}normal.png`)])
  // glTF texture coordinates start at the top-left corner.
  map.flipY = false
  normalMap.flipY = false
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return { skin: bindRiggedHand(parseRiggedHand(meta, bin)), meta, map, normalMap, tone: averageTone(map.image as HTMLImageElement) }
}
