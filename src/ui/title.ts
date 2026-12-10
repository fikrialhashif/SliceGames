import { WEATHERS, type WeatherId } from '../world/weather'
import { FEATURE_INFO, type Features, MAPS, QUALITY, SENSITIVITY_MAX, SENSITIVITY_MIN, type MapId, type Quality, type Settings } from '../settings'
import { PINCH_SVG } from './overlay'
import { creditsHtml } from './credits'
import { HOLE_CHARGE_S } from '../tracking/palm'
import type { BadgeView } from '../world/badges'
import { badgeSvg, TIER_NAME } from './badgeArt'
import { tintHex } from '../fx/tint'
import { ENERGY_COLORS, HOLE_COLORS, isUnlocked, SKIN_TONES, SLEEVE_COLORS, type Style, type StyleProgress, type Unlock, unlockText } from '../style'
import type { StylePreview } from './stylePreview'
import { BATTLE_DIFFICULTIES, type BattleDifficulty, CHALLENGE_DURATIONS, type ChallengeSeconds, FREE_PLAY, type GameMode, isBattleDifficulty, TRAINING } from '../world/challenge'
import { DIFFICULTY_NAME } from './battleHud'
import { fmt, getLang, type Lang, t } from '../i18n'
import { boardHtml } from './boardPanel'
import { Narrator } from '../audio/narrator'
import { VoiceBank } from '../audio/voiceBank'
import { CHAPTERS, chapterUnlocked, ENDINGS, type ChapterId, type StoryProgress } from '../world/story'
import { boardKey, type BoardMode, type RunEntry } from '../world/leaderboard'

export type MenuSound = 'move' | 'select' | 'start'

export interface TitleOptions {
  settings: Settings
  /** any setting changed (already applied to `settings`) */
  onChange: (s: Settings) => void
  onStart: (mode: GameMode) => void
  /** Best score of a timed challenge on `map` lasting `seconds` (0 if never played). */
  challengeBest: (map: MapId, seconds: number) => number
  /** Top-five runs of a board (see boardKey). */
  leaderboard: (board: string) => RunEntry[]
  /** Training lessons passed, out of how many. */
  trainingProgress: () => { passed: number; total: number }
  /** Mode Cerita: chapters done, best scores, the ending chosen. */
  storyProgress: () => StoryProgress
  /** Missions done on `map`, out of how many. */
  missionStars: (map: MapId) => { stars: number; total: number }
  /** Every badge with whether it is earned and how far along it is. */
  badges: () => BadgeView[]
  /** Stars and badges, for which colours are open. */
  styleProgress: () => StyleProgress
  /** forget the saved hand calibration so the game asks again */
  onRecalibrate: () => void
  onSound: (kind: MenuSound) => void
  /** first click/key on the page: audio may start now */
  onFirstInteraction: () => void
  /** The player picked another language: the menu is built again in it. */
  onLang: (l: Lang, reopen: 'options' | null) => void
  /** Open this panel straight away (after a language change from Opsi). */
  startOn?: 'options'
}

