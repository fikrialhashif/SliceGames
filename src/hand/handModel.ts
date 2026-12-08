import * as THREE from 'three'
import { energyTint } from '../fx/palette'
import { mirrorLandmarks } from '../tracking/playHand'
import { CAMERA_ASPECT, HAND_DISTANCE, HAND_SIZE } from '../config'
import type { Landmark, Vec2 } from '../types'
import { applySkin, type BoneFrame, boneFrames, buildHandSkin, type HandSkin, PARENT, RADIUS } from './handMesh'

const NAIL_TIPS = [4, 8, 12, 16, 20]
/** The landmark that sits exactly on the screen point (index fingertip). */
const ANCHOR = 8

const SKIN = 0xeab89a
/** Reddish warm sheen at grazing angles: a cheap stand-in for light scattering under the skin. */
const SKIN_SHEEN = 0xff9a80
const NAIL = 0xf0b9a8
const GLOW_INTENSITY = 2
/** Fingertip glow colour (linear RGB), recoloured with the energy colour. */
const TIP_GLOW = { value: energyTint.track(new THREE.Color(1, 0.75, 0.25)) }

/** Player's right shoulder in camera space (m): right, below and just behind the eye. */
const SHOULDER = new THREE.Vector3(0.22, -0.32, 0.08)
const FOREARM_LENGTH = 0.3
/** Forearm half-width at the wrist, just inside the hand skin's wrist (no z-fighting); it swells ~1.5× toward the elbow. */
const FOREARM_RADIUS = 0.0235
const UPPER_ARM_RADIUS = 0.046
/** The forearm starts this far down the wrist, inside the hand skin's wrist stub. */
const FOREARM_INSET = 0.03
/** Long sleeve: dark matte cloth, a little looser than the arm, with a cuff at the wrist. */
const SLEEVE = 0x1d1e21
const SLEEVE_SHEEN = 0x6c7078
const SLEEVE_LOOSE = 1.22
const CUFF_LOOSE = 1.38
const CUFF_LENGTH = 0.03


/** Palm-side skin is lighter and pinker; the back of the hand is tanner. Multiplies SKIN. */
const PALM_TINT = new THREE.Color(1.06, 0.95, 0.93)
const BACK_TINT = new THREE.Color(0.86, 0.73, 0.64)

/**
 * Tint each fragment by which way its surface faces: toward the palm side
 * (uPalmDir, camera space = the hand group's space) gets PALM_TINT, the rest
 * BACK_TINT, blended smoothly over the sides of fingers and forearm.
 */
function addPalmTone(mat: THREE.MeshPhysicalMaterial, palmDir: THREE.Vector3, glow: THREE.IUniform<number> | null): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPalmDir = { value: palmDir }
    shader.uniforms.uPalmTint = { value: PALM_TINT }
    shader.uniforms.uBackTint = { value: BACK_TINT }
    if (glow) {
      shader.uniforms.uGlow = glow
      shader.uniforms.uGlowColor = TIP_GLOW
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlow = glow;')
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uPalmDir;\nuniform vec3 uPalmTint;\nuniform vec3 uBackTint;' + (glow ? '\nuniform float uGlow;\nuniform vec3 uGlowColor;\nvarying float vGlow;' : ''),
      )
      .replace(
        '#include <map_fragment>',
        [
          'float palmK = smoothstep(-0.25, 0.35, dot(normalize(vNormal), uPalmDir));',
          '#ifdef USE_MAP',
          '  vec2 cuv = clamp(vMapUv, 0.0, 1.0);',
          '  vec4 cPalm = texture2D(map, vec2(cuv.x * 0.5, cuv.y));',
          '  vec4 cBack = texture2D(map, vec2(0.5 + cuv.x * 0.5, cuv.y));',
          '  diffuseColor *= mix(cBack, cPalm, palmK);',
          '#endif',
        ].join('\n'),
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(uBackTint, uPalmTint, palmK);')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>' + (glow ? '\n  totalEmissiveRadiance += uGlowColor * uGlow * vGlow;' : ''),
      )
  }
  mat.customProgramCacheKey = () => (glow ? 'hand-skin-glow' : 'hand-skin')
}

