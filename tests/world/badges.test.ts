import { expect, test } from 'vitest'
import { BADGES, BadgeBook, type BadgeContext, LifeStats, loadBadges, loadLife, readBadgeContext, saveBadges, saveLife } from '../../src/world/badges'

function memory() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

const ctx = (life: LifeStats, extra: Partial<BadgeContext> = {}): BadgeContext => ({
  life,
  missionStars: { senja: { stars: 0, total: 12 }, neon: { stars: 0, total: 12 }, pelabuhan: { stars: 0, total: 12 }, reruntuhan: { stars: 0, total: 12 } },
  challengeTop: 0,
  trainingPassed: 0,
  ...extra,
})

test('about twenty badges, unique ids, each with a name, condition, icon and tier', () => {
  expect(BADGES.length).toBeGreaterThanOrEqual(18)
  expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length)
  for (const b of BADGES) {
    expect(b.name.length).toBeGreaterThan(2)
    expect(b.text.length).toBeGreaterThan(5)
    expect(['bronze', 'silver', 'gold']).toContain(b.tier)
    expect(b.icon).toMatch(/^<path|^<circle|^<rect|^<polyline|^<g/)
  }
})

test('lifetime totals add up across knocks, casts and play time', () => {
  const l = new LifeStats()
  l.feed({ type: 'knock', kind: 'apartment', by: 'slice' })
  l.feed({ type: 'knock', kind: 'building', by: 'gun' })
  l.feed({ type: 'knock', kind: 'tree', by: 'push' })
  l.feed({ type: 'knock', kind: 'car', by: 'hole' })
  l.feed({ type: 'cast', spell: 'gun' })
  l.feed({ type: 'combo', count: 12 })
  l.feed({ type: 'combo', count: 5 })
  l.feed({ type: 'ratio', ratio: 0.913 })
  l.tick(30)
  expect(l.data.buildings).toBe(2)
  expect(l.data.trees).toBe(1)
  expect(l.data.cars).toBe(1)
  expect(l.data.casts.gun).toBe(1)
  expect(l.data.bestCombo).toBe(12)
  expect(l.data.bestRatio).toBe(91)
  expect(l.data.playS).toBe(30)
  expect(l.dirty).toBe(true)
})

test('a badge is earned once, when its condition is met', () => {
  const l = new LifeStats()
  const book = new BadgeBook()
  const first = BADGES.find((b) => b.id === 'buildings-50')!
  for (let i = 0; i < 49; i++) l.feed({ type: 'knock', kind: 'building', by: 'slice' })
  expect(book.check(ctx(l)).map((b) => b.id)).not.toContain(first.id)
  expect(book.view(ctx(l)).find((v) => v.id === first.id)).toMatchObject({ earned: false, progress: 49, goal: 50 })
  l.feed({ type: 'knock', kind: 'building', by: 'slice' })
  expect(book.check(ctx(l)).map((b) => b.id)).toContain(first.id)
  expect(book.check(ctx(l)).map((b) => b.id)).not.toContain(first.id)
  expect(book.earned).toBe(1)
})

test('using all six skills in one session earns Serba Bisa', () => {
  const l = new LifeStats()
  const book = new BadgeBook()
  for (const s of ['slice', 'gun', 'hole', 'lift', 'push'] as const) l.feed({ type: 'cast', spell: s })
  expect(book.check(ctx(l)).map((b) => b.id)).not.toContain('all-skills')
  l.feed({ type: 'cast', spell: 'grieta' })
  expect(book.check(ctx(l)).map((b) => b.id)).toContain('all-skills')
})

test('badges can come from missions and challenges too', () => {
  const book = new BadgeBook()
  const got = book.check(ctx(new LifeStats(), { missionStars: { senja: { stars: 13, total: 13 }, neon: { stars: 3, total: 13 }, pelabuhan: { stars: 13, total: 13 }, reruntuhan: { stars: 0, total: 13 } }, challengeTop: 10000 }))
  const ids = got.map((b) => b.id)
  expect(ids).toContain('senja-done')
  expect(ids).not.toContain('neon-done')
  expect(ids).toContain('pelabuhan-done')
  expect(ids).toContain('challenge-10k')
})

test('lifetime stats and earned badges are saved and survive bad storage', () => {
  const st = memory()
  const l = new LifeStats()
  l.feed({ type: 'knock', kind: 'tree', by: 'slice' })
  saveLife(st, l)
  expect(l.dirty).toBe(false)
  expect(new LifeStats(loadLife(st)).data.trees).toBe(1)
  const book = new BadgeBook()
  for (let i = 0; i < 50; i++) l.feed({ type: 'knock', kind: 'building', by: 'slice' })
  book.check(ctx(l))
  saveBadges(st, book)
  expect(new BadgeBook(loadBadges(st)).earned).toBe(1)
  st.setItem('tebas-jari.life', '{x')
  expect(new LifeStats(loadLife(st)).data.trees).toBe(0)
  const broken = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
  expect(new BadgeBook(loadBadges(broken)).earned).toBe(0)
  expect(() => saveLife(broken, l)).not.toThrow()
  expect(() => saveBadges(broken, book)).not.toThrow()
})

