import { videoAspect, type WebcamError } from '../camera/webcam'
import { trainingHtml, type TrainingView } from './trainingPanel'
import { fromFourThree } from '../tracking/frame'
import { acceptsHand, handWord, type PlayHand } from '../tracking/playHand'
import { DEFAULT_THRESHOLDS, type Thresholds } from '../tracking/calibration'
import { GUN_THUMB_OUT } from '../config'
import { thumbOut } from '../tracking/gun'
import { fingerRatios } from '../tracking/sign'
import type { Landmark, Vec2 } from '../types'
import type { MapId } from '../settings'
import type { CamMode } from './camStatus'
import { fmt, t } from '../i18n'

const MESSAGES: Record<WebcamError, string> = {
  get denied() {
    return t('Izin kamera ditolak. Izinkan kamera di browser lalu klik Coba lagi.', 'Camera permission was denied. Allow the camera in your browser, then click Try again.')
  },
  get 'no-camera'() {
    return t('Kamera tidak ditemukan.', 'No camera found.')
  },
  get insecure() {
    return t('Kamera butuh HTTPS.', 'The camera needs HTTPS.')
  },
  get unknown() {
    return t('Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera lalu klik Coba lagi.', 'The camera could not be opened. Close other apps using the camera, then click Try again.')
  },
}

