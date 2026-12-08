import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { HAND_MIN_CONFIDENCE, SWAP_HANDEDNESS } from '../config'
import { videoAspect } from '../camera/webcam'
import { toFourThree } from './frame'
import type { Landmark } from '../types'
import { acceptsHand, type PlayHand } from './playHand'

export type HandResult = { landmarks: Landmark[]; handedness: 'Left' | 'Right' }

/** MediaPipe VIDEO mode needs strictly increasing timestamps (e.g. after a hidden tab). */
export function nextTimestamp(prev: number, now: number): number {
  return Math.max(now, prev + 1)
}

/** Map MediaPipe's label to the user's real hand. */
export function normalizeHandedness(label: 'Left' | 'Right', swap: boolean): 'Left' | 'Right' {
  if (!swap) return label
  return label === 'Left' ? 'Right' : 'Left'
}

/** The hand that drives the skills: the playing hand if it is in view, else whichever is. */
export function pickHand(hands: readonly HandResult[], play: PlayHand): HandResult | null {
  return hands.find((h) => acceptsHand(h.handedness, play)) ?? hands[0] ?? null
}

/** Two results whose wrists and middle knuckles are this close (image widths) are the same hand seen twice. */
const SAME_HAND = 0.06

/** Drop a second detection of a hand already in the list (MediaPipe sometimes reports one hand twice). */
export function distinctHands(hands: readonly HandResult[]): HandResult[] {
  const out: HandResult[] = []
  const near = (a: HandResult, b: HandResult, i: number) =>
    Math.hypot(a.landmarks[i].x - b.landmarks[i].x, a.landmarks[i].y - b.landmarks[i].y) < SAME_HAND
  for (const h of hands) if (!out.some((o) => near(o, h, 0) && near(o, h, 9))) out.push(h)
  return out
}

const BASE = import.meta.env.BASE_URL

/** HandLandmarker options: two hands, VIDEO mode, low thresholds so a blurred fast hand stays tracked. */
export function trackerOptions(delegate: 'GPU' | 'CPU', base = BASE) {
  return {
    baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate },
    runningMode: 'VIDEO' as const,
    numHands: 2,
    minHandDetectionConfidence: HAND_MIN_CONFIDENCE,
    minHandPresenceConfidence: HAND_MIN_CONFIDENCE,
    minTrackingConfidence: HAND_MIN_CONFIDENCE,
  }
}

/** MediaPipe Hand Landmarker for up to two hands, model and wasm served from public/. */
export class HandTracker {
  /** Increments every time a new camera frame is actually processed. */
  frameId = 0
  private readonly landmarker: HandLandmarker
  private lastTs = -1
  private lastVideoTime = -1
  private last: HandResult | null = null
  /** Every hand in the last processed frame. */
  all: HandResult[] = []
  /** Which hand drives the skills when both are in view. */
  play: PlayHand = 'right'

  private constructor(landmarker: HandLandmarker) {
    this.landmarker = landmarker
  }

  static async create(): Promise<HandTracker> {
    const fileset = await FilesetResolver.forVisionTasks(`${BASE}wasm`)
    try {
      return new HandTracker(await HandLandmarker.createFromOptions(fileset, trackerOptions('GPU')))
    } catch (e) {
      console.warn('GPU delegate unavailable, falling back to CPU', e)
      return new HandTracker(await HandLandmarker.createFromOptions(fileset, trackerOptions('CPU')))
    }
  }

  /**
   * Landmarks of the hand that drives the skills (see pickHand), or null if none. Runs MediaPipe only when the
   * video has a new frame (frameId increments); otherwise returns the last result.
   */
  detect(video: HTMLVideoElement, nowMs: number): HandResult | null {
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return this.last
    this.lastVideoTime = video.currentTime
    this.lastTs = nextTimestamp(this.lastTs, nowMs)
    const r = this.landmarker.detectForVideo(video, this.lastTs)
    this.frameId++
    const hands: HandResult[] = []
    for (let i = 0; i < r.landmarks.length; i++) {
      const label = r.handedness[i]?.[0]?.categoryName
      if (label !== 'Left' && label !== 'Right') continue
      hands.push({ landmarks: toFourThree(r.landmarks[i], videoAspect(video.videoWidth, video.videoHeight)), handedness: normalizeHandedness(label, SWAP_HANDEDNESS) })
    }
    this.all = distinctHands(hands)
    this.last = pickHand(this.all, this.play)
    return this.last
  }
}
