export type WebcamError = 'denied' | 'no-camera' | 'insecure' | 'unknown'
export type WebcamResult = { ok: true; video: HTMLVideoElement } | { ok: false; reason: WebcamError }

/** Map a getUserMedia rejection to a user-facing reason. */
export function cameraErrorReason(e: unknown): WebcamError {
  const name = e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-camera'
  return 'unknown'
}

/** Front camera, 640×480, 60 fps requested (shorter exposure → less blur on fast swipes). */
export const WEBCAM_CONSTRAINTS: MediaStreamConstraints = {
  video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, facingMode: 'user' },
  audio: false,
}

/** Open the front webcam (640×480 ideal) into a playing, muted <video>. */
export async function startWebcam(): Promise<WebcamResult> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return { ok: false, reason: 'insecure' }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia(WEBCAM_CONSTRAINTS)
  } catch (e) {
    return { ok: false, reason: cameraErrorReason(e) }
  }
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.srcObject = stream
  try {
    await video.play()
  } catch {
    stream.getTracks().forEach((t) => t.stop())
    return { ok: false, reason: 'unknown' }
  }
  return { ok: true, video }
}
