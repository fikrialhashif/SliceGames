import type * as THREE from 'three'

export type FallDecision = { aDynamic: boolean; bDynamic: boolean; pushApart: boolean }

/**
 * Which halves of a cut should fall. A half resting on the ground stays put;
 * a half in the air falls. If both still touch the ground (vertical cut),
 * both fall and get pushed apart so the cut always visibly topples.
 */
export function decideFall(a: THREE.Box3, b: THREE.Box3, groundY = 0, eps = 0.05): FallDecision {
  const aGround = a.min.y <= groundY + eps
  const bGround = b.min.y <= groundY + eps
  if (aGround && bGround) return { aDynamic: true, bDynamic: true, pushApart: true }
  return { aDynamic: !aGround, bDynamic: !bGround, pushApart: false }
}
