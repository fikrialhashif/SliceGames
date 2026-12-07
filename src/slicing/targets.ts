import * as THREE from 'three'
import { SLICE_REACH } from '../config'
import type { Cuttable } from '../types'

const frustum = new THREE.Frustum()
const projView = new THREE.Matrix4()
const box = new THREE.Box3()
const centre = new THREE.Vector3()
const camPos = new THREE.Vector3()

/** Cuttable objects visible on screen whose centre is within `reach` (what a swipe could hit). */
export function inReach(camera: THREE.PerspectiveCamera, objects: Cuttable[], reach = SLICE_REACH): Cuttable[] {
  camera.updateMatrixWorld()
  projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(projView)
  camera.getWorldPosition(camPos)
  const out: Cuttable[] = []
  for (const o of objects) {
    if (!o.cuttable) continue
    box.setFromObject(o.mesh)
    if (box.getCenter(centre).distanceTo(camPos) > reach) continue
    if (!frustum.intersectsBox(box)) continue
    out.push(o)
  }
  return out
}