/** Fingertip glow only (for the textured model, which has its own skin tones). */
function addTipGlow(mat: THREE.MeshPhysicalMaterial, glow: THREE.IUniform<number>): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = glow
    shader.uniforms.uGlowColor = TIP_GLOW
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlow = glow;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;\nuniform vec3 uGlowColor;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uGlowColor * uGlow * vGlow;')
  }
  mat.customProgramCacheKey = () => 'hand-model-glow'
}

/**
 * Procedural skin detail (original, no image assets). Left half: the palm
 * (u from index to pinky side, v from wrist to finger webbing) with the main
 * creases; right half: the back of the hand with faint knuckle colour and veins.
 * A blank border keeps clamped coordinates (fingers, thumb, forearm) clean.
 */
function creaseTexture(): THREE.DataTexture {
  const W = 256
  const H = 128
  const data = new Uint8Array(W * H * 4)
  type Curve = { a: [number, number]; b: [number, number]; c: [number, number]; width: number; depth: number }
  const palm: Curve[] = [
    { a: [0.96, 0.66], b: [0.62, 0.6], c: [0.3, 0.76], width: 0.018, depth: 0.28 }, // heart line
    { a: [0.06, 0.6], b: [0.45, 0.53], c: [0.82, 0.43], width: 0.017, depth: 0.25 }, // head line
    { a: [0.09, 0.58], b: [-0.04, 0.28], c: [0.27, 0.04], width: 0.018, depth: 0.27 }, // life line
    { a: [0.14, 0.07], b: [0.5, 0.04], c: [0.86, 0.08], width: 0.016, depth: 0.2 }, // wrist crease
    { a: [0.55, 0.12], b: [0.58, 0.35], c: [0.52, 0.56], width: 0.013, depth: 0.1 }, // faint fate line
    { a: [0.1, 0.86], b: [0.2, 0.84], c: [0.32, 0.87], width: 0.013, depth: 0.14 }, // finger-base creases
    { a: [0.38, 0.88], b: [0.48, 0.86], c: [0.58, 0.88], width: 0.013, depth: 0.14 },
    { a: [0.64, 0.86], b: [0.73, 0.84], c: [0.82, 0.86], width: 0.013, depth: 0.14 },
  ]
  const veins: Curve[] = [
    { a: [0.3, 0.75], b: [0.38, 0.4], c: [0.48, 0.05], width: 0.012, depth: 0.1 },
    { a: [0.68, 0.72], b: [0.58, 0.38], c: [0.55, 0.05], width: 0.012, depth: 0.1 },
  ]
  const dist = (u: number, v: number, k: Curve) => {
    // Distance to the quadratic Bézier, as a chain of short straight segments.
    const at = (t: number): [number, number] => {
      const m = 1 - t
      return [m * m * k.a[0] + 2 * m * t * k.b[0] + t * t * k.c[0], m * m * k.a[1] + 2 * m * t * k.b[1] + t * t * k.c[1]]
    }
    let best = Infinity
    let [px, py] = at(0)
    for (let i = 1; i <= 32; i++) {
      const [qx, qy] = at(i / 32)
      const dx = qx - px
      const dy = qy - py
      const s = Math.max(0, Math.min(1, ((u - px) * dx + (v - py) * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, (px + s * dx - u) ** 2 + (py + s * dy - v) ** 2)
      px = qx
      py = qy
    }
    return Math.sqrt(best)
  }
  const knuckles = [0.14, 0.39, 0.62, 0.86]
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const back = x >= W / 2
      const u = ((x % (W / 2)) + 0.5) / (W / 2)
      const v = (y + 0.5) / H
      let r = 1
      let g = 1
      let b = 1
      if (!back) {
        let dark = 0
        for (const k of palm) dark = Math.max(dark, 0.6 * k.depth * Math.exp(-((dist(u, v, k) / k.width) ** 2)))
        r -= dark * 0.75
        g -= dark
        b -= dark
      } else {
        let blush = 0
        for (const ku of knuckles) blush = Math.max(blush, Math.exp(-(((u - ku) / 0.06) ** 2 + ((v - 0.9) / 0.06) ** 2)))
        r -= blush * 0.02
        g -= blush * 0.1
        b -= blush * 0.08
        let vein = 0
        for (const k of veins) vein = Math.max(vein, k.depth * Math.exp(-((dist(u, v, k) / k.width) ** 2)))
        r -= vein
        g -= vein * 0.8
        b -= vein * 0.3
      }
      const xi = x % (W / 2)
      if (xi < 2 || xi >= W / 2 - 2 || y < 2 || y >= H - 2) r = g = b = 1
      const o = (y * W + x) * 4
      data[o] = Math.round(255 * r)
      data[o + 1] = Math.round(255 * g)
      data[o + 2] = Math.round(255 * b)
      data[o + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, W, H)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** Soft, warm skin: physical material with a reddish sheen and a faint warm glow from within. */
function skinMaterial(palmDir: THREE.Vector3, glow: THREE.IUniform<number> | null = null): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: SKIN,
    roughness: 0.55,
    sheen: 0.6,
    sheenRoughness: 0.45,
    sheenColor: SKIN_SHEEN,
    emissive: 0x40160a,
    emissiveIntensity: 0.25,
  })
  addPalmTone(mat, palmDir, glow)
  return mat
}