const CSS = `
.tt-root{position:fixed;inset:0;z-index:10;color:#f4f1ff;font:16px/1.45 system-ui,'Segoe UI',sans-serif;overflow:hidden;--a:#ffb347;--b:#ff5e3a;--glow:rgba(255,150,60,.55)}
.tt-root[data-map=neon]{--a:#3ef2ff;--b:#ff38d4;--glow:rgba(120,90,255,.6)}
.tt-root[data-map=pelabuhan]{--a:#3fd6c8;--b:#ff7a4a;--glow:rgba(60,190,210,.55)}
.tt-root[data-map=reruntuhan]{--a:#4dffd2;--b:#ff6a4a;--glow:rgba(70,230,190,.5)}
.tj-backdrop{position:fixed;inset:0;z-index:0;display:block}
.tt-shade{position:absolute;inset:0;pointer-events:none;background:
  linear-gradient(90deg,rgba(6,6,16,.86) 0%,rgba(6,6,16,.62) 32%,rgba(6,6,16,.05) 62%,rgba(6,6,16,.35) 100%),
  radial-gradient(ellipse at 50% 120%,rgba(0,0,0,.6),transparent 60%)}
.tt-scan{position:absolute;inset:0;pointer-events:none;opacity:.10;background:repeating-linear-gradient(0deg,rgba(255,255,255,.5) 0 1px,transparent 1px 3px);mix-blend-mode:overlay}
.tt-left{position:absolute;left:clamp(24px,7vw,110px);top:50%;transform:translateY(-50%);width:min(460px,80vw)}
.tt-kicker{font:700 12px/1 ui-monospace,monospace;letter-spacing:.5em;color:var(--a);opacity:.9;margin-bottom:14px;animation:tt-in .8s .1s both}
.tt-logo{position:relative;margin:0;font:900 italic clamp(48px,7vw,88px)/.9 system-ui,'Arial Black',sans-serif;letter-spacing:-.02em;text-transform:uppercase;animation:tt-in .9s .2s both}
.tt-logo span{display:block;background:linear-gradient(100deg,#fff 0%,var(--a) 38%,var(--b) 70%,#fff 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px var(--glow)) drop-shadow(0 4px 0 rgba(0,0,0,.35));animation:tt-sheen 6s linear infinite}
.tt-logo span+span{margin-left:.55em}
.tt-logo .tt-logo-tag{font-size:.5em;letter-spacing:.12em;margin-top:.3em;margin-left:.3em}
.tt-logo::after{content:'';position:absolute;left:-6%;top:49%;width:112%;height:4px;border-radius:4px;background:linear-gradient(90deg,transparent,#fff 45%,var(--a) 55%,transparent);box-shadow:0 0 18px var(--a),0 0 40px var(--b);transform:rotate(-8deg) scaleX(0);transform-origin:left;animation:tt-slash 5s 1.2s infinite}
.tt-sub{margin:18px 0 34px;color:#cfc8e8;font-size:17px;letter-spacing:.04em;animation:tt-in .9s .35s both}
.tt-menu{display:flex;flex-direction:column;gap:6px;animation:tt-in .9s .5s both}
.tt-item{position:relative;display:flex;align-items:center;gap:16px;width:100%;padding:12px 18px 12px 26px;border:0;background:transparent;color:#e9e4ff;font:800 26px/1.1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;text-align:left;cursor:pointer;transition:color .15s,transform .15s,letter-spacing .2s}
.tt-item small{font:600 11px ui-monospace,monospace;letter-spacing:.2em;color:#8c86a8;min-width:22px}
.tt-item::before{content:'';position:absolute;inset:0;transform:skewX(-14deg) scaleX(0);transform-origin:left;background:linear-gradient(90deg,var(--glow),rgba(255,255,255,.04));border-left:4px solid var(--a);transition:transform .2s;z-index:-1}
.tt-item:hover,.tt-item:focus-visible,.tt-item.on{color:#fff;transform:translateX(10px);letter-spacing:.18em;outline:none}
.tt-item:hover::before,.tt-item:focus-visible::before,.tt-item.on::before{transform:skewX(-14deg) scaleX(1)}
.tt-item:hover small,.tt-item:focus-visible small{color:var(--a)}
.tt-chip{margin-top:28px;display:inline-flex;gap:8px;align-items:center;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);font-size:13px;color:#cfc8e8;animation:tt-in .9s .65s both}
.tt-chip b{color:var(--a)}
.tt-foot{position:absolute;left:0;right:0;bottom:18px;display:flex;justify-content:center;gap:26px;font:12px ui-monospace,monospace;letter-spacing:.12em;color:#a49fc0;text-transform:uppercase;pointer-events:none;animation:tt-in 1s .9s both}
.tt-dev{display:grid;justify-items:center;gap:2px;margin:6px 0 18px;padding:18px 12px;border-radius:14px;background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.02));border:1px solid rgba(255,255,255,.1);text-align:center}
.tt-dev small{font:700 11px system-ui,sans-serif;letter-spacing:.28em;text-transform:uppercase;color:#aaa4c6}
.tt-dev b{font:900 italic 30px/1.15 system-ui,sans-serif;letter-spacing:.05em;background:linear-gradient(90deg,var(--b),#fff 50%,var(--a));-webkit-background-clip:text;background-clip:text;color:transparent}
.tt-dev span{color:#ddd8f2;font-size:14px}
.tt-dev em{font:600 normal 12px system-ui,sans-serif;color:#8d87ab}
.tt-panel h3{margin:0 0 8px;font:800 12px system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:var(--a)}
.tt-cr{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:7px;font-size:13px;line-height:1.45;color:#c9c4e0}
.tt-cr b{display:inline-block;min-width:150px;margin-right:8px;color:#fff}
.tt-cr a{color:var(--a)}
.tt-cr i{color:#8d87ab}
@media (max-width:520px){.tt-cr b{display:block;min-width:0}}
.tt-foot kbd{font:700 11px ui-monospace,monospace;padding:1px 6px;margin-right:6px;border-radius:4px;background:rgba(255,255,255,.12);color:#fff}
.tt-lang{position:absolute;right:24px;bottom:18px;z-index:2;display:flex;gap:2px;padding:3px;border-radius:999px;background:rgba(10,8,24,.6);border:1px solid rgba(255,255,255,.14)}
.tt-lang button{min-width:38px;padding:5px 9px;border:0;border-radius:999px;background:none;color:#a49fc0;font:800 12px system-ui,sans-serif;letter-spacing:.08em;cursor:pointer}
.tt-lang button.on{background:linear-gradient(100deg,var(--a),var(--b));color:#140b1e}
.tt-lang button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.tt-tap{position:absolute;right:24px;top:20px;font:12px ui-monospace,monospace;letter-spacing:.1em;color:#a49fc0;animation:tt-blink 2.4s infinite}
.tt-panel{position:absolute;right:clamp(16px,6vw,96px);top:50%;width:min(520px,calc(100vw - 32px));max-height:82vh;overflow:auto;transform:translateY(-50%);padding:26px 28px;border-radius:18px;background:linear-gradient(160deg,rgba(26,22,48,.88),rgba(10,10,22,.9));border:1px solid rgba(255,255,255,.12);box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.03) inset,0 0 60px -20px var(--glow);backdrop-filter:blur(10px);animation:tt-panel .35s cubic-bezier(.2,.9,.3,1.2) both}
.tt-panel h2{margin:0 0 4px;font:900 italic 30px/1.1 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}
.tt-panel h2 span{color:var(--a)}
.tt-panel .tt-lead{margin:0 0 18px;color:#aaa4c6;font-size:14px}
.tt-tabs{display:flex;gap:4px;margin:0 0 18px;padding:4px;border-radius:12px;background:rgba(0,0,0,.3)}
.tt-tab{flex:1;padding:8px 6px;border:0;border-radius:9px;background:transparent;color:#aaa4c6;font:700 13px system-ui,sans-serif;letter-spacing:.06em;cursor:pointer}
.tt-tab.on{background:linear-gradient(90deg,var(--a),var(--b));color:#14101f}
.tt-tab:focus-visible,.tt-seg button:focus-visible,.tt-card:focus-visible,.tt-act:focus-visible{outline:2px solid #fff;outline-offset:2px}
.tt-row{margin:0 0 18px}
.tt-switch{display:flex!important;justify-content:flex-start!important;align-items:center;gap:12px;cursor:pointer}
.tt-switch input{appearance:none;flex:none;width:40px;height:22px;margin:0;border-radius:999px;background:rgba(255,255,255,.16);position:relative;cursor:pointer;transition:background .2s}
.tt-switch input::after{content:'';position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s}
.tt-switch input:checked{background:linear-gradient(100deg,var(--a),var(--b))}
.tt-switch input:checked::after{transform:translateX(18px)}
.tt-switch input:focus-visible{outline:3px solid #fff;outline-offset:2px}
.tt-row label{display:flex;justify-content:space-between;font-weight:700;margin-bottom:8px}
.tt-row label output{font:700 14px ui-monospace,monospace;color:var(--a)}
.tt-row p{margin:6px 0 0;color:#9d97bb;font-size:13px}
.tt-range{width:100%;accent-color:var(--a);height:6px}
.tt-seg{display:flex;gap:6px}
.tt-board-maps,.tt-board-modes{margin-bottom:8px}
.tt-board-maps button,.tt-board-modes button{padding:8px 6px;font-size:13px}
.tt-runs{list-style:none;margin:6px 0 14px;padding:0;display:grid;gap:6px}
.tt-run{display:flex;align-items:center;gap:12px;padding:9px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}
.tt-run>div{flex:1;min-width:0}
.tt-run p{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0}
.tt-run-name{font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tt-run-name i{font-weight:600;color:#8f89ad}
.tt-run strong{font:900 italic 20px/1 system-ui,sans-serif;color:var(--a);font-variant-numeric:tabular-nums}
.tt-run small{display:block;margin-top:2px;color:#aaa4c6;font-size:12px}
.tt-run-n{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.08);font:900 15px system-ui,sans-serif}
.tt-run.p1 .tt-run-n{background:linear-gradient(135deg,#ffe07a,#e6a321);color:#2a1a00}
.tt-run.p2 .tt-run-n{background:linear-gradient(135deg,#f2f4f8,#a9b0bd);color:#1c2028}
.tt-run.p3 .tt-run-n{background:linear-gradient(135deg,#f0b27a,#a5642d);color:#2a1300}
.tt-run.me{border-color:var(--a);box-shadow:0 0 22px -8px var(--glow)}
.tt-run-empty{margin:10px 0 16px;padding:18px;border-radius:12px;border:1px dashed rgba(255,255,255,.18);color:#aaa4c6;text-align:center}
.tt-seg button{flex:1;padding:12px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#ddd8f2;font:700 14px system-ui,sans-serif;cursor:pointer;transition:background .15s}
.tt-seg button.on{border-color:var(--a);background:linear-gradient(180deg,var(--glow),rgba(255,255,255,.04));color:#fff;box-shadow:0 0 18px -6px var(--a)}
.tt-act{padding:10px 18px;border-radius:10px;border:1px solid var(--a);background:transparent;color:#fff;font:700 14px system-ui,sans-serif;cursor:pointer}
.tt-act:hover{background:var(--glow)}
.tt-back{margin-top:6px;padding:10px 18px;border:0;border-radius:10px;background:rgba(255,255,255,.08);color:#ddd8f2;font:700 13px system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;cursor:pointer}
.tt-back:hover,.tt-back:focus-visible{background:rgba(255,255,255,.16);outline:none}
.tt-modes{display:grid;gap:10px;margin-bottom:14px}
.tt-mode{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:16px 18px;border-radius:14px;border:2px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff;text-align:left;font:inherit;cursor:pointer;transition:transform .15s,border-color .15s,box-shadow .15s}
.tt-mode:hover,.tt-mode:focus-visible{outline:none;transform:translateX(4px);border-color:var(--a);box-shadow:0 0 24px -6px var(--glow)}
.tt-mode b{font:900 italic 22px/1.1 system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase}
.tt-mode span{color:#aaa4c6;font-size:13px}
.tt-mode em{font:700 12px system-ui,sans-serif;font-style:normal;color:var(--a)}
.tt-durs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
.tt-chapters{grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}
.tt-mode.locked{opacity:.45;cursor:not-allowed}
.tt-mode em{font-style:normal}
.tt-dur{display:flex;flex-direction:column;align-items:center;gap:2px;padding:16px 8px 12px;border-radius:14px;border:2px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff;cursor:pointer;transition:transform .15s,border-color .15s,box-shadow .15s}
.tt-dur b{font:900 italic 40px/1 system-ui,sans-serif}
.tt-dur span{font:700 11px ui-monospace,monospace;letter-spacing:.2em;color:#aaa4c6;text-transform:uppercase}
.tt-dur em{margin-top:8px;font:700 12px system-ui,sans-serif;font-style:normal;color:var(--a)}
.tt-dur:hover,.tt-dur:focus-visible{transform:translateY(-3px);border-color:var(--a);box-shadow:0 0 28px -6px var(--a);outline:none}
.tt-rules{margin:0 0 16px;padding:0 0 0 18px;color:#cfc9e6;font-size:13.5px}
.tt-rules li{margin:0 0 4px}
.tt-style-view{height:170px;margin:0 0 12px;border-radius:12px;background:radial-gradient(ellipse at 60% 60%,rgba(255,255,255,.08),rgba(0,0,0,.25));border:1px solid rgba(255,255,255,.08);overflow:hidden}
.tt-style-canvas{display:block;width:100%;height:100%}
.tt-style-row{margin:0 0 12px}
.tt-style-row label{display:flex;gap:10px;align-items:baseline;margin-bottom:6px;font-weight:700;font-size:14px}
.tt-style-row output{color:var(--a);font-weight:650;font-size:13px}
.tt-style-row output.locked{color:#aaa4c6}
.tt-sw{display:flex;flex-wrap:wrap;gap:8px}
.tt-sw button{position:relative;width:34px;height:34px;border-radius:50%;border:2px solid rgba(255,255,255,.18);background:var(--sw);cursor:pointer;transition:transform .12s,border-color .12s;outline:none}
.tt-sw button:hover,.tt-sw button:focus-visible{transform:scale(1.12);border-color:#fff}
.tt-sw button.on{border-color:#fff;box-shadow:0 0 0 3px var(--a),0 0 16px var(--a)}
.tt-sw button.locked{filter:grayscale(.75) brightness(.5);cursor:not-allowed}
.tt-sw button.locked::after{content:'';position:absolute;inset:0;margin:auto;width:12px;height:12px;background:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.6' stroke-linecap='round'%3E%3Crect x='5' y='11' width='14' height='10' rx='2'/%3E%3Cpath d='M8 11V8a4 4 0 0 1 8 0v3'/%3E%3C/svg%3E")}
.tt-panel.wide{width:min(600px,calc(100vw - 32px))}
.tt-badges{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}
.tt-badge{display:flex;flex-direction:column;align-items:center;gap:1px;padding:8px 6px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);text-align:center;outline:none}
.tt-badge:focus-visible,.tt-badge:hover{border-color:var(--a)}
.tt-badge svg{width:44px;height:44px;margin-bottom:3px}
.tt-badge:not(.on) svg{opacity:.75}
.tt-badge.on svg{filter:drop-shadow(0 0 8px rgba(255,220,140,.35))}
.tt-badge b{font:800 13px/1.2 system-ui,sans-serif;color:#fff}
.tt-badge:not(.on) b{color:#bdb7d6}
.tt-badge small{font-size:11px;line-height:1.3;color:#9d97b8}
.tt-badge i{display:block;width:80%;height:4px;margin-top:5px;border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden}
.tt-badge i u{display:block;height:100%;background:linear-gradient(90deg,var(--a),var(--b))}
.tt-badge em{margin-top:3px;font:700 11px system-ui,sans-serif;font-style:normal;color:#8c86a8;font-variant-numeric:tabular-nums}
.tt-badge.on em{color:var(--a)}
@media (max-width:520px){.tt-badges{grid-template-columns:repeat(2,1fr)}}
.tt-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:18px}
@media (max-width:640px){.tt-cards{grid-template-columns:1fr}}
.tt-weather .tt-seg button{padding:10px 4px;font-size:13px}
.tt-card{position:relative;padding:0;border-radius:14px;border:2px solid rgba(255,255,255,.12);background:#111;color:#fff;text-align:left;cursor:pointer;overflow:hidden;transition:transform .15s,border-color .15s}
.tt-card:hover{transform:translateY(-3px)}
.tt-card.on{border-color:var(--a);box-shadow:0 0 28px -6px var(--a)}
.tt-card .art{height:110px;position:relative}
.tt-card .art.senja{background:linear-gradient(180deg,#4a7cc6 0%,#e7c3c4 55%,#ffb56e 75%,#3a2a3a 76%,#2a2030 100%)}
.tt-card .art.senja::after{content:'';position:absolute;left:0;right:0;bottom:24%;height:42%;background:linear-gradient(90deg,#3a2c3c 0 8%,transparent 8% 11%,#4a3848 11% 22%,transparent 22% 26%,#3a2c3c 26% 31%,transparent 31% 35%,#4a3848 35% 52%,transparent 52% 56%,#3a2c3c 56% 64%,transparent 64% 68%,#4a3848 68% 84%,transparent 84% 88%,#3a2c3c 88% 100%);clip-path:polygon(0 30%,8% 30%,8% 60%,11% 60%,11% 0,22% 0,22% 50%,26% 50%,26% 20%,31% 20%,31% 70%,35% 70%,35% 10%,52% 10%,52% 45%,56% 45%,56% 25%,64% 25%,64% 60%,68% 60%,68% 5%,84% 5%,84% 40%,88% 40%,88% 25%,100% 25%,100% 100%,0 100%)}
.tt-card .art.senja::before{content:'';position:absolute;right:22%;top:44%;width:26px;height:26px;border-radius:50%;background:#fff3c8;box-shadow:0 0 30px 12px rgba(255,200,120,.7)}
.tt-card .art.neon{background:radial-gradient(ellipse at 50% 100%,#c03a8a 0%,#5a1f6e 30%,#0d0a2a 70%,#02020a 100%)}
.tt-card .art.neon::after{content:'';position:absolute;left:0;right:0;bottom:0;height:70%;background:
  linear-gradient(90deg,transparent 0 6%,#ff38d4 6% 6.8%,transparent 6.8% 30%,#3ef2ff 30% 30.8%,transparent 30.8% 62%,#9b5cff 62% 62.8%,transparent 62.8% 84%,#3ef2ff 84% 84.8%,transparent 84.8%),
  linear-gradient(180deg,#161228,#0b0a1a);clip-path:polygon(0 40%,10% 40%,10% 10%,22% 10%,22% 55%,28% 55%,28% 0,40% 0,40% 35%,50% 35%,50% 20%,58% 20%,58% 50%,66% 50%,66% 5%,80% 5%,80% 45%,90% 45%,90% 25%,100% 25%,100% 100%,0 100%);filter:drop-shadow(0 0 6px #ff38d4)}
.tt-card .art.neon::before{content:'';position:absolute;left:14%;top:18%;width:28px;height:8px;border-radius:4px;background:#3ef2ff;box-shadow:0 0 12px #3ef2ff,70px 14px 0 -1px #ff38d4,70px 14px 12px #ff38d4,130px -4px 0 -1px #fff,130px -4px 10px #9b5cff}
.tt-card .art.pelabuhan{background:linear-gradient(180deg,#7fc4f0 0%,#cfe9f6 52%,#2f7fa6 53%,#1f5f84 72%,#5a5f66 73%,#3e434a 100%)}
.tt-card .art.pelabuhan::after{content:'';position:absolute;left:6%;right:6%;bottom:27%;height:16%;background:
  linear-gradient(90deg,#d8553a 0 16%,transparent 16% 18%,#2f86c4 18% 34%,transparent 34% 36%,#e8b13a 36% 52%,transparent 52% 54%,#3aa86a 54% 70%,transparent 70% 72%,#d8553a 72% 88%,transparent 88% 90%,#2f86c4 90% 100%);
  clip-path:polygon(0 40%,34% 40%,34% 0,72% 0,72% 50%,100% 50%,100% 100%,0 100%)}
.tt-card .art.pelabuhan::before{content:'';position:absolute;left:44%;top:8%;width:46%;height:52%;background:linear-gradient(#ff7a4a,#ff7a4a) 18% 0/7% 100% no-repeat,linear-gradient(#ff7a4a,#ff7a4a) 0 6%/100% 9% no-repeat,linear-gradient(#2a2f36,#2a2f36) 78% 15%/2% 45% no-repeat,linear-gradient(#e8b13a,#e8b13a) 73% 60%/14% 12% no-repeat}
.tt-card .art.reruntuhan{background:linear-gradient(180deg,#3d5a5c 0%,#9fbab0 50%,#c9d6cc 62%,#5d7250 63%,#3f5238 100%)}
.tt-card .art.reruntuhan::after{content:'';position:absolute;left:0;right:0;bottom:30%;height:44%;background:#5a5a54;clip-path:polygon(4% 100%,4% 30%,9% 30%,9% 100%,16% 100%,16% 52%,21% 52%,21% 100%,30% 100%,30% 20%,33% 12%,36% 20%,36% 100%,48% 100%,48% 40%,62% 40%,62% 100%,52% 100%,52% 55%,58% 55%,58% 100%,70% 100%,70% 0,78% 0,78% 100%,86% 100%,86% 46%,91% 46%,91% 100%)}
.tt-card .art.reruntuhan::before{content:'';position:absolute;left:51%;top:47%;width:16px;height:16px;border-radius:50%;border:3px solid #4dffd2;box-shadow:0 0 14px 4px rgba(77,255,210,.7),inset 0 0 8px rgba(77,255,210,.8);z-index:1}
.tt-card .stars{position:absolute;left:8px;top:8px;z-index:1;padding:3px 9px;border-radius:999px;background:rgba(8,6,18,.72);border:1px solid rgba(255,255,255,.18);font:800 12px system-ui,sans-serif;letter-spacing:.04em;color:#ffd36a}
.tt-card .info{padding:10px 12px 12px}
.tt-card b{display:block;font-size:16px;letter-spacing:.04em}
.tt-card span{display:block;margin-top:4px;color:#aaa4c6;font-size:12px;line-height:1.35}
.tt-card .pick{position:absolute;top:8px;right:8px;padding:2px 8px;border-radius:999px;background:var(--a);color:#14101f;font:800 11px system-ui,sans-serif;letter-spacing:.08em;display:none}
.tt-card.on .pick{display:block}
.tt-keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;align-items:center;margin:0 0 18px;font-size:14px}
.tt-keys kbd{justify-self:start;font:700 12px ui-monospace,monospace;padding:3px 8px;border-radius:6px;background:rgba(255,255,255,.12);border-bottom:2px solid rgba(0,0,0,.4)}
.tt-signs{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.tt-sign{padding:12px;border-radius:12px;background:rgba(255,255,255,.05);text-align:center;font-size:13px;color:#c9c3e2}
.tt-sign b{display:block;margin:4px 0;color:#fff;font-size:15px}
.tt-sign svg{display:block;margin:0 auto;width:96px;height:112px}
@keyframes tt-in{from{opacity:0;transform:translateX(-24px)}to{opacity:1;transform:none}}
.tt-logo{animation-name:tt-in}
.tt-left .tt-logo,.tt-left .tt-menu,.tt-left .tt-sub,.tt-left .tt-kicker,.tt-left .tt-chip{will-change:transform}
@keyframes tt-panel{from{opacity:0;transform:translate(30px,-50%) scale(.97)}to{opacity:1;transform:translateY(-50%)}}
@keyframes tt-sheen{to{background-position:-220% 0}}
@keyframes tt-slash{0%{transform:rotate(-8deg) scaleX(0);opacity:1}8%{transform:rotate(-8deg) scaleX(1);opacity:1}16%,100%{transform:rotate(-8deg) scaleX(1);opacity:0}}
@keyframes tt-blink{50%{opacity:.35}}
.tt-root.out{transition:opacity .6s;opacity:0}
@media (prefers-reduced-motion:reduce){.tt-root *{animation:none!important;transition:none!important}}
@media (max-width:820px){.tt-panel{right:16px;left:16px;width:auto}.tt-shade{background:rgba(6,6,16,.7)}}
`

