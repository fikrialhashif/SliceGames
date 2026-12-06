# Tebas Jari (Hand-Tracking Slice Game) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web FPP low-poly game where a webcam-tracked right hand, making a two-finger sign and swiping, slices buildings/apartments/trees along the swipe direction.

**Architecture:** Pure logic (filtering, sign, swipe, cut plane, target pick, fall rules, controls) lives in small framework-free TS modules tested with Vitest. Thin runtime modules wrap browser/GPU pieces (webcam, MediaPipe, Three.js scene, Rapier world). `game.ts` wires them in one `requestAnimationFrame` loop.

**Tech Stack:** TypeScript (strict), Vite, Vitest, `three`, `three-bvh-csg` (+ `three-mesh-bvh`), `@dimforge/rapier3d-compat`, `@mediapipe/tasks-vision`. Static deploy on Vercel.

**Spec:** `docs/superpowers/specs/2026-12-06-hand-slice-game-design.md`

## Global Constraints

- Web only, static build, no backend. Deploy target Vercel (`vite build` → `dist/`).
- Camera needs HTTPS or `localhost`.
- One hand tracked: `numHands: 1`, `runningMode: "VIDEO"`, delegate `"GPU"`.
- Controls: W/S forward/back, A/D rotate (tank). No mouse, no strafe.
- Sign = index + middle extended, ring + pinky curled; thumb ignored.
- Cut only when sign active AND fingertip speed ≥ threshold.
- Swipe position = camera position mapped to full screen, mirrored.
- Reach `SLICE_REACH = 50` (m). Max `MAX_TARGETS_PER_SWIPE = 5`. Max `MAX_DYNAMIC_PIECES = 40` (oldest removed first). Pieces fade/remove after `PIECE_LIFETIME_S = 6`.
- Ground/road never cuttable.
- Player human-sized (eye height 1.7 m); buildings 3–15 floors (3 m/floor).
- Low poly: `MeshStandardMaterial({ flatShading: true })`, flat colours.
- Reference machine: i7 gen 13, assume integrated GPU. Target 60 FPS render.
- All tunables live in `src/config.ts`.

## Review Focus

1. **Camera denied / no webcam** → clear message + "Coba lagi" button, game does not crash. (Task 9)
2. **Hand leaves frame mid-swipe** → no cut fires from a stale trail; 3D hand hides. (Tasks 3, 10)
3. **Swipe plane misses the mesh / grazes a corner** → `sliceMesh` returns `null`, object untouched, no empty meshes. (Task 5)
4. **Tab hidden then shown** → MediaPipe gets strictly increasing timestamps, no throw. (Task 9)
5. **Left hand in frame / slow hand motion** → no accidental cut. (Tasks 2, 3)

---

## File Structure

```
index.html
vite.config.ts            vitest config inline
vercel.json               static, framework vite
src/config.ts             all tunables
src/types.ts              Landmark, Vec2, Swipe, Cuttable
src/main.ts               boot: start screen → game
src/game.ts               rAF loop, wiring
src/tracking/oneEuro.ts   OneEuroFilter
src/tracking/sign.ts      isSlashSign
src/tracking/swipe.ts     SwipeDetector
src/tracking/handTracker.ts  MediaPipe wrapper (runtime)
src/camera/webcam.ts      getUserMedia wrapper + errors (runtime)
src/slicing/cutPlane.ts   toScreen, buildCutPlane, pickTargets
src/slicing/sliceMesh.ts  sliceMesh (CSG)
src/slicing/fallRules.ts  decideFall
src/slicing/pieceManager.ts  cap + lifetime
src/physics/world.ts      Rapier wrapper
src/world/city.ts         generateCity
src/player/tankControls.ts  updatePlayer
src/hand/handModel.ts     low-poly hand driven by landmarks
src/ui/overlay.ts         start screen, errors, sign indicator, preview
tests/…                   mirrors src/
```

---