const CSS = `
.tj-hud{--a:#ffb347;--b:#ff5e3a;--ink:#f4f1ff;--mute:#9a94b8;--bad:#ff4d5e;--panel:rgba(12,10,26,.72);--line:rgba(255,255,255,.14);color:var(--ink);font:15px/1.4 system-ui,'Segoe UI',sans-serif}
.tj-hud[data-map=neon]{--a:#3ef2ff;--b:#ff38d4}
.tj-hud[data-map=pelabuhan]{--a:#3fd6c8;--b:#ff7a4a}
.tj-hud[data-map=reruntuhan]{--a:#4dffd2;--b:#ff6a4a}
.tj-panel{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 30% 20%,rgba(60,30,90,.55),transparent 60%),rgba(8,7,18,.92);color:var(--ink);font:16px/1.5 system-ui,sans-serif;z-index:10}
.tj-card{max-width:460px;padding:28px 32px;text-align:center}
.tj-card h1{margin:0 0 12px;font-size:40px;letter-spacing:.02em}
.tj-card p{margin:8px 0}
.tj-card p:first-child::before{content:'';display:block;width:42px;height:42px;margin:0 auto 18px;border-radius:50%;border:3px solid var(--line);border-top-color:var(--a);border-right-color:var(--b);animation:tj-spin .9s linear infinite}
.tj-card:has(.tj-btn) p:first-child::before{display:none}
.tj-btn{margin-top:18px;padding:12px 32px;font:800 17px system-ui,sans-serif;letter-spacing:.04em;border:0;border-radius:10px;background:linear-gradient(100deg,var(--a),var(--b));color:#16101f;cursor:pointer;box-shadow:0 8px 24px -8px var(--b)}
.tj-btn:focus-visible{outline:3px solid #fff;outline-offset:3px}
.tj-slash{position:fixed;inset:0;pointer-events:none;z-index:4}
.tj-slow{position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(30,18,60,.12) 30%,rgba(40,24,70,.6) 75%,rgba(18,10,36,.92))}
.tj-hidden{display:none!important}

/* Hand console: skill bar stacked on the camera frame, bottom-left. */
.tj-console{position:fixed;left:18px;bottom:18px;z-index:5;display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.tj-skills{display:flex;gap:8px;font:700 13px system-ui,sans-serif}
.tj-skill{display:flex;align-items:center;gap:7px;padding:6px 12px 6px 6px;border-radius:10px;background:var(--panel);border:1px solid var(--line);color:var(--mute);transition:color .2s,border-color .2s,transform .2s}
.tj-skill svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.tj-skill kbd{display:grid;place-items:center;width:20px;height:20px;border-radius:5px;background:rgba(255,255,255,.1);color:var(--ink);font:700 11px system-ui,sans-serif}
.tj-skill.on{color:#16101f;background:linear-gradient(100deg,var(--a),var(--b));border-color:transparent;transform:translateY(-2px);box-shadow:0 6px 18px -6px var(--b)}
.tj-skill.on kbd{background:rgba(22,16,31,.22);color:#16101f}
.tj-skill-n{font:inherit;white-space:nowrap}
@media (max-width:980px){.tj-skill:not(.on) .tj-skill-n{display:none}.tj-skill:not(.on){padding-right:8px}}

.tj-speed{position:fixed;inset:0;pointer-events:none;opacity:0;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,.55) 0deg .6deg,transparent .6deg 7deg);-webkit-mask:radial-gradient(ellipse at center,transparent 38%,#000 78%);mask:radial-gradient(ellipse at center,transparent 38%,#000 78%)}
.tj-cam{position:relative;width:320px;aspect-ratio:var(--ar,4/3);cursor:pointer;--ring:var(--a);--ring2:var(--b);--spin:6s;transition:width .3s cubic-bezier(.2,.9,.3,1.1)}
.tj-cam.small{width:192px}
.tj-cam-glow{position:absolute;inset:-6px;border-radius:22px;background:conic-gradient(from var(--ang,0deg),var(--ring),var(--ring2),var(--ring),var(--ring2),var(--ring));filter:blur(14px);opacity:.55;animation:tj-hue var(--spin) ease-in-out infinite alternate;transition:opacity .3s;pointer-events:none}
.tj-cam-edge{position:absolute;inset:0;border-radius:16px;overflow:hidden;background:#07060f;box-shadow:0 14px 40px -12px rgba(0,0,0,.7)}
.tj-cam-edge::before{content:'';position:absolute;left:50%;top:50%;width:160%;aspect-ratio:1;margin:-80% 0 0 -80%;background:conic-gradient(from 0deg,var(--ring),var(--ring2) 25%,#fff 32%,var(--ring2) 40%,var(--ring) 50%,var(--ring2) 75%,#fff 82%,var(--ring2) 90%,var(--ring));animation:tj-spin var(--spin) linear infinite}
.tj-cam-view{position:absolute;inset:3px;border-radius:13px;overflow:hidden;background:#07060f}
.tj-cam-view video,.tj-cam-view canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.tj-cam-view canvas{pointer-events:none}
.tj-cam-view::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 0 18px -6px var(--ring)}
.tj-cam i{position:absolute;width:22px;height:22px;border:3px solid var(--ring);pointer-events:none;transition:transform .35s cubic-bezier(.2,1.4,.4,1),border-color .3s,opacity .3s;filter:drop-shadow(0 0 6px var(--ring))}
.tj-cam i:nth-of-type(1){left:-7px;top:-7px;border-width:3px 0 0 3px;border-radius:8px 0 0 0;transform:translate(-6px,-6px)}
.tj-cam i:nth-of-type(2){right:-7px;top:-7px;border-width:3px 3px 0 0;border-radius:0 8px 0 0;transform:translate(6px,-6px)}
.tj-cam i:nth-of-type(3){left:-7px;bottom:-7px;border-width:0 0 3px 3px;border-radius:0 0 0 8px;transform:translate(-6px,6px)}
.tj-cam i:nth-of-type(4){right:-7px;bottom:-7px;border-width:0 3px 3px 0;border-radius:0 0 8px 0;transform:translate(6px,6px)}
.tj-cam-tag{position:absolute;left:12px;top:10px;display:flex;align-items:center;gap:7px;padding:4px 11px 4px 9px;border-radius:999px;background:rgba(7,6,15,.78);border:1px solid var(--line);font:700 12.5px system-ui,sans-serif;color:var(--ink);white-space:nowrap;transition:border-color .3s}
.tj-cam-tag b{width:8px;height:8px;border-radius:50%;background:var(--ring);box-shadow:0 0 8px var(--ring)}
.tj-cam-size{position:absolute;right:10px;top:10px;display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:rgba(7,6,15,.7);border:1px solid var(--line);opacity:0;transition:opacity .2s}
.tj-cam-size svg{width:12px;height:12px;stroke:#fff;stroke-width:2.4;fill:none;stroke-linecap:round}
.tj-cam:hover .tj-cam-size,.tj-cam:focus-visible .tj-cam-size{opacity:1}
.tj-cam:focus-visible{outline:none}
.tj-cam:focus-visible .tj-cam-edge{box-shadow:0 0 0 3px #fff}
.tj-cam-burst{position:absolute;inset:0;border-radius:16px;border:3px solid var(--ring);pointer-events:none;opacity:0}

.tj-cam[data-mode=search]{--ring:#b9b4d6;--ring2:#6d6890;--spin:5s}
.tj-cam[data-mode=search] .tj-cam-glow{opacity:.3}
.tj-cam[data-mode=search] i{opacity:.55;animation:tj-breathe 1.8s ease-in-out infinite}
.tj-cam[data-mode=search] .tj-cam-tag b{animation:tj-blink 1s steps(2) infinite}
.tj-cam[data-mode=wrong]{--ring:var(--bad);--ring2:#ff9a5e;--spin:1.6s}
.tj-cam[data-mode=wrong] .tj-cam-tag{border-color:var(--bad)}
.tj-cam[data-mode=wrong] .tj-cam-glow{opacity:.85}
.tj-cam[data-mode=locked] i,.tj-cam[data-mode=ready] i,.tj-cam[data-mode=calib] i{transform:none}
.tj-cam[data-mode=ready]{--spin:2.4s}
.tj-cam[data-mode=ready] .tj-cam-glow{opacity:.95}
.tj-cam[data-mode=ready] .tj-cam-edge{box-shadow:0 0 26px -4px var(--ring),0 14px 40px -12px rgba(0,0,0,.7)}
.tj-cam[data-mode=ready] .tj-cam-tag{border-color:var(--ring)}
.tj-cam[data-mode=calib] .tj-cam-glow{opacity:.75}

@keyframes tj-spin{to{transform:rotate(360deg)}}
@keyframes tj-hue{to{filter:blur(14px) hue-rotate(40deg)}}
@keyframes tj-breathe{50%{opacity:.15}}
@keyframes tj-blink{50%{opacity:.2}}
@keyframes tj-rise{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}

.tj-help{position:fixed;right:16px;bottom:16px;max-width:300px;display:flex;flex-wrap:wrap;gap:5px 12px;padding:10px 12px;border-radius:12px;background:var(--panel);border:1px solid var(--line);color:var(--mute);font:12px/1.5 system-ui,sans-serif;z-index:5;opacity:.5;transition:opacity .25s}
.tj-help:hover{opacity:1}
.tj-help span{white-space:nowrap}
.tj-help kbd{display:inline-grid;place-items:center;min-width:18px;height:18px;margin-right:2px;padding:0 4px;border-radius:5px;background:rgba(255,255,255,.12);border-bottom:2px solid rgba(255,255,255,.08);color:var(--ink);font:700 10.5px system-ui,sans-serif}
.tj-banner{position:fixed;left:50%;top:18px;transform:translateX(-50%);min-width:320px;max-width:min(560px,90vw);padding:12px 20px;border-radius:12px;background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--a);color:var(--ink);font:600 15px/1.4 system-ui,sans-serif;text-align:center;z-index:7;animation:tj-rise .25s ease-out both;box-shadow:0 12px 30px -12px rgba(0,0,0,.6)}
.tj-hint{position:fixed;left:50%;bottom:15vh;transform:translateX(-50%);max-width:min(620px,60vw);padding:10px 22px;border-radius:999px;background:rgba(10,8,22,.62);border:1px solid var(--line);color:#fff;font:650 17px/1.3 system-ui,sans-serif;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.6);z-index:5;pointer-events:none;animation:tj-rise .25s ease-out both}
.tj-hint.go{padding:4px 26px;background:none;border-color:transparent;font:900 italic 44px/1 system-ui,'Arial Black',sans-serif;letter-spacing:.02em;color:transparent;background-image:linear-gradient(100deg,#fff,var(--a) 45%,var(--b));-webkit-background-clip:text;background-clip:text;text-shadow:none;filter:drop-shadow(0 3px 0 rgba(0,0,0,.45)) drop-shadow(0 0 14px var(--b))}
.tj-flash{position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(circle at 50% 45%,rgba(248,236,255,.95),rgba(176,96,255,.55) 45%,rgba(120,40,220,0) 80%)}
.tj-flash.fire{background:radial-gradient(circle at 50% 50%,rgba(255,240,200,0) 35%,rgba(255,150,40,.45) 75%,rgba(255,90,10,.75))}
.tj-sweep{position:fixed;inset:-10% -60%;pointer-events:none;z-index:3;opacity:0;background:linear-gradient(100deg,rgba(255,220,160,0) 30%,rgba(255,236,200,.5) 47%,rgba(255,250,235,.62) 50%,rgba(255,200,120,.45) 53%,rgba(255,180,90,0) 70%);transform:translateX(-60%)}
.tj-bar{height:6px;margin-top:9px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
.tj-bar>i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,var(--a),var(--b));transition:width .15s linear}
.tj-fps{position:fixed;right:16px;top:70px;white-space:pre;line-height:1.4;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.6);color:#eee;font:12px ui-monospace,monospace;z-index:6}
.tj-debug{position:fixed;left:18px;bottom:330px;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.65);color:#eee;font:12px/1.5 ui-monospace,monospace;z-index:6;white-space:pre}
.tj-cross{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;pointer-events:none;z-index:4;transition:transform .15s ease-out}
.tj-cross::before{content:'';position:absolute;inset:6px;border:2px solid rgba(255,255,255,.9);border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 0 8px rgba(0,0,0,.4)}
.tj-cross::after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff;box-shadow:0 0 4px rgba(0,0,0,.6)}
.tj-cross b{position:absolute;left:50%;top:50%;width:2px;height:9px;margin:-4.5px 0 0 -1px;background:#fff;border-radius:1px;box-shadow:0 0 3px rgba(0,0,0,.6);transition:transform .15s ease-out,background .15s}
.tj-cross b:nth-child(1){transform:rotate(0deg) translateY(-24px)}
.tj-cross b:nth-child(2){transform:rotate(90deg) translateY(-24px)}
.tj-cross b:nth-child(3){transform:rotate(180deg) translateY(-24px)}
.tj-cross b:nth-child(4){transform:rotate(270deg) translateY(-24px)}
.tj-cross.hot{transform:scale(.82) rotate(45deg)}
.tj-cross.hot::before{border-color:var(--b);box-shadow:0 0 14px var(--b)}
.tj-cross.hot::after,.tj-cross.hot b{background:var(--a)}
.tj-cross.hot b:nth-child(1){transform:rotate(0deg) translateY(-18px)}
.tj-cross.hot b:nth-child(2){transform:rotate(90deg) translateY(-18px)}
.tj-cross.hot b:nth-child(3){transform:rotate(180deg) translateY(-18px)}
.tj-cross.hot b:nth-child(4){transform:rotate(270deg) translateY(-18px)}
/* Destruction meter + score, top-left; combo pops on the right. */
.tj-score{position:fixed;left:18px;top:16px;z-index:5;width:230px;padding:10px 14px 12px;border-radius:14px;background:var(--panel);border:1px solid var(--line);font:700 12px system-ui,sans-serif;color:var(--mute);letter-spacing:.06em}
.tj-score-top{display:flex;justify-content:space-between;align-items:baseline;text-transform:uppercase}
.tj-score-top b{color:var(--ink);font:900 20px/1 system-ui,sans-serif;letter-spacing:0;font-variant-numeric:tabular-nums}
.tj-score-bar{height:8px;margin:7px 0 9px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden}
.tj-score-bar i{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(90deg,var(--a),var(--b));box-shadow:0 0 10px var(--b);transition:width .5s cubic-bezier(.2,.8,.3,1)}
.tj-score-pts{display:flex;justify-content:space-between;align-items:baseline}
.tj-score-pts b{color:var(--ink);font:900 18px/1 system-ui,sans-serif;letter-spacing:0;font-variant-numeric:tabular-nums}
.tj-score-pts span{font-weight:600;letter-spacing:.02em}
.tj-combo{position:fixed;right:7vw;top:30vh;z-index:5;text-align:right;pointer-events:none;transition:opacity .4s}
.tj-combo.off{opacity:0}
.tj-combo-n{display:block;font:900 italic 54px/1 system-ui,'Arial Black',sans-serif;color:transparent;background-image:linear-gradient(100deg,#fff,var(--a) 45%,var(--b));-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 3px 0 rgba(0,0,0,.45)) drop-shadow(0 0 14px var(--b))}
.tj-combo-n small{font-size:.42em;letter-spacing:.08em;margin-left:6px}
.tj-combo-m{display:inline-block;margin-top:4px;padding:2px 10px;border-radius:999px;background:linear-gradient(100deg,var(--a),var(--b));color:#16101f;font:900 15px system-ui,sans-serif}
.tj-combo-p{display:block;margin-top:4px;color:#fff;font:800 16px system-ui,sans-serif;text-shadow:0 2px 4px rgba(0,0,0,.6)}
@media (max-width:760px){.tj-score{width:170px}.tj-combo-n{font-size:38px}}
/* Skill rings: cooldown refilling, charge growing, or holding something. */
.tj-skill kbd{position:relative}
.tj-skill kbd::before{content:'';position:absolute;inset:-4px;border-radius:8px;padding:2px;background:conic-gradient(var(--ring-c,var(--a)) calc(var(--fill,0)*360deg),rgba(255,255,255,.12) 0);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;opacity:0;transition:opacity .2s}
.tj-skill[data-meter] kbd::before{opacity:1}
.tj-skill[data-meter=cooldown]{--ring-c:#9a94b8}
.tj-skill[data-meter=holding] kbd::before{animation:tj-breathe .9s ease-in-out infinite}
.tj-skill.on[data-meter] kbd::before{--ring-c:#16101f;background:conic-gradient(#16101f calc(var(--fill,0)*360deg),rgba(22,16,31,.2) 0)}
/* First-game tutorial card, under the score panel. */
.tj-tut{position:fixed;left:18px;top:146px;z-index:6;width:280px;padding:12px 14px;border-radius:14px;background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--a);box-shadow:0 12px 30px -12px rgba(0,0,0,.6);animation:tj-rise-l .3s ease-out both}
.tj-tut small{display:block;color:var(--mute);font:800 11px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.tj-tut b{display:block;margin:2px 0 4px;font:900 18px/1.2 system-ui,sans-serif}
.tj-tut p{margin:0;font-size:13.5px;line-height:1.45}
.tj-tut-dots{display:flex;gap:5px;margin:10px 0 0}
.tj-tut-dots i{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.14)}
.tj-tut-dots i.on{background:linear-gradient(90deg,var(--a),var(--b))}
.tj-tut button{margin-top:10px;padding:5px 10px;border-radius:8px;border:1px solid var(--line);background:rgba(255,255,255,.06);color:var(--mute);font:700 12px system-ui,sans-serif;cursor:pointer}
.tj-tut button:hover{color:var(--ink);border-color:var(--a)}
.tj-tut.ok{border-left-color:#5fdc6a}
.tj-spell{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);display:grid;place-items:center;pointer-events:none;z-index:6;opacity:0}
.tj-spell.go{animation:tj-spell-in 1.6s ease-out forwards}
.tj-spell svg{grid-area:1/1;width:240px;height:240px;color:var(--a);filter:drop-shadow(0 0 10px var(--b));animation:tj-spell-turn 1.6s ease-out forwards}
.tj-spell b{grid-area:1/1;font:italic 800 34px Georgia,'Times New Roman',serif;letter-spacing:.08em;white-space:nowrap;color:#fff;text-shadow:0 0 14px var(--b),0 0 28px var(--a),0 2px 3px rgba(0,0,0,.7)}
.tj-spell.combo b{font-size:42px}
.tj-spell.combo svg{width:300px;height:300px}
@keyframes tj-spell-in{0%{opacity:0;transform:translate(-50%,-50%) scale(.82)}14%{opacity:1;transform:translate(-50%,-50%) scale(1.04)}26%{transform:translate(-50%,-50%) scale(1)}72%{opacity:1}100%{opacity:0;transform:translate(-50%,-56%) scale(1.02)}}
@keyframes tj-spell-turn{from{transform:rotate(-40deg) scale(.6);opacity:.2}30%{opacity:.85}to{transform:rotate(50deg) scale(1.1);opacity:.5}}
@media (max-width:760px){.tj-spell b{font-size:24px}.tj-spell.combo b{font-size:30px}.tj-spell svg{width:170px;height:170px}.tj-spell.combo svg{width:210px;height:210px}}
@media (prefers-reduced-motion:reduce){.tj-spell svg{animation:none;opacity:.6}}
@keyframes tj-rise-l{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}
.tj-hud.tj-hud-off>*{visibility:hidden!important}
.tj-timer{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:10px;padding:6px 18px 6px 12px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--ink);pointer-events:none}
.tj-timer svg{width:20px;height:20px;fill:none;stroke:var(--a);stroke-width:2.2;stroke-linecap:round}
.tj-timer b{font:900 26px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.tj-timer.warn{border-color:var(--bad);background:rgba(90,10,24,.78);animation:tj-timer-warn .5s steps(1) infinite}
.tj-timer.warn svg{stroke:#ffb3bb}
.tj-timer.warn b{color:#ffd6db}
@keyframes tj-timer-warn{50%{background:rgba(255,77,94,.55);box-shadow:0 0 24px rgba(255,77,94,.7)}}
.tj-hud.tj-timed .tj-banner{top:64px}
.tj-astral{margin-top:9px;padding-top:8px;border-top:1px solid var(--line)}
.tj-astral-top{display:flex;justify-content:space-between;align-items:center;font:800 10.5px system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--mute)}
.tj-astral-top svg{width:13px;height:13px;margin-right:5px;vertical-align:-2px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}
.tj-astral-bar{height:6px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}
.tj-astral-bar i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#8fd3ff,#fff3b0);transition:width .4s}
.tj-astral.ready .tj-astral-top{color:#fff3b0}
.tj-astral.ready .tj-astral-bar i{background:linear-gradient(90deg,#fff3b0,#fff,#fff3b0);background-size:200% 100%;animation:tj-astral-shine 1.2s linear infinite;box-shadow:0 0 10px #fff3b0}
.tj-astral.ready{animation:tj-astral-pulse 1.6s ease-in-out infinite}
@keyframes tj-astral-shine{to{background-position:-200% 0}}
@keyframes tj-astral-pulse{50%{filter:drop-shadow(0 0 6px rgba(255,243,176,.6))}}
@media (prefers-reduced-motion:reduce){.tj-astral.ready,.tj-astral.ready .tj-astral-bar i{animation:none}}
.tj-badge-toast{position:fixed;right:18px;top:72px;z-index:7;display:flex;align-items:center;gap:12px;width:280px;padding:10px 14px 10px 10px;border-radius:14px;background:var(--panel);border:1px solid var(--line);box-shadow:0 14px 34px -12px rgba(0,0,0,.7);pointer-events:none;animation:tj-badge-in 4.2s ease-out both}
.tj-badge-toast svg{flex:none;width:56px;height:56px;filter:drop-shadow(0 0 10px rgba(255,220,140,.45))}
.tj-badge-toast small{display:block;color:var(--a);font:800 10.5px system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase}
.tj-badge-toast b{display:block;margin:1px 0 2px;font:900 16px/1.2 system-ui,sans-serif}
.tj-badge-toast p{margin:0;color:var(--mute);font-size:12px;line-height:1.35}
@keyframes tj-badge-in{0%{opacity:0;transform:translateX(40px)}8%{opacity:1;transform:none}88%{opacity:1;transform:none}100%{opacity:0;transform:translateX(40px)}}
@media (prefers-reduced-motion:reduce){.tj-badge-toast{animation:tj-fade-out 4.2s linear both}}
@keyframes tj-fade-out{0%,88%{opacity:1}100%{opacity:0}}
.tj-miss{position:fixed;left:18px;top:146px;z-index:5;width:230px;padding:10px 14px 8px;border-radius:14px;background:var(--panel);border:1px solid var(--line);pointer-events:none}
.tj-hud:has(.tj-tut) .tj-miss{display:none}
.tj-miss-h{display:flex;justify-content:space-between;align-items:baseline;color:var(--mute);font:800 11px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.tj-miss-h span{color:var(--a);letter-spacing:.04em}
.tj-miss ul{list-style:none;margin:6px 0 0;padding:0}
.tj-miss li{margin:0 0 7px}
.tj-miss li p{margin:0;font:650 12.5px/1.3 system-ui,sans-serif;color:var(--ink)}
.tj-miss li div{display:flex;align-items:center;gap:8px;margin-top:3px}
.tj-miss li div span{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden}
.tj-miss li div i{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,var(--a),var(--b));transition:width .3s}
.tj-miss li small{color:var(--mute);font:700 11px system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tj-miss li.new{animation:tj-miss-new 1.2s ease-out}
@keyframes tj-miss-new{0%{opacity:0;transform:translateX(-12px)}30%{opacity:1;transform:none}}
@media (max-width:760px){.tj-miss{width:170px;top:100px}}
@media (max-height:560px){.tj-miss{display:none}}
@media (prefers-reduced-motion:reduce){.tj-miss li.new{animation:none}}
.tj-tr{position:fixed;right:18px;top:76px;z-index:5;width:270px;padding:10px 14px 10px;border-radius:14px;background:var(--panel);border:1px solid var(--line);pointer-events:none;color:var(--ink);font:13px/1.35 system-ui,sans-serif}
.tj-tr-h{display:flex;justify-content:space-between;align-items:baseline;color:var(--mute);font:800 11px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.tj-tr-h span{color:var(--a);letter-spacing:.04em}
.tj-tr ul{list-style:none;margin:6px 0 0;padding:0}
.tj-tr-list li{display:flex;align-items:center;gap:8px;padding:3px 6px;margin:0 -6px;border-radius:8px;color:var(--mute)}
.tj-tr-list li p{flex:1;margin:0;font-weight:650}
.tj-tr-list li b{width:14px;text-align:center}
.tj-tr-list li small{font:700 11px system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tj-tr-list li.done{color:#7dffa8}
.tj-tr-list li.cur{color:var(--ink);background:rgba(255,255,255,.08);box-shadow:inset 3px 0 0 var(--a)}
.tj-tr-grad{margin:8px 0 0;padding:6px 8px;border-radius:8px;text-align:center;font:900 italic 13px system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#1a1200;background:linear-gradient(90deg,#ffd25a,#ff9a3c)}
.tj-tr-text{margin:9px 0 0;color:var(--ink);font-size:12.5px}
.tj-tr-sub{margin-top:8px;color:var(--mute);font:800 10.5px system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.tj-tr-checks{display:flex;flex-wrap:wrap;gap:4px}
.tj-tr-checks li{padding:2px 7px;border-radius:999px;font:700 11.5px system-ui,sans-serif}
.tj-tr-checks li.ok{color:#0d2a17;background:#6dff9c}
.tj-tr-checks li.no{color:#fff;background:#e8434f}
.tj-tr-hint{margin-top:8px;padding:6px 8px;border-radius:8px;font-weight:750;background:rgba(232,67,79,.18);border:1px solid rgba(232,67,79,.5)}
.tj-tr-hint.ready{background:rgba(109,255,156,.15);border-color:rgba(109,255,156,.55)}
@media (max-width:760px){.tj-tr{width:200px;top:68px;font-size:11.5px}}
@media (max-height:620px){.tj-tr-text{display:none}}
.tj-count{position:fixed;left:50%;top:42%;transform:translate(-50%,-50%);z-index:7;pointer-events:none;font:900 italic 150px/1 system-ui,'Arial Black',sans-serif;color:transparent;background-image:linear-gradient(100deg,#fff,var(--a) 45%,var(--b));-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 6px 0 rgba(0,0,0,.45)) drop-shadow(0 0 26px var(--b));animation:tj-count-pop .9s cubic-bezier(.2,.9,.3,1.2) both}
.tj-count.go{font-size:110px}
@keyframes tj-count-pop{0%{opacity:0;transform:translate(-50%,-50%) scale(1.8)}25%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.92)}}
@media (prefers-reduced-motion:reduce){.tj-timer.warn{animation:none}.tj-count{animation:none}}
@media (max-width:760px){.tj-cam{width:200px}.tj-cam.small{width:136px}.tj-help{display:none}.tj-debug{bottom:240px}}
@media (prefers-reduced-motion:reduce){.tj-cam-edge::before,.tj-cam-glow,.tj-cam i,.tj-cam-tag b,.tj-card p:first-child::before{animation:none!important}}
`

