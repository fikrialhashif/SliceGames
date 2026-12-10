import * as THREE from 'three'
import type { SlashSound } from './audio/sound'
import { MAX_DYNAMIC_PIECES, PIECE_LIFETIME_S, SWIPE_LOSS_GRACE_S } from './config'
import { bladeTarget, EnergyBlade } from './hand/energyBlade'
import { HandModel } from './hand/handModel'
import { PhysicsWorld } from './physics/world'
import { acceptsHand, gestureLabel } from './tracking/playHand'
import { AutoQuality, qualityLadder, type QualityLevel } from './render/autoQuality'
import { FrameProfiler } from './render/frameProfiler'
import { PostRenderer } from './render/post'
import { SunShadow } from './render/sunShadow'
import { collide, obstacleBoxes } from './player/collision'
import { Mover } from './player/movement'
import { bindKeys } from './player/tankControls'
import type { MoveKeys } from './player/movement'
import { applySwipe, fadePiece, fadeWarmUpSample, removePiece, type SliceWorld } from './slicing/applySwipe'
import { toScreen } from './slicing/cutPlane'
import { PieceManager } from './slicing/pieceManager'
import { inReach } from './slicing/targets'
import { HandHold } from './tracking/handHold'
import type { HandTracker } from './tracking/handTracker'
import { CALIBRATION_KEY, Calibrator, DEFAULT_THRESHOLDS, parseThresholds, type Thresholds } from './tracking/calibration'
import { fingerRatios } from './tracking/sign'
import { PinchCut, pinchPoint, pinchRatio } from './tracking/pinch'
import { LandmarkSmoother } from './tracking/smoother'
import { bothHands, handGap, type HandPair, TwoHands } from './tracking/twoHands'
import { AIM_LEAD_S, AimMemory, GrietaCast, grietaAim, grietaRadius, grietaTarget, GRIETA_REACH } from './combat/grieta'
import { GrietaFx } from './combat/grietaFx'
import type { Landmark } from './types'
import { startLoop } from './loop'
import { BladeTrail } from './ui/bladeTrail'
import { hintFor } from './ui/hints'
import { camStatus } from './ui/camStatus'
import * as overlay from './ui/overlay'
import { MAPS, QUALITY, type Settings } from './settings'
import { buildEnvironment } from './world/environment'
import { pickStrike, WEATHER_LOOK, WEATHERS } from './world/weather'
import { Debris, Dust, effectDensity, GlassShards, ImpactWatcher, isGlassy, Shake } from './world/effects'
import { AlarmSlots, alarmVolume } from './audio/carAlarm'
import { Highlighter } from './world/highlight'
import { EnergyBolts } from './combat/bolts'
import { GunFx } from './combat/gunFx'
import { Recoil } from './combat/recoil'
import { applyHit, findHit } from './combat/shoot'
import { SKILLS, skillForKey, type SkillId } from './skills'
import { GunSignLatch, GunTrigger, isGunSign } from './tracking/gun'
import { Leaves } from './world/life'
import { makeRuneTextures, RuneBursts } from './world/runeBurst'
import { SlowMo } from './world/slowmo'
import { BlackholeField, holeSpot, markOffering, PULL_RADIUS } from './combat/blackhole'
import { BlackholeFx, IMPLODE_S, screenLens } from './combat/blackholeFx'
import { HoleCaster, handPose, palmPose, type HoleState } from './tracking/palm'
import { loadRiggedHand } from './hand/riggedHand'
import { escapeAction, PauseMenu } from './ui/pauseMenu'
import { GRAB_RANGE, Telekinesis } from './combat/lift'
import { LiftCombo } from './combat/liftCombo'
import { SpellAnnouncer, type SpellId } from './ui/spellText'
import { favoriteSkill, RESULTS_AT, RunStats } from './world/runStats'
import { boardKey, Leaderboard, loadName, saveName } from './world/leaderboard'
import { ResultsScreen } from './ui/results'
import { shockwave, STOMP_RADIUS, stompWave } from './combat/shockwave'
import { ShockwaveFx } from './combat/shockwaveFx'
import { PinchHold, type HoldState } from './tracking/pinch'
import { handScale, PalmPush } from './tracking/push'
import type { Vec2 } from './types'
import { Cinematic } from './world/cinematic'
import { CaptionVoice, Narrator } from './audio/narrator'
import { VoiceBank } from './audio/voiceBank'
import { type CutFrame, CutscenePlayer, dialogueShots, endingShots, lluviaShots, markStorySeen, openingShots, storySeen, storyShots, type Shot } from './world/cutscene'
import { Silhouette } from './world/silhouette'
import { CutsceneUi, FistSkip } from './ui/cutsceneUi'
import { MusicPlayer, SONGS } from './audio/music'
import { PhotoBar, photoFileName } from './ui/photoMode'
import { loadTutorialDone, saveTutorialDone, Tutorial, TUTORIAL_STEPS, type TutorialEvent } from './ui/tutorial'
import { ComboCounter, DestructionMeter, loadBest, pointsFor, saveBest, standingVolume } from './world/destruction'
import { BadgeBook, LifeStats, loadBadges, loadLife, readBadgeContext, readStyleProgress, saveBadges, saveLife } from './world/badges'
import { applyStyle, styleCycles } from './fx/applyStyle'
import { AstralMeter, FINALE_RADIUS, lluviaDread, METEOR_RADIUS, meteorPortals, meteorStrike, planMeteors, PORTAL_COUNT, rainEnd, TwoPalms, type Portal } from './combat/astral'
import { AstralFx, BIG_FALL_S, FALL_S } from './combat/astralFx'
import { effectiveStyle } from './style'
import { badgeSvg, TIER_NAME } from './ui/badgeArt'
import { type KnockSource, loadMissions, type MissionEvent, MissionBook, saveMissions } from './world/missions'
import { ChallengeClock, formatTimer, type GameMode, loadChallengeBest, runFeatures, saveChallengeBest } from './world/challenge'
import { LESSONS, type LessonId, loadTraining, saveTraining, TrainingBook } from './world/training'
import { arenaLayout, arenaTarget, Refill } from './world/arena'
import { coach } from './tracking/coach'
import { fmt, getLang, t as tx } from './i18n'
import { BattleDirector } from './npc/director'
import type { Npc } from './npc/brain'
import { Battle } from './npc/battle'
import { chapter, chooseEnding, completeChapter, EcoCues, type EcoCue, ENDINGS, type Ending, GUARD_WAVES, GUARDS_AT, guardGates, loadStory, saveStory, StoryGoals, storySkills, unlockLabel, ECO, type Line, CHAPTERS, narrationLines } from './world/story'
import { EcoLine, showCard, showChoice } from './ui/storyUi'

/** What the in-game menu asks of the page: save options, go back to the title, start over. */
export interface GameMenuHooks {
  saveSettings: (s: Settings) => void
  toTitle: () => void
  restart: () => void
  /** Start a game in another mode (the next story chapter). */
  startMode: (m: GameMode) => void
}

/** Calibration measures the straight/bent finger ratios on this pose (used by the pistol sign). */
const calibrateText = () => tx('Kalibrasi: luruskan telunjuk + jari tengah, tekuk jari manis + kelingking, tahan 2 detik (Esc untuk lewati)', 'Calibration: straighten index + middle finger, curl ring + little finger, hold 2 seconds (Esc to skip)')
/** Minimum time (s) between two ground-impact rumbles (a bigger piece may cut in). */
const RUMBLE_GAP_S = 0.35
const PLAYER_RADIUS = 0.4
/** Below this render FPS for a few seconds, bloom switches itself off. */
/** How far a bolt can hit (m). */
const GUN_RANGE = 160
const CAMERA_FOV = 70
/** Extra view width (deg) while running, and the head bob's stride (m). */
const RUN_FOV = 6
const BOB_STRIDE = 1.1
/** Something this big (m, box diagonal) coming down gets the cinematic. */
const CINEMATIC_SIZE = 20

