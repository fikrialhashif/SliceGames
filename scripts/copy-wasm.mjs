// Copy the MediaPipe vision wasm runtime into public/wasm (served statically).
import { cpSync, mkdirSync } from 'node:fs'

const src = 'node_modules/@mediapipe/tasks-vision/wasm'
const dst = 'public/wasm'
mkdirSync(dst, { recursive: true })
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(`${src}/${f}`, `${dst}/${f}`)
