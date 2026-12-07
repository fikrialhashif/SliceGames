import { SlashSound } from './audio/sound'
import { startWebcam } from './camera/webcam'
import { startGame } from './game'
import { HandTracker } from './tracking/handTracker'
import * as overlay from './ui/overlay'

let sound: SlashSound | null = null

async function start(): Promise<void> {
  // AudioContext must be created from the click (browser autoplay rules).
  if (!sound) {
    try {
      const ctx = new AudioContext()
      void ctx.resume()
      sound = new SlashSound(ctx)
    } catch (e) {
      console.warn('Audio unavailable', e)
    }
  }
  overlay.showLoading('Membuka kamera…')
  const cam = await startWebcam()
  if (!cam.ok) {
    overlay.showError(cam.reason, start)
    return
  }
  overlay.attachPreview(cam.video)
  overlay.showLoading('Memuat pelacak tangan dan kota…')
  let tracker: HandTracker
  try {
    tracker = await HandTracker.create()
  } catch (e) {
    console.error(e)
    overlay.showLoading('Pelacak tangan gagal dimuat. Muat ulang halaman untuk mencoba lagi.')
    return
  }
  try {
    await startGame(cam.video, tracker, sound)
  } catch (e) {
    console.error(e)
    overlay.showLoading('Game gagal dimuat (grafis 3D atau physics tidak didukung). Coba Chrome/Edge terbaru lalu muat ulang halaman.')
    return
  }
  overlay.hide()
}

overlay.showStart(start)