// Back of a right hand pinching: thumb and index tips joined, the other three fingers up.
export const PINCH_SVG = () => `<svg viewBox="0 0 120 140" aria-label="${t('Contoh: ujung jempol dan telunjuk disatukan, tiga jari lain tegak', 'Example: thumb and index tips together, the other three fingers up')}">
  <g fill="#e0ac85" stroke="#8a5a3c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    <rect x="44" y="8" width="15" height="70" rx="7.5"/>
    <rect x="62" y="14" width="14" height="64" rx="7"/>
    <rect x="79" y="28" width="12" height="52" rx="6"/>
    <rect x="34" y="66" width="60" height="58" rx="16"/>
    <path d="M42 72 C40 54 34 40 26 34" fill="none" stroke-width="15"/>
    <path d="M42 72 C40 54 34 40 26 34" fill="none" stroke="#e0ac85" stroke-width="9"/>
    <path d="M38 104 C20 98 12 74 22 40" fill="none" stroke-width="15"/>
    <path d="M38 104 C20 98 12 74 22 40" fill="none" stroke="#e0ac85" stroke-width="9"/>
  </g>
  <circle cx="24" cy="36" r="7" fill="#ffd25a"/>
</svg>`

let root: HTMLDivElement | null = null
let panel: HTMLDivElement | null = null
let accent = '#ffb347'