### Task 1: Project scaffold + One Euro filter

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vercel.json`, `index.html`, `src/config.ts`, `src/types.ts`, `src/tracking/oneEuro.ts`
- Test: `tests/tracking/oneEuro.test.ts`

**Interfaces:**
- Produces: `class OneEuroFilter { constructor(minCutoff=1.0, beta=0.02, dCutoff=1.0); filter(x: number, tSec: number): number; reset(): void }`
- Produces: `type Landmark = { x: number; y: number; z: number }` (MediaPipe normalized), `type Vec2 = { x: number; y: number }` in `src/types.ts`.
- Produces: `src/config.ts` exporting every constant in Global Constraints plus `SWIPE_MIN_SPEED = 1.8` (screen-NDC units/s), `SWIPE_WINDOW_S = 0.12`, `SIGN_EXTEND_RATIO = 1.6`, `SIGN_CURL_RATIO = 1.25`.

- [ ] **Step 1:** `npm create vite@latest . -- --template vanilla-ts`, then `npm i three three-bvh-csg three-mesh-bvh @dimforge/rapier3d-compat @mediapipe/tasks-vision` and `npm i -D vitest @types/three`. Add `"test": "vitest run"`. `vercel.json`: `{ "framework": "vite", "outputDirectory": "dist" }`. `git init`.
- [ ] **Step 2: Write failing tests**
```ts
test('first sample passes through', () => { expect(new OneEuroFilter().filter(5, 0)).toBe(5) })
test('reduces jitter on a constant signal with noise', () => {
  const f = new OneEuroFilter(); let maxDev = 0
  for (let i = 0; i < 120; i++) { const y = f.filter(1 + (i % 2 ? 0.05 : -0.05), i / 60); if (i > 30) maxDev = Math.max(maxDev, Math.abs(y - 1)) }
  expect(maxDev).toBeLessThan(0.03)
})
test('reset makes next sample pass through', () => { const f = new OneEuroFilter(); f.filter(0,0); f.filter(0,0.016); f.reset(); expect(f.filter(9, 1)).toBe(9) })
```
- [ ] **Step 3:** `npm test` → FAIL (module missing).
- [ ] **Step 4:** Implement standard One Euro filter (Casiez 2012).
- [ ] **Step 5:** `npm test` → PASS. `npm run build` → succeeds.
- [ ] **Step 6:** Commit `feat: scaffold project and one euro filter`.

### Task 2: Slash-sign classifier

**Files:** Create `src/tracking/sign.ts`. Test `tests/tracking/sign.test.ts` with fixture `tests/fixtures/hands.ts` (hand-written 21-point arrays: `SLASH_SIGN`, `OPEN_PALM`, `FIST`, `POINT_ONE`).

**Interfaces:**
- Consumes: `Landmark`, `SIGN_EXTEND_RATIO`, `SIGN_CURL_RATIO`.
- Produces: `isSlashSign(lm: Landmark[], handedness: 'Left' | 'Right'): boolean`

Finger extended = dist(wrist, tip) / dist(wrist, pip) ≥ `SIGN_EXTEND_RATIO`; curled = < `SIGN_CURL_RATIO`. Indices: index 6/8, middle 10/12, ring 14/16, pinky 18/20, wrist 0. `handedness` passed here is already normalised to the user's real hand: Task 9's `HandTracker` verifies by hand (raise right hand, check label) whether MediaPipe's label must be swapped for the unmirrored webcam feed, and swaps it there if needed.

- [ ] **Step 1: Failing tests** — `SLASH_SIGN`+`'Right'` → true; `OPEN_PALM`, `FIST`, `POINT_ONE` → false; `SLASH_SIGN`+`'Left'` → false; array length ≠ 21 → false.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat: slash sign classifier`.

### Task 3: Swipe detector

**Files:** Create `src/tracking/swipe.ts`. Test `tests/tracking/swipe.test.ts`.

**Interfaces:**
- Produces: `type Swipe = { from: Vec2; to: Vec2; speed: number }` (NDC, −1..1) in `src/types.ts`.
- Produces: `class SwipeDetector { push(p: Vec2 | null, tSec: number, signActive: boolean): Swipe | null; reset(): void }`

