import * as THREE from 'three'
import type { SlashSound } from './audio/sound'
import { EYE_HEIGHT, MAX_DYNAMIC_PIECES, PIECE_LIFETIME_S, SWIPE_LOSS_GRACE_S } from './config'
import { bladeTarget, EnergyBlade } from './hand/energyBlade'
import { HandModel } from './hand/handModel'
import { PhysicsWorld } from './physics/world'
import { FpsGuard } from './render/fpsGuard'
import { FrameProfiler } from './render/frameProfiler'
import { PostRenderer } from './render/post'
import { SunShadow } from './render/sunShadow'
import { collide, obstacleBoxes } from './player/collision'
import { bindKeys, updatePlayer, type PlayerState } from './player/tankControls'
import { applySwipe, fadePiece, fadeWarmUpSample, removePiece, type SliceWorld } from './slicing/applySwipe'
import { toScreen } from './slicing/cutPlane'
import { PieceManager } from './slicing/pieceManager'
import { inReach } from './slicing/targets'
import { HandHold } from './tracking/handHold'
import type { HandTracker } from './tracking/handTracker'
import { CALIBRATION_KEY, Calibrator, DEFAULT_THRESHOLDS, parseThresholds, type Thresholds } from './tracking/calibration'
import { fingerRatios, isSlashSign } from './tracking/sign'
import { LandmarkSmoother } from './tracking/smoother'
import { SwipeDetector } from './tracking/swipe'
import type { Landmark } from './types'
import { startLoop } from './loop'
import { BladeTrail } from './ui/bladeTrail'
import { hintFor } from './ui/hints'
import * as overlay from './ui/overlay'
import { generateCity, roadCentres } from './world/city'
import { Debris, Dust, ImpactWatcher, Shake } from './world/effects'
import { Highlighter } from './world/highlight'
import { EnergyBolts } from './combat/bolts'
import { GunFx } from './combat/gunFx'
import { Recoil } from './combat/recoil'
import { applyHit, findHit } from './combat/shoot'
import { SKILLS, skillForKey, type SkillId } from './skills'
import { GunTrigger, isGunSign } from './tracking/gun'
import { Birds, Leaves, Smoke, Traffic } from './world/life'
import { makeRuneTextures, RuneBursts } from './world/runeBurst'
import { Clouds, mountainRing, SkyDome, sunDirection, sunDisc } from './world/sky'

const CITY_SEED = 1337
/** Minimum time (s) between two ground-impact rumbles (a bigger piece may cut in). */
const RUMBLE_GAP_S = 0.35
const PLAYER_RADIUS = 0.4
/** Golden hour: low sun ahead-right of the starting view. */
const SUN_DIR = sunDirection(21, -55)
/** Below this render FPS for a few seconds, bloom switches itself off. */
const BLOOM_MIN_FPS = 45
/** How far a bolt can hit (m). */
const GUN_RANGE = 160
const CAMERA_FOV = 70