/**
 * Unit-length forearm (+y from wrist to elbow), radius 1 across the wrist: it
 * swells toward the elbow with a muscle belly in the middle, and is flatter
 * (z) than it is wide (x), like a real forearm. Built as a CylinderGeometry so
 * tests can read radiusTop / radiusBottom.
 */
function forearmGeometry(): THREE.CylinderGeometry {
  const top = 1.5
  const g = new THREE.CylinderGeometry(top, 1, 1, 32, 12)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 0.5
    const linear = 1 + (top - 1) * y
    // Widens toward the elbow with a muscle belly bulging around the middle.
    const profile = 1 + (top - 1) * y + 0.22 * Math.sin(Math.PI * y)
    const k = profile / linear
    pos.setX(i, pos.getX(i) * k)
    pos.setZ(i, pos.getZ(i) * k * (0.68 + 0.17 * y))
  }
  g.translate(0, 0.5, 0)
  g.computeVertexNormals()
  return g
}

/**
 * Forearm-shaped sleeve with soft folds: cloth bunches in diagonal ripples
 * near the cuff and smooths out toward the elbow.
 */
function sleeveGeometry(): THREE.CylinderGeometry {
  const g = forearmGeometry()
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const t = Math.atan2(z, x)
    const fold = 1 + (0.045 * Math.sin(26 * y + 2 * t) + 0.02 * Math.sin(47 * y - 3 * t)) * (1 - 0.7 * y)
    pos.setX(i, x * fold)
    pos.setZ(i, z * fold)
  }
  g.computeVertexNormals()
  return g
}

function clothMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: SLEEVE,
    roughness: 0.92,
    sheen: 1,
    sheenRoughness: 0.75,
    sheenColor: SLEEVE_SHEEN,
  })
}

const UP = new THREE.Vector3(0, 1, 0)

/** Point a unit-height cylinder (origin at its base, +y up) from `from` to `to`. */
function placeLimb(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, radius: number): void {
  const v = to.clone().sub(from)
  const len = v.length()
  mesh.position.copy(from)
  mesh.scale.set(radius, Math.max(len, 1e-4), radius)
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(UP, v.divideScalar(len))
}

/**
 * Realistic first-person hand driven by MediaPipe landmarks: one continuous
 * skin (see handMesh) bent by 21 bones every frame, palm and back of the hand
 * in different tones with palm creases, fingernails, and an arm in a dark
 * long sleeve running off the lower right of the view.
 */
