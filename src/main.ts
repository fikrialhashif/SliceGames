import { SlashSound } from './audio/sound'
import { startWebcam } from './camera/webcam'
import type { HandTracker } from './tracking/handTracker'
import * as overlay from './ui/overlay'

let sound: SlashSound | null = null

async function start(): Promise<void> {
  // AudioContext must be created from the click (browser autoplay rules).
  if (!sound) {
    try {
      const ctx = new AudioContext()
      void ctx.resume()
      sound = new SlashSound(ctx)
      sound.loadWhoosh(`${import.meta.env.BASE_URL}sfx/blade-slice.mp3`).catch((e) => console.warn('Suara kibasan gagal dimuat, pakai suara sintetis:', e))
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
  // Heavy modules (MediaPipe, three.js, Rapier) load only after Mulai, in parallel.
  const gameModule = import('./game')
  gameModule.catch(() => {}) // awaited (and reported) below
  let tracker: HandTracker
  try {
    const { HandTracker } = await import('./tracking/handTracker')
    tracker = await HandTracker.create()
  } catch (e) {
    console.error(e)
    overlay.showLoading('Pelacak tangan gagal dimuat. Muat ulang halaman untuk mencoba lagi.')
    return
  }
  try {
    const { startGame } = await gameModule
    await startGame(cam.video, tracker, sound)
  } catch (e) {
    console.error(e)
    overlay.showLoading('Game gagal dimuat (grafis 3D atau physics tidak didukung). Coba Chrome/Edge terbaru lalu muat ulang halaman.')
    return
  }
  overlay.hide()
}

overlay.showStart(start)
