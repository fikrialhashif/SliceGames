/**
 * requestAnimationFrame loop that survives a throwing frame: the next frame is
 * scheduled before the step runs, and errors go to `onError` instead of
 * silently ending the loop.
 */
export function startLoop(
  step: (now: number) => void,
  raf: (cb: (now: number) => void) => unknown = requestAnimationFrame,
  onError: (e: unknown) => void = (e) => console.error(e),
): void {
  const frame = (now: number) => {
    raf(frame)
    try {
      step(now)
    } catch (e) {
      onError(e)
    }
  }
  raf(frame)
}