// Right hand making the pistol: index pointing, thumb cocked up, other fingers curled.
const GUN_SVG = () => `<svg viewBox="0 0 120 140" aria-label="${t('Contoh sign pistol: telunjuk lurus, jempol tegak, jari lain ditekuk', 'Example pistol sign: index straight, thumb up, other fingers curled')}">
  <g fill="#e0ac85" stroke="#8a5a3c" stroke-width="3" stroke-linejoin="round">
    <rect x="22" y="62" width="56" height="56" rx="16"/>
    <rect x="60" y="64" width="54" height="17" rx="8.5"/>
    <rect x="66" y="84" width="20" height="13" rx="6"/>
    <rect x="66" y="98" width="18" height="12" rx="6"/>
    <rect x="28" y="14" width="17" height="56" rx="8.5"/>
  </g>
  <g fill="#ffd25a"><circle cx="108" cy="72" r="6"/><circle cx="36" cy="20" r="6"/></g>
  <path d="M92 52 l8 -10 M100 56 l12 -6" stroke="#ffd25a" stroke-width="3" stroke-linecap="round"/>
</svg>`

// Open right palm (five fingers out) with a small black hole forming above it; a fist beside it.
const HOLE_SVG = () => `<svg viewBox="0 0 120 140" aria-label="${t('Contoh: telapak terbuka lima jari, lalu genggam untuk meledakkan', 'Example: open palm with five fingers, then close it to blast')}">
  <g fill="#e0ac85" stroke="#8a5a3c" stroke-width="3" stroke-linejoin="round">
    <rect x="30" y="70" width="58" height="56" rx="16"/>
    <rect x="31" y="30" width="13" height="50" rx="6.5"/>
    <rect x="46" y="22" width="13" height="56" rx="6.5"/>
    <rect x="61" y="26" width="13" height="52" rx="6.5"/>
    <rect x="76" y="38" width="12" height="42" rx="6"/>
    <path d="M32 100 Q12 92 10 74 Q10 66 18 68 L34 86 Z"/>
  </g>
  <circle cx="60" cy="10" r="9" fill="#9b4dff" opacity=".55"/>
  <circle cx="60" cy="10" r="5.5" fill="#0b0412" stroke="#e7c9ff" stroke-width="1.5"/>
</svg>`

