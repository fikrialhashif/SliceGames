import type { Mesh } from 'three'

/** MediaPipe normalized landmark (x, y in 0..1 of the image, z relative depth). */
export type Landmark = { x: number; y: number; z: number }

/** 2D point, usually screen NDC (−1..1). */
export type Vec2 = { x: number; y: number }

/** A completed fast swipe in screen NDC; speed in NDC units/s. */
export type Swipe = { from: Vec2; to: Vec2; speed: number }

/** A scene object that may be sliced. Ground has cuttable=false. */
export type Cuttable = { mesh: Mesh; cuttable: boolean; dynamic: boolean }