Keeps samples within last `SWIPE_WINDOW_S`. Emits when sign active and (distance first→last)/(dt) ≥ `SWIPE_MIN_SPEED`, then clears trail and enters a 0.25 s cooldown. `p === null` (hand lost) or `signActive === false` clears the trail.

- [ ] **Step 1: Failing tests**
  - fast horizontal move (−0.5→0.5 in 0.1 s, sign on) → one `Swipe` with `from.x<0`, `to.x>0`.
  - same move with sign off → `null` every push.
  - slow move (−0.5→0.5 in 1 s) → never emits.
  - hand lost (`null`) between two halves of a fast move → no emit.
  - two fast moves within 0.25 s → only first emits.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: swipe detector`.

### Task 4: Screen mapping, cut plane, target picking

**Files:** Create `src/slicing/cutPlane.ts`. Test `tests/slicing/cutPlane.test.ts`.

**Interfaces:**
- Produces: `type Cuttable = { mesh: THREE.Mesh; cuttable: boolean; dynamic: boolean }` in `src/types.ts`.
- Produces: `toScreen(lm: Landmark): Vec2` — NDC with mirror: `x = -(lm.x*2-1)`, `y = -(lm.y*2-1)`.
- Produces: `buildCutPlane(camera: THREE.PerspectiveCamera, s: Swipe): THREE.Plane | null` — unproject `from`/`to` at near plane to world rays; plane through camera position containing both rays. `null` if from≈to.
- Produces: `pickTargets(plane: THREE.Plane, s: Swipe, camera, objects: Cuttable[], reach = SLICE_REACH, max = MAX_TARGETS_PER_SWIPE): Cuttable[]` — keep `cuttable` objects whose world bbox intersects plane, whose bbox centre is within `reach`, and which are in front of camera inside the swipe's angular wedge; sort by distance; cap `max`.

- [ ] **Step 1: Failing tests**
  - `toScreen({x:0,y:0,z:0})` → `{x:1,y:1}`; `{x:1,y:1}` → `{x:-1,y:-1}`.
  - camera at origin looking −Z, horizontal swipe through centre → plane normal ≈ ±Y (|n.y| > 0.99).
  - vertical swipe → |n.x| > 0.99.
  - zero-length swipe → `null`.
  - 3 boxes on −Z at 10, 30, 80 m, horizontal swipe → picks 10 and 30 only.
  - 7 boxes in reach → returns 5, nearest first.
  - box with `cuttable:false` (ground) → never picked.
  - box behind camera → not picked.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: cut plane and target picking`.

### Task 5: Mesh slicing

**Files:** Create `src/slicing/sliceMesh.ts`. Test `tests/slicing/sliceMesh.test.ts`.

**Interfaces:**
- Consumes: `THREE.Plane`.
- Produces: `sliceMesh(mesh: THREE.Mesh, plane: THREE.Plane): { positive: THREE.Mesh; negative: THREE.Mesh } | null`

Use `three-bvh-csg` `Evaluator` with `INTERSECTION`/`SUBTRACTION` against one large box `Brush` (side 1000) placed on the plane's positive half-space. Cap face uses the same material (`useGroups` with material array: original + cap colour slightly darker). Return `null` when either side has < 4 triangles or < 1% of original volume (`computeMeshVolume` from `three-bvh-csg`). Results keep world transform; original is not mutated.