function ensureRoot(): HTMLDivElement {
  if (!root) {
    const style = document.createElement('style')
    style.textContent = CSS
    document.head.appendChild(style)
    root = document.createElement('div')
    root.className = 'tj-hud'
    document.body.appendChild(root)
  }
  return root
}

/** Add an element to the HUD layer (themed with the map's colours). */
export function addToHud(el: HTMLElement): void {
  ensureRoot().appendChild(el)
}

function showPanel(html: string, button?: { label: string; onClick: () => void }): void {
  hide()
  panel = document.createElement('div')
  panel.className = 'tj-panel'
  const card = document.createElement('div')
  card.className = 'tj-card'
  card.innerHTML = html
  if (button) {
    const b = document.createElement('button')
    b.className = 'tj-btn'
    b.textContent = button.label
    b.addEventListener('click', button.onClick, { once: true })
    card.appendChild(b)
    queueMicrotask(() => b.focus())
  }
  panel.appendChild(card)
  ensureRoot().appendChild(panel)
}

/** Remove any full-screen panel. */
export function hide(): void {
  panel?.remove()
  panel = null
}

export function showLoading(text: string): void {
  showPanel(`<p>${text}</p>`)
}

export function showError(reason: WebcamError, onRetry: () => void): void {
  showPanel(`<p>${MESSAGES[reason]}</p>`, { label: t('Coba lagi', 'Try again'), onClick: onRetry })
}

const ACCENT: Record<MapId, string> = { senja: '#ffb347', neon: '#3ef2ff', pelabuhan: '#3fd6c8', reruntuhan: '#4dffd2' }

/** Colour the HUD for the map being played (Senja warm, Neon cyan/magenta, Pelabuhan sea teal). */
export function setTheme(map: MapId): void {
  ensureRoot().dataset.map = map
  accent = ACCENT[map]
}

let consoleBox: HTMLDivElement | null = null
let cam: HTMLDivElement | null = null
let camView: HTMLDivElement | null = null
/** Width / height of the webcam picture shown in the frame. */
let camAspect = 4 / 3
let camTag: HTMLSpanElement | null = null
let camBurst: HTMLDivElement | null = null
let camMode: CamMode | null = null

/** Bottom-left column: skill bar on top of the camera frame. */
function ensureConsole(): HTMLDivElement {
  if (!consoleBox) {
    consoleBox = document.createElement('div')
    consoleBox.className = 'tj-console'
    ensureRoot().appendChild(consoleBox)
  }
  return consoleBox
}

const SHRINK = '<svg viewBox="0 0 12 12"><path d="M1 4h3V1M11 8H8v3M4 4 1 1M8 8l3 3"/></svg>'
const GROW = '<svg viewBox="0 0 12 12"><path d="M1 4V1h3M11 8v3H8M1 1l3 3M11 11 8 8"/></svg>'