const LIFT_SVG = () => `<svg viewBox="0 0 120 140" aria-label="${t('Contoh Alzar Lumen: jempol dan telunjuk dijepit, benda melayang di atasnya', 'Example Alzar Lumen: thumb and index pinched, an object floating above')}">
  <rect x="34" y="6" width="44" height="30" rx="4" fill="#8f86b8" stroke="#4d4670" stroke-width="3"/>
  <path d="M56 42v12M48 48l8-8 8 8" fill="none" stroke="#ffd25a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <g fill="#e0ac85" stroke="#8a5a3c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    <rect x="34" y="82" width="58" height="50" rx="16"/>
    <rect x="62" y="64" width="13" height="30" rx="6.5"/>
    <rect x="77" y="70" width="12" height="26" rx="6"/>
    <path d="M44 88 C40 74 46 64 54 62" fill="none" stroke-width="15"/>
    <path d="M44 88 C40 74 46 64 54 62" fill="none" stroke="#e0ac85" stroke-width="9"/>
    <path d="M38 112 C24 106 24 84 40 72" fill="none" stroke-width="15"/>
    <path d="M38 112 C24 106 24 84 40 72" fill="none" stroke="#e0ac85" stroke-width="9"/>
  </g>
  <circle cx="50" cy="66" r="6" fill="#ffd25a"/>
</svg>`

const PUSH_SVG = () => `<svg viewBox="0 0 120 140" aria-label="${t('Contoh Golpe Ventis: telapak terbuka didorong cepat ke arah kamera', 'Example Golpe Ventis: an open palm pushed quickly toward the camera')}">
  <g fill="none" stroke="#ffd25a" stroke-width="4" stroke-linecap="round">
    <path d="M96 40a40 40 0 0 1 0 60"/><path d="M106 28a56 56 0 0 1 0 84"/>
  </g>
  <g fill="#e0ac85" stroke="#8a5a3c" stroke-width="3" stroke-linejoin="round">
    <rect x="20" y="70" width="58" height="56" rx="16"/>
    <rect x="21" y="30" width="13" height="50" rx="6.5"/>
    <rect x="36" y="22" width="13" height="56" rx="6.5"/>
    <rect x="51" y="26" width="13" height="52" rx="6.5"/>
    <rect x="66" y="38" width="12" height="42" rx="6"/>
    <path d="M22 100 Q4 92 2 74 Q2 66 10 68 L24 86 Z"/>
  </g>
</svg>`

type Screen = 'main' | 'start' | 'story' | 'challenge' | 'maps' | 'collection' | 'options'
type ColTab = 'style' | 'badges' | 'records'
type OptTab = 'audio' | 'video' | 'gesture' | 'features' | 'controls' | 'credits'

let styled = false