test('the badge context is read from what is saved: mission stars and the best challenge', () => {
  const st = memory()
  st.setItem('tebas-jari.missions.neon', JSON.stringify({ done: ['neon-buildings', 'neon-cars'], progress: {} }))
  st.setItem('tebas-jari.challenge.senja.60', '4200')
  st.setItem('tebas-jari.challenge.neon.120', '9100')
  const c = readBadgeContext(st, new LifeStats())
  expect(c.missionStars.neon).toEqual({ stars: 2, total: 13 })
  expect(c.missionStars.senja.stars).toBe(0)
  expect(c.challengeTop).toBe(9100)
})

test('weather badges: lightning knocks, knocks at night, and every weather played', () => {
  const l = new LifeStats()
  l.feed({ type: 'knock', kind: 'building', by: 'storm' })
  l.feed({ type: 'knock', kind: 'tree', by: 'slice', night: true })
  l.feed({ type: 'knock', kind: 'car', by: 'storm', night: true })
  expect(l.data.stormKnocks).toBe(2)
  expect(l.data.nightKnocks).toBe(2)
  for (const w of ['clear', 'rain', 'rain', 'storm', 'fog'] as const) l.playedWeather(w)
  const book = new BadgeBook()
  const value = (id: string) => BADGES.find((b) => b.id === id)!.value(ctx(l))
  expect(value('weather-all')).toBe(4)
  l.playedWeather('snow')
  expect(value('weather-all')).toBe(5)
  expect(book.check(ctx(l)).map((b) => b.id)).toContain('weather-all')
  expect(value('storm-25')).toBe(2)
  expect(value('night-300')).toBe(2)
  // Survives a save and a reload.
  const again = new LifeStats(JSON.parse(JSON.stringify(l.data)))
  expect(again.data.weathers).toBe(l.data.weathers)
  expect(again.data.stormKnocks).toBe(2)
})

test('Lulus Latihan: earned once every training lesson has passed', () => {
  const st = memory()
  const book = new BadgeBook()
  expect(readBadgeContext(st, new LifeStats()).trainingPassed).toBe(0)
  st.setItem('tebas-jari.training', JSON.stringify(['slice', 'gun', 'hole', 'lift', 'push', 'astral']))
  expect(book.check(readBadgeContext(st, new LifeStats())).map((b) => b.id)).not.toContain('training-done')
  st.setItem('tebas-jari.training', JSON.stringify(['slice', 'gun', 'hole', 'lift', 'push', 'grieta', 'astral']))
  const got = book.check(readBadgeContext(st, new LifeStats()))
  expect(got.map((b) => b.id)).toContain('training-done')
  expect(got.find((b) => b.id === 'training-done')!.name).toBe('Lulus Latihan')
})

test('Retakan Agung: one Grieta Abisal that knocks down 8 things', () => {
  const l = new LifeStats()
  const book = new BadgeBook()
  l.feed({ type: 'grieta', things: 5 })
  expect(book.check(ctx(l)).map((b) => b.id)).not.toContain('grieta-8')
  l.feed({ type: 'grieta', things: 8 })
  expect(book.check(ctx(l)).map((b) => b.id)).toContain('grieta-8')
})

test('battles count toward lifetime defeats and wins, and their badges', () => {
  const l = new LifeStats()
  for (let i = 0; i < 200; i++) l.feed({ type: 'defeat', enemy: 'wolf', by: 'slice' })
  l.feed({ type: 'victory', difficulty: 'normal' })
  expect(l.data.defeats).toBe(200)
  expect(l.data.wins).toBe(1)
  expect(l.data.hardWins).toBe(0)
  const ids = new BadgeBook().check(ctx(l)).map((b) => b.id)
  expect(ids).toContain('battle-win')
  expect(ids).toContain('defeat-200')
  expect(ids).not.toContain('battle-hard')
  l.feed({ type: 'victory', difficulty: 'hard' })
  expect(new BadgeBook().check(ctx(l)).map((b) => b.id)).toContain('battle-hard')
})

test('the two story endings each give their own badge', () => {
  const l = new LifeStats()
  const none = new BadgeBook().check(ctx(l)).map((b) => b.id)
  expect(none).not.toContain('story-free')
  expect(none).not.toContain('story-seal')
  const got = new BadgeBook().check(ctx(l, { storyEndings: ['seal'] })).map((b) => b.id)
  expect(got).toContain('story-seal')
  expect(got).not.toContain('story-free')
  expect(new BadgeBook().check(ctx(l, { storyEndings: ['free', 'seal'] })).map((b) => b.id)).toEqual(expect.arrayContaining(['story-free', 'story-seal']))
})