/** Camera frame: neon glow edge, corner brackets that lock onto the hand, a status tag. Click to resize. */
function ensureCam(): HTMLDivElement {
  if (!cam) {
    cam = document.createElement('div')
    cam.className = 'tj-cam'
    cam.tabIndex = 0
    cam.setAttribute('role', 'button')
    cam.setAttribute('aria-label', t('Kamera. Klik untuk mengubah ukuran', 'Camera. Click to resize'))
    cam.innerHTML = `<div class="tj-cam-glow"></div><div class="tj-cam-edge"></div><div class="tj-cam-view"></div>
<div class="tj-cam-burst"></div><i></i><i></i><i></i><i></i>
<div class="tj-cam-tag" aria-live="polite"><b></b><span></span></div><div class="tj-cam-size">${SHRINK}</div>`
    camView = cam.querySelector('.tj-cam-view')
    camTag = cam.querySelector('.tj-cam-tag span')
    camBurst = cam.querySelector('.tj-cam-burst')
    const size = cam.querySelector('.tj-cam-size')!
    const toggle = () => {
      const small = cam!.classList.toggle('small')
      size.innerHTML = small ? GROW : SHRINK
    }
    cam.addEventListener('click', toggle)
    cam.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        toggle()
      }
    })
    ensureConsole().appendChild(cam)
    setCamStatus({ mode: 'search', text: t('Mencari tangan', 'Looking for hand') })
  }
  return cam
}

/** Frame mode + status text. Cheap to call every frame. */
export function setCamStatus(st: { mode: CamMode; text: string }): void {
  const c = ensureCam()
  if (st.mode === camMode && camTag!.textContent === st.text) return
  camMode = st.mode
  c.dataset.mode = st.mode
  camTag!.textContent = st.text
}

