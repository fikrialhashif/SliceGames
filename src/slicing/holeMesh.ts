import * as THREE from 'three'
import { Brush, computeMeshVolume, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { baseMaterial, capMaterial } from './sliceMesh'

const evaluator = new Evaluator()
evaluator.useGroups = true
const crater = new THREE.IcosahedronGeometry(1, 1)

/**
 * Carve a low-poly crater of `radius` around world point `center` out of
 * `mesh` (scene root). The crater walls use the darker cap material. Returns
 * a new mesh with the same transform, or null when the crater misses. The
 * input is not changed.
 */
export function punchHole(mesh: THREE.Mesh, center: THREE.Vector3, radius: number): THREE.Mesh | null {
  mesh.updateMatrixWorld()
  const before = computeMeshVolume(mesh)
  const a = new Brush(mesh.geometry, mesh.material)
  mesh.matrixWorld.decompose(a.position, a.quaternion, a.scale)
  a.updateMatrixWorld()
  const b = new Brush(crater, capMaterial(baseMaterial(mesh)))
  b.position.copy(center)
  b.scale.setScalar(radius)
  // a random twist so stacked craters don't all line up
  b.rotation.set(Math.random() * 3, Math.random() * 3, 0)
  b.updateMatrixWorld()
  const out = evaluator.evaluate(a, b, SUBTRACTION, new Brush())
  a.disposeCacheData()
  out.updateMatrixWorld()
  const removed = before - computeMeshVolume(out)
  if (!(removed > 0.01 * radius ** 3)) {
    out.geometry.dispose()
    return null
  }
  const m = new THREE.Mesh(out.geometry, out.material)
  m.position.copy(out.position)
  m.quaternion.copy(out.quaternion)
  m.scale.copy(out.scale)
  m.updateMatrixWorld()
  return m
}
