// Task 9 wiring for the manual check: start → camera → tracker → log landmarks.
// Replaced by the full game loop in Task 11.
import { startWebcam } from './camera/webcam'
import { HandTracker } from './tracking/handTracker'
import { isSlashSign } from './tracking/sign'
import * as overlay from './ui/overlay'

async function start(): Promise<void> {
  overlay.showLoading('Membuka kamera…')
  const cam = await startWebcam()
  if (!cam.ok) {
    overlay.showError(cam.reason, start)
    return
  }
  overlay.attachPreview(cam.video)
  overlay.showLoading('Memuat pelacak tangan…')
  const tracker = await HandTracker.create()
  overlay.hide()

  let lastFrame = 0
  let count = 0
  let windowStart = performance.now()
  const loop = (now: number) => {
    const hand = tracker.detect(cam.video, now)
    if (tracker.frameId !== lastFrame) {
      lastFrame = tracker.frameId
      count++
      if (hand) console.log(hand.handedness, hand.landmarks[8])
      const active = !!hand && isSlashSign(hand.landmarks, hand.handedness)
      overlay.setSignActive(active)
      overlay.drawHand(hand, active)
    }
    if (now - windowStart >= 1000) {
      console.log(`tracking: ${count} frames/s`)
      count = 0
      windowStart = now
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

overlay.showStart(start)