/** Show the title screen over a live backdrop; resolves the returned close() with a fade. */
export function showTitle(opts: TitleOptions): { root: HTMLDivElement; close: () => Promise<void>; dispose: () => void } {
  if (!styled) {
    const st = document.createElement('style')
    st.textContent = CSS
    document.head.appendChild(st)
    styled = true
  }
  const s = opts.settings
  const root = document.createElement('div')
  root.className = 'tt-root'
  root.dataset.map = s.map
  root.innerHTML = `
    <div class="tt-shade"></div><div class="tt-scan"></div>
    <div class="tt-left">
      <div class="tt-kicker">${t('GESTUR · KOTA · AKSI', 'GESTURE · CITY · ACTION')}</div>
      <h1 class="tt-logo"><span>Gestura</span><span class="tt-logo-tag">City Breaker</span></h1>
      <div class="tt-sub">${t('Tebas gedung dan tembakkan energi — cukup dengan jarimu.', 'Slice buildings and fire energy — with nothing but your fingers.')}</div>
      <nav class="tt-menu" aria-label="${t('Menu utama', 'Main menu')}">
        <button class="tt-item" data-act="start"><small>01</small>${t('Mulai', 'Start')}</button>
        <button class="tt-item" data-act="story"><small>02</small>${t('Cerita', 'Story')}</button>
        <button class="tt-item" data-act="challenge"><small>03</small>${t('Tantangan Waktu', 'Time Challenge')}</button>
        <button class="tt-item" data-act="maps"><small>04</small>${t('Pilih Map', 'Choose Map')}</button>
        <button class="tt-item" data-act="collection"><small>05</small>${t('Koleksi', 'Collection')}</button>
        <button class="tt-item" data-act="options"><small>06</small>${t('Opsi', 'Options')}</button>
      </nav>
      <div class="tt-chip">Map: <b class="tt-mapname"></b></div>
    </div>
    <div class="tt-tap">${t('Klik atau tekan tombol untuk menyalakan suara', 'Click or press a key to turn on sound')}</div>
    <div class="tt-foot"><span><kbd>↑↓</kbd>${t('Pilih', 'Select')}</span><span><kbd>Enter</kbd>${t('Oke', 'OK')}</span><span><kbd>Esc</kbd>${t('Kembali', 'Back')}</span></div>`
  document.body.appendChild(root)

  const items = [...root.querySelectorAll<HTMLButtonElement>('.tt-item')]
  const mapName = root.querySelector<HTMLElement>('.tt-mapname')!
  const mapLabel = () => {
    const w = s.weather === 'clear' ? '' : ` · ${WEATHERS.find((x) => x.id === s.weather)!.name}`
    return MAPS.find((m) => m.id === s.map)!.name + w
  }
  const tap = root.querySelector<HTMLElement>('.tt-tap')!
  // Quick ID / EN switch (also in Opsi → Umum).
  const langBar = document.createElement('div')
  langBar.className = 'tt-lang'
  langBar.setAttribute('role', 'group')
  langBar.setAttribute('aria-label', 'Bahasa / Language')
  langBar.innerHTML = (['id', 'en'] as const).map((l) => `<button data-lang="${l}" class="${l === getLang() ? 'on' : ''}" aria-pressed="${l === getLang()}">${l.toUpperCase()}</button>`).join('')
  root.appendChild(langBar)
  const pickLang = (l: Lang) => {
    if (l === getLang()) return
    opts.onSound('select')
    s.lang = l
    opts.onLang(l, screen === 'options' ? 'options' : null)
  }
  for (const b of langBar.querySelectorAll<HTMLButtonElement>('[data-lang]')) b.addEventListener('click', () => pickLang(b.dataset.lang as Lang))
  let panel: HTMLElement | null = null
  let screen: Screen = 'main'
  let tab: OptTab = 'audio'
  let colTab: ColTab = 'style'
  /** Rekor tab: which map and mode is shown (starts on the chosen map's free play). */
  let boardMap: MapId = s.map
  let boardMode: BoardMode = 'free'
  let started = false

  const changed = () => {
    root.dataset.map = s.map
    mapName.textContent = mapLabel()
    opts.onChange(s)
  }
  mapName.textContent = mapLabel()

  let interacted = false
  const firstInteraction = () => {
    if (interacted) return
    interacted = true
    tap.remove()
    opts.onFirstInteraction()
  }
  root.addEventListener('pointerdown', firstInteraction)

  let preview: StylePreview | null = null
  let sample: Narrator | null = null
  let sampleReady: Promise<void> = Promise.resolve()
  const back = () => {
    preview?.stop()
    panel?.remove()
    panel = null
    screen = 'main'
    items.forEach((b) => b.classList.remove('on'))
    items[0].focus()
  }

  const open = (next: Screen) => {
    preview?.stop()
    panel?.remove()
    screen = next
    items.forEach((b) => b.classList.toggle('on', b.dataset.act === next))
    panel = document.createElement('section')
    panel.className = 'tt-panel'
    root.appendChild(panel)
    if (next === 'start') renderStart(panel)
    else if (next === 'maps') renderMaps(panel)
    else if (next === 'story') renderStory(panel)
    else if (next === 'challenge') renderChallenge(panel)
    else if (next === 'collection') renderCollection(panel)
    else renderOptions(panel)
  }

  const begin = (mode: GameMode) => {
    if (started) return
    started = true
    opts.onSound('start')
    opts.onStart(mode)
  }

  const renderStyle = (p: HTMLElement) => {
    p.classList.add('wide')
    const prog = opts.styleProgress()
    type Item = { id: string; name: string; unlock: Unlock; css: string }
    const rows: { key: keyof Style; label: string; items: Item[] }[] = [
      {
        key: 'energy',
        label: t('Energi mantra', 'Spell energy'),
        items: ENERGY_COLORS.map((c) => ({ ...c, css: c.cycle ? 'conic-gradient(#ff5a5a,#ffd25a,#5aff8a,#5ad2ff,#a05aff,#ff5ad2,#ff5a5a)' : tintHex(0xff8a1f, c.shift, c.sat) })),
      },
      { key: 'sleeve', label: t('Lengan baju', 'Sleeve'), items: SLEEVE_COLORS.map((c) => ({ ...c, css: `#${c.hex.toString(16).padStart(6, '0')}` })) },
      { key: 'skin', label: t('Warna kulit', 'Skin tone'), items: SKIN_TONES.map((c) => ({ ...c, css: skinCss(c.hex) })) },
      { key: 'hole', label: 'Vacío Eterno', items: HOLE_COLORS.map((c) => ({ ...c, css: `radial-gradient(circle,#000 34%,${tintHex(0xa64dff, c.shift, c.sat)} 38%,${tintHex(0x5a1fa8, c.shift, c.sat)} 100%)` })) },
    ]
    p.innerHTML = `<h2>${t('Kole<span>ksi</span>', 'Collec<span>tion</span>')}</h2>${colTabsHtml()}<p class="tt-lead">${t('Pilihan langsung terlihat di pratinjau dan dipakai di semua map.', 'Your picks show in the preview right away and apply on every map.')}</p>
      <div class="tt-style-view"></div>
      ${rows
        .map(
          (r) => `<div class="tt-style-row" data-key="${r.key}"><label>${r.label} <output></output></label><div class="tt-sw">${r.items
            .map((it) => {
              const open = isUnlocked(it.unlock, prog)
              return `<button class="${s.style[r.key] === it.id ? 'on' : ''}${open ? '' : ' locked'}" data-id="${it.id}" style="--sw:${it.css}" aria-label="${it.name}${open ? '' : ` (${t('terkunci', 'locked')}: ${unlockText(it.unlock)})`}" title="${it.name}${open ? '' : ` — ${unlockText(it.unlock)}`}"${open ? '' : ' aria-disabled="true"'}></button>`
            })
            .join('')}</div></div>`,
        )
        .join('')}
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    const status = (row: HTMLElement, it: Item) => {
      const out = row.querySelector('output')!
      out.textContent = isUnlocked(it.unlock, prog) ? it.name : `${it.name} · 🔒 ${unlockText(it.unlock)}`
      out.classList.toggle('locked', !isUnlocked(it.unlock, prog))
    }
    for (const r of rows) {
      const row = p.querySelector<HTMLElement>(`.tt-style-row[data-key=${r.key}]`)!
      const chosen = () => r.items.find((i) => i.id === s.style[r.key]) ?? r.items[0]
      status(row, chosen())
      for (const b of row.querySelectorAll<HTMLButtonElement>('button')) {
        const it = r.items.find((i) => i.id === b.dataset.id)!
        b.addEventListener('mouseenter', () => status(row, it))
        b.addEventListener('focus', () => status(row, it))
        b.addEventListener('mouseleave', () => status(row, chosen()))
        b.addEventListener('blur', () => status(row, chosen()))
        b.addEventListener('click', () => {
          if (!isUnlocked(it.unlock, prog)) {
            opts.onSound('move')
            return
          }
          s.style = { ...s.style, [r.key]: it.id }
          row.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b))
          opts.onSound('select')
          preview?.setStyle(s.style)
          changed()
        })
      }
    }
    p.querySelector('.tt-back')!.addEventListener('click', back)
    p.querySelector<HTMLButtonElement>('.tt-sw button.on')?.focus()
    const view = p.querySelector<HTMLElement>('.tt-style-view')!
    import('./stylePreview')
      .then(({ StylePreview }) => {
        if (panel !== p || !view.isConnected) return
        preview ??= new StylePreview(s.style)
        preview.setStyle(s.style)
        view.appendChild(preview.canvas)
        preview.start()
      })
      .catch((e) => console.warn('Style preview unavailable:', e))
  }

  /** Koleksi: Gaya and Lencana as two tabs of one panel. */
  const colTabsHtml = () =>
    `<div class="tt-tabs" role="tablist">${(
      [
        ['style', t('Gaya', 'Style')],
        ['badges', t('Lencana', 'Badges')],
        ['records', t('Rekor', 'Records')],
      ] as [ColTab, string][]
    )
      .map(([id, l]) => `<button class="tt-tab${id === colTab ? ' on' : ''}" data-col="${id}" role="tab">${l}</button>`)
      .join('')}</div>`
  const renderCollection = (p: HTMLElement) => {
    preview?.stop()
    if (colTab === 'style') renderStyle(p)
    else if (colTab === 'records') renderRecords(p)
    else renderBadges(p)
    for (const tb of p.querySelectorAll<HTMLButtonElement>('.tt-tab[data-col]')) {
      tb.addEventListener('click', () => {
        if (tb.dataset.col === colTab) return
        colTab = tb.dataset.col as ColTab
        opts.onSound('move')
        renderCollection(p)
        p.querySelector<HTMLButtonElement>(`.tt-tab[data-col="${colTab}"]`)?.focus()
      })
    }
  }

  const renderRecords = (p: HTMLElement) => {
    p.classList.add('wide')
    // Reruntuhan Rune is played as a battle (per difficulty); the cities in free play.
    const ruins = boardMap === 'reruntuhan'
    const first: [BoardMode, string][] = ruins ? BATTLE_DIFFICULTIES.map((d): [BoardMode, string] => [d, `⚔ ${DIFFICULTY_NAME[d]()}`]) : [['free', t('Main Bebas', 'Free Play')]]
    if (ruins !== isBattleDifficulty(boardMode)) boardMode = ruins ? 'normal' : 'free'
    const modes: [BoardMode, string][] = [...first, ...CHALLENGE_DURATIONS.map((sec): [BoardMode, string] => [sec, t(`${sec} detik`, `${sec} s`)])]
    const rows = opts.leaderboard(boardKey(boardMap, boardMode))
    p.innerHTML = `<h2>${t('Kole<span>ksi</span>', 'Collec<span>tion</span>')}</h2>${colTabsHtml()}<p class="tt-lead">${t('5 permainan terbaik di perangkat ini, per map dan per mode.', 'The 5 best games on this device, per map and per mode.')}</p>
      <div class="tt-seg tt-board-maps">${MAPS.map((m) => `<button data-board-map="${m.id}" class="${m.id === boardMap ? 'on' : ''}">${m.name}</button>`).join('')}</div>
      <div class="tt-seg tt-board-modes">${modes.map(([id, l]) => `<button data-board-mode="${id}" class="${id === boardMode ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${boardHtml(rows)}
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    const reopen = (sel: string) => {
      opts.onSound('move')
      renderCollection(p)
      p.querySelector<HTMLButtonElement>(sel)?.focus()
    }
    for (const b of p.querySelectorAll<HTMLButtonElement>('[data-board-map]'))
      b.addEventListener('click', () => {
        boardMap = b.dataset.boardMap as MapId
        reopen(`[data-board-map="${boardMap}"]`)
      })
    for (const b of p.querySelectorAll<HTMLButtonElement>('[data-board-mode]'))
      b.addEventListener('click', () => {
        const v = b.dataset.boardMode!
        boardMode = v === 'free' ? 'free' : isBattleDifficulty(v) ? v : (Number(v) as ChallengeSeconds)
        reopen(`[data-board-mode="${v}"]`)
      })
    p.querySelector('.tt-back')!.addEventListener('click', back)
  }

  const renderBadges = (p: HTMLElement) => {
    p.classList.add('wide')
    const list = opts.badges()
    const got = list.filter((b) => b.earned).length
    p.innerHTML = `<h2>${t('Kole<span>ksi</span>', 'Collec<span>tion</span>')}</h2>${colTabsHtml()}<p class="tt-lead">${t('Lencana', 'Badges')} <b style="color:var(--a)">${got}/${list.length}</b> · ${t('prestasi dari semua map dan semua permainan.', 'achievements from every map and every game.')}</p>
      <div class="tt-badges">${list
        .map(
          (b) => `<div class="tt-badge${b.earned ? ' on' : ''} ${b.tier}" tabindex="0" title="${TIER_NAME[b.tier]} · ${b.text}">${badgeSvg(b.tier, b.icon, b.earned)}
        <b>${b.name}</b><small>${b.text}</small>${
          b.earned ? `<em>${t('Didapat', 'Earned')}</em>` : `<i><u style="width:${Math.floor((b.progress / b.goal) * 100)}%"></u></i><em>${fmt(b.progress)}/${fmt(b.goal)}</em>`
        }</div>`,
        )
        .join('')}</div>
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    p.querySelector('.tt-back')!.addEventListener('click', back)
    p.querySelector<HTMLElement>('.tt-badge')?.focus()
  }

  const renderStart = (p: HTMLElement) => {
    const map = MAPS.find((m) => m.id === s.map)!.name
    const tp = opts.trainingProgress()
    const status = tp.passed >= tp.total ? `✓ ${t('Lulus Latihan', 'Training Graduate')} · ${tp.passed}/${tp.total}` : t(`${tp.passed}/${tp.total} pelajaran lulus`, `${tp.passed}/${tp.total} lessons passed`)
    const battle = s.map === 'reruntuhan'
    const blurb: Record<BattleDifficulty, string> = {
      easy: t('Nyawa lebih banyak, musuh lebih sedikit dan lebih lemah.', 'More health, fewer and weaker enemies.'),
      normal: t('Pertarungan seimbang: 5 gelombang, lalu Raksasa Rune.', 'A fair fight: 5 waves, then the Rune Colossus.'),
      hard: t('Musuh lebih banyak dan lebih kuat, nyawa lebih sedikit.', 'More and stronger enemies, less health.'),
    }
    const first = battle
      ? BATTLE_DIFFICULTIES.map((d) => `<button class="tt-mode" data-mode="battle" data-diff="${d}"><b>⚔ ${DIFFICULTY_NAME[d]()}</b><span>${blurb[d]}</span></button>`).join('')
      : `<button class="tt-mode" data-mode="free"><b>${t('Main Bebas', 'Free Play')}</b><span>${t(`Hancurkan ${map} sesukamu, kumpulkan skor dan misi.`, `Wreck ${map} as you like, collect points and missions.`)}</span></button>`
    p.innerHTML = `<h2>${t('Mulai <span>Main</span>', 'Start <span>Game</span>')}</h2><p class="tt-lead">${battle ? t('Pilih tingkat kesulitan pertarungan.', 'Choose the battle difficulty.') : t('Pilih cara bermain.', 'Choose how to play.')}</p>
      <div class="tt-modes">
        ${first}
        <button class="tt-mode" data-mode="training"><b>${t('Ruang Latihan', 'Training Room')}</b><span>${t('Plaza latihan dengan target yang muncul lagi. Belajar tiap gestur dengan cek jari langsung.', 'A training plaza with targets that come back. Learn each gesture with a live finger check.')}</span><em>${status}</em></button>
      </div>
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    for (const b of p.querySelectorAll<HTMLButtonElement>('.tt-mode')) {
      b.addEventListener('focus', () => opts.onSound('move'))
      b.addEventListener('click', () => {
        const d = b.dataset.diff
        begin(b.dataset.mode === 'training' ? TRAINING : b.dataset.mode === 'battle' && isBattleDifficulty(d) ? { kind: 'battle', difficulty: d } : FREE_PLAY)
      })
    }
    p.querySelector('.tt-back')!.addEventListener('click', back)
    p.querySelector<HTMLButtonElement>('.tt-mode')?.focus()
  }

  const renderStory = (p: HTMLElement) => {
    const prog = opts.storyProgress()
    const mapName = (id: MapId) => MAPS.find((m) => m.id === id)!.name
    const done = (id: ChapterId) => prog.cleared.includes(id)
    const ending = prog.ending ? `<em>✓ ${t('Ending', 'Ending')}: ${t(ENDINGS[prog.ending].title.id, ENDINGS[prog.ending].title.en)}</em>` : ''
    p.classList.add('wide')
    p.innerHTML = `<h2>${t('Mode <span>Cerita</span>', 'Story <span>Mode</span>')}</h2><p class="tt-lead">${t('Segel Kota: bebaskan rune-rune yang terkunci di bawah kota, dipandu Eco. Skill terbuka satu per satu.', 'Sealed Cities: free the runes locked beneath the cities, guided by Eco. Skills open up one by one.')}</p>
      <div class="tt-modes tt-chapters">${CHAPTERS.map((c) => {
        const open = chapterUnlocked(prog, c.id)
        const head = c.epilogue ? t('Epilog', 'Epilogue') : t(`Babak ${c.id}`, `Chapter ${c.id}`)
        const best = prog.scores[c.id]
        const status = !open ? `🔒 ${t('Selesaikan babak sebelumnya', 'Finish the chapter before')}` : c.epilogue ? (ending || t('Pilihan menantimu', 'A choice awaits')) : done(c.id) ? `<em>✓ ${t('Selesai', 'Done')}${best ? ` · ${fmt(best)}` : ''}</em>` : t('Belum dimainkan', 'Not played yet')
        return `<button class="tt-mode${open ? '' : ' locked'}" data-chapter="${c.id}"${open ? '' : ' disabled aria-disabled="true"'}><b>${head} · ${t(c.title.id, c.title.en)}</b><span>${mapName(c.map)}</span><span>${status}</span></button>`
      }).join('')}</div>
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    const pickDifficulty = () => {
      p.innerHTML = `<h2>${t('Babak 4 · <span>Gerbang Terakhir</span>', 'Chapter 4 · <span>The Last Gate</span>')}</h2><p class="tt-lead">${t('Pilih tingkat kesulitan pertarungan.', 'Choose the battle difficulty.')}</p>
        <div class="tt-modes">${BATTLE_DIFFICULTIES.map((d) => `<button class="tt-mode" data-diff="${d}"><b>⚔ ${DIFFICULTY_NAME[d]()}</b></button>`).join('')}</div>
        <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
      for (const b of p.querySelectorAll<HTMLButtonElement>('.tt-mode')) {
        b.addEventListener('focus', () => opts.onSound('move'))
        b.addEventListener('click', () => {
          const d = b.dataset.diff
          if (isBattleDifficulty(d)) begin({ kind: 'story', chapter: 4, difficulty: d })
        })
      }
      p.querySelector('.tt-back')!.addEventListener('click', () => {
        opts.onSound('move')
        renderStory(p)
      })
      p.querySelectorAll<HTMLButtonElement>('.tt-mode')[1]?.focus()
    }
    for (const b of p.querySelectorAll<HTMLButtonElement>('.tt-mode')) {
      b.addEventListener('focus', () => opts.onSound('move'))
      b.addEventListener('click', () => {
        const id = Number(b.dataset.chapter) as ChapterId
        if (!chapterUnlocked(prog, id)) return
        if (id === 4) {
          opts.onSound('select')
          pickDifficulty()
        } else begin({ kind: 'story', chapter: id, difficulty: 'normal' })
      })
    }
    p.querySelector('.tt-back')!.addEventListener('click', back)
    const next = CHAPTERS.find((c) => chapterUnlocked(prog, c.id) && !done(c.id)) ?? CHAPTERS[0]
    p.querySelector<HTMLButtonElement>(`[data-chapter="${next.id}"]`)?.focus()
  }

  const renderChallenge = (p: HTMLElement) => {
    const map = MAPS.find((m) => m.id === s.map)!.name
    p.innerHTML = `<h2>${t('Tantangan <span>Waktu</span>', 'Time <span>Challenge</span>')}</h2><p class="tt-lead">${t(`Hancurkan ${map} sebanyak mungkin sebelum waktu habis.`, `Wreck as much of ${map} as you can before time runs out.`)}</p>
      <div class="tt-durs">${CHALLENGE_DURATIONS.map((sec) => {
        const best = opts.challengeBest(s.map, sec)
        return `<button class="tt-dur" data-sec="${sec}"><b>${sec}</b><span>${t('detik', 'seconds')}</span><em>${best > 0 ? `${t('Rekor', 'Best')} ${fmt(best)}` : t('Belum ada rekor', 'No record yet')}</em></button>`
      }).join('')}</div>
      <ul class="tt-rules"><li>${t('Hitung mundur 3-2-1 dulu; mantra aktif setelah “Mulai!”.', 'A 3-2-1 countdown first; spells work after “Go!”.')}</li>
        <li>${t('Rekor disimpan terpisah untuk tiap map dan tiap durasi.', 'Records are kept separately for each map and each length.')}</li>
        <li>${t('Menu jeda (Esc) ikut menghentikan waktu.', 'The pause menu (Esc) stops the clock too.')}</li></ul>
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    for (const b of p.querySelectorAll<HTMLButtonElement>('.tt-dur')) {
      b.addEventListener('focus', () => opts.onSound('move'))
      b.addEventListener('click', () => begin({ kind: 'timed', seconds: Number(b.dataset.sec) as ChallengeSeconds }))
    }
    p.querySelector('.tt-back')!.addEventListener('click', back)
    p.querySelector<HTMLButtonElement>('.tt-dur')?.focus()
  }

  const weatherNote = (id: WeatherId) => `${WEATHERS.find((w) => w.id === id)!.note} ${t('Waktu berjalan pelan: sore ke malam (Kota Senja), malam ke pagi (Kota Neon), pagi ke siang (Kota Pelabuhan).', 'Time passes slowly: evening to night (Dusk City), night to morning (Neon City), morning to noon (Harbor City).')}`
  const renderMaps = (p: HTMLElement) => {
    p.innerHTML = `<h2>${t('Pilih <span>Map</span>', 'Choose <span>Map</span>')}</h2><p class="tt-lead">${t('Kota di belakang menu langsung berganti sebagai pratinjau.', 'The city behind the menu changes right away as a preview.')}</p>
      <div class="tt-cards">${MAPS.map(
        (m) => `<button class="tt-card${m.id === s.map ? ' on' : ''}" data-map="${m.id}"><div class="art ${m.id}"></div><i class="pick">${t('DIPILIH', 'SELECTED')}</i>${starChip(opts.missionStars(m.id))}
          <div class="info"><b>${m.name}</b><span>${m.blurb}</span></div></button>`,
      ).join('')}</div>
      <div class="tt-row tt-weather"><label>${t('Cuaca', 'Weather')}</label><div class="tt-seg">${WEATHERS.map(
        (w) => `<button data-weather="${w.id}" class="${w.id === s.weather ? 'on' : ''}">${w.name}</button>`,
      ).join('')}</div><p class="tt-wnote">${weatherNote(s.weather)}</p></div>
      <button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    for (const b of p.querySelectorAll<HTMLButtonElement>('[data-weather]')) {
      b.addEventListener('click', () => {
        s.weather = b.dataset.weather as WeatherId
        p.querySelectorAll('[data-weather]').forEach((x) => x.classList.toggle('on', x === b))
        p.querySelector('.tt-wnote')!.textContent = weatherNote(s.weather)
        opts.onSound('select')
        changed()
      })
    }
    for (const c of p.querySelectorAll<HTMLButtonElement>('.tt-card')) {
      c.addEventListener('click', () => {
        s.map = c.dataset.map as MapId
        p.querySelectorAll('.tt-card').forEach((x) => x.classList.toggle('on', x === c))
        opts.onSound('select')
        changed()
      })
    }
    p.querySelector('.tt-back')!.addEventListener('click', back)
    p.querySelector<HTMLButtonElement>('.tt-card.on')?.focus()
  }

  const renderOptions = (p: HTMLElement) => {
    const tabs: [OptTab, string][] = [
      ['audio', t('Umum', 'General')],
      ['video', t('Grafis', 'Graphics')],
      ['gesture', t('Gestur', 'Gestures')],
      ['features', t('Fitur', 'Features')],
      ['controls', t('Kontrol', 'Controls')],
      ['credits', t('Kredit', 'Credits')],
    ]
    let body = ''
    if (tab === 'credits') {
      body = creditsHtml()
    } else if (tab === 'audio') {
      body = `<div class="tt-row"><label>Bahasa · Language</label><div class="tt-seg">${(['id', 'en'] as const)
        .map((l) => `<button data-lang="${l}" class="${l === getLang() ? 'on' : ''}">${l === 'id' ? 'Indonesia' : 'English'}</button>`)
        .join('')}</div></div>
        <div class="tt-row"><label for="tt-vol">${t('Volume suara', 'Sound volume')} <output>${Math.round(s.volume * 100)}%</output></label>
        <input id="tt-vol" class="tt-range" type="range" min="0" max="100" step="5" value="${Math.round(s.volume * 100)}">
        <p>${t('0% = tanpa suara. Di dalam game, tombol M membisukan/menyalakan suara.', '0% = no sound. In the game, M mutes and unmutes.')}</p></div>
        <div class="tt-row"><label for="tt-nvol">${t('Volume narasi (Eco)', 'Narration volume (Eco)')} <output>${Math.round(s.narrationVolume * 100)}%</output></label>
        <input id="tt-nvol" class="tt-range" type="range" min="0" max="100" step="5" value="${Math.round(s.narrationVolume * 100)}">
        <p>${t('Suara pria tua yang membacakan Mode Cerita (suara bawaan browser; nyalakan/matikan di tab Fitur).', "The old man's voice reading Story Mode (the browser's own voice; switch it on/off in the Features tab).")}</p>
        <button class="tt-back tt-try">▶ ${t('Coba suara', 'Try the voice')}</button></div>`
    } else if (tab === 'features') {
      body = FEATURE_INFO.map(
        (f) => `<div class="tt-row"><label class="tt-switch"><input type="checkbox" data-feature="${f.key}"${s.features[f.key] ? ' checked' : ''}> ${f.label}</label><p>${f.note}</p></div>`,
      ).join('')
    } else if (tab === 'video') {
      body = `<div class="tt-row"><label>${t('Kualitas grafis', 'Graphics quality')}</label><div class="tt-seg">${(['low', 'medium', 'high'] as Quality[])
        .map((q) => `<button data-q="${q}" class="${q === s.quality ? 'on' : ''}">${QUALITY[q].label}</button>`)
        .join('')}</div>
        <p>${qualityNote(s.quality)}</p></div>
        <div class="tt-row"><label class="tt-switch"><input type="checkbox" data-auto-q${s.autoQuality ? ' checked' : ''}> ${t('Grafis otomatis', 'Auto graphics')}</label>
        <p>${t('Kalau game mulai patah-patah, bayangan, efek cahaya, lalu resolusi diturunkan sendiri, dan naik lagi saat sudah lancar. Tidak pernah melebihi kualitas pilihanmu.', 'If the game starts to stutter, shadows, glow and then resolution are lowered on their own, and raised again once it runs smoothly. Never above the quality you picked.')}</p></div>`
    } else if (tab === 'gesture') {
      const pct = Math.round(s.sensitivity * 100)
      body = `<div class="tt-row"><label>${t('Tangan yang dipakai', 'Playing hand')}</label><div class="tt-seg">${(['right', 'left'] as const)
        .map((h) => `<button data-hand="${h}" class="${h === s.hand ? 'on' : ''}">${h === 'right' ? t('Kanan', 'Right') : t('Kiri', 'Left')}</button>`)
        .join('')}</div>
        <p>${t('Tangan yang lain diabaikan kamera. Model tangan di layar ikut menyesuaikan.', 'The camera ignores the other hand. The hand model on screen follows your choice.')}</p></div>
        <div class="tt-row"><label for="tt-sens">${t('Sensitivitas gestur', 'Gesture sensitivity')} <output>${pct}%</output></label>
        <input id="tt-sens" class="tt-range" type="range" min="${SENSITIVITY_MIN * 100}" max="${SENSITIVITY_MAX * 100}" step="10" value="${pct}">
        <p>${t('Lebih tinggi = kibasan dan hentakan kecil/pelan sudah terhitung. Turunkan kalau sering memotong atau menembak tanpa sengaja.', 'Higher = small or slow swings and flicks already count. Lower it if you often cut or shoot by accident.')}</p></div>
        <div class="tt-row"><label>${t('Kalibrasi tangan', 'Hand calibration')}</label><button class="tt-act" data-recal>${t('Kalibrasi ulang saat mulai', 'Recalibrate at start')}</button>
        <p class="tt-recal-note">${t('Game akan meminta kamu menahan sign 2 detik untuk menyesuaikan dengan tanganmu. Di dalam game juga bisa dengan tombol C.', 'The game will ask you to hold the sign for 2 seconds to fit your hand. In the game you can also press C.')}</p></div>`
    } else {
      body = `<div class="tt-keys">
          <kbd>W / S</kbd><span>${t('Maju / mundur', 'Forward / back')}</span>
          <kbd>A / D</kbd><span>${t('Putar badan', 'Turn')}</span>
          <kbd>Q / E</kbd><span>${t('Geser ke kiri / kanan', 'Strafe left / right')}</span>
          <kbd>Shift</kbd><span>${t('Tahan untuk lari · ketuk 2× untuk dash', 'Hold to run · tap twice to dash')}</span>
          <kbd>Space</kbd><span>${t('Loncat (tahan S saat mendarat: hentakan)', 'Jump (hold S as you land: stomp)')}</span>
          <kbd>Z</kbd><span>${t('Tahan untuk jongkok', 'Hold to crouch')}</span>
          <kbd>1</kbd><span>Skill Corte Arcano</span>
          <kbd>2</kbd><span>Skill Bala Ígnea</span>
          <kbd>3</kbd><span>Skill Vacío Eterno</span>
          <kbd>4</kbd><span>Skill Alzar Lumen</span>
          <kbd>5</kbd><span>Skill Golpe Ventis</span>
          <kbd>6</kbd><span>Skill Grieta Abisal</span>
          <kbd>Esc</kbd><span>${t('Menu jeda & pengaturan', 'Pause menu & settings')}</span>
          <kbd>P</kbd><span>${t('Mode foto', 'Photo mode')}</span>
          <kbd>C</kbd><span>${t('Kalibrasi sign', 'Calibrate sign')}</span>
          <kbd>M</kbd><span>${t('Suara nyala / mati', 'Sound on / off')}</span>
          <kbd>B</kbd><span>${t('Efek cahaya & bayangan', 'Glow & shadows')}</span>
          <kbd>H</kbd><span>${t('Panel debug tangan', 'Hand debug panel')}</span>
        </div>
        <div class="tt-signs">
          <div class="tt-sign">${PINCH_SVG()}<b>Corte Arcano</b>${t('Satukan ujung jempol dan telunjuk, tarik garis melintasi gedung (waktu melambat), lalu lepaskan untuk membelah.', 'Touch your thumb and index tips, draw a line across a building (time slows), then let go to split it.')}</div>
          <div class="tt-sign">${GUN_SVG()}<b>Bala Ígnea</b>${t('Telunjuk lurus + jempol tegak, jari lain ditekuk. Hentakkan tangan sedikit ke atas untuk menembak.', 'Index straight + thumb up, other fingers curled. Flick your hand up a little to shoot.')}</div>
          <div class="tt-sign">${HOLE_SVG()}<b>Vacío Eterno</b>${t(`Buka telapak, lima jari terbuka, tahan ${HOLE_CHARGE_S} detik untuk memanggil Vacío Eterno.`, `Open your palm, all five fingers spread, and hold ${HOLE_CHARGE_S} seconds to call the Vacío Eterno.`)} ${t('Genggam tangan untuk meledakkannya.', 'Close your hand to blast it.')} <em>Ofrenda al Vacío:</em> ${t('lempar benda ke dalamnya dengan Alzar Lumen atau Mantra Ganda, dan ledakannya makin besar.', 'throw things into it with Alzar Lumen or Mantra Ganda and the blast grows bigger.')}</div>
          <div class="tt-sign">${LIFT_SVG()}<b>Alzar Lumen</b>${t('Arahkan ke benda, jepit jempol + telunjuk untuk mengangkatnya, gerakkan tangan, lalu lepas jepitan untuk melempar.', 'Aim at an object, pinch thumb + index to lift it, move your hand, then release the pinch to throw.')} <em>Mantra Ganda:</em> ${t('begitu lepas, langsung dorong telapak ke kamera (½ detik) untuk melesatkan benda itu.', 'right after letting go, push your palm at the camera (½ second) to launch the object.')}</div>
          <div class="tt-sign">${PUSH_SVG()}<b>Golpe Ventis</b>${t('Buka telapak ke arah kamera, lalu dorong cepat ke depan: gelombang kejut menghempas apa pun di depanmu.', 'Open your palm toward the camera, then push forward quickly: a shockwave blasts whatever is in front of you.')}</div>
        </div>
        <p class="tt-lead" style="margin-top:14px"><b style="color:var(--a)">Lluvia Astral</b> ${t('(mantra pamungkas): meter di bawah skor terisi dari poin. Saat penuh, angkat', '(the ultimate spell): the meter under the score fills from points. When full, raise')} <b>${t('kedua telapak tangan terbuka', 'both open palms')}</b> ${t('ke kamera selama ±1 detik, dan hujan meteor rune jatuh ke kota di depanmu.', 'to the camera for about 1 second, and a rain of rune meteors falls on the city ahead.')}</p>
        <p class="tt-lead">${t(`Pakai tangan ${s.hand === 'left' ? 'kiri' : 'kanan'} (bisa diganti di tab Gestur), sekitar 50–70 cm dari kamera, dengan cahaya yang cukup.`, `Use your ${s.hand === 'left' ? 'left' : 'right'} hand (change it in the Gestures tab), about 50–70 cm from the camera, in good light.`)}</p>`
    }
    p.innerHTML = `<h2><span>${t('Opsi', 'Options')}</span></h2><p class="tt-lead">${t('Tersimpan otomatis di browser ini.', 'Saved automatically in this browser.')}</p>
      <div class="tt-tabs" role="tablist">${tabs.map(([id, l]) => `<button class="tt-tab${id === tab ? ' on' : ''}" data-tab="${id}" role="tab">${l}</button>`).join('')}</div>
      ${body}<button class="tt-back">← ${t('Kembali', 'Back')}</button>`
    for (const tb of p.querySelectorAll<HTMLButtonElement>('.tt-tab')) {
      tb.addEventListener('click', () => {
        tab = tb.dataset.tab as OptTab
        opts.onSound('move')
        renderOptions(p)
        p.querySelector<HTMLButtonElement>(`.tt-tab[data-tab="${tab}"]`)?.focus()
      })
    }
    const vol = p.querySelector<HTMLInputElement>('#tt-vol')
    vol?.addEventListener('input', () => {
      s.volume = Number(vol.value) / 100
      vol.previousElementSibling!.querySelector('output')!.textContent = `${vol.value}%`
      changed()
    })
    vol?.addEventListener('change', () => opts.onSound('select'))
    const nvol = p.querySelector<HTMLInputElement>('#tt-nvol')
    nvol?.addEventListener('input', () => {
      s.narrationVolume = Number(nvol.value) / 100
      nvol.previousElementSibling!.querySelector('output')!.textContent = `${nvol.value}%`
      changed()
    })
    p.querySelector('.tt-try')?.addEventListener('click', async () => {
      if (!sample) {
        sample = new Narrator()
        const bank = new VoiceBank(new AudioContext(), import.meta.env.BASE_URL)
        sample.bank = bank
        sampleReady = bank.load()
      }
      await sampleReady
      const n = sample
      n.setLang(getLang())
      n.volume = s.narrationVolume
      n.say(t('Kau bisa mendengarku, Nak? Bagus… sudah berabad-abad tak ada yang bisa.', 'Can you hear me, child? Good… no one has for centuries.'))
    })
    const sens = p.querySelector<HTMLInputElement>('#tt-sens')
    sens?.addEventListener('input', () => {
      s.sensitivity = Number(sens.value) / 100
      sens.previousElementSibling!.querySelector('output')!.textContent = `${sens.value}%`
      changed()
    })
    for (const b of p.querySelectorAll<HTMLButtonElement>('[data-hand]')) {
      b.addEventListener('click', () => {
        s.hand = b.dataset.hand === 'left' ? 'left' : 'right'
        p.querySelectorAll('[data-hand]').forEach((x) => x.classList.toggle('on', x === b))
        opts.onSound('select')
        changed()
      })
    }
    for (const b of p.querySelectorAll<HTMLButtonElement>('[data-q]')) {
      b.addEventListener('click', () => {
        s.quality = b.dataset.q as Quality
        p.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b))
        p.querySelector('.tt-seg + p')!.textContent = qualityNote(s.quality)
        opts.onSound('select')
        changed()
      })
    }
    for (const b of p.querySelectorAll<HTMLButtonElement>('.tt-seg [data-lang]')) b.addEventListener('click', () => pickLang(b.dataset.lang as Lang))
    const autoQ = p.querySelector<HTMLInputElement>('[data-auto-q]')
    autoQ?.addEventListener('change', () => {
      s.autoQuality = autoQ.checked
      opts.onSound('select')
      changed()
    })
        for (const box of p.querySelectorAll<HTMLInputElement>('[data-feature]')) {
      box.addEventListener('change', () => {
        s.features[box.dataset.feature as keyof Features] = box.checked
        opts.onSound('select')
        changed()
      })
    }
    const recal = p.querySelector<HTMLButtonElement>('[data-recal]')
    recal?.addEventListener('click', () => {
      opts.onRecalibrate()
      opts.onSound('select')
      recal.textContent = t('Siap — kalibrasi saat mulai ✓', 'Ready — calibrating at start ✓')
      recal.disabled = true
    })
    p.querySelector('.tt-back')!.addEventListener('click', back)
  }

  for (const b of items) {
    b.addEventListener('mouseenter', () => {
      if (document.activeElement !== b) b.focus()
    })
    b.addEventListener('focus', () => opts.onSound('move'))
    b.addEventListener('click', () => {
      firstInteraction()
      const act = b.dataset.act as Screen
      if (screen === act) back()
      else {
        opts.onSound('select')
        open(act)
      }
    })
  }

  const onKey = (e: KeyboardEvent) => {
    firstInteraction()
    if (e.code === 'Escape' && screen !== 'main') {
      e.preventDefault()
      opts.onSound('move')
      back()
      return
    }
    if ((screen === 'start' || screen === 'story') && panel && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
      e.preventDefault()
      const modes = [...panel.querySelectorAll<HTMLButtonElement>('.tt-mode:not([disabled])')]
      const j = modes.indexOf(document.activeElement as HTMLButtonElement)
      modes[j < 0 ? 0 : (j + (e.code === 'ArrowDown' ? 1 : -1) + modes.length) % modes.length].focus()
      return
    }
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    if (screen === 'main' && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
      e.preventDefault()
      const d = e.code === 'ArrowDown' ? 1 : -1
      items[i < 0 ? 0 : (i + d + items.length) % items.length].focus()
    }
  }
  addEventListener('keydown', onKey)
  if (opts.startOn === 'options') {
    open('options')
    queueMicrotask(() => panel?.querySelector<HTMLButtonElement>('.tt-seg [data-lang].on')?.focus({ preventScroll: true }))
  }  else queueMicrotask(() => items[0].focus({ preventScroll: true }))

  return {
    root,
    /** Remove at once (no fade): the menu is being rebuilt. */
    dispose: () => {
      removeEventListener('keydown', onKey)
      preview?.dispose()
      preview = null
      root.remove()
    },
    close: () =>
      new Promise<void>((resolve) => {
        removeEventListener('keydown', onKey)
        preview?.dispose()
        preview = null
        root.classList.add('out')
        setTimeout(() => {
          root.remove()
          resolve()
        }, 600)
      }),
  }
}

/** The default skin colour as it looks under a tone (sRGB multiply, for the swatch). */
function skinCss(tone: number): string {
  const base = 0xeab89a
  const ch = (v: number, sh: number) => Math.round((((v >> sh) & 255) * ((tone >> sh) & 255)) / 255)
  return `rgb(${ch(base, 16)},${ch(base, 8)},${ch(base, 0)})`
}

function starChip(m: { stars: number; total: number }): string {
  return `<span class="stars" title="${t('Misi selesai', 'Missions done')}">★ ${m.stars}/${m.total}</span>`
}

function qualityNote(q: Quality): string {
  const p = QUALITY[q]
  const parts = [p.bloom ? t('efek cahaya (bloom)', 'glow (bloom)') : t('tanpa bloom', 'no bloom'), p.shadows ? t('bayangan matahari', 'sun shadows') : t('tanpa bayangan', 'no shadows'), t(`${p.traffic} mobil di jalan`, `${p.traffic} cars on the road`)]
  return `${parts.join(', ')}. ${q === 'high' ? t('Paling cantik; butuh GPU yang cukup.', 'Prettiest; needs a decent GPU.') : q === 'low' ? t('Paling ringan untuk laptop lama.', 'Lightest, for older laptops.') : t('Seimbang.', 'Balanced.')}`
}
