import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { HAND_MIN_CONFIDENCE, SWAP_HANDEDNESS } from '../config'
import type { Landmark } from '../types'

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

const BASE = import.meta.env.BASE_URL

/** HandLandmarker options: one hand, VIDEO mode, low thresholds so a blurred fast hand stays tracked. */
export function trackerOptions(delegate: 'GPU' | 'CPU', base = BASE) {
  return {
    baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate },
    runningMode: 'VIDEO' as const,
    numHands: 1,
    minHandDetectionConfidence: HAND_MIN_CONFIDENCE,
    minHandPresenceConfidence: HAND_MIN_CONFIDENCE,
    minTrackingConfidence: HAND_MIN_CONFIDENCE,
  }
}

/** MediaPipe Hand Landmarker for one hand, model and wasm served from public/. */
export class HandTracker {
  /** Increments every time a new camera frame is actually processed. */
  frameId = 0
  private readonly landmarker: HandLandmarker
  private lastTs = -1
  private lastVideoTime = -1
  private last: HandResult | null = null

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
   * Landmarks of the tracked hand, or null if none. Runs MediaPipe only when the
   * video has a new frame (frameId increments); otherwise returns the last result.
   */
  detect(video: HTMLVideoElement, nowMs: number): HandResult | null {
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return this.last
    this.lastVideoTime = video.currentTime
    this.lastTs = nextTimestamp(this.lastTs, nowMs)
    const r = this.landmarker.detectForVideo(video, this.lastTs)
    this.frameId++
    const lm = r.landmarks[0]
    const label = r.handedness[0]?.[0]?.categoryName
    if (!lm || (label !== 'Left' && label !== 'Right')) {
      this.last = null
    } else {
      const handedness = normalizeHandedness(label, SWAP_HANDEDNESS)
      this.last = { landmarks: lm.map(({ x, y, z }) => ({ x, y, z })), handedness }
    }
    return this.last
  }
}
