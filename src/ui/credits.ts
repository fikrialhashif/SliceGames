import { HAND_CREDIT } from '../hand/riggedHand'

/** Who made the game, and the third-party work it uses (shown in the title menu's Kredit panel). */
export const CREDITS = {
  developer: { name: 'FIKRI AL HASHIF', role: 'Desain & Pengembangan', year: 2026 },
  sound: { title: 'Metal Blade Slice', author: 'floraphonic', use: 'suara kibasan tebasan' },
  libraries: [
    { name: 'three.js', license: 'MIT', use: 'grafis 3D' },
    { name: 'Rapier', license: 'Apache-2.0', use: 'fisika' },
    { name: 'MediaPipe Tasks Vision', license: 'Apache-2.0', use: 'pelacakan tangan' },
    { name: 'three-bvh-csg', license: 'MIT', use: 'potongan gedung' },
    { name: 'three-mesh-bvh', license: 'MIT', use: 'potongan gedung' },
  ],
} as const

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const link = (href: string, text: string) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`

/** Body of the Kredit panel. */
export function creditsHtml(): string {
  const d = CREDITS.developer
  const h = HAND_CREDIT
  const s = CREDITS.sound
  return `<div class="tt-dev"><small>Dibuat oleh</small><b>${esc(d.name)}</b><span>${esc(d.role)}</span><em>© ${d.year}</em></div>
    <h3>Aset</h3>
    <ul class="tt-cr">
      <li><b>Model tangan</b>${link(h.source, `“${h.title}”`)} oleh ${esc(h.author)}, ${link(h.licenseUrl, h.license)} <i>(${esc(h.changes)})</i></li>
      <li><b>Suara tebasan</b>“${esc(s.title)}” oleh ${esc(s.author)}</li>
      <li><b>Lainnya</b>Kota, musik, efek dan suara lain dibuat khusus untuk game ini.</li>
    </ul>
    <h3>Teknologi</h3>
    <ul class="tt-cr">${CREDITS.libraries.map((l) => `<li><b>${esc(l.name)}</b>${esc(l.use)} · ${esc(l.license)}</li>`).join('')}</ul>`
}