- [ ] **Step 1: Failing tests**
  - unit box cut by plane y=0 → both non-null; volumes ≈ 0.5 each (±0.01).
  - plane y=5 (misses) → `null`.
  - plane y=0.499 (grazes) → `null`.
  - box translated to (10,0,0), plane x=10 → both volumes ≈ 0.5.
  - slicing a result again (positive half by z=0) → volumes ≈ 0.25 each.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: csg mesh slicing`.

### Task 6: Fall rules, physics world, piece manager

**Files:** Create `src/slicing/fallRules.ts`, `src/physics/world.ts`, `src/slicing/pieceManager.ts`. Tests `tests/slicing/fallRules.test.ts`, `tests/slicing/pieceManager.test.ts`.

**Interfaces:**
- Produces: `decideFall(a: THREE.Box3, b: THREE.Box3, groundY = 0, eps = 0.05): { aDynamic: boolean; bDynamic: boolean; pushApart: boolean }` — a half touches ground if `min.y ≤ groundY+eps`. Not touching → dynamic. Both touching → both dynamic, `pushApart: true`.
- Produces: `class PhysicsWorld { static create(): Promise<PhysicsWorld>; addStatic(mesh): void; addDynamic(mesh, impulse?: THREE.Vector3): void; remove(mesh): void; step(dt: number): void /* copies body transforms to meshes */ }` — convex hull colliders from geometry positions; ground = fixed cuboid.
- Produces: `class PieceManager { constructor(max = MAX_DYNAMIC_PIECES, lifetime = PIECE_LIFETIME_S, onRemove: (m: THREE.Mesh) => void); add(m: THREE.Mesh, tSec: number): void; update(tSec: number): void; count(): number }`

- [ ] **Step 1: Failing tests (pure parts)**
  - horizontal cut of a tower: upper box (min.y=10) + lower (min.y=0) → `{aDynamic:true, bDynamic:false, pushApart:false}` with upper as `a`.
  - vertical cut: both min.y=0 → both dynamic, `pushApart:true`.
  - PieceManager max 3: add 4 → `onRemove` called once with first mesh, `count()==3`.
  - lifetime 6: add at t=0, `update(5.9)` keeps, `update(6.1)` removes.
- [ ] **Step 2–4:** FAIL → implement → PASS. Physics wrapper covered by one test: `await PhysicsWorld.create()`, dynamic 1 m box at y=5, 120 steps of 1/60 → mesh y < 1.
- [ ] **Step 5:** Commit `feat: fall rules, physics, piece cap`.

### Task 7: Procedural low-poly city

**Files:** Create `src/world/city.ts`. Test `tests/world/city.test.ts`.

**Interfaces:**
- Produces: `generateCity(seed: number, scene: THREE.Scene): Cuttable[]` — seeded PRNG (mulberry32). ~200×200 m grid, roads every 30 m. Kinds: building (box, 3–8 floors), apartment (box, 9–15 floors, darker), tree (cylinder trunk + cone/icosahedron crown merged into one geometry). Ground plane `cuttable:false`. All `flatShading`.

- [ ] **Step 1: Failing tests**
  - same seed → identical object count and first object position.
  - every non-ground object: height between 3×3 and 15×3 m (trees 3–8 m).
  - exactly one `cuttable:false` object (ground).
  - no building bbox intersects a road strip; spawn point (0,0,0) free in a 6 m radius.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: procedural city`.

### Task 8: Tank controls

**Files:** Create `src/player/tankControls.ts`. Test `tests/player/tankControls.test.ts`.

**Interfaces:**
- Produces: `type PlayerState = { x: number; z: number; yaw: number }`; `type Keys = { w: boolean; a: boolean; s: boolean; d: boolean }`
- Produces: `updatePlayer(p: PlayerState, k: Keys, dt: number, speed = 5, turnRate = 2): PlayerState` (pure). Yaw 0 faces −Z; A increases yaw.
- Produces: `bindKeys(target: Window): Keys` (live object updated by keydown/keyup on `KeyW/KeyA/KeyS/KeyD`).

