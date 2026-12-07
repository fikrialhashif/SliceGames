import * as THREE from 'three'
import { triplanar, triplanarOf } from '../render/pbr'
import { Brush, computeMeshVolume, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg'

const CUTTER_SIZE = 1000
const MIN_TRIANGLES = 4
const MIN_VOLUME_FRACTION = 0.01
const CAP_DARKEN = 0.75

const evaluator = new Evaluator()
evaluator.useGroups = true

// One cap material per base material (a re-sliced mesh's material[0] is the
// original), so repeated slicing doesn't grow material arrays.
const capCache = new WeakMap<THREE.Material, THREE.Material>()

export function baseMaterial(mesh: THREE.Mesh): THREE.Material {
  const m = mesh.material
  return Array.isArray(m) ? m[0] : m
}

/** Darker, untextured copy of `base` for cut faces (cached per base material). */
export function capMaterial(base: THREE.Material): THREE.Material {
  let cap = capCache.get(base)
  const photo = triplanarOf(base)
  if (!cap && photo) {
    // Photo-textured: the inside shows as raw concrete (walls) or wood (trees).
    const std = base as THREE.MeshStandardMaterial
    const wood = photo.set === 'bark' || photo.set === 'leaves'
    cap = triplanar(
      new THREE.MeshStandardMaterial({ color: wood ? 0xc8a070 : std.color.clone().lerp(new THREE.Color(0x9a958c), 0.6).multiplyScalar(CAP_DARKEN), roughness: 1 }),
      wood ? 'bark' : 'roof',
      { metres: wood ? 0.6 : 1.5, albedo: wood ? 0.3 : 1 },
    )
    capCache.set(base, cap)
  }
  if (!cap) {
    cap = base.clone()
    const std = cap as THREE.MeshStandardMaterial
    if (std.color) std.color.multiplyScalar(CAP_DARKEN)
    // the cut face is solid interior: no facade windows or lit-window glow
    if ('map' in std) std.map = null
    if ('emissiveMap' in std) std.emissiveMap = null
    if (std.emissive) std.emissive.setHex(0)
    capCache.set(base, cap)
  }
  return cap
}

function triangles(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.attributes.position.count) / 3
}

function toMesh(b: Brush): THREE.Mesh {
  const m = new THREE.Mesh(b.geometry, b.material)
  m.position.copy(b.position)
  m.quaternion.copy(b.quaternion)
  m.scale.copy(b.scale)
  m.updateMatrixWorld()
  return m
}

/**
 * Split `mesh` by a world-space plane. `positive` is the part on the plane's
 * normal side. Both keep the original world transform and get a closed cap
 * face in a darker material. Returns null when the plane misses or only grazes
 * the mesh (either side < 4 triangles or < 1% of the volume). Does not mutate
 * the input; assumes the mesh sits directly in world space (scene root).
 */
export function sliceMesh(mesh: THREE.Mesh, plane: THREE.Plane): { positive: THREE.Mesh; negative: THREE.Mesh } | null {
  mesh.updateMatrixWorld()
  const totalVolume = computeMeshVolume(mesh)
  if (!(totalVolume > 0)) return null

  const a = new Brush(mesh.geometry, mesh.material)
  mesh.matrixWorld.decompose(a.position, a.quaternion, a.scale)
  a.updateMatrixWorld()

  const base = baseMaterial(mesh)
  const cutter = new Brush(new THREE.BoxGeometry(CUTTER_SIZE, CUTTER_SIZE, CUTTER_SIZE), capMaterial(base))
  const n = plane.normal.clone().normalize()
  cutter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
  plane.coplanarPoint(cutter.position).addScaledVector(n, CUTTER_SIZE / 2)
  cutter.updateMatrixWorld()

  const [pos, neg] = evaluator.evaluate(a, cutter, [INTERSECTION, SUBTRACTION], [new Brush(), new Brush()])
  a.disposeCacheData()
  cutter.geometry.dispose()

  const tooSmall = (r: Brush) => {
    if (triangles(r.geometry) < MIN_TRIANGLES) return true
    r.updateMatrixWorld()
    return computeMeshVolume(r) < MIN_VOLUME_FRACTION * totalVolume
  }
  if (tooSmall(pos) || tooSmall(neg)) {
    pos.geometry.dispose()
    neg.geometry.dispose()
    return null
  }
  return { positive: toMesh(pos), negative: toMesh(neg) }
}
