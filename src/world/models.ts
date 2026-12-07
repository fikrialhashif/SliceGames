import * as THREE from 'three'

// Real street furniture: CC0 Poly Haven scans (trash can, air-conditioner unit,
// fire hydrant, concrete road barrier), decimated offline to ~0.7–1.4k triangles
// so they can still be sliced, with their own photo PBR textures (512 px).
// public/models/<name>.json holds the geometry, public/models/<name>/ the maps.

export type ModelName = 'trash' | 'aircon' | 'hydrant' | 'barrier'
export const MODEL_NAMES: ModelName[] = ['trash', 'aircon', 'hydrant', 'barrier']

export interface ModelData {
  name: string
  /** bounding-box size (m) */
  size: [number, number, number]
  position: number[]
  normal: number[]
  uv: number[]
  index: number[]
}

interface Loaded {
  geometry: THREE.BufferGeometry
  material: THREE.MeshStandardMaterial
}
const loaded = new Map<ModelName, Loaded>()

/** Geometry from model data, standing on y=0 and centred on x/z. */
export function modelGeometry(d: ModelData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(d.position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(d.normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2))
  g.setIndex(d.index)
  g.computeBoundingBox()
  const b = g.boundingBox!
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

function modelMaterial(name: ModelName): THREE.MeshStandardMaterial {
  const base = `${import.meta.env.BASE_URL}models/${name}/`
  const tl = new THREE.TextureLoader()
  const map = tl.load(base + 'diff.jpg')
  map.colorSpace = THREE.SRGBColorSpace
  const arm = tl.load(base + 'arm.jpg')
  for (const t of [map, arm]) t.flipY = false // glTF UV convention
  const nor = tl.load(base + 'nor.jpg')
  nor.flipY = false
  return new THREE.MeshStandardMaterial({ map, normalMap: nor, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: 1, roughness: 1 })
}

/** Fetch every model (browser only). Missing ones fall back to the procedural props. */
export async function loadModels(): Promise<void> {
  await Promise.all(
    MODEL_NAMES.map(async (name) => {
      if (loaded.has(name)) return
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}models/${name}.json`)
        if (!res.ok) throw new Error(`${name}: ${res.status}`)
        loaded.set(name, { geometry: modelGeometry((await res.json()) as ModelData), material: modelMaterial(name) })
      } catch (e) {
        console.warn('Model gagal dimuat, pakai versi sederhana:', e)
      }
    }),
  )
}

/** A new mesh of model `name` (shared geometry and material), or null if it isn't loaded. */
export function modelMesh(name: ModelName): THREE.Mesh | null {
  const m = loaded.get(name)
  // own geometry copy: removing a cut or faded piece disposes its geometry
  return m ? new THREE.Mesh(m.geometry.clone(), m.material) : null
}

/** Register already-parsed model data (tests, or pre-bundled data). */
export function registerModel(name: ModelName, data: ModelData, material: THREE.MeshStandardMaterial = new THREE.MeshStandardMaterial()): void {
  loaded.set(name, { geometry: modelGeometry(data), material })
}

export function clearModels(): void {
  loaded.clear()
}
