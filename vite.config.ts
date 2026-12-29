import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const root = import.meta.dirname

/** Nén data/content.db, đặt tên theo hash vào public/data/ (không đưa vào git) để máy người dùng tự nhận bản mới. */
function prepareContent() {
  const src = resolve(root, 'data/content.db')
  const outDir = resolve(root, 'public/data')
  if (!existsSync(src)) throw new Error(`Không thấy ${src} — hãy tạo bằng "npm run data"`)
  const raw = readFileSync(src)
  const name = `content-${createHash('sha256').update(raw).digest('hex').slice(0, 10)}.gz.bin`
  mkdirSync(outDir, { recursive: true })
  const target = resolve(outDir, name)
  if (!existsSync(target)) {
    for (const f of readdirSync(outDir)) if (f.startsWith('content-')) rmSync(resolve(outDir, f))
    writeFileSync(target, gzipSync(raw, { level: 9 }))
  }
  return { url: `data/${name}`, size: readFileSync(target).length, sw: swContent(outDir, `data/${name}`) }
}

/**
 * Đoạn mã nạp thêm vào service worker: chỉ cài xong khi file dữ liệu đã nằm trong máy. Nhờ vậy bản cập nhật
 * không thay bản cũ khi chưa đủ dữ liệu, mất mạng lúc nào cũng mở được app. Tên kèm hash để không dính bản đệm cũ.
 */
function swContent(outDir: string, url: string) {
  const code = `const CONTENT = 'hoctienghan-content'
const contentUrl = () => new URL('${url}', self.registration.scope).href
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CONTENT)
  if (await cache.match(contentUrl())) return
  const res = await fetch(contentUrl())
  if (!res.ok) throw new Error('content ' + res.status)
  await cache.put(contentUrl(), res)
})()))
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CONTENT)
  for (const r of await cache.keys()) if (r.url !== contentUrl()) await cache.delete(r)
})()))
`
  const name = `sw-${createHash('sha256').update(code).digest('hex').slice(0, 10)}.js`
  for (const f of readdirSync(outDir)) if (f.startsWith('sw-') && f !== name) rmSync(resolve(outDir, f))
  writeFileSync(resolve(outDir, name), code)
  return `data/${name}`
}

const data = process.env.VITEST ? { url: '', size: 0, sw: '' } : prepareContent()
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }

export default defineConfig({
  // Đường dẫn tương đối: chạy được cả trên GitHub Pages lẫn trong app Android.
  base: './',
  // Âm thanh tạm và bản Android có hàng chục nghìn file, theo dõi hết thì server treo.
  server: { watch: { ignored: ['**/tools/.cache/**', '**/android/**', '**/dist/**'] } },
  optimizeDeps: { entries: ['index.html'] },
  define: {
    __CONTENT_URL__: JSON.stringify(data.url),
    __CONTENT_GZ_SIZE__: String(data.size),
    __APP_VERSION__: JSON.stringify(version.replace(/\.0$/, '')),
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // src/data/offline.ts tự đăng ký, trừ khi chạy trong app Android
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.png'],
      manifest: {
        name: 'Học Tiếng Hàn',
        short_name: 'Học Hàn',
        description: 'Học tiếng Hàn từ con số 0 theo cấp TOPIK: Hangul, từ vựng, ngữ pháp, ôn tập FSRS, luyện viết. Chạy offline.',
        lang: 'vi',
        theme_color: '#2F4B8F',
        background_color: '#F7F6F1',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,wasm,png,svg,ico,woff2}', 'audio/index.bin'],
        // File dữ liệu lớn và âm thanh do app tự quản lý trong Cache Storage.
        globIgnores: ['data/**'],
        importScripts: [data.sw],
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: 'es2022' },
  test: { include: ['src/**/*.test.ts'] },
})
