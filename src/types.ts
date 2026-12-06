/** MediaPipe normalized landmark (x, y in 0..1 of the image, z relative depth). */
export type Landmark = { x: number; y: number; z: number }

/** 2D point, usually screen NDC (−1..1). */
export type Vec2 = { x: number; y: number }