export class HandModel {
  /** Skin tints, exposed for tests. */
  static readonly PALM_TINT = PALM_TINT
  static readonly BACK_TINT = BACK_TINT
  readonly group = new THREE.Group()
  /** Left-handed play: the right-hand model is posed in a mirror world, then mirrored back. */
  mirrored = false
  /** The hand's skin: one smooth mesh from the fingertips down into the wrist. */
  readonly skin: THREE.Mesh
  /** Long sleeve: forearm from the wrist to the elbow, and the upper arm on to the shoulder. */
  readonly forearm: THREE.Mesh
  readonly upperArm: THREE.Mesh
  readonly elbow: THREE.Mesh
  /** Sleeve cuff around the wrist; the hand comes out of it. */
  readonly cuff: THREE.Mesh
  /** Nails of the thumb, index, middle, ring and pinky. */
  readonly nails: THREE.Mesh[] = []
  /** Direction the palm faces, in camera space (shared shader uniform). */
  readonly palmDir = new THREE.Vector3(0, 0, 1)
  /** Fingertip glow strength (shader uniform): on while the sign is held. */
  readonly glowLevel: THREE.IUniform<number> = { value: 0 }
  private readonly cloth: THREE.MeshPhysicalMaterial
  /** Multiplies the skin colour (white = as modelled). */
  private skinTone = new THREE.Color(0xffffff)
  private rigged = false
  private readonly joints: THREE.Object3D[] = []
  private readonly local = Array.from({ length: 21 }, () => new THREE.Vector3())
  private bind = buildHandSkin()
  /** Forearm half width / half depth at the wrist, and how far down the wrist it starts. */
  private forearmFit = { w: FOREARM_RADIUS, d: FOREARM_RADIUS * 0.68, inset: FOREARM_INSET }
  private frames: BoneFrame[] | undefined
  private readonly armDir = new THREE.Vector3(0, -1, 0)
  private readonly across = new THREE.Vector3(1, 0, 0)

