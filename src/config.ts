// All tunables in one place.

/** Max distance (m) from the player at which objects can be sliced. */
export const SLICE_REACH = 50
/** Max objects cut by a single swipe. */
export const MAX_TARGETS_PER_SWIPE = 5
/** Max simultaneously active dynamic pieces; oldest removed first. */
export const MAX_DYNAMIC_PIECES = 40
/** Seconds before a dynamic piece is removed. */
export const PIECE_LIFETIME_S = 6

/** Player eye height (m). */
export const EYE_HEIGHT = 1.7
/** Height of one building floor (m). */
export const FLOOR_HEIGHT = 3

/** Minimum fingertip speed (screen-NDC units/s) for a swipe to cut. */
export const SWIPE_MIN_SPEED = 1.8
/** Time window (s) of fingertip samples used to measure a swipe. */
export const SWIPE_WINDOW_S = 0.12
/** Finger counts as extended when dist(wrist,tip)/dist(wrist,pip) ≥ this. Plan said 1.6; lowered to 1.3 by user decision (real straight fingers ≈ 1.3–1.4). */
export const SIGN_EXTEND_RATIO = 1.3
/** Finger counts as curled when dist(wrist,tip)/dist(wrist,pip) < this. */
export const SIGN_CURL_RATIO = 1.25
/** After a swipe is emitted, ignore motion for this long (s). */
export const SWIPE_COOLDOWN_S = 0.25
/** Angular slack (rad) around the swipe when deciding which objects it covers. */
export const SWIPE_WEDGE_MARGIN_RAD = 0.05

/** City is a square of this side (m), centred on the origin. */
export const CITY_SIZE = 200
/** Distance between road centre lines (m); a road runs through x=0 and z=0. */
export const ROAD_SPACING = 30
/** Road width (m). */
export const ROAD_WIDTH = 8
/** Gap between road edge and any building/tree (m). */
export const LOT_MARGIN = 2
/** Raised sidewalk along every road edge, inside the lot margin (m). */
export const SIDEWALK_WIDTH = 1.6

/**
 * Whether to flip MediaPipe's handedness label. Verified on a real webcam:
 * with our unmirrored feed the label already matches the user's real hand.
 */
export const SWAP_HANDEDNESS = false

/** Distance (m) in front of the camera at which the 3D hand is drawn. */
export const HAND_DISTANCE = 0.3
/** Wrist → middle knuckle length (m) of the 3D hand. */
export const HAND_SIZE = 0.1
/** Webcam image width / height, to undo MediaPipe's per-axis normalisation. */
export const CAMERA_ASPECT = 640 / 480
/** Speed (m/s) given to each half of a cut that still stands on the ground, applied at its top so it topples. */
export const PUSH_APART_SPEED = 2
/** Speed (m/s) given to every falling half along the swipe direction, at its top, so it topples. */
export const SLICE_PUSH_SPEED = 3
/** A tracking/sign gap shorter than this (s) is treated as the same swipe (motion blur). */
export const SWIPE_LOSS_GRACE_S = 0.2
/** MediaPipe detection / presence / tracking confidence (lower keeps blurred fast hands). */
export const HAND_MIN_CONFIDENCE = 0.3
/** Pieces fade out over this many seconds at the end of their life. */
export const PIECE_FADE_S = 1
/** A swipe shorter than this (screen NDC) is a twitch, not a cut. */
export const SWIPE_MIN_LENGTH = 0.15
/** One Euro filter for landmarks (normalised 0..1 units): base cutoff (Hz) and speed coefficient. */
export const ONE_EURO_MIN_CUTOFF = 1.5
export const ONE_EURO_BETA = 10
/** How long (s) each fingertip point of the glowing blade trail stays visible. */
export const BLADE_TRAIL_LIFE_S = 0.15

/**
 * Gun sign: the thumb counts as cocked (pistol pose) when its tip is at least
 * this far from the middle-finger knuckle, in palm lengths (wrist → that knuckle).
 * Folded into the palm it sits at ~0.4, cocked up at ~0.8–1.
 */
export const GUN_THUMB_OUT = 0.6
/**
 * The pistol's index only has to be this straight (or the calibrated extend, if lower).
 * A fully straight index reads ~1.33, so the shared SIGN_EXTEND_RATIO left almost no room
 * for a relaxed finger or one pointing toward the camera; curled fingers read ~0.65–0.7.
 */
export const GUN_INDEX_EXTEND = 1.15
/** The pistol sign stays on this long after the last frame that read it, bridging tracking flicker. */
export const GUN_SIGN_GRACE_S = 0.15

/** Gun skill: an upward kick of the fingertip of at least this many NDC units… */
export const GUN_KICK_MIN = 0.08
/** …at this speed (NDC/s) or faster, within GUN_KICK_WINDOW_S, fires one shot. */
export const GUN_KICK_SPEED = 0.9
export const GUN_KICK_WINDOW_S = 0.16
/** Minimum time between two shots (s). */
export const GUN_COOLDOWN_S = 0.25