/** Build the 3D world and run the game loop. */
export async function startGame(
  video: HTMLVideoElement,
  tracker: HandTracker,
  sound: SlashSound | null,
  settings: Settings,
  mode: GameMode,
  hooks: GameMenuHooks,
): Promise<void> {
  const quality = QUALITY[settings.quality]
  sound?.setVolume(settings.volume)
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio))
  renderer.setSize(innerWidth, innerHeight)
  document.querySelector('#app')!.replaceChildren(renderer.domElement)

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // Rendered on demand only (SunShadow): the city is static until something is cut.
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  const physics = await PhysicsWorld.create()
  // Map: sky, light, city and its traffic (cuttable, kinematic bodies).
  // Weather: a storm's lightning strikes buildings ahead (bonus points), its thunder rolls after.
  let stormLive = false
  // Ruang Latihan: the training plaza under a calm, clear golden-hour sky that stays put.
  const training = mode.kind === 'training'
  // Pertarungan: the Rune Ruins, wave after wave of enemies.
  const battleMode = mode.kind === 'battle' ? mode : null
  // Mode Cerita: the chapter's map and weather, its skills, Eco and the goals.
  const storyMode = mode.kind === 'story' ? mode : null
  const story = storyMode ? chapter(storyMode.chapter) : null
  const playMap = training ? 'senja' : story ? story.map : battleMode ? 'reruntuhan' : settings.map
  const weather = training ? 'clear' : story ? (story.weather ?? 'clear') : settings.weather
  const env = buildEnvironment(playMap, scene, quality, (m) => physics.follow(m), {
    weather,
    timeFlows: !training,
    arena: training,
    hooks: {
      pickStrike: (cam) => {
        if (!stormLive) return null
        const target = pickStrike(world.objects, cam.position, cam.getWorldDirection(new THREE.Vector3()), Math.random)
        if (!target) return null
        const box = new THREE.Box3().setFromObject(target.mesh)
        return box.getCenter(new THREE.Vector3()).setY(box.max.y)
      },
      onStrike: (at) => lightningStrike(at),
      onThunder: (delay, loud) => sound?.thunder(delay, loud),
    },
    // A felled crane drops its container: it falls free like any other piece.
    onRelease: (o) => {
      o.dynamic = true
      o.mesh.userData.moving = false
      physics.addDynamic(o.mesh)
      world.pieces.add(o.mesh, frameT)
    },
  })
  sound?.startRain(WEATHER_LOOK[weather].rain)
  const shadows = new SunShadow(env.sun, env.sunDir, () => (renderer.shadowMap.needsUpdate = true))
  let lightVersion = env.atmosphere.lightVersion
  /** Time (s) of the frame being run, for things that happen inside env.update. */
  let frameT = 0
  /** Lightning knocks down what stands this close (m) to the building it hits. */
  const LIGHTNING_RADIUS = 6

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, innerWidth / innerHeight, 0.05, 600)
  camera.rotation.order = 'YXZ' // yaw, then recoil pitch
  const post = new PostRenderer(renderer, scene, camera)
  // Grafis otomatis: steps the graphics down while rendering is slow, back up once smooth.
  const autoQ = new AutoQuality(qualityLadder(quality, devicePixelRatio))
  autoQ.enabled = settings.autoQuality
  let autoNoticeShown = false
  const applyLevel = (l: QualityLevel, down: boolean) => {
    if (renderer.getPixelRatio() !== l.pixelRatio) {
      renderer.setPixelRatio(l.pixelRatio)
      renderer.setSize(innerWidth, innerHeight)
      post.setSize(innerWidth, innerHeight)
    }
    if (!autoQ.effectsLocked) {
      post.bloom = l.bloom
      shadows.enabled = l.shadows
    }
    setDensity(effectDensity(l))
    if (down && !autoNoticeShown) {
      autoNoticeShown = true
      overlay.showBanner(tx('Grafis diturunkan otomatis agar tetap lancar', 'Graphics lowered automatically to keep things smooth'), undefined, 3000)
    }
  }
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
    post.setSize(innerWidth, innerHeight)
  })

  const objects = env.objects
  for (const o of objects) if (o.cuttable) physics.addStatic(o.mesh)
  for (const o of env.movers) {
    physics.addKinematic(o.mesh)
    objects.push(o)
  }
  const leaves = new Leaves(scene)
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
  // Left-handed play (Opsi → Gestur): the other hand is ignored, and the 3D hand is mirrored.
  const playHand = settings.hand
  hand.mirrored = playHand === 'left'
  tracker.play = playHand
  scene.add(hand.group)
  // The other hand, shown whenever the camera sees both (no skill effects yet: ready for two-hand skills).
  const offHand = new HandModel()
  scene.add(offHand.group)
  const twoHands = new TwoHands(SWIPE_LOSS_GRACE_S)
  let pair: HandPair = { play: null, off: null, offHandedness: null }
  /** The off hand as drawn: only beside a shown playing hand (alone, a hand already drives the main model). */
  const offShown = () => (shown ? pair.off : null)
  /** Saved progress (best scores, missions, badges, unlocked colours). */
  const store: Pick<Storage, 'getItem' | 'setItem'> = (() => {
    try {
      return localStorage
    } catch {
      return { getItem: () => null, setItem: () => {} }
    }
  })()
  // Gaya: energy, sleeve, skin and Vacío colours (anything still locked plays as the default).
  const style = effectiveStyle(settings.style, readStyleProgress(store))
  applyStyle(style, hand)
  applyStyle(style, offHand)
  const rainbow = styleCycles(style)
  // Realistic textured hand; the procedural hand stands in until it has loaded (or if it fails).
  loadRiggedHand(`${import.meta.env.BASE_URL}models/hand/`)
    .then((m) => {
      for (const h of [hand, offHand])
        h.useRigged(m.skin, {
          wristHalfWidth: m.meta.wristHalfWidth,
          wristHalfDepth: m.meta.wristHalfDepth,
          map: m.map,
          normalMap: m.normalMap,
        })
    })
    .catch((e) => console.warn('Model tangan gagal dimuat, pakai tangan prosedural:', e))
  const energy = new EnergyBlade()
  scene.add(energy.group)
  const bladeAt = new THREE.Vector3()
  const tipB = new THREE.Vector3()
  const keys = bindKeys(window)
  overlay.setTheme(playMap)
  overlay.showHelp()
  // Skills (1 slice, 2 gun, 3 black hole, 4 lift, 5 push); each counts its own successful uses for the hints.
  let skill: SkillId = 'slice'
  // Mode Cerita opens skills chapter by chapter (the epilogue has them all); Lluvia Astral only once freed.
  const allowed: SkillId[] = story && !story.epilogue ? storySkills(story.id) : SKILLS.map((k) => k.id)
  let lluviaOk = !story || story.lluvia
  const uses: Record<SkillId, number> = { slice: 0, gun: 0, hole: 0, lift: 0, push: 0, grieta: 0 }
  const showSkills = () => overlay.setSkills(SKILLS.filter((k) => allowed.includes(k.id)).map((k) => ({ id: k.id, key: k.key, label: k.label, active: k.id === skill })))
  showSkills()
  const gun = new GunTrigger(settings.sensitivity)
  const gunSign = new GunSignLatch()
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
  const glass = new GlassShards(scene)
  const alarms = new AlarmSlots()
  /** Fewer particles at lower graphics levels. */
  const setDensity = (k: number) => {
    debris.density = dust.density = glass.density = k
  }
  setDensity(effectDensity(autoQ.level))
  // Pertarungan: enemies, the player's health and the waves; null in every other mode.
  let battleEndAt = Infinity
  let heldNpc: Npc | null = null
  /** Chapter 3: the guards come once enough of the harbour is down; chapter 4 is the full battle. */
  const guardsChapter = story?.goal.guards === true
  let guardsOn = !guardsChapter
  let guardsWon = false
  let battleWon = false
  const battleDiff = battleMode?.difficulty ?? storyMode?.difficulty ?? 'normal'
  const fights = !!battleMode || guardsChapter || story?.goal.battle === true
  const director = fights
    ? new BattleDirector(scene, battleDiff, {
        scored: (size, t, kind, by) => scored(size, t, kind, by),
        mission: (e) => mission(e),
        sound,
        shake: (k) => shake.kick(k),
        flash: (k) => overlay.flashScreen(k),
        dust: (at, n, spread) => dust.spawn(at, n, spread),
        debris: (at, color, n) => debris.spawn(at, color, n),
        ended: (won) => {
          if (guardsChapter && won) {
            guardsWon = true
            ecoSay('guardsDown')
            return
          }
          battleWon = won
          battleEndAt = frameT + 2.5
        },
        wave: (n, _total, boss) => {
          if (n === 3) ecoSay('wave3')
          if (boss && story && !lluviaOk) {
            lluviaOk = true
            astral.add(Infinity)
            ecoSay('beforeBoss')
            overlay.showBanner(`✦ ${tx('Skill baru', 'New skill')}: Lluvia Astral`, undefined, 3200)
          }
        },
        phase: (n) => {
          if (n === 2) ecoSay('bossPhase2')
        },
      }, undefined, guardsChapter ? new Battle(battleDiff, Math.random, { waves: GUARD_WAVES, gates: guardGates(obstacleBoxes(world.objects)) }) : undefined)
    : null
  if (guardsChapter) director?.show(false)
  /** Extra detail when something breaks: window glass from buildings, an alarm from cars. */
  const wrecked = (kind: string, point: THREE.Vector3, size: number, t: number) => {
    if (isGlassy(kind)) {
      // Events report a building's middle: burst from its face toward the player, not from inside it.
      const out = camera.position.clone().sub(point).setY(0)
      const dist = out.length()
      out.divideScalar(Math.max(dist, 1e-6))
      const at = point.clone().addScaledVector(out, Math.min(size * 0.45, Math.max(0, dist - 3)))
      at.y = Math.max(at.y, 2) + Math.min(14, size * 0.25)
      glass.spawn(at, Math.min(36, 10 + Math.round(size / 2)), 5 + Math.min(8, size / 5), out)
    } else if (kind === 'car') {
      // A car is known by where it is (4 m cells): the same wreck does not restart its alarm.
      const id = `${Math.round(point.x / 4)},${Math.round(point.z / 4)}`
      const vol = alarmVolume(point.distanceTo(camera.position))
      if (vol > 0 && alarms.start(id, t)) {
        sound?.carAlarm(vol)
        mission({ type: 'alarm' })
      }
    }
  }
  const runeTex = makeRuneTextures()
  const runes = new RuneBursts(scene, runeTex)
  /** Lluvia Astral's sky runes, the meteors' sources: their own pool, so cut runes never close one early. */
  const skyRunes = new RuneBursts(scene, runeTex, PORTAL_COUNT + 1)
  // Black hole (skill 3): open palm for HOLE_CHARGE_S summons it, a fist blows it up.
  const caster = new HoleCaster()
  const holeFx = new BlackholeFx(scene)
  const field = new BlackholeField(world)
  let hole: HoleState = { phase: 'idle', progress: 0, event: null }
  let blastAt = Infinity
  /** Buildings brought down by the current Vacío Eterno (for the missions). */
  let holeBuildings = 0
  const holeKnock = (kind: string) => {
    if (kind === 'building' || kind === 'apartment') holeBuildings++
  }
  let holeDustTimer = 0
  let holeObstacleTimer = 0
  let lastSwallowSound = -Infinity
  let lastTearSound = -Infinity
  // Camera punch (deg) for spawn and blast, and the blast's screen ripple (age s, where on screen).
  let holeFovKick = 0
  let rippleAge = Infinity
  let rippleAt: THREE.Vector2 | null = null
  const RIPPLE_S = 0.9
  const biggestAt = new THREE.Vector3()
  const biggestNormal = new THREE.Vector3(0, 1, 0)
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
    overlay.showBanner(calibrateText(), 0)
  }
  if (thresholds === DEFAULT_THRESHOLDS) startCalibration()

  // In-game settings (gear button or Esc): pauses everything while open.
  let paused = false
  // A timed challenge runs without tutorial, photo mode and cinematic (the saved choice stays).
  const features = runFeatures(settings.features, mode)
  // Eco's voice (the browser's speech synthesis): story captions and his remarks; music and effects duck under it.
  const narrator = new Narrator()
  narrator.enabled = features.narration
  narrator.volume = settings.narrationVolume
  narrator.setLang(getLang())
  narrator.onTalk = (talking) => {
    music?.duck(talking)
    sound?.setVolume(settings.volume * (talking ? 0.55 : 1))
  }
  const captionVoice = new CaptionVoice()
  // Recorded lines (when the game has them), loaded ahead so the first one starts on time.
  if (sound && story) {
    const bank = new VoiceBank(sound.musicOutput()[0], import.meta.env.BASE_URL)
    narrator.bank = bank
    void bank.load().then(() => {
      for (const l of narrationLines()) {
        const text = tx(l.id, l.en)
        if (bank.has(getLang(), text)) void bank.prefetch(getLang(), text)
      }
    })
  }
  addEventListener('pagehide', () => narrator.stop())
  const clock = mode.kind === 'timed' ? new ChallengeClock(mode.seconds) : null
  /** Best score for this map (and, in a challenge, this duration). */
  // Nothing from the training room counts toward records, missions or lifetime stats.
  const loadRunBest = () => (training || story ? 0 : mode.kind === 'timed' ? loadChallengeBest(store, settings.map, mode.seconds) : loadBest(store, settings.map))
  const saveRunBest = (v: number) => {
    if (training || story) return
    if (mode.kind === 'timed') saveChallengeBest(store, settings.map, mode.seconds, v)
    else saveBest(store, settings.map, v)
  }
  /** Stop time and sound, and drop anything half-done so it cannot fire the moment play resumes. */
  const freeze = () => {
    sound?.setPaused(true)
    narrator.pause(true)
    caster.cancelCharge()
    pinch.cancel()
    grip.cancel()
    tk.release(performance.now() / 1000, false)
    signActive = false
    overlay.setCutLine(null, null)
    overlay.drawCrosshair(null, false)
    overlay.showHint(null)
    overlay.drawSlashes(performance.now())
  }
  const unfreeze = () => {
    sound?.setPaused(false)
    narrator.pause(false)
    smoother.reset()
  }
  // Local leaderboard: one row per game (keyed by its start time), never in training.
  const board = training || story ? null : new Leaderboard(store)
  const boardId = boardKey(settings.map, mode.kind === 'timed' ? mode.seconds : mode.kind === 'battle' ? mode.difficulty : 'free')
  const runAt = Date.now()
  /** Put this game on the board (or raise its row); its place 1–5, or null. A challenge counts only once time is up. */
  const recordRun = (): number | null => {
    if (!board || (clock && !clock.over)) return null
    return board.record(boardId, {
      score,
      at: runAt,
      ratio,
      combo: runStats.bestCombo,
      fav: favoriteSkill(runStats.casts),
      weather: settings.weather,
      name: loadName(store),
    })
  }
  /** Leaving the game (restart, menu, closing the tab) records free play first. */
  const leave = (go: () => void) => () => {
    recordRun()
    go()
  }
  addEventListener('pagehide', () => recordRun())
  const results = new ResultsScreen(overlay.addToHud, {
    onOpen: () => {
      paused = true
      freeze()
    },
    onContinue: () => {
      paused = false
      unfreeze()
    },
    onRestart: leave(() => hooks.restart()),
    onQuit: leave(() => hooks.toTitle()),
    onName: (name) => {
      saveName(store, name)
      board?.setName(boardId, runAt, name)
    },
  })
  /** The end of a game (time up, or Lihat hasil): the closing cutscene, then the results. */
  function endGame(auto: boolean): void {
    if (cutsOn) playCut(endingShots(eyeNow(), facing(), MAPS.find((m) => m.id === playMap)?.name ?? '', ratio), () => showResults(auto))
    else showResults(auto)
  }
  function showResults(auto: boolean): void {
    if (score > best) {
      best = score
      saveRunBest(score)
    }
    nextBadgeCheck = 0
    checkBadges(performance.now() / 1000)
    if (!training) saveLife(store, life)
    const rank = recordRun()
    results.open({ map: settings.map, ratio, score, prevBest, stats: runStats, auto, challenge: clock?.seconds, rank, name: loadName(store), missions: missions ? { finished: missionsFinished, stars: missions.stars, total: missions.total } : undefined, battle: director?.results() })
  }
  const menu = new PauseMenu(overlay.addToHud, {
    volume: settings.volume,
    sensitivity: settings.sensitivity,
    features,
    challenge: clock?.seconds,
    training,
    story: story ? `${story.epilogue ? tx('Epilog', 'Epilogue') : tx(`Babak ${story.id}`, `Chapter ${story.id}`)} · ${tx(story.title.id, story.title.en)}` : undefined,
    onOpen: () => {
      paused = true
      freeze()
    },
    onClose: () => {
      paused = false
      unfreeze()
    },
    onFeature: (key, on) => {
      settings.features[key] = on
      hooks.saveSettings(settings)
      if (key === 'tutorial' && !on) {
        tutorial = null
        overlay.showTutorial(null)
      }
      if (key === 'skillMeter' && !on) overlay.setSkillMeters({})
      if (key === 'music') music?.setEnabled(on)
      if (key === 'narration') {
        narrator.enabled = on
        if (!on) narrator.stop()
      }
      if (key === 'spellText') spells.enabled = on
    },
    onPhoto: () => setPhoto(true),
    onReplayTutorial: () => {
      tutorial = new Tutorial()
      showTut()
    },
    onVolume: (v) => {
      settings.volume = v
      sound?.setVolume(v * (narrator.speaking ? 0.55 : 1))
      hooks.saveSettings(settings)
    },
    onSensitivity: (v) => {
      settings.sensitivity = v
      gun.setSensitivity(v)
      hooks.saveSettings(settings)
    },
    onRecalibrate: () => startCalibration(),
    onResults: () => endGame(false),
    onRestart: leave(() => hooks.restart()),
    onQuit: leave(() => hooks.toTitle()),
  })

  addEventListener('keydown', (e) => {
    // A cutscene: Space, Enter or Esc skips it; nothing else reacts meanwhile.
    if (cut.active && !paused) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault()
        cut.skip(playT)
      }
      return
    }
    if (results.isOpen) {
      if (e.code === 'Escape') results.close()
      return
    }
    if (photo) {
      if (e.code === 'KeyP' || e.code === 'Escape') setPhoto(false)
      else if (e.code === 'Enter') savePhoto()
      else if (e.code === 'KeyT') togglePhotoHand()
      return
    }
    if (e.code === 'KeyP' && !paused) {
      if (features.photoMode) setPhoto(true)
      return
    }
    if (e.code === 'Escape') {
      const act = escapeAction(paused, calibrator !== null)
      if (act === 'pause') menu.open()
      else if (act === 'resume') menu.close()
      else {
        calibrator = null
        overlay.showBanner(tx('Kalibrasi dilewati. Tekan C kapan saja untuk kalibrasi.', 'Calibration skipped. Press C any time to calibrate.'), undefined, 2500)
      }
      return
    }
    if (paused) return
    const picked = skillForKey(e.code)
    if (picked && picked !== skill && allowed.includes(picked)) {
      skill = picked
      signActive = false
      showSkills()
      overlay.showBanner(`Skill: ${SKILLS.find((k) => k.id === skill)!.label}`, undefined, 1200)
    }
    if (e.code === 'KeyC') startCalibration()
    if (e.code === 'KeyM' && sound) sound.setMuted(!sound.muted)
    if (e.code === 'KeyH') overlay.setDebugVisible(!overlay.isDebugVisible())
    if (e.code === 'KeyB') {
      post.bloom = !post.bloom
      shadows.enabled = post.bloom
      autoQ.lockEffects()
      overlay.showBanner(post.bloom ? tx('Efek cahaya: nyala', 'Glow: on') : tx('Efek cahaya: mati', 'Glow: off'), undefined, 1500)
    }
  })
  /** The player's body: walk / run / crouch, side steps, jump, dash (keys in player/tankControls). */
  const mover = new Mover()
  /** Head bob height (m) and the run's wider view (deg), both eased. */
  let bobAmp = 0
  let runFov = 0
  let obstacles = obstacleBoxes(world.objects)
  const smoother = new LandmarkSmoother()
  const pinch = new PinchCut()
  // Angkat (4): hold one thing and carry it with the hand. Hentak (5): palm push shockwave.
  const grip = new PinchHold()
  const tk = new Telekinesis(world)
  // Alzar Lumen + Golpe Ventis: push a thing right after letting go of it to launch it.
  const liftCombo = new LiftCombo()
  // Spell names shown as skills are cast.
  const spells = new SpellAnnouncer()
  spells.enabled = features.spellText
  const castSpell = (id: SpellId, t: number) => {
    runStats.cast(id)
    mission({ type: 'cast', spell: id })
    const name = spells.cast(id, t)
    if (name) overlay.showSpell(name, id === 'combo' || id === 'offering')
  }
  let liftAim: Vec2 | null = null
  const palmPush = new PalmPush()
  const shockFx = new ShockwaveFx(scene)
  /** The landing slam's ground ring. */
  const stompFx = new ShockwaveFx(scene)
  // Grieta Abisal (6): its cast, its orb, and where the orb is held.
  const grieta = new GrietaCast()
  const grietaFx = new GrietaFx(scene)
  /** Lluvia Astral's summoning, meteors and impacts. */
  const meteors = new AstralFx(scene)
  // Cutscenes (story, start, end, Lluvia Astral): the camera leaves the eye for a moment, black bars, no HUD.
  const cut = new CutscenePlayer()
  const cutUi = new CutsceneUi()
  const fistSkip = new FistSkip()
  const figure = new Silhouette(scene)
  const cutsOn = features.cutscene && !training
  /** What happens once the playing cutscene ends (played out or skipped). */
  let afterCut: (() => void) | null = null
  const cutSavedPos = new THREE.Vector3()
  const cutSavedQuat = new THREE.Quaternion()
  const cutLook = new THREE.Vector3()
  /** Where the player stands and looks (flat), for planning a cutscene. */
  const eyeNow = () => new THREE.Vector3(mover.x, mover.eye, mover.z)
  const facing = () => new THREE.Vector3(-Math.sin(mover.yaw), 0, -Math.cos(mover.yaw))
  function playCut(shots: Shot[], then: (() => void) | null = null): void {
    cut.start(shots, playT)
    afterCut = then
    fistSkip.reset()
    overlay.setHudVisible(false)
  }
  const orbAt = new THREE.Vector3()
  const orbFwd = new THREE.Vector3()
  /** Fingertips of both hands (thumb to little finger), where the orb's threads start. */
  const TIP_IDS = [4, 8, 12, 16, 20]
  const orbTips = Array.from({ length: 10 }, () => new THREE.Vector3())
  /** Grieta aim on screen now, recent aims, and where the held orb would land. */
  let grietaAimNow: Vec2 | null = null
  const grietaAims = new AimMemory()
  let grietaShot: { to: THREE.Vector3; hot: boolean } | null = null
  const slowmo = new SlowMo()
  const hold = new HandHold(SWIPE_LOSS_GRACE_S)
  const blade = new BladeTrail()
  let shown: Landmark[] | null = null
  let handedness: 'Left' | 'Right' | null = null
  let lastFrameId = tracker.frameId
  let lastTrackT = 0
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
  offHand.group.visible = true
  energy.group.visible = true
  runes.warmUp(true)
  skyRunes.warmUp(true)
  holeFx.warmUp(true)
  bolts.warmUp(true)
  gunFx.warmUp(true)
  shockFx.warmUp(true)
  stompFx.warmUp(true)
  grietaFx.warmUp(true)
  meteors.warmUp(true)
  figure.group.visible = true
  renderer.compile(scene, camera)
  shadows.update(0, 0, true) // also compiles the shadow-depth shaders now
  // Both outputs: straight to screen (sRGB, also compiles the sky background) and through bloom.
  renderer.render(scene, camera)
  post.render(0)
  // …and through the black-hole lens pass.
  post.setLens({ center: new THREE.Vector2(0.5, 0.5), radius: 0.05, strength: 0, ripple: 0, rippleAmp: 0 })
  post.render(0)
  post.setLens(null)
  scene.remove(...samples)
  hand.group.visible = false
  offHand.group.visible = false
  energy.group.visible = false
  runes.warmUp(false)
  skyRunes.warmUp(false)
  holeFx.warmUp(false)
  bolts.warmUp(false)
  gunFx.warmUp(false)
  shockFx.warmUp(false)
  stompFx.warmUp(false)
  grietaFx.warmUp(false)
  meteors.warmUp(false)
  figure.group.visible = false
  // Graphics quality (Options): fewer effects on weaker machines; B still toggles them.
  post.bloom = quality.bloom
  shadows.enabled = quality.shadows

  // Score: how much of the city is gone, and points for everything destroyed (combos multiply).
  const meter = new DestructionMeter(standingVolume(world.objects))
  const combo = new ComboCounter()
  const MILESTONE_TEXT: Record<number, string> = {
    0.25: tx('Kota mulai runtuh! 25% hancur', 'The city is crumbling! 25% destroyed'),
    0.5: tx('Setengah kota rata! 50% hancur', 'Half the city is flat! 50% destroyed'),
    0.75: tx('Kota porak-poranda! 75% hancur', 'The city is in ruins! 75% destroyed'),
  }
  let score = 0
  let best = loadRunBest()
  // Results: what happened in this city, shown at RESULTS_AT or from the pause menu.
  const prevBest = best
  const runStats = new RunStats()
  // Missions (free play only): three at a time, saved per map; each done adds a bonus and a star.
  const missions = mode.kind === 'free' ? new MissionBook(settings.map, loadMissions(store, settings.map)) : null
  let missionsFinished = 0
  const showMissions = () => missions && overlay.setMissions(missions.active, missions.stars, missions.total)
  // Badges: lifetime totals (every mode) checked every couple of seconds.
  const life = new LifeStats(loadLife(store))
  if (!training) life.playedWeather(settings.weather)
  const badges = new BadgeBook(loadBadges(store))
  let nextBadgeCheck = 0
  function checkBadges(t: number): void {
    if (t < nextBadgeCheck) return
    nextBadgeCheck = t + 2
    for (const b of badges.check(readBadgeContext(store, life, missions ?? undefined))) {
      overlay.showBadge(badgeSvg(b.tier, b.icon, true), b.name, b.text, TIER_NAME[b.tier])
      sound?.ready()
    }
    if (badges.dirty) saveBadges(store, badges)
    if (life.dirty && !training) saveLife(store, life)
  }
  function mission(e: MissionEvent): void {
    if (!training) life.feed(e)
    if (!missions) return
    const done = missions.feed(e)
    if (done.length === 0) return
    for (const d of done) {
      score += d.bonus
      missionsFinished++
      overlay.showBanner(`★ ${tx('Misi selesai', 'Mission done')}: ${d.text} · +${fmt(d.bonus)}`, undefined, 3200)
    }
    sound?.ready()
    overlay.flashScreen(0.3)
    saveMissions(store, missions)
    overlay.setScore(ratio, score, best)
    showMissions()
  }
  let resultsShown = false
  let ratio = 0
  let comboShown = false
  let nextMeasure = 0
  overlay.setScore(0, 0, best)
  showMissions()
  if (clock) overlay.setTimer(formatTimer(clock.seconds))

  // First-game tutorial: one step per skill, ticked off as the player pulls each one off.
  let tutorial: Tutorial | null = features.tutorial && !story && !loadTutorialDone(store) ? new Tutorial() : null
  let tutTimer = 0
  const skipTut = () => {
    tutorial = null
    clearTimeout(tutTimer)
    saveTutorialDone(store, true)
    overlay.showTutorial(null)
  }
  const showTut = () => overlay.showTutorial(tutorial?.current ?? null, tutorial?.index ?? 0, TUTORIAL_STEPS.length, skipTut)
  showTut()
  // Ruang Latihan: one lesson per skill (and Lluvia Astral), counted from the same events as the tutorial.
  const lessons = training ? new TrainingBook(loadTraining(store)) : null
  /** Lesson the coach panel follows: the selected skill, or Lluvia Astral while two hands are up. */
  let lessonId: LessonId = 'slice'
  let nextCoach = 0
  const lessonEvent = (ev: string) => {
    const got = lessons?.feed(ev)
    if (!lessons || !got) return
    nextCoach = 0
    if (!got.passed) return
    const l = LESSONS.find((x) => x.id === got.id)!
    saveTraining(store, lessons)
    sound?.ready()
    overlay.flashScreen(0.3)
    if (lessons.allPassed) {
      overlay.showBanner(tx('★ Lulus Latihan! Semua gestur sudah dikuasai', '★ Training Graduate! Every gesture mastered'), undefined, 3600)
      nextBadgeCheck = 0
    } else overlay.showBanner(`✓ ${tx('Pelajaran lulus', 'Lesson passed')}: ${l.title}`, undefined, 2600)
  }
  function showTraining(t: number, main: Landmark[] | null): void {
    if (!lessons || t < nextCoach) return
    nextCoach = t + 0.12
    lessonId = skill === 'grieta' ? 'grieta' : tracker.all.length >= 2 ? 'astral' : skill
    const hands = lessonId === 'astral' || lessonId === 'grieta' ? tracker.all.map((h) => h.landmarks) : main ? [main] : []
    const c = coach(lessonId, hands, thresholds)
    overlay.setTraining({
      lessons: LESSONS.map((l) => ({ id: l.id, title: l.title, count: lessons.count(l.id), goal: l.goal, passed: lessons.isPassed(l.id), current: l.id === lessonId })),
      text: LESSONS.find((l) => l.id === lessonId)!.text,
      checks: c.checks,
      hint: c.hint,
      ready: c.ready,
    })
  }
  const tutEvent = (ev: TutorialEvent) => {
    lessonEvent(ev)
    const step = tutorial?.current
    if (!tutorial || !step || !tutorial.feed(ev)) return
    overlay.showTutorial(step, tutorial.index - 1, TUTORIAL_STEPS.length, skipTut, true)
    sound?.ready()
    clearTimeout(tutTimer)
    tutTimer = window.setTimeout(() => {
      if (!tutorial) return
      if (tutorial.done) {
        skipTut()
        overlay.showBanner(tx('Tutorial selesai! Hancurkan kotanya sesukamu.', 'Tutorial done! Wreck the city as you like.'), undefined, 3000)
      } else showTut()
    }, 1400)
  }

  // Background music for the map, busier as the action heats up.
  const music = sound ? new MusicPlayer(...sound.musicOutput()) : null
  music?.setEnabled(features.music)
  music?.play(SONGS[playMap])

  // Cinematic: a big collapse slows time and swings the view aside for a moment.
  const cine = new Cinematic()
  const bigFall = (focus: THREE.Vector3, size: number, t: number) => {
    if (features.cinematic && size >= CINEMATIC_SIZE) cine.trigger(focus, camera.position, t)
  }

  // Photo mode (P): the world freezes, the HUD hides, the view can still turn and walk.
  let photo = false
  let photoHand = true
  const photoBar = new PhotoBar({ onSave: () => savePhoto(), onToggleHand: () => togglePhotoHand(), onExit: () => setPhoto(false) })
  function setPhoto(on: boolean): void {
    if (on === photo || (on && !features.photoMode)) return
    photo = on
    if (on) {
      freeze()
      overlay.setHudVisible(false)
      energy.group.visible = false
      photoBar.open(photoHand)
      director?.show(false)
    } else {
      photoBar.close()
      overlay.setHudVisible(true)
      director?.show(true)
      unfreeze()
    }
  }
  function togglePhotoHand(): void {
    photoHand = !photoHand
    photoBar.setHand(photoHand)
  }
  function savePhoto(): void {
    // Draw a fresh frame and copy it at once (the canvas is cleared after it is shown).
    post.render(0)
    renderer.domElement.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = photoFileName(new Date())
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }, 'image/png')
    photoBar.flash()
  }
  function photoFrame(now: number): void {
    const dt = Math.min((now - last) / 1000, 0.1)
    last = fpsWindow = now
    moveBody(dt, now / 1000, false)
    camera.updateMatrixWorld()
    if (photoHand && shown) hand.update(shown, toScreen(shown[8]), camera, false)
    hand.group.visible = photoHand && !!shown
    const off = photoHand ? offShown() : null
    offHand.update(off, off ? toScreen(off[8]) : { x: 0, y: 0 }, camera, false)
    post.render(0)
  }
  /** Something `size` m across was destroyed at time t: combo, points, HUD. */
  const scored = (size: number, t: number, kind: string | null, by: KnockSource) => {
    const c = combo.hit(t)
    runStats.hit(kind, c.count)
    if (kind) mission({ type: 'knock', kind, by, night: env.atmosphere.look.night > 0.5 })
    if (c.count >= 2) mission({ type: 'combo', count: c.count })
    const gained = pointsFor(size, c.mult)
    score += gained
    // Lluvia Astral fills from points (not from its own meteors).
    if (by !== 'astral' && lluviaOk) astral.add(gained)
    storyCombo = Math.max(storyCombo, c.count)
    if (c.count >= 10) ecoSay('combo10')
    if (kind === 'building') ecoSay('firstFall')
    overlay.showCombo(c.count, c.mult, gained)
    comboShown = c.count >= 2
    overlay.setScore(ratio, score, best)
  }

  /** Fire one energy bolt from the fingertip at the aimed screen point; the hit lands when it arrives. */
  function fire(aim: { x: number; y: number }): void {
    const worldHit = findHit(camera, aim, world.objects, GUN_RANGE)
    const foe = director?.bolt(camera, aim, GUN_RANGE) ?? null
    const foeFirst = foe !== null && (!worldHit || foe.dist < worldHit.point.distanceTo(camera.position))
    const hit = foeFirst ? null : worldHit
    if (shown) hand.joint(8).getWorldPosition(muzzleAt)
    else camera.getWorldPosition(muzzleAt).add(new THREE.Vector3(0.15, -0.2, 0).applyQuaternion(camera.quaternion))
    const to = foeFirst && foe
      ? foe.point.clone()
      : hit
      ? hit.point.clone()
      : new THREE.Vector3(aim.x, aim.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(GUN_RANGE).add(camera.position)
    sound?.shot()
    castSpell('gun', performance.now() / 1000)
    tutEvent('gun')
    bolts.muzzle(muzzleAt)
    gunFx.muzzle(muzzleAt, to.clone().sub(muzzleAt).normalize(), camera)
    recoil.kick(1)
    shake.kick(0.08)
    overlay.flashScreen(0.3, 'fire')
    overlay.pulseCam(0.6)
    const from = muzzleAt.clone()
    bolts.spawn(muzzleAt, to, () => {
      if (foeFirst && foe) {
        director?.boltHit(foe.npc, from, performance.now() / 1000)
        gunFx.impact(to, new THREE.Vector3(0, 1, 0), false, false)
        sound?.impact(false)
        shake.kick(0.12)
        return
      }
      if (!hit) return
      // The target may have been cut, shot down or faded while the bolt flew.
      const alive = world.objects.includes(hit.target) && hit.target.mesh.parent !== null
      const r = alive ? applyHit(world, hit, performance.now() / 1000) : null
      const big = r?.effect === 'break'
      if (big && r) bigFall(r.point, r.size, performance.now() / 1000)
      if (r && r.effect !== 'ground') {
        uses.gun++
        scored(r.size, performance.now() / 1000, r.kind, 'gun')
        wrecked(r.kind, r.point, r.size, performance.now() / 1000)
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

  /**
   * Move the body for this frame and put the eye on it: collisions, head bob, footsteps, jump and landing,
   * dash. `live`: the world is running (not photo mode, calibration or a stopped challenge), so a landing
   * slam can knock things over and the view may shake.
   */
  function moveBody(dt: number, t: number, live: boolean): void {
    const ev = mover.update(cut.active ? NO_KEYS : keys, dt, t)
    const p = collide(mover, PLAYER_RADIUS, obstacles)
    mover.x = p.x
    mover.z = p.z
    // Head bob: the eye dips at each footfall, deeper when running; none in the air.
    const amp = mover.grounded ? (mover.running ? 0.07 : 0.03) : 0
    bobAmp += (amp - bobAmp) * Math.min(1, dt * 8)
    const bob = bobAmp * (Math.abs(Math.sin((mover.walked * Math.PI) / BOB_STRIDE)) - 0.5)
    camera.position.set(mover.x, mover.eye + bob, mover.z)
    camera.rotation.set(0, mover.yaw, 0)
    if (ev.step) sound?.move(mover.running ? 'run' : 'step')
    if (ev.jumped) sound?.move('jump')
    if (ev.landed > 0) {
      sound?.move('land', ev.landed)
      if (live) shake.kick(Math.min(0.35, ev.landed / 30))
    }
    if (ev.dashed) {
      sound?.move('dash')
      overlay.speedLines()
      holeFovKick = Math.max(holeFovKick, 9)
    }
    if (ev.stomp && live) stomp(t)
  }

  /** Hentakan: landing with S held slams the ground; light things all around are thrown. */
  function stomp(t: number): void {
    const feet = camera.position.clone().setY(0)
    const hits = stompWave(world, feet, t)
    director?.blast(feet, STOMP_RADIUS, 'stomp', 1, t)
    stompFx.spawnGround(feet, STOMP_RADIUS)
    dust.spawn(feet, 12, 4)
    for (const h of hits) {
      scored(h.size, t, h.kind, 'stomp')
      wrecked(h.kind, h.point, h.size, t)
    }
    shake.kick(0.7)
    overlay.flashScreen(0.15)
    holeFovKick = Math.max(holeFovKick, 4)
    sound?.impact(true)
    if (hits.length > 0) {
      obstacles = obstacleBoxes(world.objects)
      shadowDirty = true
    }
  }

  /** Hentak: a shockwave from the player along the view; everything in its cone is shoved away. */
  function hentak(strength: number, t: number): void {
    const fwd = camera.getWorldDirection(new THREE.Vector3())
    const shoved = shockwave(world, camera.position, fwd, strength, t)
    const flat = fwd.clone().setY(0).normalize()
    director?.cone(camera.position, flat, 22, 0.6, 'push', strength, t)
    shockFx.spawn(camera.position, fwd.setY(0).normalize(), strength)
    uses.push++
    castSpell('push', t)
    tutEvent('push')
    const tallest = shoved.filter((h) => h.torn).reduce((a, h) => (h.size > (a?.size ?? 0) ? h : a), null as (typeof shoved)[number] | null)
    if (tallest) bigFall(tallest.point, tallest.size, t)
    for (const h of shoved) {
      scored(h.size, t, h.kind, 'push')
      wrecked(h.kind, h.point, h.size, t)
      dust.spawn(h.point, Math.min(10, 3 + Math.round(h.size / 3)), Math.min(6, 1 + h.size * 0.2))
    }
    shake.kick(0.6 + 0.8 * strength)
    overlay.flashScreen(0.2 + 0.3 * strength)
    overlay.pulseCam(1)
    rippleAge = 0
    rippleAt = new THREE.Vector2(0.5, 0.5)
    holeFovKick = Math.max(holeFovKick, 7 * strength)
    sound?.impact(true)
    if (shoved.length > 0) {
      sound?.collapse(10 + 25 * strength)
      obstacles = obstacleBoxes(world.objects)
      shadowDirty = true
    }
  }

  /** Mantra Ganda: the thing just let go of is launched along the view as a wrecking projectile. */
  function mantraGanda(strength: number, t: number): void {
    const fwd = camera.getWorldDirection(new THREE.Vector3())
    const obj = liftCombo.launch(world, fwd, strength, t)
    if (!obj) return
    markOffering(obj.mesh, t)
    uses.push++
    castSpell('combo', t)
    shockFx.spawn(camera.position, fwd.setY(0).normalize(), 0.5 * strength)
    shake.kick(0.5 + 0.5 * strength)
    overlay.flashScreen(0.35 + 0.25 * strength)
    overlay.pulseCam(1)
    holeFovKick = Math.max(holeFovKick, 5 * strength)
    sound?.whoosh(3)
    sound?.impact(true)
  }

  /** What the launched thing smashes into: double points, dust and a rumble. */
  function comboHits(t: number): void {
    const hits = liftCombo.update(world, t)
    if (hits.length === 0) return
    for (const h of hits) {
      scored(h.size * 2, t, h.kind, 'combo')
      wrecked(h.kind, h.point, h.size, t)
      dust.spawn(h.point, Math.min(10, 3 + Math.round(h.size / 3)), Math.min(6, 1 + h.size * 0.2))
    }
    const biggest = hits.reduce((a, h) => (h.size > a.size ? h : a))
    director?.blast(biggest.point, 4, 'combo', 1, t)
    if (biggest.torn) bigFall(biggest.point, biggest.size, t)
    shake.kick(Math.min(0.8, 0.2 + biggest.size / 40))
    sound?.impact(true)
    sound?.collapse(Math.min(40, 8 + biggest.size))
    obstacles = obstacleBoxes(world.objects)
    shadowDirty = true
  }

  // Lluvia Astral (the ultimate): a meter filled by points, cast with both palms open; meteors rain on the city ahead.
  const astral = new AstralMeter()
  if (training) astral.add(Infinity)
  // Training targets: each slot of the plaza gets a fresh target a few seconds after its own falls.
  const arenaSlots = training ? arenaLayout() : null
  const slotTargets = training ? env.objects.filter((o) => typeof o.mesh.userData.arena === 'string') : []
  const refill = new Refill(slotTargets.length)
  function refillArena(t: number): void {
    if (!arenaSlots) return
    const standing = slotTargets.map((o) => !o.dynamic && o.mesh.parent !== null && world.objects.includes(o))
    let added = false
    for (const i of refill.update(t, standing)) {
      const slot = arenaSlots[i]
      // Never drop a target onto the player.
      if (Math.hypot(slot.x - mover.x, slot.z - mover.z) < 3) continue
      const o = arenaTarget(slot)
      scene.add(o.mesh)
      physics.addStatic(o.mesh)
      world.objects.push(o)
      slotTargets[i] = o
      dust.spawn(o.mesh.position.clone(), 8, 2.5)
      added = true
    }
    if (added) {
      obstacles = obstacleBoxes(world.objects)
      shadowDirty = true
    }
  }
  const twoPalms = new TwoPalms()
  /** Play time (s) that stops while paused, so meteors do not all land at once after the pause menu. */
  let playT = 0
  /** The current Lluvia Astral: when it was cast (play time), when its last meteor lands, runes still to open. */
  let lluvia: { at: number; end: number; runes: Portal[] } | null = null
  function lluviaAstral(t: number): void {
    if (!astral.spend()) return
    // The training room keeps the meter full so the cast can be practised again and again.
    if (training) astral.add(Infinity)
    lessonEvent('astral')
    castSpell('astral', t)
    const fwd = camera.getWorldDirection(new THREE.Vector3())
    const plan = planMeteors(camera.position, fwd, Math.random)
    // Rune circles open one after another across the sky beyond the targets; each meteor streaks out of its own rune.
    const { portals, from } = meteorPortals(plan, camera.position)
    lluvia = { at: playT, end: playT + rainEnd(plan), runes: [...portals] }
    meteors.launch(plan, playT, camera.position, from)
    // The summoning: light gathers into the hands and climbs to the big rune (seen from outside in the cutscene).
    const hands = hand.joint(9).getWorldPosition(new THREE.Vector3())
    if (cutsOn) {
      playCut(lluviaShots(eyeNow(), facing()))
      figure.show(eyeNow(), facing(), 1)
      hands.copy(figure.hands())
    } else if (offHand.group.visible) hands.lerp(offHand.joint(9).getWorldPosition(tipB), 0.5)
    else hands.copy(camera.position).addScaledVector(fwd, 0.5).add(new THREE.Vector3(0, -0.2, 0))
    const big = portals.find((p) => p.big) ?? portals[0]
    meteors.summon(hands, big.at, playT)
    overlay.flashScreen(0.35)
    shake.kick(0.6)
    slowmo.burst(0.8, 0.3)
    holeFovKick = Math.max(holeFovKick, 6)
    sound?.astralSummon()
    sound?.ready()
  }

  /** Lluvia Astral's timeline: open its runes on time, keep the sky dark until it is over. */
  function lluviaTick(): void {
    if (!lluvia) {
      env.atmosphere.dread = 0
      return
    }
    const since = playT - lluvia.at
    for (let i = lluvia.runes.length - 1; i >= 0; i--) {
      const p = lluvia.runes[i]
      if (since < p.open) continue
      skyRunes.spawn(p.at, p.face, camera.position.clone().sub(p.at).normalize(), camera, Math.max(0.3, p.life - p.open))
      sound?.runeBoom(p.big ? 80 : 40)
      lluvia.runes.splice(i, 1)
    }
    env.atmosphere.dread = lluviaDread(since, lluvia.end - lluvia.at)
    if (since > lluvia.end - lluvia.at + 4) lluvia = null
  }

  /** Where an orb aimed at screen point `aim` lands, and whether something breakable is there. */
  function grietaGoal(aim: Vec2): { to: THREE.Vector3; hot: boolean } {
    camera.updateMatrixWorld()
    const eye = camera.getWorldPosition(new THREE.Vector3())
    const dir = new THREE.Vector3(aim.x, aim.y, 0.5).unproject(camera).sub(eye).normalize()
    const hit = findHit(camera, aim, world.objects, GRIETA_REACH)
    return { to: grietaTarget(eye, dir, hit ? hit.point.distanceTo(eye) : null), hot: hit?.target.cuttable === true && hit.target.mesh.userData.kind !== 'ground' }
  }
  // Grieta Abisal (6): an orb grown between both hands, hurled where the hands hold it on screen.
  function throwGrieta(size: number, t: number, aim: Vec2): void {
    const to = grietaGoal(aim).to
    const from = orbAt.lengthSq() > 0 ? orbAt.clone() : camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 0.4)
    grietaFx.launch(from, to, size)
    uses.grieta++
    castSpell('grieta', t)
    tutEvent('grieta')
    shake.kick(0.4 + 0.4 * size)
    overlay.pulseCam(1)
    holeFovKick = Math.max(holeFovKick, 4 * size)
    sound?.grietaCharge(null)
    sound?.grietaRelease(size)
  }
  /** Orbs in flight: the rush-in as one reaches its target, then the blast that tears and throws what is around. */
  function grietaHits(dt: number, t: number): void {
    grietaFx.setViewHeight(renderer.domElement.height)
    const { pulls, blasts } = grietaFx.update(dt, t)
    for (const p of pulls) sound?.grietaPull(p.size)
    for (const { at, size } of blasts) {
      const dist = camera.position.distanceTo(at)
      // Grand up close, gentler far away, and always over quickly so the next aim is clear.
      const near = Math.max(0.2, 1 - dist / 120)
      const hits = meteorStrike(world, at, t, grietaRadius(size))
      director?.blast(at, grietaRadius(size), 'grieta', 0.6 + 0.8 * size, t)
      let biggest = hits[0]
      for (const h of hits) {
        scored(h.size, t, h.kind, 'grieta')
        wrecked(h.kind, h.point, h.size, t)
        if (h.size > biggest.size) biggest = h
      }
      mission({ type: 'grieta', things: hits.length })
      gunFx.impact(at.clone(), new THREE.Vector3(0, 1, 0), true, true)
      // Dust kept light: the view clears quickly for the next aim.
      dust.spawn(at.clone().setY(0), 8 + Math.round(8 * size), 3 + 4 * size)
      debris.spawn(at, new THREE.Color(0x6a6058), 14 + Math.round(20 * size))
      shake.kick(Math.min(1.2, Math.max(0.15, (0.5 + 0.9 * size) * near)))
      overlay.flashScreen(Math.min(0.55, (0.2 + 0.4 * size) * near), 'fire')
      holeFovKick = Math.max(holeFovKick, (3 + 5 * size) * near)
      // The air ripples out from the blast, if it is on screen.
      const lens = screenLens(camera, at, 1)
      if (lens && dist < 90) {
        rippleAt = lens.center
        rippleAge = 0
      }
      sound?.grietaBlast(size, dist)
      if (biggest) sound?.collapse(Math.min(40, 8 + biggest.size), 0.25)
      if (biggest) bigFall(biggest.point, biggest.size, t)
      if (hits.length) {
        obstacles = obstacleBoxes(world.objects)
        shadowDirty = true
      }
    }
  }
  /** Lightning hit the top of a building at `top`: it and what stands next to it are thrown down. */
  function lightningStrike(top: THREE.Vector3): void {
    const ground = top.clone().setY(0)
    const hits = meteorStrike(world, ground, frameT, LIGHTNING_RADIUS)
    director?.blast(ground, LIGHTNING_RADIUS, 'storm', 1, frameT)
    let biggest = hits[0]
    for (const h of hits) {
      scored(h.size, frameT, h.kind, 'storm')
      wrecked(h.kind, h.point, h.size, frameT)
      if (h.size > biggest.size) biggest = h
    }
    dust.spawn(ground, 10, 6)
    debris.spawn(top, new THREE.Color(0x6a6058), 14)
    shake.kick(Math.max(0.2, 0.6 - camera.position.distanceTo(ground) / 200))
    overlay.flashScreen(0.35)
    if (biggest) sound?.collapse(Math.min(40, 10 + biggest.size), 0.2)
    if (hits.length) {
      obstacles = obstacleBoxes(world.objects)
      shadowDirty = true
    }
  }

  /** Meteors setting off (their whistle) and hitting the ground this frame: tear and throw what stands there. */
  function meteorHits(t: number, dt: number): void {
    meteors.setViewHeight(renderer.domElement.height)
    const { started, landed } = meteors.update(playT, dt)
    for (const m of started) sound?.meteorWhistle(camera.position.distanceTo(m.at), m.big ? BIG_FALL_S : FALL_S, m.big)
    for (const { at, big } of landed) {
      const hits = meteorStrike(world, at, t, big ? FINALE_RADIUS : undefined)
      director?.blast(at, big ? FINALE_RADIUS : METEOR_RADIUS, 'astral', big ? 2.5 : 1, t)
      let biggest = hits[0]
      for (const h of hits) {
        scored(h.size, t, h.kind, 'astral')
        wrecked(h.kind, h.point, h.size, t)
        if (h.size > biggest.size) biggest = h
      }
      const dist = camera.position.distanceTo(at)
      // Near hits shake hard, far ones barely; the finale shakes most but briefly.
      const near = Math.max(0, 1 - dist / 130)
      meteors.impact(at, big, playT)
      gunFx.impact(at.clone().setY(0.5), new THREE.Vector3(0, 1, 0), true, true)
      dust.spawn(at, big ? 18 : 12, big ? 10 : 7)
      debris.spawn(at.clone().setY(1), new THREE.Color(0x4a4048), big ? 50 : 18)
      shake.kick(big ? 0.7 + 0.8 * near : 0.12 + 0.6 * near * near)
      overlay.flashScreen(big ? 0.45 : 0.08 + 0.18 * near, 'fire')
      if (big) {
        overlay.lightSweep()
        holeFovKick = Math.max(holeFovKick, 7)
      }
      sound?.meteorBlast(big, dist)
      sound?.collapse(Math.min(40, 14 + (biggest?.size ?? 0)))
      if (biggest) bigFall(biggest.point, biggest.size, t)
      if (hits.length) {
        obstacles = obstacleBoxes(world.objects)
        shadowDirty = true
      }
    }
  }

  const prof = new FrameProfiler()
  let worstGap = 0
  // ---- Mode Cerita ----
  const storyProg = story ? loadStory(store) : null
  const goals = story && !story.epilogue ? new StoryGoals(story.goal) : null
  const cues = story ? new EcoCues(story) : null
  const ecoLine = story ? new EcoLine() : null
  let storyCombo = 0
  let storyDone = false
  const say = (l: Line) => tx(l.id, l.en)
  const chapterName = (id: number) => (id === 5 ? tx('Epilog', 'Epilogue') : tx(`Babak ${id}`, `Chapter ${id}`))
  function ecoSay(cue: EcoCue): void {
    const l = cues?.fire(cue)
    if (l) {
      const text = say(l)
      sound?.ready()
      // Spoken too, unless a cutscene is talking; the bubble then stays until he has finished.
      const voiced = !cut.active && narrator.enabled && narrator.available
      ecoLine?.say(text, voiced ? 20000 : 3800)
      if (voiced) narrator.say(text, () => ecoLine?.say(text, 900))
    }
  }
  /** Every half second: Eco's cues on how far the city is gone, the guards, and the goals. */
  function storyTick(): void {
    if (!story || storyDone) return
    if (ratio >= 0.25) ecoSay('ratio25')
    if (ratio >= 0.5) ecoSay('ratio50')
    if (guardsChapter && !guardsOn && ratio >= GUARDS_AT) {
      guardsOn = true
      director?.show(true)
      ecoSay('guards')
    }
    if (!goals) return
    const total = GUARD_WAVES[0].spawns.length
    const g = goals.update({
      ratio,
      combo: storyCombo,
      guards: guardsChapter ? { down: guardsWon ? total : Math.min(total, director?.defeated ?? 0), total } : null,
      battle: story.goal.battle && director ? { wave: director.wave, total: director.battle.runner.total, won: director.battle.over === 'won' } : null,
    })
    overlay.setMissions(
      g.parts.map((p) => ({ id: p.id, text: (p.done ? '✓ ' : '') + say(p.text), progress: p.progress, goal: p.goal, unit: p.unit })),
      0,
      0,
      `${chapterName(story.id)} · ${say(story.title)}`,
    )
    // The battle chapter ends through the battle (with its pause after the last blow).
    if (g.done && !story.goal.battle) finishChapter()
  }
  /** Stop the world behind a card. */
  const holdStill = () => {
    paused = true
    freeze()
  }
  function storyOpening(): void {
    if (!story) return
    const eco = (lines: Line[], title: { title: string; sub?: string } | null, back: boolean) => dialogueShots(eyeNow(), facing(), title, lines.map(say), ECO, back)
    if (story.epilogue) {
      playCut(eco(story.opening, { title: chapterName(5), sub: say(story.title) }, false), () => void epilogueChoice())
      return
    }
    const opening = eco(story.opening, { title: chapterName(story.id), sub: say(story.title) }, true)
    if (story.id === 1) {
      markStorySeen(store)
      playCut(storyShots(eyeNow(), facing()), () => playCut(opening))
    } else playCut(opening)
  }
  /** The chapter's goals are met (or its battle won): closing words, save, the card with what was freed. */
  function finishChapter(): void {
    if (!story || !storyProg || storyDone) return
    storyDone = true
    resultsShown = true
    ecoLine?.hide()
    overlay.setMissions(null)
    const id = story.id
    completeChapter(storyProg, id, score)
    saveStory(store, storyProg)
    saveLife(store, life)
    checkBadges(performance.now() / 1000)
    const card = () => {
      holdStill()
      const next = id < 4 ? CHAPTERS[id] : CHAPTERS[4]
      showCard({
        kicker: tx(`${chapterName(id)} selesai`, `${chapterName(id)} complete`),
        title: say(story.title),
        unlocks: story.unlocks.map(unlockLabel),
        stats: [
          { label: tx('Skor', 'Score'), value: fmt(score) },
          { label: tx('Hancur', 'Destroyed'), value: `${Math.round(ratio * 100)}%` },
          { label: tx('Combo terbaik', 'Best combo'), value: `×${storyCombo}` },
        ],
        buttons: [
          { label: `${tx('Lanjut', 'Continue')}: ${chapterName(next.id)} · ${say(next.title)}`, act: () => hooks.startMode({ kind: 'story', chapter: next.id, difficulty: storyMode?.difficulty ?? 'normal' }) },
          { label: tx('Ulangi babak', 'Replay chapter'), act: () => hooks.restart() },
          { label: tx('Menu utama', 'Main menu'), act: () => hooks.toTitle() },
        ],
      })
    }
    if (story.closing.length) playCut(dialogueShots(eyeNow(), facing(), null, story.closing.map(say), ECO, false), card)
    else card()
  }
  /** Fallen in a fight: try the chapter again or leave. */
  function failChapter(): void {
    if (!story) return
    storyDone = true
    ecoLine?.say(tx('Bangun… kita coba lagi.', "Get up… let's try again."))
    holdStill()
    showCard({
      kicker: `${chapterName(story.id)} · ${say(story.title)}`,
      title: tx('Kamu tumbang', 'You have fallen'),
      text: director ? tx(`Gelombang ${director.wave} · ${director.defeated} musuh dikalahkan`, `Wave ${director.wave} · ${director.defeated} enemies defeated`) : undefined,
      buttons: [
        { label: tx('Ulangi babak', 'Retry chapter'), act: () => hooks.restart() },
        { label: tx('Menu utama', 'Main menu'), act: () => hooks.toTitle() },
      ],
    })
  }
  /** The epilogue: the player chooses, the ending plays, the story is done. */
  async function epilogueChoice(): Promise<void> {
    if (!storyProg) return
    holdStill()
    const pick = (await showChoice(tx('Epilog', 'Epilogue'), tx('Apa pilihanmu?', 'What do you choose?'), [
      { key: 'free', title: say(ENDINGS.free.title), text: say(ENDINGS.free.blurb) },
      { key: 'seal', title: say(ENDINGS.seal.title), text: say(ENDINGS.seal.blurb) },
    ])) as Ending
    paused = false
    unfreeze()
    chooseEnding(storyProg, pick)
    saveStory(store, storyProg)
    // The sky answers: rune light everywhere (free) or a calm white flash as the seal closes.
    const ahead = eyeNow().addScaledVector(facing(), 40)
    if (pick === 'free') {
      for (let i = 0; i < 7; i++) runes.spawn(ahead.clone().add(new THREE.Vector3((i - 3) * 9, 18 + (i % 3) * 6, (i % 2) * 8)), 6 + (i % 3) * 2, new THREE.Vector3(0, -1, 0), camera)
      overlay.flashScreen(0.6, 'fire')
      sound?.runeBoom(30)
    } else {
      overlay.flashScreen(0.9)
      sound?.ready()
    }
    playCut(dialogueShots(eyeNow(), facing(), { title: tx('Akhir', 'The End'), sub: say(ENDINGS[pick].title) }, ENDINGS[pick].lines.map(say), ECO, true), () => {
      nextBadgeCheck = 0
      checkBadges(performance.now() / 1000)
      holdStill()
      const total = Object.values(storyProg.scores).reduce((a, v) => a + (v ?? 0), 0)
      showCard({
        kicker: tx('Tamat', 'The End'),
        title: say(ENDINGS[pick].title),
        text: tx('Terima kasih sudah memainkan Mode Cerita "Segel Kota".', 'Thank you for playing the "Sealed Cities" story.'),
        stats: [
          { label: tx('Babak selesai', 'Chapters'), value: `${storyProg.cleared.filter((c) => c <= 4).length}/4` },
          { label: tx('Skor cerita', 'Story score'), value: fmt(total) },
          { label: tx('Ending dilihat', 'Endings seen'), value: `${storyProg.endings.length}/2` },
        ],
        buttons: [
          { label: tx('Menu utama', 'Main menu'), act: () => hooks.toTitle() },
          { label: tx('Pilih ending lain', 'Choose another ending'), act: () => hooks.restart() },
        ],
      })
    })
  }

  const frame = (now: number) => {
    if (paused) {
      // Frozen: the last frame stays on screen; no tracking, physics or time passing.
      last = fpsWindow = now
      return
    }
    if (photo) {
      photoFrame(now)
      return
    }
    prof.frameStart()
    worstGap = Math.max(worstGap, now - last)
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    const t = now / 1000
    frameT = t
    runStats.tick(dt)
    life.tick(dt)
    playT += dt
    if (rainbow) applyStyle(style, null, t)
    let cutThisFrame = false
    // Timed challenge: 3-2-1, then the clock runs (held while calibrating); time up ends the run.
    if (clock && !calibrator && !cut.active) {
      const ev = clock.update(dt)
      if (ev.say) {
        overlay.showCountdown(ev.say)
        sound?.ready()
      }
      overlay.setTimer(formatTimer(clock.remaining), clock.warning)
      if (ev.ended) {
        overlay.showBanner(null)
        sound?.ready()
        endGame(true)
        if (!cut.active) return
      }
    }
    /** Skills are off while calibrating and outside a challenge's running time. */
    const blocked = calibrator !== null || (clock !== null && !clock.live) || cut.active
    stormLive = !blocked

    moveBody(dt, t, !blocked)
    camera.updateMatrixWorld()
    const jitter = shake.offset(dt)

    prof.mark('game')
    const result = tracker.detect(video, now)
    prof.mark('deteksi')
    if (tracker.frameId !== lastFrameId) {
      lastFrameId = tracker.frameId
      trackFrames++
      const trackDt = Math.min(0.2, t - lastTrackT)
      lastTrackT = t
      if (result) {
        smoothed = smoother.smooth(result.landmarks, t)
        handedness = result.handedness
        if (skill === 'gun') signActive = gunSign.update(isGunSign(smoothed, gestureLabel(result.handedness, playHand), thresholds), t)
      }
      // Slice: join thumb + index (right hand) to draw a line, let go to cut along it.
      let stroke = null as ReturnType<PinchCut['push']> | null
      if (skill !== 'slice' || blocked || (result && !acceptsHand(result.handedness, playHand))) pinch.cancel()
      else stroke = pinch.push(result && smoothed ? pinchRatio(smoothed) : null, result && smoothed ? pinchPoint(smoothed) : null, t)
      if (skill === 'slice') {
        if (stroke?.drawing && !signActive) sound?.ready()
        signActive = !!stroke?.drawing
      }
      // Black hole gesture: charge with an open palm (skill 3), collapse with a fist (any skill).
      const pose = result && smoothed ? handPose(smoothed, gestureLabel(result.handedness, playHand), thresholds) : null
      // A fist skips a cutscene.
      if (cut.active && fistSkip.push(pose, playT)) cut.skip(playT)
      // Lluvia Astral: both palms open while its meter is full (the Vacío does not charge meanwhile).
      const poses = tracker.all.map((h) => palmPose(h.landmarks, thresholds))
      // Grieta Abisal (skill 6) owns two open palms: Lluvia Astral waits for another skill.
      const astralOn = astral.ready && skill !== 'grieta' && lluviaOk
      const twoUp = astralOn && poses.length >= 2
      if (twoPalms.push(skill === 'grieta' ? [] : poses, astralOn && !blocked, trackDt)) lluviaAstral(t)
      hole = caster.push(pose, t, skill === 'hole' && !blocked && !twoUp)
      if (skill === 'hole') signActive = hole.phase === 'charging'
      if (hole.event === 'spawn') {
        const at = holeSpot(camera, smoothed ? toScreen(smoothed[9]) : { x: 0, y: 0 })
        field.spawn(at, t)
        holeBuildings = 0
        holeFx.open(at)
        sound?.startHole()
        overlay.flashScreen(0.6)
        overlay.pulseCam(1)
        shake.kick(1.4)
        slowmo.burst()
        holeFovKick = 8
        uses.hole++
        castSpell('hole', t)
        tutEvent('hole-open')
      }
      if (hole.event === 'collapse') {
        holeFx.close()
        tutEvent('hole-blast')
        sound?.stopHole(true, IMPLODE_S)
        blastAt = t + IMPLODE_S
        holeFovKick = -6
      }
      if (calibrator && !cut.active) {
        const st = calibrator.feed(result && acceptsHand(result.handedness, playHand) && smoothed ? fingerRatios(smoothed) : null, t)
        if (st.phase === 'collecting') {
          overlay.showBanner(calibrateText(), st.progress)
        } else if (st.phase === 'done') {
          thresholds = st.thresholds
          overlay.setThresholds(thresholds)
          try {
            localStorage.setItem(CALIBRATION_KEY, JSON.stringify(thresholds))
          } catch {
            /* storage unavailable: keep for this session */
          }
          overlay.showBanner(tx('Kalibrasi tersimpan. Selamat menebas!', 'Calibration saved. Happy slicing!'), undefined, 2500)
          calibrator = null
        } else {
          overlay.showBanner(tx('Sign belum jelas. Tekan C untuk mencoba lagi.', 'Sign not clear yet. Press C to try again.'), undefined, 3500)
          calibrator = null
        }
        signActive = false
      }
      // Brief dropouts (motion blur) keep the last hand on screen; longer ones reset.
      shown = hold.update(result ? smoothed : null, t)
      pair = twoHands.update(tracker.all, playHand, t)
      // Grieta Abisal: join both palms, pull apart to grow the orb, push both forward to throw it.
      const twoOpen = bothHands(pair) && palmPose(pair.play, thresholds) !== 'fist' && palmPose(pair.off, thresholds) !== 'fist'
      const span = bothHands(pair) ? (handScale(pair.play) + handScale(pair.off)) / 2 : 0
      // Aim: where the orb is between the hands on screen, as it was just before the push.
      grietaAimNow = bothHands(pair) ? grietaAim(pair.play, pair.off) : null
      if (grietaAimNow) grietaAims.push(grietaAimNow, t)
      const wasGrowing = grieta.phase === 'growing'
      const thrown = grieta.push({ gap: handGap(pair), open: twoOpen, scale: span }, t, skill === 'grieta' && !blocked)
      // The orb went out without being thrown (hands lost, skill changed): a soft fizzle.
      if (wasGrowing && !thrown && grieta.phase === 'idle') sound?.grietaFizzle()
      if (skill === 'grieta') signActive = grieta.phase !== 'idle'
      if (thrown) throwGrieta(thrown.size, t, grietaAims.before(t, AIM_LEAD_S) ?? grietaAimNow ?? { x: 0, y: 0 })
      if (thrown || grieta.phase === 'idle') grietaAims.clear()
      grietaShot = grieta.phase === 'growing' && grietaAimNow ? grietaGoal(grietaAimNow) : null
      if (hold.lost()) {
        smoother.reset()
        smoothed = null
        signActive = false
        pinch.cancel()
        stroke = null
      }
      // Angkat: pinch over a thing to hold it; let go to throw (a brief dropout keeps holding).
      let g: HoldState | null = null
      if (skill !== 'lift' || blocked || hold.lost() || (result && !acceptsHand(result.handedness, playHand))) g = grip.push(null, null, t)
      else if (result && smoothed) g = grip.push(pinchRatio(smoothed), pinchPoint(smoothed), t)
      const foe = g?.grabbed && g.at && !tk.held ? (director?.grabAt(g.at, camera) ?? null) : null
      if (foe) {
        heldNpc = foe
        uses.lift++
        castSpell('lift', t)
        sound?.ready()
        overlay.pulseCam(0.6)
      } else if (g?.grabbed && g.at) {
        const hit = findHit(camera, g.at, world.objects, GRAB_RANGE)
        const got = hit ? tk.grab(hit.target, hit.point, camera.position) : null
        if (hit && got) {
          uses.lift++
          castSpell('lift', t)
          sound?.ready()
          overlay.pulseCam(0.6)
          if (got.torn) {
            scored(got.size, t, String(hit.target.mesh.userData.kind ?? 'piece'), 'lift')
            wrecked(String(hit.target.mesh.userData.kind ?? 'piece'), hit.point, got.size, t)
            dust.spawn(hit.point.clone().setY(0), 6, Math.min(5, 1 + got.size * 0.15))
            shake.kick(Math.min(0.6, got.size / 40))
            obstacles = obstacleBoxes(world.objects)
            shadowDirty = true
          }
        }
      }
      if (g?.holding && g.at) liftAim = g.at
      if (heldNpc && !director?.isHeld(heldNpc)) heldNpc = null
      if (heldNpc && g?.holding && g.at) director?.holdAt(heldNpc, g.at, camera)
      if (heldNpc && (g?.released || !g)) {
        director?.throwHeld(heldNpc, camera)
        heldNpc = null
        tutEvent('lift-throw')
        sound?.whoosh(1.5)
      }
      if (g?.released && tk.held) {
        const thrown = tk.release(t)
        if (thrown) markOffering(thrown.mesh, t)
        liftCombo.thrown(thrown, t)
        tutEvent('lift-throw')
        sound?.whoosh(1.5)
      }
      if (skill === 'lift') signActive = tk.held !== null || heldNpc !== null
      // Hentak: an open palm pushed quickly toward the webcam.
      // In Alzar Lumen a push only counts just after letting go: the Mantra Ganda combo.
      const pushing = skill === 'push' || (skill === 'lift' && liftCombo.ready(t))
      const pushed = pushing && !blocked && result && smoothed ? palmPush.push(pose, handScale(smoothed), t) : palmPush.push(null, 0, t)
      if (skill === 'push') signActive = pose === 'open' && !blocked
      if (pushed && skill === 'lift') mantraGanda(pushed.strength, t)
      else if (pushed) hentak(pushed.strength, t)
      const tip = result && smoothed ? toScreen(smoothed[8]) : null
      blade.push(tip, t, false)
      const swipe = stroke?.cut ?? null
      overlay.setCutLine(stroke?.drawing ? stroke.from : null, stroke?.drawing ? stroke.to : null)
      const shot = gun.push(tip, t, skill === 'gun' && !blocked && !!result && signActive)
      if (shot) fire(shot.aim)
      if (swipe) {
        sound?.whoosh(swipe.speed)
        prof.mark('tracking')
        let biggest = 0
        let biggestFace = 0
        let things = 0
        const cut = applySwipe(world, swipe, camera, t, (c) => {
          things++
          debris.spawn(c.point, c.color, Math.min(24, 8 + Math.round(c.size / 3)))
          dust.spawn(c.point, 4, Math.min(3, 0.8 + c.size / 20))
          if (c.kind === 'tree') leaves.spawn(c.point, 30, 1.6)
          scored(c.size, t, c.kind, 'slice')
          wrecked(c.kind, c.point, c.size, t)
          if (c.size > biggest) {
            biggestAt.copy(c.point)
            biggestNormal.copy(c.normal)
            biggestFace = c.radius
          }
          biggest = Math.max(biggest, c.size)
        })
        const foes = director?.slice(swipe.from, swipe.to, camera, t) ?? 0
        if (foes > 0) {
          sound?.hit(foes)
          shake.kick(0.3)
          if (cut === 0) {
            uses.slice++
            castSpell('slice', t)
            tutEvent('slice')
            slowmo.burst()
          }
        }
        if (things > 0) mission({ type: 'cut', things })
        if (cut > 0) {
          uses.slice++
          castSpell('slice', t)
          tutEvent('slice')
          bigFall(biggestAt, biggest, t)
          cutThisFrame = true
          runes.spawn(biggestAt, biggestFace, biggestNormal, camera)
          slowmo.burst()
          sound?.runeBoom(biggest)
          overlay.flashScreen(Math.min(0.55, 0.2 + biggest / 80))
          overlay.pulseCam(0.4 + biggest / 40)
          obstacles = obstacleBoxes(world.objects)
          sound?.hit(cut)
          shake.kick(Math.min(1, 0.4 + biggest / 60))
        }
        overlay.addSlash(swipe.from, swipe.to, now)
        prof.mark('potong')
      }
      // Angkat shows what it would pick up (or what it holds).
      const hover = skill === 'lift' && !tk.held && smoothed ? findHit(camera, pinchPoint(smoothed), world.objects, GRAB_RANGE) : null
      const canLift = hover && hover.target.cuttable && hover.target.mesh.userData.kind !== 'ground' ? [hover.target.mesh] : []
      highlighter.set(
        signActive && skill === 'slice' ? inReach(camera, world.objects).map((o) => o.mesh) : skill === 'lift' ? (tk.held ? [tk.held.mesh] : canLift) : [],
      )
      const aiming = skill === 'gun' && signActive && tip ? tip : null
      if (grietaShot && grietaAimNow) overlay.drawCrosshair(grietaAimNow, grietaShot.hot)
      else overlay.drawCrosshair(aiming, !!aiming && findHit(camera, aiming, world.objects, GUN_RANGE)?.target.cuttable === true)
      const handSeen = !shown ? 'none' : handedness === 'Left' ? 'left' : 'right'
      const astralHint = twoPalms.progress > 0 ? twoPalms.progress : astral.ready && lluviaOk && !blocked && skill !== 'grieta' ? ('ready' as const) : undefined
      // The training room keeps the meter full: its reminder would drown the skill hints, so it waits for two hands.
      const astralShown = training && tracker.all.length < 2 && twoPalms.progress === 0 ? undefined : astralHint
      overlay.showHint(hintFor({ hand: handSeen, sign: signActive, cuts: uses[skill], calibrating: calibrator !== null, skill, hole, playHand, astral: astralShown, handsSeen: tracker.all.length, grieta: grieta.phase === 'idle' && grieta.readiness(t) < 1 ? 'cooldown' : grieta.phase }))
      overlay.setAstral(astral.fill, astral.ready, twoPalms.progress)
      overlay.setCamStatus(camStatus({ hand: handSeen, sign: signActive, skill, calibrating: calibrator !== null, hole, playHand }))
      overlay.drawHand(result, signActive, playHand, tracker.all.find((h) => h !== result) ?? null)
      showTraining(t, result && acceptsHand(result.handedness, playHand) ? smoothed : null)
    }

    prof.mark('tracking')
    hand.update(shown, shown ? toScreen(shown[8]) : { x: 0, y: 0 }, camera, signActive)
    const off = offShown()
    offHand.mirrored = (pair.offHandedness ?? (playHand === 'left' ? 'Right' : 'Left')) === 'Left'
    // Both hands' fingertips glow while a Grieta orb is held.
    offHand.update(off, off ? toScreen(off[8]) : { x: 0, y: 0 }, camera, skill === 'grieta' && signActive)
    // The Grieta orb sits between the two palms, a little in front of them.
    if (grieta.phase !== 'idle' && shown && off) {
      hand.joint(9).getWorldPosition(orbAt)
      orbAt.lerp(offHand.joint(9).getWorldPosition(tipB), 0.5)
      orbAt.addScaledVector(camera.getWorldDirection(orbFwd), 0.03)
      for (let i = 0; i < 5; i++) {
        hand.joint(TIP_IDS[i]).getWorldPosition(orbTips[i])
        offHand.joint(TIP_IDS[i]).getWorldPosition(orbTips[i + 5])
      }
      grietaFx.hold(orbAt, Math.max(0.05, grieta.size), t, orbTips)
      grietaFx.aim(grietaShot ? orbAt : null, grietaShot?.to ?? orbAt, grietaRadius(grieta.size), t)
      sound?.grietaCharge(Math.max(0.05, grieta.size))
    } else {
      grietaFx.hold(null, 0, t)
      grietaFx.aim(null, orbAt, 0, t)
      sound?.grietaCharge(null)
    }
    if (features.skillMeter) {
      const gr = gun.readiness(t)
      const pr = palmPush.readiness(t)
      overlay.setSkillMeters({
        gun: gr < 1 ? { fill: gr, state: 'cooldown' } : null,
        push: pr < 1 ? { fill: pr, state: 'cooldown' } : null,
        hole: hole.phase === 'charging' ? { fill: hole.progress, state: 'charging' } : hole.phase === 'active' ? { fill: 1, state: 'holding' } : null,
        lift: tk.held ? { fill: 1, state: 'holding' } : null,
        grieta: grieta.readiness(t) < 1 ? { fill: grieta.readiness(t), state: 'cooldown' } : grieta.phase === 'growing' ? { fill: grieta.size, state: 'charging' } : null,
      })
    }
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
    energy.update(bladeTarget(blade.points(t), false, false, energy.angle, camera.aspect), bladeAt, camera, dt)
    // World time: slowed while a cut line is drawn, frozen for a beat when it lands.
    const k = slowmo.update(dt, skill === 'slice' && signActive)
    const cs = cine.update(t)
    const wdt = dt * Math.min(k, cs.timeScale)
    // Black hole pressure: charge riser and rumble, then a throbbing dark vignette while it is open.
    const charging = hole.phase === 'charging'
    // The seed grows right where the hole will open, out in the city (never inside the hand).
    holeFx.setCharge(charging && shown && smoothed ? holeSpot(camera, toScreen(smoothed[9])) : null, hole.progress)
    sound?.holeCharge(charging ? hole.progress : null)
    let edge = (1 - k) / 0.75
    if (charging) {
      edge = Math.max(edge, hole.progress ** 1.5 * 0.85)
      shake.rumble(hole.progress ** 2 * 0.8)
    }
    if (field.active) {
      const near = Math.max(0, 1 - camera.position.distanceTo(field.center) / 70)
      edge = Math.max(edge, 0.45 + 0.15 * Math.sin(t * Math.PI * 2.8) + 0.3 * near)
      shake.rumble(0.3 + 0.7 * near)
    }
    overlay.setSlowMo(edge)
    if (t >= blastAt) {
      // The implosion is over: blow out what is still caught.
      blastAt = Infinity
      const boost = field.blastBoost
      director?.blast(field.center, 12, 'hole', boost, t)
      const blast = field.collapse(t)
      overlay.flashScreen(1)
      shake.kick(2.5 * boost)
      // Ofrenda al Vacío: a heavier hole also tears loose what stands around it.
      for (const h of blast.torn) {
        scored(h.size, t, h.kind, 'hole')
        holeKnock(h.kind)
        wrecked(h.kind, h.point, h.size, t)
        dust.spawn(h.point, Math.min(12, 3 + Math.round(h.size / 3)), Math.min(6, 1 + h.size * 0.2))
      }
      mission({ type: 'hole', buildings: holeBuildings })
      const biggestTorn = blast.torn.reduce((a, h) => (h.size > (a?.size ?? 0) ? h : a), null as (typeof blast.torn)[number] | null)
      if (biggestTorn) {
        bigFall(biggestTorn.point, biggestTorn.size, t)
        sound?.collapse(Math.min(45, 12 + biggestTorn.size))
      }
      slowmo.burst()
      holeFovKick = 14
      rippleAge = 0
      rippleAt = screenLens(camera, field.center, 1)?.center ?? null
      obstacles = obstacleBoxes(world.objects)
      shadowDirty = true
    }
    const holeEvents = field.update(wdt, t)
    for (const sw of holeEvents.swallowed) {
      scored(sw.size * 0.5, t, null, 'hole')
      if (sw.offering) {
        castSpell('offering', t)
        holeFx.setWeight(field.blastBoost)
        holeFovKick = Math.max(holeFovKick, 6)
        shake.kick(0.5)
        overlay.flashScreen(0.35)
        sound?.ready()
      }
      debris.spawn(sw.point, sw.color, Math.min(16, 4 + Math.round(sw.size / 3)))
      overlay.pulseCam(0.3 + sw.size / 40)
      if (t - lastSwallowSound > 0.12) {
        sound?.holeSwallow(sw.size)
        lastSwallowSound = t
      }
    }
    for (const up of holeEvents.uprooted) {
      scored(up.size, t, up.kind, 'hole')
      holeKnock(up.kind)
      wrecked(up.kind, up.point, up.size, t)
      dust.spawn(up.point, Math.min(12, 3 + Math.round(up.size / 3)), Math.min(6, 1 + up.size * 0.2))
      shake.kick(Math.min(0.6, up.size / 40))
      if (t - lastTearSound > 0.1) {
        sound?.holeTear(up.size)
        lastTearSound = t
      }
    }
    // Lens: bend the picture around the open hole; after the blast, a shock ripple runs out.
    const lens = holeFx.state !== 'off' && holeFx.state !== 'blast' ? screenLens(camera, holeFx.group.position, holeFx.coreSize()) : null
    if (rippleAge < RIPPLE_S && rippleAt) {
      rippleAge += dt
      const x = rippleAge / RIPPLE_S
      post.setLens({ center: rippleAt, radius: 0.05, strength: 0, ripple: 0.05 + 1.3 * x, rippleAmp: 0.035 * (1 - x) })
    } else if (lens) post.setLens({ ...lens, strength: 0.8, ripple: 0, rippleAmp: 0 })
    else post.setLens(null)
    if (field.active) director?.pull(field.center, PULL_RADIUS, wdt, t)
    if (field.active) {
      holeDustTimer -= wdt
      if (holeDustTimer <= 0) {
        holeDustTimer = 0.12
        const a = Math.random() * Math.PI * 2
        const r = 4 + Math.random() * 18
        dust.spawn(boxCenter.set(field.center.x + Math.cos(a) * r, 0, field.center.z + Math.sin(a) * r), 3, 2.5)
        shake.kick(0.04)
      }
      holeObstacleTimer -= dt
      if (holeObstacleTimer <= 0) {
        holeObstacleTimer = 0.5
        obstacles = obstacleBoxes(world.objects)
      }
    }
    prof.mark('tangan')
    if (tk.held && liftAim) tk.hold(camera.position, new THREE.Vector3(liftAim.x, liftAim.y, 0.5).unproject(camera).sub(camera.position).normalize(), wdt)
    physics.step(wdt)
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
    comboHits(t)
    lluviaTick()
    meteorHits(t, dt)
    env.atmosphere.flare = meteors.flare
    env.atmosphere.flareColor.copy(meteors.flareColor)
    grietaHits(dt, t)
    if (director && !blocked && guardsOn && !storyDone) director.update(wdt, t, camera, mover.yaw, obstacles)
    director?.show(!cut.active && guardsOn)
    if (t >= battleEndAt && !resultsShown) {
      battleEndAt = Infinity
      resultsShown = true
      if (!story) endGame(true)
      else if (battleWon) finishChapter()
      else failChapter()
    }
    world.pieces.update(t)
    // Music follows the action: combos, an open black hole, a cinematic.
    music?.setIntensity(Math.max(clock?.warning ? 0.75 : 0.15, Math.min(1, combo.current(t) / 10), field.active || meteors.active ? 0.9 : 0, cine.active ? 0.8 : 0, director ? 0.55 : 0, hole.phase === 'charging' ? 0.5 * hole.progress : 0))
    if (comboShown && combo.current(t) === 0) {
      comboShown = false
      overlay.showCombo(0)
    }
    if (t >= nextMeasure) {
      nextMeasure = t + 0.5
      const m = meter.update(standingVolume(world.objects))
      ratio = m.ratio
      mission({ type: 'ratio', ratio })
      mission({ type: 'score', score })
      if (missions?.dirty) saveMissions(store, missions)
      showMissions()
      checkBadges(t)
      if (m.milestone !== null && !training && !director) {
        overlay.showBanner(MILESTONE_TEXT[m.milestone], undefined, 2600)
        overlay.flashScreen(0.4)
        sound?.ready()
      }
      if (score > best) {
        best = score
        saveRunBest(score)
      }
      overlay.setScore(ratio, score, best)
      if (arenaSlots) refillArena(t)
      if (story) storyTick()
      if (!clock && !training && !story && !director && !resultsShown && ratio >= RESULTS_AT) {
        resultsShown = true
        showResults(true)
      }
    }
    debris.update(wdt)
    dust.update(wdt)
    glass.update(wdt)
    runes.update(dt, camera)
    skyRunes.update(dt, camera)
    holeFx.update(dt, camera)
    bolts.update(wdt)
    shockFx.update(dt)
    stompFx.update(dt)
    gunFx.update(wdt, camera)
    env.update(wdt, camera, camera.position)
    leafTimer -= wdt
    if (leafTimer <= 0) {
      leafTimer = 0.35
      const crown = nearbyCrown(world.objects, camera.position)
      if (crown) leaves.spawn(crown, 1, 1.2)
    }
    leaves.update(wdt)
    if (env.atmosphere.lightVersion !== lightVersion) {
      lightVersion = env.atmosphere.lightVersion
      shadows.setDir(env.sunDir)
      shadowDirty = true
    }
    shadows.update(mover.x, mover.z, world.objects.some((o) => o.dynamic) || cutThisFrame || shadowDirty)
    shadowDirty = false
    // Shake only the rendered view, after hand/cut maths used the steady camera.
    camera.position.x += jitter.x
    camera.position.y += jitter.y
    // Cinematic swing: the view (and the hand in it) moves aside for a moment.
    camera.position.add(cs.offset)
    hand.group.position.add(cs.offset)
    offHand.group.position.add(cs.offset)
    energy.group.position.add(cs.offset)
    // Gun recoil: a quick upward kick of the view and an FOV punch.
    const rc = recoil.update(dt)
    camera.rotation.x = rc.pitch
    holeFovKick *= Math.exp(-3.5 * dt)
    runFov += ((mover.running ? RUN_FOV : 0) - runFov) * Math.min(1, dt * 6)
    const holeFov = holeFovKick + runFov + (field.active ? 1.2 * Math.sin(t * Math.PI * 2.8) : 0)
    if (Math.abs(camera.fov - (CAMERA_FOV + rc.fov + holeFov)) > 1e-3) {
      camera.fov = CAMERA_FOV + rc.fov + holeFov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    prof.mark('efek')
    // Cutscene: render from its camera instead (the player's view is put back right after).
    let cutDone: CutFrame | null = null
    const cutting = cut.active
    if (cutting) {
      cutLook.copy(camera.getWorldDirection(cutLook)).multiplyScalar(10).add(camera.position)
      // Hold a shot while Eco is still talking, so the line is never cut off.
      if (narrator.speaking && cut.shotLeft(playT) < 0.4) cut.hold(dt)
      const cf = cut.update(playT, camera.position, cutLook)
      const line = cf.done ? null : captionVoice.next(cf.caption)
      if (line) narrator.say(line)
      cutSavedPos.copy(camera.position)
      cutSavedQuat.copy(camera.quaternion)
      camera.position.copy(cf.pos)
      camera.quaternion.copy(cf.quat)
      camera.updateMatrixWorld()
      hand.group.visible = offHand.group.visible = energy.group.visible = false
      if (cf.figure) figure.show(eyeNow(), facing(), lluvia && playT - lluvia.at < 3 ? Math.min(1, (playT - lluvia.at) / 0.4) : 0.3)
      else figure.hide()
      cutUi.show(cf)
      if (cf.done) cutDone = cf
    }
    post.render(dt)
    if (cutting) {
      camera.position.copy(cutSavedPos)
      camera.quaternion.copy(cutSavedQuat)
      camera.updateMatrixWorld()
    }
    if (cutDone) {
      narrator.stop()
      captionVoice.reset()
      cutUi.hide()
      figure.hide()
      overlay.setHudVisible(true)
      // Keys pressed to skip must not jump or dash once play resumes.
      keys.jumpPresses = 0
      keys.dashTaps = 0
      const then = afterCut
      afterCut = null
      then?.()
    }
    prof.mark('render')
    overlay.drawSlashes(now)
    prof.mark('overlay')
    prof.frameEnd()
    renderFrames++
    if (now - fpsWindow >= 1000) {
      const gq = `grafis ${renderer.getPixelRatio()}×${post.bloom ? ' · bloom' : ''}${shadows.enabled ? ' · bayangan' : ''}${autoQ.enabled ? ' (otomatis)' : ''}`
      overlay.setFps(trackFrames, renderFrames, `${gq}\njeda terlama ${worstGap.toFixed(0)} ms\n${FrameProfiler.format(prof.summary())}`)
      worstGap = 0
      const before = autoQ.level
      const next = autoQ.feed((renderFrames * 1000) / (now - fpsWindow))
      if (next) applyLevel(next, next.pixelRatio < before.pixelRatio || (before.bloom && !next.bloom) || (before.shadows && !next.shadows))
      trackFrames = renderFrames = 0
      fpsWindow = now
    }
  }
  // The very first game tells the story; every game opens with a sweep over the city.
  if (story) storyOpening()
  else if (cutsOn) {
    if (!storySeen(store)) {
      markStorySeen(store)
      playCut(storyShots(eyeNow(), facing()))
    } else playCut(openingShots(eyeNow(), facing(), MAPS.find((m) => m.id === playMap)?.name ?? '', WEATHERS.find((w) => w.id === weather)?.name ?? ''))
  }
  startLoop(frame)
}

/** No keys held: the body stands still during a cutscene. */
const NO_KEYS: MoveKeys = { w: false, a: false, s: false, d: false, q: false, e: false, run: false, jump: false, crouch: false, dashTaps: 0, jumpPresses: 0 }

const crownBox = new THREE.Box3()
/** A point in the crown of a random standing tree within 35 m, or null. */
function nearbyCrown(objects: SliceWorld['objects'], at: THREE.Vector3): THREE.Vector3 | null {
  const near = objects.filter((o) => !o.dynamic && o.mesh.userData.kind === 'tree' && o.mesh.position.distanceTo(at) < 35)
  if (near.length === 0) return null
  const tree = near[Math.floor(Math.random() * near.length)].mesh
  crownBox.setFromObject(tree)
  return crownBox.getCenter(new THREE.Vector3()).setY(crownBox.min.y + (crownBox.max.y - crownBox.min.y) * 0.65)
}