/** Build the 3D world and run the game loop. */
export async function startGame(video: HTMLVideoElement, tracker: HandTracker, sound: SlashSound | null): Promise<void> {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight)
  document.querySelector('#app')!.replaceChildren(renderer.domElement)

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // Rendered on demand only (SunShadow): the city is static until something is cut.
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  const sky = new SkyDome(SUN_DIR)
  sky.mesh.add(sunDisc(SUN_DIR, 420))
  scene.add(sky.mesh)
  const haze = sky.hazeColor()
  scene.background = haze
  // Soft haze: far blocks melt into the horizon colour; mountains and clouds sit beyond it, unfogged.
  scene.fog = new THREE.Fog(haze, 50, 230)
  scene.add(mountainRing(CITY_SEED))
  const clouds = new Clouds(scene, CITY_SEED)
  scene.add(new THREE.HemisphereLight(0xffe4c8, 0x5d5468, 1.15))
  const sun = new THREE.DirectionalLight(0xffcf96, 2.7)
  scene.add(sun, sun.target)
  const shadows = new SunShadow(sun, SUN_DIR, () => (renderer.shadowMap.needsUpdate = true))

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, innerWidth / innerHeight, 0.05, 600)
  camera.rotation.order = 'YXZ' // yaw, then recoil pitch
  const post = new PostRenderer(renderer, scene, camera)
  const bloomGuard = new FpsGuard(BLOOM_MIN_FPS, 3, 2)
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
    post.setSize(innerWidth, innerHeight)
  })

  const physics = await PhysicsWorld.create()
  const objects = generateCity(CITY_SEED, scene)
  for (const o of objects) {
    if (o.cuttable) physics.addStatic(o.mesh)
    o.mesh.receiveShadow = true
    o.mesh.castShadow = o.mesh.userData.kind !== 'ground'
  }
  // Living city: traffic (cuttable, kinematic bodies), birds, falling leaves, chimney smoke.
  const traffic = new Traffic(scene, CITY_SEED, roadCentres(), 12, (m) => physics.follow(m))
  for (const o of traffic.objects) {
    physics.addKinematic(o.mesh)
    objects.push(o)
  }
  const birds = new Birds(scene, CITY_SEED)
  const leaves = new Leaves(scene)
  const smoke = new Smoke(scene, objects)
  let leafTimer = 0
  const impacts = new ImpactWatcher<THREE.Mesh>()
  let lastRumble = -Infinity
  let rumbleSpan = 0
  const world: SliceWorld = {
    scene,
    physics,
    objects,
    pieces: new PieceManager(
      MAX_DYNAMIC_PIECES,
      PIECE_LIFETIME_S,
      (m) => {
        removePiece(world, m)
        impacts.forget(m)
      },
      (m, k) => fadePiece(world, m, k),
    ),
  }

  const hand = new HandModel()
  scene.add(hand.group)
  const energy = new EnergyBlade()
  scene.add(energy.group)
  const bladeAt = new THREE.Vector3()
  const tipB = new THREE.Vector3()
  const keys = bindKeys(window)
  overlay.showHelp()
  // Skills (1 slice, 2 gun); each counts its own successful uses for the hints.
  let skill: SkillId = 'slice'
  const uses: Record<SkillId, number> = { slice: 0, gun: 0 }
  const showSkills = () => overlay.setSkills(SKILLS.map((k) => ({ key: k.key, label: k.label, active: k.id === skill })))
  showSkills()
  const gun = new GunTrigger()
  const gunFx = new GunFx(scene)
  const bolts = new EnergyBolts(scene, 12, (p) => gunFx.ember(p))
  const recoil = new Recoil()
  const chargeAt = new THREE.Vector3()
  let gunReady = false
  let lastReadyChime = -Infinity
  const muzzleAt = new THREE.Vector3()
  let shadowDirty = false
  const highlighter = new Highlighter()
  const debris = new Debris(scene)
  const dust = new Dust(scene)
  const runes = new RuneBursts(scene, makeRuneTextures())
  const biggestAt = new THREE.Vector3()
  const box = new THREE.Box3()
  const boxSize = new THREE.Vector3()
  const boxCenter = new THREE.Vector3()
  const shake = new Shake()
  let thresholds: Thresholds = DEFAULT_THRESHOLDS
  try {
    thresholds = parseThresholds(localStorage.getItem(CALIBRATION_KEY)) ?? DEFAULT_THRESHOLDS
  } catch {
    /* storage unavailable */
  }
  overlay.setThresholds(thresholds)
  let calibrator: Calibrator | null = null
  const startCalibration = () => {
    calibrator = new Calibrator(performance.now() / 1000)
    overlay.showBanner('Kalibrasi: buat sign dengan tangan kanan dan tahan 2 detik (Esc untuk lewati)', 0)
  }
  if (thresholds === DEFAULT_THRESHOLDS) startCalibration()

  addEventListener('keydown', (e) => {
    const picked = skillForKey(e.code)
    if (picked && picked !== skill) {
      skill = picked
      signActive = false
      showSkills()
      overlay.showBanner(`Skill: ${SKILLS.find((k) => k.id === skill)!.label}`, undefined, 1200)
    }
    if (e.code === 'KeyC') startCalibration()
    if (e.code === 'Escape' && calibrator) {
      calibrator = null
      overlay.showBanner('Kalibrasi dilewati. Tekan C kapan saja untuk kalibrasi.', undefined, 2500)
    }
    if (e.code === 'KeyM' && sound) sound.setMuted(!sound.muted)
    if (e.code === 'KeyH') overlay.setDebugVisible(!overlay.isDebugVisible())
    if (e.code === 'KeyB') {
      post.bloom = !post.bloom
      shadows.enabled = post.bloom
      bloomGuard.userChose()
      overlay.showBanner(post.bloom ? 'Efek cahaya: nyala' : 'Efek cahaya: mati', undefined, 1500)
    }
  })
  let player: PlayerState = { x: 0, z: 0, yaw: 0 }
  let obstacles = obstacleBoxes(world.objects)
  const smoother = new LandmarkSmoother()
  const swipes = new SwipeDetector()
  const hold = new HandHold(SWIPE_LOSS_GRACE_S)
  const blade = new BladeTrail()
  let shown: Landmark[] | null = null
  let handedness: 'Left' | 'Right' | null = null
  let lastFrameId = tracker.frameId
  let smoothed: Landmark[] | null = null
  let signActive = false
  let last = performance.now()
  let fpsWindow = last
  let renderFrames = 0
  let trackFrames = 0

  // Compile every shader now (hand, highlight, instanced debris/dust): compiling
  // one mid-game stalls a frame, badly on some GPUs/drivers.
  const samples = [Highlighter.warmUpSample(), fadeWarmUpSample()]
  scene.add(...samples)
  hand.group.visible = true
  energy.group.visible = true
  runes.warmUp(true)
  bolts.warmUp(true)
  gunFx.warmUp(true)
  renderer.compile(scene, camera)
  shadows.update(0, 0, true) // also compiles the shadow-depth shaders now
  // Both outputs: straight to screen (sRGB, also compiles the sky background) and through bloom.
  renderer.render(scene, camera)
  post.render(0)
  scene.remove(...samples)
  hand.group.visible = false
  energy.group.visible = false
  runes.warmUp(false)
  bolts.warmUp(false)
  gunFx.warmUp(false)

  /** Fire one energy bolt from the fingertip at the aimed screen point; the hit lands when it arrives. */
  function fire(aim: { x: number; y: number }): void {
    const hit = findHit(camera, aim, world.objects, GUN_RANGE)
    if (shown) hand.joint(8).getWorldPosition(muzzleAt)
    else camera.getWorldPosition(muzzleAt).add(new THREE.Vector3(0.15, -0.2, 0).applyQuaternion(camera.quaternion))
    const to = hit
      ? hit.point.clone()
      : new THREE.Vector3(aim.x, aim.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(GUN_RANGE).add(camera.position)
    sound?.shot()
    bolts.muzzle(muzzleAt)
    gunFx.muzzle(muzzleAt, to.clone().sub(muzzleAt).normalize(), camera)
    recoil.kick(1)
    shake.kick(0.08)
    overlay.flashScreen(0.3, 'fire')
    bolts.spawn(muzzleAt, to, () => {
      if (!hit) return
      // The target may have been cut, shot down or faded while the bolt flew.
      const alive = world.objects.includes(hit.target) && hit.target.mesh.parent !== null
      const r = alive ? applyHit(world, hit, performance.now() / 1000) : null
      const big = r?.effect === 'break'
      if (r && r.effect !== 'ground') {
        uses.gun++
        debris.spawn(r.point, r.color, big ? 24 : 10)
        if (r.kind === 'tree') leaves.spawn(r.point, big ? 30 : 8, 1.4)
        obstacles = obstacleBoxes(world.objects)
        shadowDirty = true
      }
      dust.spawn(to, big ? 8 : 3, big ? 2.5 : 0.8)
      // Scorch marks stay on things that stay put (walls, the ground), not on what flies off.
      gunFx.impact(to, hit.normal, big, r?.effect === 'hole' || r?.effect === 'ground')
      sound?.impact(big)
      shake.kick(big ? 0.6 : 0.15)
      if (big) overlay.flashScreen(0.55, 'fire')
    })
  }

  const prof = new FrameProfiler()
  let worstGap = 0
  const frame = (now: number) => {
    prof.frameStart()
    worstGap = Math.max(worstGap, now - last)
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    const t = now / 1000
    let cutThisFrame = false

    player = updatePlayer(player, keys, dt)
    player = { ...player, ...collide(player, PLAYER_RADIUS, obstacles) }
    camera.position.set(player.x, EYE_HEIGHT, player.z)
    camera.rotation.set(0, player.yaw, 0)
    camera.updateMatrixWorld()
    const jitter = shake.offset(dt)

    prof.mark('game')
    const result = tracker.detect(video, now)
    prof.mark('deteksi')
    if (tracker.frameId !== lastFrameId) {
      lastFrameId = tracker.frameId
      trackFrames++
      if (result) {
        smoothed = smoother.smooth(result.landmarks, t)
        handedness = result.handedness
        signActive =
          skill === 'gun' ? isGunSign(smoothed, result.handedness, thresholds) : isSlashSign(smoothed, result.handedness, thresholds)
      }
      if (calibrator) {
        const st = calibrator.feed(result?.handedness === 'Right' && smoothed ? fingerRatios(smoothed) : null, t)
        if (st.phase === 'collecting') {
          overlay.showBanner('Kalibrasi: buat sign dengan tangan kanan dan tahan 2 detik (Esc untuk lewati)', st.progress)
        } else if (st.phase === 'done') {
          thresholds = st.thresholds
          overlay.setThresholds(thresholds)
          try {
            localStorage.setItem(CALIBRATION_KEY, JSON.stringify(thresholds))
          } catch {
            /* storage unavailable: keep for this session */
          }
          overlay.showBanner('Kalibrasi tersimpan. Selamat menebas!', undefined, 2500)
          calibrator = null
        } else {
          overlay.showBanner('Sign belum jelas. Tekan C untuk mencoba lagi.', undefined, 3500)
          calibrator = null
        }
        signActive = false
      }
      // Brief dropouts (motion blur) keep the last hand on screen; longer ones reset.
      shown = hold.update(result ? smoothed : null, t)
      if (hold.lost()) {
        smoother.reset()
        smoothed = null
        signActive = false
      }
      const tip = result && smoothed ? toScreen(smoothed[8]) : null
      const slicing = skill === 'slice' && !!result && signActive
      const swipe = swipes.push(tip, t, slicing)
      blade.push(tip, t, slicing)
      const shot = gun.push(tip, t, skill === 'gun' && !!result && signActive)
      if (shot) fire(shot.aim)
      if (swipe) {
        sound?.whoosh(swipe.speed)
        prof.mark('tracking')
        let biggest = 0
        const cut = applySwipe(world, swipe, camera, t, (c) => {
          debris.spawn(c.point, c.color, Math.min(24, 8 + Math.round(c.size / 3)))
          dust.spawn(c.point, 4, Math.min(3, 0.8 + c.size / 20))
          if (c.kind === 'tree') leaves.spawn(c.point, 30, 1.6)
          if (c.size > biggest) biggestAt.copy(c.point)
          biggest = Math.max(biggest, c.size)
        })
        if (cut > 0) {
          uses.slice++
          cutThisFrame = true
          runes.spawn(biggestAt, biggest, camera)
          sound?.runeBoom(biggest)
          overlay.flashScreen(Math.min(0.55, 0.2 + biggest / 80))
          obstacles = obstacleBoxes(world.objects)
          sound?.hit(cut)
          shake.kick(Math.min(1, 0.4 + biggest / 60))
        }
        overlay.addSlash(swipe.from, swipe.to, now)
        prof.mark('potong')
      }
      highlighter.set(signActive && skill === 'slice' ? inReach(camera, world.objects).map((o) => o.mesh) : [])
      overlay.setSignActive(signActive, skill === 'gun' ? 'Siap menembak' : 'Siap menebas')
      const aiming = skill === 'gun' && signActive && tip ? tip : null
      overlay.drawCrosshair(aiming, !!aiming && findHit(camera, aiming, world.objects, GUN_RANGE)?.target.cuttable === true)
      overlay.showHint(
        hintFor({
          hand: !shown ? 'none' : handedness === 'Left' ? 'left' : 'right',
          sign: signActive,
          cuts: uses[skill],
          calibrating: calibrator !== null,
          skill,
        }),
      )
      overlay.drawHand(result, signActive)
    }

    prof.mark('tracking')
    hand.update(shown, shown ? toScreen(shown[8]) : { x: 0, y: 0 }, camera, signActive)
    const pistol = skill === 'gun' && signActive && !!shown
    gunFx.setCharge(pistol ? hand.joint(8).getWorldPosition(chargeAt) : null)
    if (pistol && !gunReady && t - lastReadyChime > 0.6) {
      sound?.ready()
      lastReadyChime = t
    }
    gunReady = pistol
    if (shown) {
      // Between the index and middle fingertips.
      hand.joint(8).getWorldPosition(bladeAt)
      bladeAt.lerp(hand.joint(12).getWorldPosition(tipB), 0.5)
    }
    energy.update(bladeTarget(blade.points(t), skill === 'slice' && signActive && !!shown, swipes.stroking, energy.angle, camera.aspect), bladeAt, camera, dt)
    prof.mark('tangan')
    physics.step(dt)
    prof.mark('fisika')
    for (const o of world.objects) {
      if (!o.dynamic) continue
      const v = physics.velocity(o.mesh)
      const hitSpeed = v ? impacts.update(o.mesh, v.y, t) : null
      if (hitSpeed === null) continue
      box.setFromObject(o.mesh).getSize(boxSize)
      box.getCenter(boxCenter)
      const span = Math.max(boxSize.x, boxSize.y, boxSize.z)
      dust.spawn(boxCenter.setY(Math.max(0, box.min.y)), Math.min(10, 4 + Math.round(span)), Math.min(6, 0.6 + span * 0.35))
      if (span > 8) shake.kick(Math.min(0.6, span / 40))
      // One rumble at a time: a toppling tower hits several times in a row.
      if (t - lastRumble > RUMBLE_GAP_S || span > rumbleSpan * 1.5) {
        sound?.collapse(span * Math.min(1, hitSpeed / 8))
        lastRumble = t
        rumbleSpan = span
      }
    }
    world.pieces.update(t)
    debris.update(dt)
    dust.update(dt)
    runes.update(dt, camera)
    clouds.update(dt)
    bolts.update(dt)
    gunFx.update(dt, camera)
    traffic.update(dt, camera.position)
    birds.update(dt)
    smoke.update(dt)
    leafTimer -= dt
    if (leafTimer <= 0) {
      leafTimer = 0.35
      const crown = nearbyCrown(world.objects, camera.position)
      if (crown) leaves.spawn(crown, 1, 1.2)
    }
    leaves.update(dt)
    sky.update(camera)
    shadows.update(player.x, player.z, world.objects.some((o) => o.dynamic) || cutThisFrame || shadowDirty)
    shadowDirty = false
    // Shake only the rendered view, after hand/cut maths used the steady camera.
    camera.position.x += jitter.x
    camera.position.y += jitter.y
    // Gun recoil: a quick upward kick of the view and an FOV punch.
    const rc = recoil.update(dt)
    camera.rotation.x = rc.pitch
    if (Math.abs(camera.fov - (CAMERA_FOV + rc.fov)) > 1e-3) {
      camera.fov = CAMERA_FOV + rc.fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    prof.mark('efek')
    post.render(dt)
    prof.mark('render')
    overlay.drawSlashes(now)
    prof.mark('overlay')
    prof.frameEnd()
    renderFrames++
    if (now - fpsWindow >= 1000) {
      overlay.setFps(trackFrames, renderFrames, `jeda terlama ${worstGap.toFixed(0)} ms\n${FrameProfiler.format(prof.summary())}`)
      worstGap = 0
      if (post.bloom && bloomGuard.feed(renderFrames)) {
        post.bloom = false
        shadows.enabled = false
        overlay.showBanner('Efek cahaya dimatikan agar game tetap lancar (B untuk menyalakan)', undefined, 3500)
      }
      trackFrames = renderFrames = 0
      fpsWindow = now
    }
  }
  startLoop(frame)
}

const crownBox = new THREE.Box3()
/** A point in the crown of a random standing tree within 35 m, or null. */
function nearbyCrown(objects: SliceWorld['objects'], at: THREE.Vector3): THREE.Vector3 | null {
  const near = objects.filter((o) => !o.dynamic && o.mesh.userData.kind === 'tree' && o.mesh.position.distanceTo(at) < 35)
  if (near.length === 0) return null
  const tree = near[Math.floor(Math.random() * near.length)].mesh
  crownBox.setFromObject(tree)
  return crownBox.getCenter(new THREE.Vector3()).setY(crownBox.min.y + (crownBox.max.y - crownBox.min.y) * 0.65)
}
