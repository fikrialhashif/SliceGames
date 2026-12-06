import * as THREE from 'three'
import { EYE_HEIGHT, MAX_DYNAMIC_PIECES, PIECE_LIFETIME_S, SWIPE_LOSS_GRACE_S } from './config'
import { HandModel } from './hand/handModel'
import { PhysicsWorld } from './physics/world'
import { bindKeys, updatePlayer, type PlayerState } from './player/tankControls'
import { applySwipe, removePiece, type SliceWorld } from './slicing/applySwipe'
import { toScreen } from './slicing/cutPlane'
import { PieceManager } from './slicing/pieceManager'
import { HandHold } from './tracking/handHold'
import type { HandTracker } from './tracking/handTracker'
import { OneEuroFilter } from './tracking/oneEuro'
import { isSlashSign } from './tracking/sign'
import { SwipeDetector } from './tracking/swipe'
import type { Landmark } from './types'
import * as overlay from './ui/overlay'
import { generateCity } from './world/city'

const CITY_SEED = 1337
const SKY = 0xa8d4f0

/** Per-landmark, per-axis One Euro smoothing; reset when the hand is lost. */
class LandmarkSmoother {
  private readonly f = Array.from({ length: 21 * 3 }, () => new OneEuroFilter())
  smooth(lm: Landmark[], t: number): Landmark[] {
    return lm.map((p, i) => ({
      x: this.f[i * 3].filter(p.x, t),
      y: this.f[i * 3 + 1].filter(p.y, t),
      z: this.f[i * 3 + 2].filter(p.z, t),
    }))
  }
  reset(): void {
    this.f.forEach((f) => f.reset())
  }
}

/** Build the 3D world and run the game loop. */
export async function startGame(video: HTMLVideoElement, tracker: HandTracker): Promise<void> {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight)
  document.querySelector('#app')!.replaceChildren(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(SKY)
  scene.fog = new THREE.Fog(SKY, 80, 220)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5a6a50, 1.4))
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6)
  sun.position.set(60, 120, 40)
  scene.add(sun)

  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 400)
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  })

  const physics = await PhysicsWorld.create()
  const objects = generateCity(CITY_SEED, scene)
  for (const o of objects) if (o.cuttable) physics.addStatic(o.mesh)
  const world: SliceWorld = {
    scene,
    physics,
    objects,
    pieces: new PieceManager(MAX_DYNAMIC_PIECES, PIECE_LIFETIME_S, (m) => removePiece(world, m)),
  }

  const hand = new HandModel()
  scene.add(hand.group)
  const keys = bindKeys(window)
  let player: PlayerState = { x: 0, z: 0, yaw: 0 }
  const smoother = new LandmarkSmoother()
  const swipes = new SwipeDetector()
  const hold = new HandHold(SWIPE_LOSS_GRACE_S)
  let shown: Landmark[] | null = null
  let lastFrameId = tracker.frameId
  let smoothed: Landmark[] | null = null
  let signActive = false
  let last = performance.now()
  let fpsWindow = last
  let renderFrames = 0
  let trackFrames = 0

  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    const t = now / 1000

    player = updatePlayer(player, keys, dt)
    camera.position.set(player.x, EYE_HEIGHT, player.z)
    camera.rotation.set(0, player.yaw, 0)
    camera.updateMatrixWorld()

    const result = tracker.detect(video, now)
    if (tracker.frameId !== lastFrameId) {
      lastFrameId = tracker.frameId
      trackFrames++
      if (result) {
        smoothed = smoother.smooth(result.landmarks, t)
        signActive = isSlashSign(smoothed, result.handedness)
      }
      // Brief dropouts (motion blur) keep the last hand on screen; longer ones reset.
      shown = hold.update(result ? smoothed : null, t)
      if (hold.lost()) {
        smoother.reset()
        smoothed = null
        signActive = false
      }
      const tip = result && smoothed ? toScreen(smoothed[8]) : null
      const swipe = swipes.push(tip, t, !!result && signActive)
      if (swipe) {
        applySwipe(world, swipe, camera, t)
        overlay.addSlash(swipe.from, swipe.to, now)
      }
      overlay.setSignActive(signActive)
      overlay.drawHand(result, signActive)
    }

    hand.update(shown, shown ? toScreen(shown[8]) : { x: 0, y: 0 }, camera, signActive)
    physics.step(dt)
    world.pieces.update(t)
    renderer.render(scene, camera)
    overlay.drawSlashes(now)
    renderFrames++
    if (now - fpsWindow >= 1000) {
      overlay.setFps(trackFrames, renderFrames)
      trackFrames = renderFrames = 0
      fpsWindow = now
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
