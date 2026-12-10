import { SlashSound } from './audio/sound'
import { startWebcam } from './camera/webcam'
import { loadSettings, saveSettings, type Settings } from './settings'
import { detectLang, setLang, t } from './i18n'
import { CALIBRATION_KEY } from './tracking/calibration'
import type { HandTracker } from './tracking/handTracker'
import * as overlay from './ui/overlay'
import { requestAutostart, takeAutostart } from './ui/pauseMenu'
import { showTitle } from './ui/title'
import { FREE_PLAY, type GameMode, loadChallengeBest } from './world/challenge'
import { loadMissions, MissionBook } from './world/missions'
import { LESSONS, loadTraining } from './world/training'
import { Leaderboard } from './world/leaderboard'
import { loadStory } from './world/story'
import { BadgeBook, LifeStats, loadBadges, loadLife, readBadgeContext, readStyleProgress } from './world/badges'
import type { TitleBackdrop } from './ui/titleScene'

let sound: SlashSound | null = null
let backdrop: TitleBackdrop | null = null
const storage: Pick<Storage, 'getItem' | 'setItem'> = (() => {
  try {
    return localStorage
  } catch {
    return { getItem: () => null, setItem: () => {} }
  }
})()
const browserLangs = (() => {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language]
  } catch {
    return []
  }
})()
const settings: Settings = loadSettings(storage, detectLang(browserLangs))
setLang(settings.lang)
const session: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = (() => {
  try {
    return sessionStorage
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  }
})()

/** AudioContext must be created from a click or key (browser autoplay rules). */
function ensureSound(): void {
  if (sound) return
  try {
    const ctx = new AudioContext()
    void ctx.resume()
    // After "Ulangi" the page reloads straight into the game, with no click yet
    // to unlock audio: the first key or click does it.
    if (ctx.state === 'suspended') {
      const unlock = () => void ctx.resume()
      addEventListener('keydown', unlock, { once: true })
      addEventListener('pointerdown', unlock, { once: true })
    }
    sound = new SlashSound(ctx)
    sound.setVolume(settings.volume)
    sound.loadWhoosh(`${import.meta.env.BASE_URL}sfx/blade-slice.mp3`).catch((e) => console.warn('Suara kibasan gagal dimuat, pakai suara sintetis:', e))
  } catch (e) {
    console.warn('Audio unavailable', e)
  }
}

async function start(mode: GameMode = FREE_PLAY): Promise<void> {
  ensureSound()
  overlay.showLoading(t('Membuka kamera…', 'Opening the camera…'))
  const cam = await startWebcam()
  if (!cam.ok) {
    overlay.showError(cam.reason, () => start(mode))
    return
  }
  overlay.attachPreview(cam.video)
  overlay.showLoading(t('Memuat pelacak tangan dan kota…', 'Loading the hand tracker and the city…'))
  // Heavy modules (MediaPipe, physics) load only after Mulai, in parallel.
  const gameModule = import('./game')
  gameModule.catch(() => {}) // awaited (and reported) below
  let tracker: HandTracker
  try {
    const { HandTracker } = await import('./tracking/handTracker')
    tracker = await HandTracker.create()
  } catch (e) {
    console.error(e)
    overlay.showLoading(t('Pelacak tangan gagal dimuat. Muat ulang halaman untuk mencoba lagi.', 'The hand tracker failed to load. Reload the page to try again.'))
    return
  }
  try {
    const { startGame } = await gameModule
    await startGame(cam.video, tracker, sound, settings, mode, {
      saveSettings: (s) => saveSettings(storage, s),
      // A fresh page is the cleanest reset of the 3D world, physics and tracker.
      toTitle: () => location.reload(),
      restart: () => {
        requestAutostart(session, mode)
        location.reload()
      },
      startMode: (m) => {
        requestAutostart(session, m)
        location.reload()
      },
    })
  } catch (e) {
    console.error(e)
    overlay.showLoading(t('Game gagal dimuat (grafis 3D atau physics tidak didukung). Coba Chrome/Edge terbaru lalu muat ulang halaman.', 'The game failed to load (3D graphics or physics not supported). Try the latest Chrome/Edge and reload the page.'))
    return
  }
  overlay.hide()
}

let menuTouched = false
let backdropAsked = false

function showMenu(startOn?: 'options'): void {
  const title = showTitle({
    settings,
    startOn,
    onLang: (l, reopen) => {
      setLang(l)
      saveSettings(storage, settings)
      title.dispose()
      showMenu(reopen ?? undefined)
    },
    onChange: (s) => {
      saveSettings(storage, s)
      sound?.setVolume(s.volume)
      backdrop?.setMap(s.map, s.quality)
      backdrop?.setWeather(s.weather)
    },
    onRecalibrate: () => {
      try {
        localStorage.removeItem(CALIBRATION_KEY)
      } catch {
        /* storage unavailable: the game calibrates anyway */
      }
    },
    onSound: (k) => sound?.menu(k),
    onFirstInteraction: () => {
      if (menuTouched) return
      menuTouched = true
      ensureSound()
      sound?.startAmbience()
    },
    challengeBest: (map, sec) => loadChallengeBest(storage, map, sec),
    styleProgress: () => readStyleProgress(storage),
    leaderboard: (board) => new Leaderboard(storage).list(board),
    trainingProgress: () => ({ passed: loadTraining(storage).length, total: LESSONS.length }),
    storyProgress: () => loadStory(storage),
    badges: () => {
      const life = new LifeStats(loadLife(storage))
      return new BadgeBook(loadBadges(storage)).view(readBadgeContext(storage, life))
    },
    missionStars: (map) => {
      const b = new MissionBook(map, loadMissions(storage, map))
      return { stars: b.stars, total: b.total }
    },
    onStart: async (mode) => {
      sound?.stopAmbience()
      await title.close()
      backdrop?.dispose()
      backdrop = null
      void start(mode)
    },
  })

  // Rebuilt after a language change: sound is already on, so no "click to enable sound" prompt.
  if (menuTouched) title.root.querySelector('.tt-tap')?.remove()
  // The live city behind the menu (three.js); the menu works without it if WebGL fails.
  if (backdropAsked) return
  backdropAsked = true
  import('./ui/titleScene')
    .then(({ TitleBackdrop }) => {
      backdrop = new TitleBackdrop(document.body, settings.map, settings.quality, settings.weather)
    })
    .catch((e) => console.warn('Latar menu 3D tidak tersedia:', e))
}

// "Ulangi" from the in-game menu reloads straight into a new game.
const autostart = takeAutostart(session)
if (autostart) void start(autostart)
else showMenu()
