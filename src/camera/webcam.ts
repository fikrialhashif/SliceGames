export type WebcamError = 'denied' | 'no-camera' | 'insecure' | 'unknown'
export type WebcamResult = { ok: true; video: HTMLVideoElement } | { ok: false; reason: WebcamError }

/** Map a getUserMedia rejection to a user-facing reason. */
export function cameraErrorReason(e: unknown): WebcamError {
  const name = e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-camera'
  return 'unknown'
}

/** Front camera: HD (1280×720) at 60 fps requested — sharp preview, short exposure (less blur on fast swipes). */
export const WEBCAM_CONSTRAINTS: MediaStreamConstraints = {
  video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' },
  audio: false,
}

/** Used when the webcam can only give HD at a lower frame rate: smoothness wins over sharpness. */
export const WEBCAM_FALLBACK: MediaTrackConstraints = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } }

/** Below this frame rate an HD stream is swapped for the 640×480 one. */
const MIN_SMOOTH_FPS = 50

/** Whether the opened stream is HD but too slow, so it should drop to {@link WEBCAM_FALLBACK}. */
export function needsFallback(s: { width?: number; height?: number; frameRate?: number }): boolean {
  if (s.frameRate === undefined || s.frameRate >= MIN_SMOOTH_FPS) return false
  return (s.width ?? 0) > 640
}

/** Width / height of the video, 4:3 until it is known. */
export function videoAspect(w: number, h: number): number {
  return w > 0 && h > 0 ? w / h : 4 / 3
}

/** Open the front webcam (HD at 60 fps, or 640×480 at 60 fps if HD would be slow) into a playing, muted <video>. */
export async function startWebcam(): Promise<WebcamResult> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return { ok: false, reason: 'insecure' }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia(WEBCAM_CONSTRAINTS)
  } catch (e) {
    return { ok: false, reason: cameraErrorReason(e) }
  }
  const track = stream.getVideoTracks()[0]
  if (track && needsFallback(track.getSettings())) {
    // Keep the HD stream if the camera refuses the smaller mode.
    await track.applyConstraints(WEBCAM_FALLBACK).catch(() => {})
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
