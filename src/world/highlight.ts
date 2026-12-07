import * as THREE from 'three'

const EDGE_MATERIAL = new THREE.LineBasicMaterial({ color: 0xfff0a0 })
const TINT_MATERIAL = new THREE.MeshBasicMaterial({
  color: 0xffc840,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
})

/**
 * Marks a set of meshes as "in reach": a bright edge outline plus an additive
 * tint that reuses the mesh's own geometry, so the mesh material is untouched.
 * The marker group is created lazily and kept in mesh.userData.highlight.
 */
export class Highlighter {
  private current = new Set<THREE.Mesh>()

  set(meshes: THREE.Mesh[]): void {
    const next = new Set(meshes)
    for (const m of this.current) {
      const g = m.userData.highlight as THREE.Group | undefined
      if (g && !next.has(m)) g.visible = false
    }
    for (const m of next) markerOf(m).visible = true
    this.current = next
  }

  /** A marker on a tiny box, only for compiling its shaders up front (see warmUpShaders). */
  static warmUpSample(): THREE.Object3D {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01))
    markerOf(m).visible = true
    return m
  }
}

function markerOf(m: THREE.Mesh): THREE.Group {
  let g = m.userData.highlight as THREE.Group | undefined
  if (!g) {
    g = new THREE.Group()
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), EDGE_MATERIAL)
    const tint = new THREE.Mesh(m.geometry, TINT_MATERIAL)
    edges.raycast = () => {}
    tint.raycast = () => {}
    g.add(edges, tint)
    m.userData.highlight = g
    m.add(g)
  }
  return g
}

/** Free a mesh's highlight marker (call when the mesh is discarded). */
export function disposeOutline(m: THREE.Mesh): void {
  const g = m.userData.highlight as THREE.Group | undefined
  if (!g) return
  for (const c of g.children) if (c instanceof THREE.LineSegments) c.geometry.dispose()
  m.remove(g)
  delete m.userData.highlight
}
