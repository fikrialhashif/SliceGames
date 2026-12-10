// Makes Eco's recorded voice: one mp3 per story line per language, into public/voice/<lang>/, then writes
// public/voice/manifest.json from the files that exist. Lines already made are skipped (delete a file to redo it).
//
// Voices: Microsoft's neural voices through the edge-tts command (pip install edge-tts; it needs the host
// speech.platform.bing.com). Slowed and lowered a little so the speaker sounds old.
//
//   npm run voice                  (both languages)
//   npm run voice -- id            (one language)
//   EDGE_TTS=/path/to/edge-tts npm run voice
import { createServer } from 'vite'
import { execFile } from 'node:child_process'
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const EDGE = process.env.EDGE_TTS ?? 'edge-tts'
const OUT = join(import.meta.dirname, '..', 'public', 'voice')
/** The old man in each language: voice, speed and pitch. */
const VOICES = {
  id: { voice: 'id-ID-ArdiNeural', rate: '-12%', pitch: '-9Hz' },
  en: { voice: 'en-US-ChristopherNeural', rate: '-10%', pitch: '-6Hz' },
}
const langs = process.argv[2] ? [process.argv[2]] : ['id', 'en']

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { narrationLines } = await vite.ssrLoadModule('/src/world/story.ts')
const { voiceKey, ttsText } = await vite.ssrLoadModule('/src/audio/voiceBank.ts')
await vite.close()

const exists = (p) => stat(p).then(() => true, () => false)
const lines = narrationLines()
for (const lang of langs) {
  const v = VOICES[lang]
  await mkdir(join(OUT, lang), { recursive: true })
  for (const l of lines) {
    const text = l[lang]
    const file = join(OUT, lang, `${voiceKey(text)}.mp3`)
    if (await exists(file)) continue
    const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy
    await run(EDGE, [...(proxy ? ['--proxy', proxy] : []), '--voice', v.voice, `--rate=${v.rate}`, `--pitch=${v.pitch}`, '--text', ttsText(text, lang), '--write-media', file])
    console.log(`${lang} ${voiceKey(text)} ${text}`)
  }
}

const manifest = {}
for (const lang of ['id', 'en']) {
  const files = await readdir(join(OUT, lang)).catch(() => [])
  manifest[lang] = files.filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort()
}
await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest) + '\n')
console.log(`manifest: id ${manifest.id.length}, en ${manifest.en.length} of ${lines.length} lines`)
