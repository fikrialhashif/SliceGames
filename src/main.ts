import { startWebcam } from './camera/webcam'
import { startGame } from './game'
import { HandTracker } from './tracking/handTracker'
import * as overlay from './ui/overlay'

async function start(): Promise<void> {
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
  await startGame(cam.video, tracker)
  overlay.hide()
}

overlay.showStart(start)
