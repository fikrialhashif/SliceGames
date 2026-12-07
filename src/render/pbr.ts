import * as THREE from 'three'

// Photo-based (PBR) surfaces from CC0 Poly Haven texture sets (public/textures/<set>/
// diff.jpg, nor.jpg (OpenGL normal), arm.jpg (AO, roughness, metalness)), mapped
// triplanar in object space: no UVs needed, so CSG cut faces, craters and every
// sliced piece stay textured and the pattern doesn't swim when a piece flies off.

export type TextureSetName = 'office' | 'ruko' | 'apartment' | 'roof' | 'road' | 'sidewalk' | 'grass' | 'bark' | 'leaves'

/** Real-world size (m) one texture tile covers, from the Poly Haven asset dimensions. */
export const TILE_METRES: Record<TextureSetName, number> = {
  office: 2.09,
  ruko: 2,
  apartment: 3,
  roof: 2.5,
  road: 3,
  sidewalk: 2,
  grass: 2,
  bark: 1.5,
  leaves: 2,
}

export interface TextureSet {
  name: TextureSetName
  diff: THREE.Texture
  nor: THREE.Texture
  arm: THREE.Texture
}

const isBrowser = typeof document !== 'undefined'
const sets = new Map<TextureSetName, TextureSet>()

function placeholder(rgba: [number, number, number, number], srgb: boolean): THREE.Texture {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function load(url: string, srgb: boolean): THREE.Texture {
  const t = new THREE.TextureLoader().load(url)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The texture set `name` (loads in the background in a browser; flat placeholders in tests). */
export function textureSet(name: TextureSetName): TextureSet {
  let s = sets.get(name)
  if (!s) {
    const base = `${import.meta.env?.BASE_URL ?? '/'}textures/${name}/`
    s = isBrowser
      ? { name, diff: load(base + 'diff.jpg', true), nor: load(base + 'nor.jpg', false), arm: load(base + 'arm.jpg', false) }
      : {
          name,
          diff: placeholder([200, 200, 200, 255], true),
          nor: placeholder([128, 128, 255, 255], false),
          arm: placeholder([255, 200, 0, 255], false),
        }
    sets.set(name, s)
  }
  return s
}

export interface TriplanarOptions {
  /** tile size in metres (default: the set's real size) */
  metres?: number
  /** normal-map strength 0..1 (0 = keep the geometric normal, e.g. flat-shaded parts) */
  normal?: number
  /**
   * `map` is a window layout (per bay/floor UVs): alpha 1 = wall (photo × colour),
   * alpha 0 = glass (layout colour, glossy and mirror-like).
   */
  layout?: boolean
  /** how much of the texture's own colour to keep (1) vs. a plain tint by `color` (0) */
  albedo?: number
}

interface Patch {
  set: TextureSet
  opts: Required<TriplanarOptions>
}
const patches = new WeakMap<THREE.Material, Patch>()

/** Whether (and how) a material samples a photo texture set triplanar. */
export function triplanarOf(m: THREE.Material): { set: TextureSetName; layout: boolean } | null {
  const p = patches.get(m)
  return p ? { set: p.set.name, layout: p.opts.layout } : null
}

const VERT_DECL = /* glsl */ `
varying vec3 vTpPos;
varying vec3 vTpNormal;
varying mat3 vTpNormalMat;
`
const VERT_BODY = /* glsl */ `
vTpPos = position;
vTpNormal = normal;
vTpNormalMat = normalMatrix;
`
const FRAG_DECL = /* glsl */ `
uniform sampler2D tpDiff;
uniform sampler2D tpNor;
uniform sampler2D tpArm;
uniform float tpScale;
uniform float tpNormal;
uniform float tpAlbedo;
varying vec3 vTpPos;
varying vec3 vTpNormal;
varying mat3 vTpNormalMat;
vec3 tpW;
vec3 tpP;
float tpWall = 1.0;
vec4 tpSample(sampler2D t) {
  return texture2D(t, tpP.zy) * tpW.x + texture2D(t, tpP.xz) * tpW.y + texture2D(t, tpP.xy) * tpW.z;
}
`
const FRAG_MAP = /* glsl */ `
tpP = vTpPos * tpScale;
{
  vec3 n = normalize(vTpNormal);
  tpW = pow(abs(n), vec3(4.0));
  tpW /= (tpW.x + tpW.y + tpW.z);
}
vec4 tpAlb = tpSample(tpDiff);
vec3 tpCol = mix(vec3(dot(tpAlb.rgb, vec3(0.333))), tpAlb.rgb, tpAlbedo);
#ifdef TP_LAYOUT
  vec4 tpLayout = texture2D(map, vMapUv);
  tpWall = tpLayout.a;
  diffuseColor.rgb = mix(tpLayout.rgb, diffuseColor.rgb * tpCol, tpWall);
#else
  diffuseColor.rgb *= tpCol;
#endif
`
const FRAG_ROUGH = /* glsl */ `
vec4 tpArmS = tpSample(tpArm);
float roughnessFactor = mix(0.14, roughness * tpArmS.g, tpWall);
diffuseColor.rgb *= mix(1.0, tpArmS.r, 0.85 * tpWall);
`
const FRAG_METAL = /* glsl */ `
float metalnessFactor = mix(0.85, metalness * tpArmS.b, tpWall);
`
const FRAG_NORMAL = /* glsl */ `
if (tpNormal > 0.0) {
  // whiteout-blended triplanar normal map (object space), then to view space
  vec3 n = normalize(vTpNormal);
  vec3 tnX = texture2D(tpNor, tpP.zy).xyz * 2.0 - 1.0;
  vec3 tnY = texture2D(tpNor, tpP.xz).xyz * 2.0 - 1.0;
  vec3 tnZ = texture2D(tpNor, tpP.xy).xyz * 2.0 - 1.0;
  tnX = vec3(tnX.xy + n.zy, abs(tnX.z) * n.x);
  tnY = vec3(tnY.xy + n.xz, abs(tnY.z) * n.y);
  tnZ = vec3(tnZ.xy + n.xy, abs(tnZ.z) * n.z);
  vec3 nb = normalize(tnX.zyx * tpW.x + tnY.xzy * tpW.y + tnZ.xyz * tpW.z);
  vec3 nv = normalize(vTpNormalMat * normalize(mix(n, nb, tpNormal * tpWall)));
  normal = faceDirection * nv;
}
`

function applyPatch(m: THREE.MeshStandardMaterial, p: Patch): void {
  const { set, opts } = p
  patches.set(m, p)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.tpDiff = { value: set.diff }
    shader.uniforms.tpNor = { value: set.nor }
    shader.uniforms.tpArm = { value: set.arm }
    shader.uniforms.tpScale = { value: 1 / opts.metres }
    shader.uniforms.tpNormal = { value: opts.normal }
    shader.uniforms.tpAlbedo = { value: opts.albedo }
    shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY)
    shader.fragmentShader =
      (opts.layout ? '#define TP_LAYOUT\n' : '') +
      FRAG_DECL +
      shader.fragmentShader
        .replace('#include <map_fragment>', FRAG_MAP)
        .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
        .replace('#include <metalnessmap_fragment>', FRAG_METAL)
        .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
  }
  m.customProgramCacheKey = () => `tp:${opts.layout ? 1 : 0}`
  m.needsUpdate = true
}

/** Make `m` sample texture set `name` triplanar (keeps its colour as a tint). Returns `m`. */
export function triplanar<T extends THREE.MeshStandardMaterial>(m: T, name: TextureSetName, o: TriplanarOptions = {}): T {
  const opts: Required<TriplanarOptions> = {
    metres: o.metres ?? TILE_METRES[name],
    normal: o.normal ?? 1,
    layout: o.layout ?? false,
    albedo: o.albedo ?? 1,
  }
  // the layout path samples `map` itself; without a map three won't declare vMapUv
  if (opts.layout && !m.map) opts.layout = false
  applyPatch(m, { set: textureSet(name), opts })
  return m
}

/** Material.clone() drops onBeforeCompile: clone and re-apply any triplanar patch. */
export function cloneMaterial<T extends THREE.Material>(m: T): T {
  const c = m.clone() as T
  const p = patches.get(m)
  if (p && c instanceof THREE.MeshStandardMaterial) applyPatch(c, p)
  return c
}
