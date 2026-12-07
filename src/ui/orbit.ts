/** Camera path behind the title screen: a slow circle round the city with a gentle rise and fall. */
export function titleOrbit(tSec: number): { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } } {
  const a = 0.6 + tSec * 0.05
  const r = 74 + Math.sin(tSec * 0.07) * 10
  return {
    position: { x: Math.cos(a) * r, y: 27 + Math.sin(tSec * 0.11) * 6, z: Math.sin(a) * r },
    target: { x: Math.cos(a + 1.1) * 8, y: 9, z: Math.sin(a + 1.1) * 8 },
  }
}