/** Ring burst out of the camera frame after a cut or a shot. */
export function pulseCam(strength = 1): void {
  if (!camBurst || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const k = Math.min(1, Math.max(0.3, strength))
  camBurst.animate(
    [
      { opacity: 0.95, transform: 'scale(1)' },
      { opacity: 0, transform: `scale(${1 + 0.08 * k}, ${1 + 0.11 * k})` },
    ],
    { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' },
  )
}

/** Mirrored camera preview inside the frame, bottom-left. */
export function attachPreview(video: HTMLVideoElement): void {
  video.className = ''
  const c = ensureCam()
  camAspect = videoAspect(video.videoWidth, video.videoHeight)
  c.style.setProperty('--ar', String(camAspect))
  camView!.prepend(video)
}

// Bones between MediaPipe hand landmarks.
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]
const FINGERS = [
  { key: 'index', label: 'telunjuk  ', en: 'index     ', joints: [5, 6, 7, 8], want: 'lurus' },
  { key: 'middle', label: 'tengah    ', en: 'middle    ', joints: [9, 10, 11, 12], want: 'lurus' },
  { key: 'ring', label: 'manis     ', en: 'ring      ', joints: [13, 14, 15, 16], want: 'tekuk' },
  { key: 'pinky', label: 'kelingking', en: 'little    ', joints: [17, 18, 19, 20], want: 'tekuk' },
] as const
/** Finger state as printed in the debug readout. */
const stateWord = (s: string) => (s === 'lurus' ? t('lurus', 'straight') : s === 'tekuk' ? t('tekuk', 'curled') : s)

let debugVisible = false
let skeleton: HTMLCanvasElement | null = null
let debug: HTMLDivElement | null = null

let th: Thresholds = DEFAULT_THRESHOLDS

/** Thresholds used to colour the skeleton and print the readout. */
export function setThresholds(t: Thresholds): void {
  th = t
}

function fingerState(r: number): 'lurus' | 'tekuk' | '?' {
  if (r >= th.extend) return 'lurus'
  if (r < th.curl) return 'tekuk'
  return '?'
}

/**
 * Draw the tracked hand as a skeleton over the camera preview, each sign finger
 * green when in the right pose and red when not, plus a readout of the
 * straightness ratios used by the sign classifier.
 */
export function drawHand(
  hand: { landmarks: Landmark[]; handedness: 'Left' | 'Right' } | null,
  signActive: boolean,
  play: PlayHand = 'right',
  other: { landmarks: Landmark[] } | null = null,
): void {
  if (!skeleton) {
    skeleton = document.createElement('canvas')
    // Same shape as the video, at twice the CSS size of the big frame: crisp lines on HiDPI screens.
    skeleton.width = 640
    skeleton.height = Math.round(640 / camAspect)
    debug = document.createElement('div')
    debug.className = debugVisible ? 'tj-debug' : 'tj-debug tj-hidden'
    ensureCam()
    camView!.appendChild(skeleton)
    ensureRoot().append(debug)
  }
  const ctx = skeleton.getContext('2d')!
  const W = skeleton.width
  const H = skeleton.height
  ctx.clearRect(0, 0, W, H)
  // The other hand: thin grey bones under the playing hand's coloured ones.
  if (other) {
    const o = other.landmarks
    const op = (i: number) => [o[i].x * W, fromFourThree(o[i].y, camAspect) * H] as const
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(200,205,215,.55)'
    ctx.fillStyle = 'rgba(220,225,235,.7)'
    ctx.beginPath()
    for (const [a, b] of BONES) {
      ctx.moveTo(...op(a))
      ctx.lineTo(...op(b))
    }
    ctx.stroke()
    for (let i = 0; i < 21; i++) {
      const [x, y] = op(i)
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  if (!hand) {
    debug!.textContent = t('Tangan tidak terlihat', 'No hand in view')
    return
  }
  const lm = hand.landmarks
  const pt = (i: number) => [lm[i].x * W, fromFourThree(lm[i].y, camAspect) * H] as const
  const ratios = fingerRatios(lm)
  // Bone colour: per sign finger, green when in the wanted pose, red when not; palm/thumb white.
  const boneColour = new Map<string, string>()
  for (const f of FINGERS) {
    const c = fingerState(ratios[f.key]) === f.want ? '#5fdc6a' : '#ff5a5a'
    for (let i = 0; i < 3; i++) boneColour.set(`${f.joints[i]}-${f.joints[i + 1]}`, c)
  }

  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  for (const [a, b] of BONES) {
    ctx.strokeStyle = boneColour.get(`${a}-${b}`) ?? '#ffffff'
    const [ax, ay] = pt(a)
    const [bx, by] = pt(b)
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  for (let i = 0; i < 21; i++) {
    const [x, y] = pt(i)
    const tip = signActive && (i === 8 || i === 12)
    ctx.fillStyle = tip ? accent : '#ffffff'
    ctx.shadowColor = accent
    ctx.shadowBlur = tip ? 24 : 0
    ctx.beginPath()
    ctx.arc(x, y, tip ? 10 : 5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0

  const seen = hand.handedness === 'Right' ? t('kanan', 'right') : t('kiri', 'left')
  const handLabel = acceptsHand(hand.handedness, play) ? `${seen} ✓` : `${seen} ✗ (${t(`pakai tangan ${handWord(play)}`, `use your ${handWord(play)} hand`)})`
  const lines = FINGERS.map((f) => {
    const r = ratios[f.key]
    const st = fingerState(r)
    return `${t(f.label, f.en)} ${r.toFixed(2)} ${stateWord(st).padEnd(8)} ${st === f.want ? '✓' : `✗ ${t('perlu', 'needs')} ${stateWord(f.want)}`}`
  })
  const thumb = thumbOut(lm)
  const thumbLine = `${t('jempol    ', 'thumb     ')}${thumb.toFixed(2)} ${thumb >= GUN_THUMB_OUT ? t('tegak', 'up') : t('lipat', 'folded')} (${t('pistol', 'pistol')} ≥ ${GUN_THUMB_OUT.toFixed(2)})`
  debug!.textContent = `${t('Tangan', 'Hand')}: ${handLabel}\n${lines.join('\n')}\n${thumbLine}\n${stateWord('lurus')} ≥ ${th.extend.toFixed(2)}, ${stateWord('tekuk')} < ${th.curl.toFixed(2)}`
}

let cutLine: { from: Vec2; to: Vec2 } | null = null
let slowBox: HTMLDivElement | null = null

/** The cut line being drawn (screen NDC), or null when none. Drawn by drawSlashes. */
export function setCutLine(from: Vec2 | null, to: Vec2 | null): void {
  cutLine = from && to ? { from, to } : null
}

/** Darken the screen edges while time is slowed (0 = normal speed, 1 = fully slowed). */
export function setSlowMo(amount: number): void {
  if (!slowBox) {
    slowBox = document.createElement('div')
    slowBox.className = 'tj-slow'
    ensureRoot().appendChild(slowBox)
  }
  const v = Math.min(1, Math.max(0, amount)).toFixed(2)
  if (slowBox.style.opacity !== v) slowBox.style.opacity = v
}

let slashCanvas: HTMLCanvasElement | null = null
let slashes: { from: Vec2; to: Vec2; born: number }[] = []
const SLASH_LIFE_MS = 350

/** Remember a swipe so drawSlashes can draw a short fading streak along it. */
export function addSlash(from: Vec2, to: Vec2, nowMs: number): void {
  slashes.push({ from, to, born: nowMs })
}

/** Draw fading slash streaks (screen NDC → pixels) over the game. Call every frame. */
export function drawSlashes(nowMs: number): void {
  if (!slashCanvas) {
    slashCanvas = document.createElement('canvas')
    slashCanvas.className = 'tj-slash'
    ensureRoot().appendChild(slashCanvas)
  }
  const c = slashCanvas
  if (c.width !== innerWidth || c.height !== innerHeight) {
    c.width = innerWidth
    c.height = innerHeight
  }
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, c.width, c.height)
  slashes = slashes.filter((s) => nowMs - s.born < SLASH_LIFE_MS)
  const px = (p: Vec2) => [((p.x + 1) / 2) * c.width, ((1 - p.y) / 2) * c.height] as const
  for (const s of slashes) {
    const k = 1 - (nowMs - s.born) / SLASH_LIFE_MS
    const [ax, ay] = px(s.from)
    const [bx, by] = px(s.to)
    ctx.strokeStyle = `rgba(255, 236, 170, ${k})`
    ctx.shadowColor = '#ffd25a'
    ctx.shadowBlur = 20
    ctx.lineWidth = 2 + 10 * k
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  if (cutLine) drawCutLine(ctx, px(cutLine.from), px(cutLine.to), nowMs)
  ctx.shadowBlur = 0
}

/** Golden glowing line with a bright anchor where the pinch began and a pulsing spark at the fingers. */
function drawCutLine(ctx: CanvasRenderingContext2D, a: readonly [number, number], b: readonly [number, number], nowMs: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 90)
  const grad = ctx.createLinearGradient(a[0], a[1], b[0], b[1])
  grad.addColorStop(0, 'rgba(255, 214, 120, 0.55)')
  grad.addColorStop(1, 'rgba(255, 248, 225, 1)')
  ctx.lineCap = 'round'
  ctx.shadowColor = '#ffab2e'
  for (const [w, blur, style] of [
    [14, 30, 'rgba(255, 171, 46, 0.35)'],
    [4, 14, grad],
  ] as const) {
    ctx.shadowBlur = blur
    ctx.strokeStyle = style
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
  }
  ctx.fillStyle = '#fff3d4'
  ctx.shadowBlur = 18
  ctx.beginPath()
  ctx.arc(a[0], a[1], 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 26
  ctx.beginPath()
  ctx.arc(b[0], b[1], 6 + 4 * pulse, 0, Math.PI * 2)
  ctx.fill()
}

let fpsBox: HTMLDivElement | null = null

/** Show tracking (camera frames processed) and render frames per second. */
export function setFps(trackingFps: number, renderFps: number, detail = ''): void {
  if (!fpsBox) {
    fpsBox = document.createElement('div')
    fpsBox.className = debugVisible ? 'tj-fps' : 'tj-fps tj-hidden'
    ensureRoot().appendChild(fpsBox)
  }
  fpsBox.textContent = `tracking ${trackingFps} fps · render ${renderFps} fps${detail ? `\n${detail}` : ''}`
}

/** Show/hide the debug readouts (finger ratios, FPS). Hidden by default. */
export function setDebugVisible(v: boolean): void {
  debugVisible = v
  debug?.classList.toggle('tj-hidden', !v)
  fpsBox?.classList.toggle('tj-hidden', !v)
}

export function isDebugVisible(): boolean {
  return debugVisible
}

/** Small key legend, bottom-right. */
export function showHelp(): void {
  const el = document.createElement('div')
  el.className = 'tj-help'
  el.innerHTML = [
    ['<kbd>W</kbd><kbd>S</kbd>', t('jalan', 'walk')],
    ['<kbd>A</kbd><kbd>D</kbd>', t('putar', 'turn')],
    ['<kbd>Q</kbd><kbd>E</kbd>', t('geser', 'strafe')],
    ['<kbd>Shift</kbd>', t('lari', 'run')],
    ['<kbd>Space</kbd>', t('loncat', 'jump')],
    ['<kbd>Z</kbd>', t('jongkok', 'crouch')],
    ['<kbd>1</kbd>–<kbd>6</kbd>', 'skill'],
    ['<kbd>M</kbd>', t('suara', 'sound')],
    ['<kbd>C</kbd>', t('kalibrasi', 'calibrate')],
    ['<kbd>B</kbd>', t('efek cahaya', 'glow')],
    ['<kbd>H</kbd>', 'info'],
    ['<kbd>P</kbd>', t('foto', 'photo')],
    ['<kbd>Esc</kbd>', 'menu'],
  ]
    .map(([k, label]) => `<span>${k} ${label}</span>`)
    .join('')
  ensureRoot().appendChild(el)
}

let banner: HTMLDivElement | null = null
let bannerTimer = 0

let flashBox: HTMLDivElement | null = null

/** Brief flash over the view (strength 0..1), fading out by itself: white-violet (rune) or an orange edge glow (fire). */
export function flashScreen(strength: number, tint: 'rune' | 'fire' = 'rune'): void {
  if (!flashBox) {
    flashBox = document.createElement('div')
    flashBox.className = 'tj-flash'
    ensureRoot().appendChild(flashBox)
  }
  const f = flashBox
  f.classList.toggle('fire', tint === 'fire')
  f.style.transition = 'none'
  f.style.opacity = String(Math.min(1, Math.max(0, strength)))
  void f.offsetWidth // restart the transition from the new opacity
  f.style.transition = 'opacity .4s ease-out'
  f.style.opacity = '0'
}

let sweepBox: HTMLDivElement | null = null

/** A band of light sweeping across the screen (Lluvia Astral's finale); never covers it whole. */
export function lightSweep(): void {
  if (!sweepBox) {
    sweepBox = document.createElement('div')
    sweepBox.className = 'tj-sweep'
    ensureRoot().appendChild(sweepBox)
  }
  const f = sweepBox
  f.style.transition = 'none'
  f.style.transform = 'translateX(-60%)'
  f.style.opacity = '1'
  void f.offsetWidth // restart from the left
  f.style.transition = 'transform .75s cubic-bezier(.3,.1,.3,1), opacity .35s ease-in .45s'
  f.style.transform = 'translateX(60%)'
  f.style.opacity = '0'
}

let speedBox: HTMLDivElement | null = null

/** Dash: streaks rush out from the edges of the view for a moment. */
export function speedLines(): void {
  if (!speedBox) {
    speedBox = document.createElement('div')
    speedBox.className = 'tj-speed'
    ensureRoot().appendChild(speedBox)
  }
  speedBox.animate(
    [
      { opacity: 0, transform: 'scale(1.25)' },
      { opacity: 0.85, transform: 'scale(1.08)', offset: 0.25 },
      { opacity: 0, transform: 'scale(1)' },
    ],
    { duration: 380, easing: 'ease-out' },
  )
}

let hintBox: HTMLDivElement | null = null
let hintText: string | null = null

/** Short instruction near the bottom centre; null hides it. Cheap to call every frame. */
export function showHint(text: string | null): void {
  if (text === hintText) return
  hintText = text
  if (!hintBox) {
    hintBox = document.createElement('div')
    ensureRoot().appendChild(hintBox)
  }
  hintBox.textContent = text ?? ''
  // Re-create the class list so the entrance animation replays for each new hint.
  hintBox.className = text === null ? 'tj-hint tj-hidden' : text === 'Kibas!' ? 'tj-hint go' : 'tj-hint'
  void hintBox.offsetWidth
}

/** Non-blocking message, top centre; progress 0..1 draws a bar; null hides it. */
export function showBanner(text: string | null, progress?: number, hideAfterMs?: number): void {
  if (!banner) {
    banner = document.createElement('div')
    banner.className = 'tj-banner'
    ensureRoot().appendChild(banner)
  }
  clearTimeout(bannerTimer)
  banner.classList.toggle('tj-hidden', text === null)
  if (text === null) return
  if (progress !== undefined && banner.textContent?.startsWith(text) && banner.querySelector('.tj-bar>i')) {
    // Same message, new progress: move the bar instead of rebuilding (keeps the animation still).
    ;(banner.querySelector('.tj-bar>i') as HTMLElement).style.width = `${Math.round(progress * 100)}%`
    return
  }
  banner.textContent = text
  banner.style.animation = 'none'
  void banner.offsetWidth
  banner.style.animation = ''
  if (progress !== undefined) {
    const bar = document.createElement('div')
    bar.className = 'tj-bar'
    const fill = document.createElement('i')
    fill.style.width = `${Math.round(progress * 100)}%`
    bar.appendChild(fill)
    banner.appendChild(bar)
  }
  if (hideAfterMs) bannerTimer = window.setTimeout(() => showBanner(null), hideAfterMs)
}

let skillBar: HTMLDivElement | null = null

const SKILL_ICONS: Record<string, string> = {
  slice: '<svg viewBox="0 0 24 24"><path d="M4 20 20 4M9 20l11-11M4 15 15 4"/></svg>',
  gun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  lift: '<svg viewBox="0 0 24 24"><rect x="7" y="4" width="10" height="7" rx="1.5"/><path d="M12 13v7M8.5 16.5 12 13l3.5 3.5"/></svg>',
  push: '<svg viewBox="0 0 24 24"><path d="M4 12h5M14 6a8 8 0 0 1 0 12M17.5 3.5a12 12 0 0 1 0 17"/><path d="M6 9.5 8.5 12 6 14.5"/></svg>',
  grieta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><path d="M3 8.5v7M21 8.5v7M6 12H3.8M20.2 12H18"/></svg>',
  hole: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5M20.5 12a8.5 5 0 0 1-8.5 5M12 17a5 5 0 0 1-5-5M3.5 12a8.5 8.5 0 0 1 4-7.2"/></svg>',
}

/** Skill chips above the camera frame: the active one lit. */
export function setSkills(skills: { id: string; key: string; label: string; active: boolean }[]): void {
  if (!skillBar) {
    skillBar = document.createElement('div')
    skillBar.className = 'tj-skills'
    ensureConsole().prepend(skillBar)
  }
  skillBar.innerHTML = skills
    .map((s) => `<span class="tj-skill${s.active ? ' on' : ''}" data-id="${s.id}"><kbd>${s.key}</kbd>${SKILL_ICONS[s.id] ?? ''}<b class="tj-skill-n">${s.label}</b></span>`)
    .join('')
}

let cross: HTMLDivElement | null = null

/** Gun crosshair at a screen NDC point (null hides it); `hot` when something is in the line of fire. */
export function drawCrosshair(aim: Vec2 | null, hot: boolean): void {
  if (!cross) {
    cross = document.createElement('div')
    cross.className = 'tj-cross'
    cross.innerHTML = '<b></b><b></b><b></b><b></b>'
    ensureRoot().appendChild(cross)
  }
  cross.classList.toggle('tj-hidden', aim === null)
  if (!aim) return
  cross.classList.toggle('hot', hot)
  cross.style.left = `${((aim.x + 1) / 2) * 100}vw`
  cross.style.top = `${((1 - aim.y) / 2) * 100}vh`
}

let scoreBox: HTMLDivElement | null = null

/** Destruction meter (0..1), score and the map's best score, top-left. Cheap to call often. */
export function setScore(ratio: number, score: number, best: number): void {
  if (!scoreBox) {
    scoreBox = document.createElement('div')
    scoreBox.className = 'tj-score'
    scoreBox.innerHTML = `<div class="tj-score-top">${t('Kehancuran', 'Destruction')} <b></b></div><div class="tj-score-bar"><i></i></div>
<div class="tj-score-pts"><b></b><span></span></div>`
    ensureRoot().appendChild(scoreBox)
  }
  const pct = `${Math.floor(ratio * 100)}%`
  const [pctEl, ptsEl] = scoreBox.querySelectorAll('b')
  if (pctEl.textContent !== pct) {
    pctEl.textContent = pct
    scoreBox.querySelector<HTMLElement>('.tj-score-bar i')!.style.width = pct
  }
  ptsEl.textContent = fmt(score)
  scoreBox.querySelector('span')!.textContent = `${t('Rekor', 'Best')} ${fmt(Math.max(best, score))}`
}

let astralBox: HTMLDivElement | null = null

/** Lluvia Astral meter under the score: fill 0..1, ready glows; `charge` 0..1 while both palms are up. */
export function setAstral(fill: number, ready: boolean, charge = 0): void {
  if (!scoreBox) return
  if (!astralBox) {
    astralBox = document.createElement('div')
    astralBox.className = 'tj-astral'
    astralBox.innerHTML = `<div class="tj-astral-top"><span><svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.6L21 9.3l-5 4.4 1.6 6.9L12 17l-5.6 3.6L8 13.7 3 9.3l6.4-.7Z"/></svg>Lluvia Astral</span><b></b></div><div class="tj-astral-bar"><i></i></div>`
    scoreBox.appendChild(astralBox)
  }
  astralBox.classList.toggle('ready', ready)
  const w = `${Math.floor((ready ? Math.max(charge, 1) : fill) * 100)}%`
  const bar = astralBox.querySelector<HTMLElement>('.tj-astral-bar i')!
  if (bar.style.width !== w) bar.style.width = w
  const label = ready ? (charge > 0 ? `${Math.round(charge * 100)}%` : t('Siap!', 'Ready!')) : `${Math.floor(fill * 100)}%`
  const b = astralBox.querySelector('b')!
  if (b.textContent !== label) b.textContent = label
}

let comboBox: HTMLDivElement | null = null

/** Combo popup on the right: hits in a row, multiplier and the points just earned. count < 2 hides it. */
export function showCombo(count: number, mult = 1, gained = 0): void {
  if (!comboBox) {
    comboBox = document.createElement('div')
    comboBox.className = 'tj-combo off'
    comboBox.setAttribute('aria-hidden', 'true')
    ensureRoot().appendChild(comboBox)
  }
  if (count < 2) {
    comboBox.classList.add('off')
    return
  }
  comboBox.innerHTML = `<span class="tj-combo-n">${count}<small>COMBO</small></span>${mult > 1 ? `<span class="tj-combo-m">×${mult} ${t('skor', 'score')}</span>` : ''}<span class="tj-combo-p">+${fmt(gained)}</span>`
  comboBox.classList.remove('off')
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    comboBox.querySelector('.tj-combo-n')!.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' })
  }
}

export type SkillMeter = { fill: number; state: 'cooldown' | 'charging' | 'holding' }

/** Rings on the skill chips (null for a skill = no ring). Cheap to call every frame. */
export function setSkillMeters(meters: Record<string, SkillMeter | null>): void {
  if (!skillBar) return
  for (const chip of skillBar.querySelectorAll<HTMLElement>('.tj-skill')) {
    const m = meters[chip.dataset.id ?? ''] ?? null
    const state = m?.state ?? ''
    if ((chip.dataset.meter ?? '') !== state) {
      if (state) chip.dataset.meter = state
      else delete chip.dataset.meter
    }
    const fill = m ? (Math.round(m.fill * 50) / 50).toFixed(2) : ''
    if (chip.style.getPropertyValue('--fill') !== fill) chip.style.setProperty('--fill', fill)
  }
}

let tutBox: HTMLDivElement | null = null

/** Tutorial card (left, under the score): step `index` of `total`, or null to hide. `ok` marks it done for a moment. */
export function showTutorial(step: { title: string; text: string } | null, index = 0, total = 1, onSkip?: () => void, ok = false): void {
  if (!step) {
    tutBox?.remove()
    tutBox = null
    return
  }
  if (!tutBox) {
    tutBox = document.createElement('div')
    tutBox.className = 'tj-tut'
    tutBox.setAttribute('role', 'status')
    ensureRoot().appendChild(tutBox)
  }
  tutBox.classList.toggle('ok', ok)
  tutBox.innerHTML = `<small>${t('Tutorial', 'Tutorial')} ${Math.min(index + 1, total)}/${total}</small><b>${ok ? '✓ ' : ''}${step.title}</b><p>${step.text}</p>
<div class="tj-tut-dots">${Array.from({ length: total }, (_, i) => `<i class="${i < index || (ok && i === index) ? 'on' : ''}"></i>`).join('')}</div>
<button type="button">${t('Lewati tutorial', 'Skip tutorial')}</button>`
  tutBox.querySelector('button')!.addEventListener('click', () => onSkip?.())
}

const badgeQueue: string[] = []
let badgeBusy = false

/** "Lencana baru!" card at the top right for a few seconds; several queue up. `svg` is the badge art. */
export function showBadge(svg: string, name: string, text: string, tier: string): void {
  const el = document.createElement('div')
  el.className = 'tj-badge-toast'
  el.setAttribute('role', 'status')
  el.innerHTML = `${svg}<div><small>${t('Lencana baru', 'New badge')} · ${tier}</small><b></b><p></p></div>`
  el.querySelector('b')!.textContent = name
  el.querySelector('p')!.textContent = text
  badgeQueue.push(el.outerHTML)
  if (!badgeBusy) nextBadge()
}

function nextBadge(): void {
  const html = badgeQueue.shift()
  if (!html) {
    badgeBusy = false
    return
  }
  badgeBusy = true
  const holder = document.createElement('div')
  holder.innerHTML = html
  const el = holder.firstElementChild as HTMLElement
  ensureRoot().appendChild(el)
  window.setTimeout(() => {
    el.remove()
    nextBadge()
  }, 4300)
}

let missBox: HTMLDivElement | null = null
let missIds = ''

const missNum = (v: number, unit: string) => `${fmt(v)}${unit}`

/** Mission panel under the score (null hides it): the active missions with progress bars, and the map's stars. */
export function setMissions(list: { id: string; text: string; progress: number; goal: number; unit: string }[] | null, stars = 0, total = 0, head?: string): void {
  if (!list || list.length === 0) {
    missBox?.remove()
    missBox = null
    missIds = ''
    return
  }
  if (!missBox) {
    missBox = document.createElement('div')
    missBox.className = 'tj-miss'
    missBox.setAttribute('aria-label', t('Misi', 'Missions'))
    ensureRoot().appendChild(missBox)
  }
  const star = head ? '' : `★ ${stars}/${total}`
  const ids = list.map((m) => m.id).join() + (head ?? '')
  if (ids !== missIds) {
    const old = new Set(missIds.split(','))
    const fresh = missIds !== ''
    missIds = ids
    missBox.innerHTML = `<div class="tj-miss-h">${head ?? t('Misi', 'Missions')} <span>${star}</span></div><ul>${list
      .map((m) => `<li${fresh && !old.has(m.id) ? ' class="new"' : ''}><p></p><div><span><i></i></span><small></small></div></li>`)
      .join('')}</ul>`
    missBox.querySelectorAll('li p').forEach((p, i) => (p.textContent = list[i].text))
  }
  missBox.querySelector('.tj-miss-h span')!.textContent = star
  const rows = missBox.querySelectorAll('li')
  list.forEach((m, i) => {
    const w = `${Math.floor((m.progress / m.goal) * 100)}%`
    const bar = rows[i].querySelector('i')!
    if (bar.style.width !== w) bar.style.width = w
    const t = `${missNum(m.progress, m.unit)}/${missNum(m.goal, m.unit)}`
    const sm = rows[i].querySelector('small')!
    if (sm.textContent !== t) sm.textContent = t
  })
}

let trBox: HTMLDivElement | null = null
let trHtml = ''

/** Ruang Latihan panel (lessons and live finger checks) in place of the missions; null hides it. */
export function setTraining(v: TrainingView | null): void {
  if (!v) {
    trBox?.remove()
    trBox = null
    trHtml = ''
    return
  }
  if (!trBox) {
    trBox = document.createElement('div')
    trBox.className = 'tj-tr'
    trBox.setAttribute('aria-label', t('Ruang Latihan', 'Training Room'))
    ensureRoot().appendChild(trBox)
  }
  const h = trainingHtml(v)
  if (h !== trHtml) trBox.innerHTML = trHtml = h
}

let timerBox: HTMLDivElement | null = null

/** Challenge timer at the top centre (null hides it); `warn` flashes it red. */
export function setTimer(text: string | null, warn = false): void {
  const r = ensureRoot()
  if (text === null) {
    timerBox?.remove()
    timerBox = null
    r.classList.remove('tj-timed')
    return
  }
  if (!timerBox) {
    timerBox = document.createElement('div')
    timerBox.className = 'tj-timer'
    timerBox.setAttribute('role', 'timer')
    timerBox.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/></svg><b></b>'
    r.appendChild(timerBox)
    r.classList.add('tj-timed')
  }
  const b = timerBox.querySelector('b')!
  if (b.textContent !== text) b.textContent = text
  timerBox.classList.toggle('warn', warn)
}

let countEl: HTMLDivElement | null = null

/** Big "3", "2", "1", "Mulai!" in the middle of the screen, each popping in and fading. */
export function showCountdown(text: string): void {
  countEl?.remove()
  countEl = document.createElement('div')
  countEl.className = `tj-count${text.length > 1 ? ' go' : ''}`
  countEl.setAttribute('aria-live', 'assertive')
  countEl.textContent = text
  ensureRoot().appendChild(countEl)
}

/** Hide the whole HUD (photo mode) or show it again. */
export function setHudVisible(v: boolean): void {
  ensureRoot().classList.toggle('tj-hud-off', !v)
}

/** An original rune circle: rings, tick marks and small angular glyphs, drawn once. */
function runeCircleSvg(): string {
  const parts: string[] = ['<circle cx="50" cy="50" r="46" stroke-width="1.2"/>', '<circle cx="50" cy="50" r="40" stroke-width="0.6" stroke-dasharray="2 3"/>', '<circle cx="50" cy="50" r="26" stroke-width="0.9"/>']
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    const r0 = i % 3 === 0 ? 41.5 : 43
    parts.push(`<line x1="${(50 + Math.cos(a) * r0).toFixed(2)}" y1="${(50 + Math.sin(a) * r0).toFixed(2)}" x2="${(50 + Math.cos(a) * 45.5).toFixed(2)}" y2="${(50 + Math.sin(a) * 45.5).toFixed(2)}" stroke-width="0.6"/>`)
  }
  // Seven small glyphs between the rings: each a different bent stroke.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2
    const cx = 50 + Math.cos(a) * 33
    const cy = 50 + Math.sin(a) * 33
    const k = (i * 37) % 5
    const d = [`M-2.5 -3 L0 3 L2.5 -3`, `M-2.5 3 L-2.5 -3 L2.5 0`, `M-3 0 L0 -3 L3 0 L0 3 Z`, `M-2.5 -3 L2.5 -3 M0 -3 L0 3`, `M-3 3 L0 -3 L3 3 M-1.5 0 L1.5 0`][k]
    parts.push(`<path d="${d}" transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${((a * 180) / Math.PI + 90).toFixed(1)})" stroke-width="0.8"/>`)
  }
  // Inner triangle with a small ring on each corner and a core ring.
  const corners = [0, 1, 2].map((j) => {
    const a = -Math.PI / 2 + (j / 3) * Math.PI * 2
    return [50 + Math.cos(a) * 21, 50 + Math.sin(a) * 21]
  })
  parts.push(`<polygon points="${corners.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}" stroke-width="0.7"/>`)
  for (const [x, y] of corners) parts.push(`<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="2.4" stroke-width="0.7"/>`)
  parts.push('<circle cx="50" cy="50" r="6" stroke-width="0.6"/>')
  return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${parts.join('')}</svg>`
}

let spellEl: HTMLDivElement | null = null

/** Show a spell's name with a turning rune circle for a moment (the combo bigger). */
export function showSpell(name: string, combo = false): void {
  if (!spellEl) {
    spellEl = document.createElement('div')
    spellEl.className = 'tj-spell'
    spellEl.setAttribute('aria-live', 'polite')
    spellEl.innerHTML = `${runeCircleSvg()}<b></b>`
    ensureRoot().appendChild(spellEl)
  }
  spellEl.querySelector('b')!.textContent = name
  spellEl.classList.toggle('combo', combo)
  spellEl.classList.remove('go')
  void spellEl.offsetWidth
  spellEl.classList.add('go')
}
