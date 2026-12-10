import { expect, test } from 'vitest'
import { resultsHtml } from '../../src/ui/results'
import { RunStats } from '../../src/world/runStats'

function stats(): RunStats {
  const s = new RunStats()
  s.playS = 187
  s.cast('gun')
  s.cast('gun')
  s.cast('hole')
  s.cast('combo')
  s.hit('building', 12)
  s.hit('tree', 3)
  s.hit('car', 1)
  return s
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

test('the results show map, destruction, score, time, combo, Mantra Ganda and what fell', () => {
  const t = text(resultsHtml({ map: 'senja', ratio: 0.913, score: 12345, prevBest: 20000, stats: stats(), auto: true }))
  expect(t).toContain('Kota Senja')
  expect(t).toContain('91%')
  expect(t).toContain('12.345')
  expect(t).toContain('Rekor 20.000')
  expect(t).toContain('3:07')
  expect(t).toMatch(/Combo tertinggi 12/)
  expect(t).toMatch(/Mantra Ganda 1/)
  expect(t).toMatch(/Gedung 1/)
  expect(t).toMatch(/Pohon 1/)
  expect(t).toMatch(/Lainnya 1/)
  expect(t).not.toContain('Rekor baru')
})

test('every spell is listed with its uses and the favourite is marked', () => {
  const html = resultsHtml({ map: 'neon', ratio: 0.4, score: 10, prevBest: 0, stats: stats(), auto: false })
  expect(text(html)).toMatch(/Bala Ígnea 2/)
  expect(text(html)).toMatch(/Corte Arcano 0/)
  expect(html).toMatch(/class="fav"[^>]*>[^<]*<b>Bala Ígnea/)
  expect(html.match(/class="fav"/g)).toHaveLength(1)
})

test('beating the old best says so; opened on its own it celebrates the city', () => {
  const html = resultsHtml({ map: 'neon', ratio: 0.9, score: 500, prevBest: 400, stats: stats(), auto: true })
  expect(text(html)).toContain('Rekor baru')
  expect(text(html)).toContain('Kota Neon')
  expect(text(html)).toMatch(/hancur/i)
})

test('a timed challenge ends with "Waktu habis!", its length and the record for that length', () => {
  const t = text(resultsHtml({ map: 'senja', ratio: 0.42, score: 3000, prevBest: 2500, stats: stats(), auto: true, challenge: 90 }))
  expect(t).toContain('Waktu habis!')
  expect(t).toContain('Tantangan 90 detik')
  expect(t).toContain('Kota Senja')
  expect(t).toContain('Rekor baru')
  expect(t).toContain('42%')
  expect(t).toContain('1:30')
})

test('free play results show the missions finished in this city and the map\'s stars', () => {
  const t = text(resultsHtml({ map: 'senja', ratio: 0.5, score: 100, prevBest: 0, stats: stats(), auto: false, missions: { finished: 2, stars: 5, total: 12 } }))
  expect(t).toMatch(/Misi selesai 2/)
  expect(t).toContain('★ 5/12')
  const plain = text(resultsHtml({ map: 'senja', ratio: 0.5, score: 100, prevBest: 0, stats: stats(), auto: false }))
  expect(plain).not.toContain('Misi')
})

test('a game in the top five shows its place and a name field holding the last name', () => {
  const h = resultsHtml({ map: 'senja', ratio: 0.5, score: 900, prevBest: 0, stats: stats(), auto: true, rank: 2, name: 'Fikri' })
  expect(text(h)).toContain('Papan rekor #2')
  expect(h).toMatch(/<input[^>]*data-name[^>]*maxlength="12"[^>]*value="Fikri"/)
  // Not in the top five (or training): no rank line.
  expect(resultsHtml({ map: 'senja', ratio: 0.5, score: 900, prevBest: 0, stats: stats(), auto: true })).not.toContain('data-name')
  expect(resultsHtml({ map: 'senja', ratio: 0.5, score: 9, prevBest: 0, stats: stats(), auto: true, rank: 1, name: '"><b>' })).toContain('value="&quot;&gt;&lt;b&gt;"')
})

test('a won battle: victory, difficulty, enemies defeated and the waves cleared', () => {
  const t = text(resultsHtml({ map: 'reruntuhan', ratio: 0.2, score: 9000, prevBest: 0, stats: stats(), auto: true, battle: { over: 'won', wave: 6, total: 6, difficulty: 'hard', defeated: 57 } }))
  expect(t).toContain('Menang!')
  expect(t).toContain('Reruntuhan Rune · Sulit')
  expect(t).toContain('Musuh dikalahkan 57')
  expect(t).toContain('Gelombang 5/5 + bos')
})

test('a lost battle says where the player fell; a paused one is "so far"', () => {
  const lost = text(resultsHtml({ map: 'reruntuhan', ratio: 0.1, score: 900, prevBest: 0, stats: stats(), auto: true, battle: { over: 'lost', wave: 3, total: 6, difficulty: 'normal', defeated: 12 } }))
  expect(lost).toContain('Tumbang di gelombang 3')
  expect(lost).toContain('Gelombang 2/5')
  const boss = text(resultsHtml({ map: 'reruntuhan', ratio: 0.1, score: 900, prevBest: 0, stats: stats(), auto: true, battle: { over: 'lost', wave: 6, total: 6, difficulty: 'easy', defeated: 40 } }))
  expect(boss).toContain('Tumbang melawan Raksasa Rune')
  const paused = text(resultsHtml({ map: 'reruntuhan', ratio: 0.1, score: 900, prevBest: 0, stats: stats(), auto: false, battle: { over: null, wave: 2, total: 6, difficulty: 'normal', defeated: 5 } }))
  expect(paused).toContain('Hasil sementara')
})
