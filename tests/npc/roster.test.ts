import { expect, test } from 'vitest'
import { DIFFICULTIES, damageFor, ENEMIES, type EnemyKind, SKILL_DAMAGE } from '../../src/npc/roster'

const KINDS: EnemyKind[] = ['golem', 'slime', 'slimelet', 'bat', 'soldier', 'archer', 'wolf', 'boar', 'hawk', 'boss']

test('every enemy has sane stats: hp, speed, reach, a telegraph before it strikes', () => {
  for (const k of KINDS) {
    const e = ENEMIES[k]
    expect(e.hp).toBeGreaterThan(0)
    expect(e.speed).toBeGreaterThan(0)
    expect(e.reach).toBeGreaterThan(e.radius)
    expect(e.windup).toBeGreaterThanOrEqual(0.3)
    expect(e.points).toBeGreaterThan(0)
  }
  expect(ENEMIES.boss.hp).toBeGreaterThan(10 * ENEMIES.golem.hp)
  expect(ENEMIES.bat.flying && ENEMIES.hawk.flying).toBe(true)
  expect(ENEMIES.golem.flying).toBe(false)
})

test('weaknesses: the golem shrugs off bolts but breaks to blasts; bats drop to bolts', () => {
  expect(damageFor('golem', 'gun')).toBeLessThan(SKILL_DAMAGE.gun)
  expect(damageFor('golem', 'hole')).toBeGreaterThan(SKILL_DAMAGE.hole)
  expect(damageFor('bat', 'gun')).toBeGreaterThan(SKILL_DAMAGE.gun)
  expect(damageFor('soldier', 'slice')).toBeGreaterThan(SKILL_DAMAGE.slice)
  // A neutral pairing is the plain skill damage, scaled by power.
  expect(damageFor('soldier', 'gun')).toBe(SKILL_DAMAGE.gun)
  expect(damageFor('soldier', 'gun', 0.5)).toBe(SKILL_DAMAGE.gun * 0.5)
})

test('only small enemies can be lifted; the boss and golem cannot', () => {
  expect(ENEMIES.wolf.liftable && ENEMIES.slime.liftable && ENEMIES.soldier.liftable).toBe(true)
  expect(ENEMIES.golem.liftable || ENEMIES.boss.liftable).toBe(false)
})

test('difficulty: easy is kinder in every way, hard harsher', () => {
  const { easy, normal, hard } = DIFFICULTIES
  expect(easy.playerHp).toBeGreaterThan(normal.playerHp)
  expect(hard.playerHp).toBeLessThan(normal.playerHp)
  expect(easy.damage).toBeLessThan(1)
  expect(hard.damage).toBeGreaterThan(1)
  expect(easy.count).toBeLessThan(hard.count)
  expect(easy.enemyHp).toBeLessThan(hard.enemyHp)
})
