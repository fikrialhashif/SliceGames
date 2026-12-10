// Makes Eco's recorded voice: one mp3 per story line per language (ElevenLabs), into public/voice/<lang>/,
// then writes public/voice/manifest.json from the files that exist. Lines already made are skipped.
//
//   npm run voice                          (both languages; NODE_USE_ENV_PROXY=1 lets fetch use the proxy)
//   npm run voice -- id                    (one language)
//
// The API key is never read here: the network proxy adds the xi-api-key header for api.elevenlabs.io.
// VOICE_ID picks a voice; otherwise the first premade voice labelled old + male is used.
import { createServer } from 'vite'
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const API = 'https://api.elevenlabs.io/v1'
const OUT = join(import.meta.dirname, '..', 'public', 'voice')
const langs = process.argv[2] ? [process.argv[2]] : ['id', 'en']

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { narrationLines } = await vite.ssrLoadModule('/src/world/story.ts')
const { voiceKey, ttsText } = await vite.ssrLoadModule('/src/audio/voiceBank.ts')
await vite.close()

async function pickVoice() {
  if (process.env.VOICE_ID) return process.env.VOICE_ID
  const r = await fetch(`${API}/voices`, { headers: { 'xi-api-key': 'proxy' } })
  if (!r.ok) throw new Error(`voices: ${r.status} ${await r.text()}`)
  const { voices } = await r.json()
  const old = voices.find((v) => /old/i.test(v.labels?.age ?? '') && /male/i.test(v.labels?.gender ?? '') && !/female/i.test(v.labels?.gender ?? ''))
  const male = voices.find((v) => /^male$/i.test(v.labels?.gender ?? ''))
  const v = old ?? male ?? voices[0]
  console.log(`voice: ${v.name} (${v.voice_id}) ${JSON.stringify(v.labels ?? {})}`)
  return v.voice_id
}

const exists = (p) => stat(p).then(() => true, () => false)
const voice = await pickVoice()
const lines = narrationLines()
for (const lang of langs) {
  await mkdir(join(OUT, lang), { recursive: true })
  for (const l of lines) {
    const text = l[lang]
    const file = join(OUT, lang, `${voiceKey(text)}.mp3`)
    if (await exists(file)) continue
    const r = await fetch(`${API}/text-to-speech/${voice}?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': 'proxy', 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: ttsText(text, lang),
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.42, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 0.9 },
      }),
    })
    if (!r.ok) throw new Error(`${lang} "${text}": ${r.status} ${await r.text()}`)
    await writeFile(file, Buffer.from(await r.arrayBuffer()))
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