- [ ] **Step 1: Failing tests** — W 1 s from origin yaw 0 → z ≈ −5; S → z ≈ +5; A 1 s → yaw ≈ +2; W+S → no move; no keys → unchanged object values.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: tank controls`.

### Task 9: Webcam + hand tracker runtime + overlay UI

**Files:** Create `src/camera/webcam.ts`, `src/tracking/handTracker.ts`, `src/ui/overlay.ts`. Test `tests/tracking/handTracker.test.ts` (timestamp logic only).

**Interfaces:**
- Produces: `startWebcam(): Promise<{ ok: true; video: HTMLVideoElement } | { ok: false; reason: 'denied' | 'no-camera' | 'insecure' | 'unknown' }>` — maps `NotAllowedError`→denied, `NotFoundError`→no-camera, `!isSecureContext`→insecure. 640×480 ideal.
- Produces: `class HandTracker { static create(): Promise<HandTracker>; detect(video: HTMLVideoElement, nowMs: number): { landmarks: Landmark[]; handedness: 'Left'|'Right' } | null }` — model `hand_landmarker.task` bundled in `public/models/`, wasm from `@mediapipe/tasks-vision` copied to `public/wasm/`. Internally uses `nextTimestamp(prev, now) = Math.max(now, prev + 1)`.
- Produces: `overlay.showStart(onStart)`, `overlay.showError(reason, onRetry)`, `overlay.setSignActive(b)`, `overlay.attachPreview(video)` (small mirrored preview, bottom-left).

Copy texts (Indonesian): denied → "Izin kamera ditolak. Izinkan kamera di browser lalu klik Coba lagi."; no-camera → "Kamera tidak ditemukan."; insecure → "Kamera butuh HTTPS."; button "Coba lagi"; start button "Mulai".

- [ ] **Step 1: Failing test** — `nextTimestamp(100, 50) === 101`; `nextTimestamp(100, 200) === 200`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Manual check** `npm run dev`, open `localhost:5173`: deny camera → denied message + retry works after allowing; allow → preview shows, console logs landmarks ~30/s; switch tab 10 s and back → no MediaPipe timestamp error.
- [ ] **Step 6:** Commit `feat: webcam, hand tracker, overlay`.

### Task 10: Low-poly 3D hand

**Files:** Create `src/hand/handModel.ts`. Test `tests/hand/handModel.test.ts`.

**Interfaces:**
- Produces: `class HandModel { readonly group: THREE.Group; update(lm: Landmark[] | null, screen: Vec2, camera: THREE.PerspectiveCamera, glow: boolean): void }` — 20 bone segments (low-poly cylinders) + palm between landmarks; placed ~0.6 m in front of camera at the ray through `screen`; scaled so wrist→middle-MCP ≈ 0.1 m; `null` → `group.visible = false`; `glow` → index/middle tip emissive on.

- [ ] **Step 1: Failing tests** — `update(null, …)` → invisible; with `SLASH_SIGN` fixture → visible and group world position within 0.6±0.05 m of camera; `glow:true` → tip material `emissiveIntensity > 0`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: low poly hand model`.

### Task 11: Game loop wiring + deploy

**Files:** Create `src/game.ts`, modify `src/main.ts`.

**Interfaces:** Consumes everything above.

Loop per frame: keys → `updatePlayer` → camera at eye 1.7 m; `tracker.detect` → smooth each landmark with per-axis `OneEuroFilter` (reset on loss) → `isSlashSign` → index tip (8) `toScreen` → `HandModel.update` + `overlay.setSignActive` → `SwipeDetector.push` → on `Swipe`: `buildCutPlane` → `pickTargets` → for each `sliceMesh` → replace original in scene/physics/objects list → `decideFall` → add halves static/dynamic (push-apart impulse 2 N·s along ±plane normal) → dynamic halves to `PieceManager`; draw a short fading line along the swipe → `physics.step(dt)` → `pieces.update(t)` → render. Sliced halves are `Cuttable` again.

- [ ] **Step 1: Manual check** `npm run dev`:
  - sign + fast horizontal swipe at a tower → top half falls, cap face visible.
  - vertical swipe at a building → both halves tip apart.
  - slow swipe / open palm swipe / left hand → nothing cut.
  - cut the same building 10+ times → FPS stays ≥ 50 (Chrome perf overlay), dynamic pieces never > 40.
  - building > 50 m away → not cut.
- [ ] **Step 2:** `npm test` all PASS; `npm run build` OK; `npm run preview` repeats one check.
- [ ] **Step 3:** Commit `feat: wire game loop`.
- [ ] **Step 4:** Push to GitHub, import in Vercel (framework Vite). Open the `https://…vercel.app` URL, allow camera, repeat the first manual check.
