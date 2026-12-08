import { HAND_CREDIT } from '../hand/riggedHand'
import { t } from '../i18n'

/** Who made the game, and the third-party work it uses (shown in the title menu's Kredit panel). */
export const CREDITS = {
  developer: { name: 'FIKRI AL HASHIF', get role() { return t('Desain & Pengembangan', 'Design & Development') }, year: 2026 },
  sound: { title: 'Metal Blade Slice', author: 'floraphonic', get use() { return t('suara kibasan tebasan', 'slash swoosh sound') } },
  libraries: [
    { name: 'three.js', license: 'MIT', get use() { return t('grafis 3D', '3D graphics') } },
    { name: 'Rapier', license: 'Apache-2.0', get use() { return t('fisika', 'physics') } },
    { name: 'MediaPipe Tasks Vision', license: 'Apache-2.0', get use() { return t('pelacakan tangan', 'hand tracking') } },
    { name: 'three-bvh-csg', license: 'MIT', get use() { return t('potongan gedung', 'building cuts') } },
    { name: 'three-mesh-bvh', license: 'MIT', get use() { return t('potongan gedung', 'building cuts') } },
  ],
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const link = (href: string, text: string) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`

/** Body of the Kredit panel. */
export function creditsHtml(): string {
  const d = CREDITS.developer
  const h = HAND_CREDIT
  const s = CREDITS.sound
  return `<div class="tt-dev"><small>${t('Dibuat oleh', 'Made by')}</small><b>${esc(d.name)}</b><span>${esc(d.role)}</span><em>© ${d.year}</em></div>
    <h3>${t('Aset', 'Assets')}</h3>
    <ul class="tt-cr">
      <li><b>${t('Model tangan', 'Hand model')}</b>${link(h.source, `“${h.title}”`)} ${t('oleh', 'by')} ${esc(h.author)}, ${link(h.licenseUrl, h.license)} <i>(${esc(h.changes)})</i></li>
      <li><b>${t('Suara tebasan', 'Slash sound')}</b>“${esc(s.title)}” ${t('oleh', 'by')} ${esc(s.author)}</li>
      <li><b>${t('Lainnya', 'Other')}</b>${t('Kota, musik, efek dan suara lain dibuat khusus untuk game ini.', 'The city, music, effects and other sounds were made for this game.')}</li>
    </ul>
    <h3>${t('Teknologi', 'Technology')}</h3>
    <ul class="tt-cr">${CREDITS.libraries.map((l) => `<li><b>${esc(l.name)}</b>${esc(l.use)} · ${esc(l.license)}</li>`).join('')}</ul>`
}