  constructor() {
    const b = this.bind
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(b.positions.slice(), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('normal', new THREE.BufferAttribute(b.normals.slice(), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('uv', new THREE.BufferAttribute(b.uvs, 2))
    geo.setAttribute('glow', new THREE.BufferAttribute(b.glow, 1))
    geo.setIndex(new THREE.BufferAttribute(b.indices, 1))
    const skinMat = skinMaterial(this.palmDir, this.glowLevel)
    skinMat.map = creaseTexture()
    this.skin = new THREE.Mesh(geo, skinMat)
    // The skin moves every frame; skip per-frame bounds and never cull it.
    this.skin.frustumCulled = false
    this.group.add(this.skin)

    for (let i = 0; i < 21; i++) {
      const j = new THREE.Object3D()
      this.joints.push(j)
      this.group.add(j)
    }

    const nailMat = new THREE.MeshPhysicalMaterial({ color: NAIL, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.35 })
    const nailGeo = new THREE.SphereGeometry(1, 16, 10)
    for (let k = 0; k < NAIL_TIPS.length; k++) {
      const nail = new THREE.Mesh(nailGeo, nailMat)
      this.nails.push(nail)
      this.group.add(nail)
    }

    const cloth = clothMaterial()
    this.cloth = cloth
    this.forearm = new THREE.Mesh(sleeveGeometry(), cloth)
    this.upperArm = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1, 1, 24, 1).translate(0, 0.5, 0), cloth)
    this.elbow = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), cloth)
    // Rounded band: a short tube with a slightly rolled edge.
    this.cuff = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.94, 1, 32, 1).translate(0, 0.5, 0), cloth)
    this.group.add(this.forearm, this.upperArm, this.elbow, this.cuff)
    this.group.visible = false
  }

  /**
   * Switch to a realistic textured hand model (see riggedHand): its own skin
   * texture and nails replace the procedural skin, and the forearm is fitted
   * to the model's wrist.
   */
  useRigged(
    skin: HandSkin,
    opts: { wristHalfWidth: number; wristHalfDepth: number; map?: THREE.Texture; normalMap?: THREE.Texture },
  ): void {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(skin.positions.slice(), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('normal', new THREE.BufferAttribute(skin.normals.slice(), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('uv', new THREE.BufferAttribute(skin.uvs, 2))
    geo.setAttribute('glow', new THREE.BufferAttribute(skin.glow, 1))
    geo.setIndex(new THREE.BufferAttribute(skin.indices, 1))
    const mat = new THREE.MeshPhysicalMaterial({
      map: opts.map ?? null,
      normalMap: opts.normalMap ?? null,
      roughness: 0.62,
      sheen: 0.35,
      sheenRoughness: 0.5,
      sheenColor: SKIN_SHEEN,
    })
    addTipGlow(mat, this.glowLevel)
    this.skin.geometry.dispose()
    ;(this.skin.material as THREE.Material).dispose()
    this.skin.geometry = geo
    this.skin.material = mat
    this.rigged = true
    this.applySkinTone()
    this.bind = skin
    // The model's texture already has fingernails.
    for (const n of this.nails) n.visible = false
    this.forearmFit = { w: opts.wristHalfWidth * 0.97, d: opts.wristHalfDepth * 0.97, inset: 0.004 }
  }

  /** Skin tone (multiplies the skin; 0xffffff = as modelled). */
  setSkinTone(hex: number): void {
    this.skinTone.set(hex)
    this.applySkinTone()
  }

  /** Sleeve cloth colour. */
  setSleeve(hex: number): void {
    this.cloth.color.set(hex)
  }

  private applySkinTone(): void {
    const m = this.skin.material as THREE.MeshPhysicalMaterial
    m.color.copy(this.rigged ? new THREE.Color(0xffffff) : new THREE.Color(SKIN)).multiply(this.skinTone)
  }

  /** Marker at landmark i, in the hand group (for effects such as the gun muzzle). */
  joint(i: number): THREE.Object3D {
    return this.joints[i]
  }

  update(lm: Landmark[] | null, screen: Vec2, camera: THREE.PerspectiveCamera, glow: boolean): void {
    if (!lm || lm.length !== 21) {
      this.group.visible = false
      return
    }
    this.group.visible = true
    this.glowLevel.value = glow ? GLOW_INTENSITY : 0
    if (this.mirrored) {
      lm = mirrorLandmarks(lm)
      screen = { x: -screen.x, y: screen.y }
    }

    // Place the group on the ray through the screen point, oriented like the camera.
    camera.updateMatrixWorld()
    const camPos = camera.getWorldPosition(new THREE.Vector3())
    const dir = new THREE.Vector3(screen.x, screen.y, 0.5).unproject(camera).sub(camPos).normalize()
    this.group.position.copy(camPos).addScaledVector(dir, HAND_DISTANCE)
    camera.getWorldQuaternion(this.group.quaternion)

    // Landmarks → camera-space offsets from the anchor. The webcam faces the
    // player while the game camera looks out from behind their hand, a half
    // turn about the vertical: image x flips (selfie view), image y down → up,
    // and MediaPipe z (smaller = closer to the webcam) → forward, away from the
    // player (-z). A proper rotation, so a right hand stays a right hand and
    // fingers curl toward the palm.
    const toLocal = (p: Landmark, out: THREE.Vector3) => out.set(-p.x * CAMERA_ASPECT, -p.y, p.z * CAMERA_ASPECT)
    const a = toLocal(lm[ANCHOR], new THREE.Vector3())
    const w = toLocal(lm[0], new THREE.Vector3())
    const m = toLocal(lm[9], new THREE.Vector3())
    const span = w.distanceTo(m)
    const scale = span > 1e-6 ? HAND_SIZE / span : 0
    const L = this.local
    for (let i = 0; i < 21; i++) toLocal(lm[i], L[i]).sub(a).multiplyScalar(scale)
    for (let i = 0; i < 21; i++) this.joints[i].position.copy(L[i])

    // Palm frame: for a right hand this normal points out of the palm.
    this.palmDir.copy(L[5]).sub(L[0]).cross(new THREE.Vector3().subVectors(L[17], L[0])).normalize()
    const up = L[9].clone().sub(L[0])
    up.addScaledVector(this.palmDir, -up.dot(this.palmDir)).normalize()
    this.across.crossVectors(up, this.palmDir)

    this.updateArm(camera)
    this.frames = boneFrames(L, this.armDir, this.frames)
    this.skinVertices()
    if (this.nails[0].visible) this.updateNails()
    // Mirror world → real one: reflect across the camera's vertical plane.
    this.group.scale.x = this.mirrored ? -1 : 1
    if (this.mirrored) {
      const q = camera.getWorldQuaternion(new THREE.Quaternion())
      const inCam = this.group.position.clone().sub(camPos).applyQuaternion(q.clone().invert())
      inCam.x = -inCam.x
      this.group.position.copy(camPos).add(inCam.applyQuaternion(q))
    }
  }

  private skinVertices(): void {
    const g = this.skin.geometry
    const pos = g.attributes.position as THREE.BufferAttribute
    const nrm = g.attributes.normal as THREE.BufferAttribute
    applySkin(this.bind, this.frames!, pos.array as Float32Array, nrm.array as Float32Array)
    pos.needsUpdate = true
    nrm.needsUpdate = true
  }

  /** Each nail lies on the back of its fingertip, along the last segment. */
  private updateNails(): void {
    const L = this.local
    const back = this.palmDir.clone().negate()
    const m = new THREE.Matrix4()
    NAIL_TIPS.forEach((tip, k) => {
      const r = RADIUS[tip]
      const along = L[tip].clone().sub(L[PARENT[tip]]).normalize()
      // The thumb faces sideways: tilt its nail away from the index finger.
      const out = tip === 4 ? back.clone().add(L[3].clone().sub(L[5]).normalize().multiplyScalar(0.8)) : back.clone()
      const d = out.addScaledVector(along, -out.dot(along)).normalize()
      const side = new THREE.Vector3().crossVectors(along, d)
      const nail = this.nails[k]
      nail.position.copy(L[tip]).addScaledVector(along, -r * 0.55).addScaledVector(d, r * 0.72)
      nail.quaternion.setFromRotationMatrix(m.makeBasis(side, along, d))
      nail.scale.set(r * 0.82, r * 1.25, r * 0.32)
    })
  }

  /** Forearm continues the hand's axis, bending toward the player's shoulder. */
  private updateArm(camera: THREE.PerspectiveCamera): void {
    const wrist = this.local[0]
    const axis = wrist.clone().sub(this.local[9]).normalize()
    // Group origin in camera space → shoulder in group space (same orientation).
    const groupInCam = this.group.position.clone().sub(camera.getWorldPosition(new THREE.Vector3()))
    groupInCam.applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()).invert())
    const shoulder = SHOULDER.clone().sub(groupInCam)
    const toShoulder = shoulder.clone().sub(wrist).normalize()
    this.armDir.copy(axis.lerp(toShoulder, 0.6).normalize())
    const elbow = wrist.clone().addScaledVector(this.armDir, FOREARM_LENGTH)

    // The sleeve starts at the wrist, a little looser than the arm, with its
    // wide side lined up with the width of the hand.
    const start = wrist.clone().addScaledVector(this.armDir, this.forearmFit.inset)
    const y = elbow.clone().sub(start)
    const len = y.length()
    y.divideScalar(len)
    const x = this.across.clone().addScaledVector(y, -this.across.dot(y)).normalize()
    const z = x.clone().cross(y)
    this.forearm.position.copy(start)
    this.forearm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const { w, d } = this.forearmFit
    // The geometry is already 0.68 as deep as it is wide at the wrist.
    this.forearm.scale.set(w * SLEEVE_LOOSE, len, (d / 0.68) * SLEEVE_LOOSE)
    this.cuff.position.copy(start).addScaledVector(y, -0.004)
    this.cuff.quaternion.copy(this.forearm.quaternion)
    this.cuff.scale.set(w * CUFF_LOOSE, CUFF_LENGTH, d * CUFF_LOOSE)
    placeLimb(this.upperArm, elbow, shoulder, UPPER_ARM_RADIUS)
    this.elbow.position.copy(elbow)
    this.elbow.scale.setScalar(UPPER_ARM_RADIUS)
  }
}
