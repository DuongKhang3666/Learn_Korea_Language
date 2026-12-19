/** Vẽ icon chữ 한 từ chính dữ liệu nét viết của app: icon web/PWA và icon Android (nếu đã có thư mục android/). */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { strokesOf } from '../src/data/strokes.ts'

const BG = '#2F4B8F'
const paths = strokesOf('한').map((s, i) => {
  const d = s.map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')
  // Patchim tô đỏ để nhấn cấu trúc khối chữ.
  return `<path d="${d}" stroke="${i >= 5 ? '#F2A79B' : '#FFF'}"/>`
}).join('')

/** size: phần chữ chiếm trong khung (0..1); radius: bo góc theo tỉ lệ. */
const svg = ({ size, radius = 0, bg = BG }) => {
  const k = size
  const off = (1024 * (1 - k)) / 2
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
${bg ? `<rect width="1024" height="1024" rx="${1024 * radius}" fill="${bg}"/>` : ''}
<g transform="translate(${off} ${off}) scale(${k})" fill="none" stroke-width="84" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`)
}
const png = (opts, px, file) => sharp(svg(opts)).resize(px, px).png().toFile(file)

mkdirSync('public/icons', { recursive: true })
await png({ size: 0.66, radius: 0.22 }, 192, 'public/icons/icon-192.png')
await png({ size: 0.66, radius: 0.22 }, 512, 'public/icons/icon-512.png')
await png({ size: 0.54 }, 512, 'public/icons/icon-maskable-512.png')
await png({ size: 0.64 }, 180, 'public/icons/apple-touch-icon.png')
await png({ size: 0.76, radius: 0.22 }, 64, 'public/icons/favicon.png')

const res = 'android/app/src/main/res'
if (existsSync(res)) {
  for (const [dir, dp] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    const out = `${res}/mipmap-${dir}`
    mkdirSync(out, { recursive: true })
    await png({ size: 0.66, radius: 0.22 }, 48 * dp, `${out}/ic_launcher.png`)
    await png({ size: 0.58, radius: 0.5 }, 48 * dp, `${out}/ic_launcher_round.png`)
    await png({ size: 0.44, bg: '' }, 108 * dp, `${out}/ic_launcher_foreground.png`)
  }
  writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`)
}
