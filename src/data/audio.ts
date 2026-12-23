import { computed, signal } from '@preact/signals'
import { type AudioIndex, type Clip, parseIndex, pieces } from './audioIndex'
import { isNative } from './platform'

/**
 * Kho âm thanh thu sẵn, để máy nào cũng nghe được kể cả khi mất mạng.
 * Kho chia thành nhiều phần nhỏ (~1 MB). Phần nào cần thì tải rồi giữ trong Cache Storage;
 * tải trọn một gói trong Cài đặt là dùng được không cần mạng. App Android có sẵn gói từ vựng trong APK.
 */

const CACHE = 'hoctienghan-audio'
const here = () => new URL('audio/', document.baseURI).href
/** App Android không kèm các gói câu nên lấy từ trang web của app. */
const SITE = 'https://duongkhang3666.github.io/Learn_Korea_Language/audio/'
const BUNDLED = new Set(['base', 'words'])

export interface Pack { id: string; title: string; note: string }
export const PACKS: Pack[] = [
  { id: 'base', title: 'Từ TOPIK 1–2, Hangul, giao tiếp', note: 'Cần cho người mới học' },
  { id: 'words', title: 'Từ TOPIK 3–6, số đếm', note: 'Mọi từ còn lại trong lộ trình' },
  ...[1, 2, 3, 4, 5, 6].map((l) => ({ id: `s${l}`, title: `Câu và bài đọc TOPIK ${l}`, note: l === 2 ? 'Gồm bài nghe đề thi TOPIK I' : l === 4 ? 'Gồm bài nghe đề thi TOPIK II' : 'Câu ví dụ, ngữ pháp, bài đọc' })),
]

const index = signal<AudioIndex | null>(null)
/** Tên các phần đã có trong máy. */
const saved = signal<ReadonlySet<string>>(new Set())
const online = signal(typeof navigator === 'undefined' || navigator.onLine !== false)
/** Gói đang tải và tiến độ 0..1. */
export const downloading = signal<{ id: string; at: number } | null>(null)

const local = (pack: string) => isNative && BUNDLED.has(pack)
const urlOf = (part: number) => { const p = index.value!.parts[part]; return (isNative && !local(p.pack) ? SITE : here()) + p.name }
const hasPart = (part: number) => { const p = index.value!.parts[part]; return local(p.pack) || saved.value.has(p.name) }

export async function initAudio() {
  if (typeof addEventListener !== 'undefined') for (const ev of ['online', 'offline']) addEventListener(ev, () => { online.value = navigator.onLine })
  try {
    const res = await fetch(`${here()}index.bin`)
    if (!res.ok) return
    const idx = parseIndex(await res.arrayBuffer())
    try {
      const cache = await caches.open(CACHE)
      const names = new Set(idx.parts.map((p) => p.name))
      const have = new Set<string>()
      for (const req of await cache.keys()) {
        const name = req.url.slice(req.url.lastIndexOf('/') + 1)
        if (names.has(name)) have.add(name)
        else await cache.delete(req) // phần của phiên bản cũ
      }
      saved.value = have
    } catch { /* trình duyệt chặn lưu trữ: vẫn nghe được khi có mạng */ }
    index.value = idx
  } catch { /* không có kho âm thanh: dùng giọng của máy */ }
}

/** Trạng thái từng gói để hiện trong Cài đặt. */
export const packState = computed(() => PACKS.map((p) => {
  const parts = index.value?.parts.filter((x) => x.pack === p.id) ?? []
  const done = parts.filter((x) => local(p.id) || saved.value.has(x.name))
  const sum = (l: typeof parts) => l.reduce((n, x) => n + x.bytes, 0)
  return { ...p, bytes: sum(parts), have: sum(done), ready: parts.length > 0 && done.length === parts.length, builtIn: local(p.id) }
}))

const recent = new Map<number, Promise<ArrayBuffer>>()
/** Đọc một phần: từ bộ nhớ, từ máy, hoặc tải về rồi giữ lại. */
function loadPart(part: number): Promise<ArrayBuffer> {
  const hit = recent.get(part)
  if (hit) { recent.delete(part); recent.set(part, hit); return hit }
  const job = readPart(part)
  recent.set(part, job)
  job.catch(() => recent.delete(part))
  if (recent.size > 6) recent.delete(recent.keys().next().value!)
  return job
}

async function readPart(part: number): Promise<ArrayBuffer> {
  const { name, bytes, pack } = index.value!.parts[part]
  const url = urlOf(part)
  let cache: Cache | null = null
  if (!local(pack)) {
    try {
      cache = await caches.open(CACHE)
      const hit = await cache.match(url)
      if (hit) return await hit.arrayBuffer()
    } catch { cache = null }
  }
  const res = await fetch(url)
  const buf = res.ok ? await res.arrayBuffer() : null
  // Đường truyền đứt giữa chừng hoặc máy chủ trả trang lỗi thì không lưu.
  if (!buf || buf.byteLength !== bytes) throw new Error(`Không tải được âm thanh (${res.status})`)
  if (cache) {
    try {
      await cache.put(url, new Response(buf.slice(0), { headers: { 'content-type': 'application/octet-stream' } }))
      saved.value = new Set([...saved.value, name])
    } catch { /* hết dung lượng: vẫn đọc được lần này */ }
  }
  return buf
}

/** Tải trọn một gói. Dừng giữa chừng thì lần sau tải tiếp phần còn thiếu. */
export async function downloadPack(id: string): Promise<void> {
  const idx = index.value
  if (!idx || downloading.value) return
  const todo = idx.parts.map((p, i) => ({ p, i })).filter(({ p, i }) => p.pack === id && !hasPart(i))
  const total = todo.reduce((n, { p }) => n + p.bytes, 0)
  let got = 0
  downloading.value = { id, at: 0 }
  try {
    const next = async () => {
      for (let x = todo.shift(); x && downloading.value?.id === id; x = todo.shift()) {
        await readPart(x.i)
        if (!saved.value.has(x.p.name)) throw new Error('Máy không còn đủ chỗ trống để lưu âm thanh')
        got += x.p.bytes
        if (downloading.value) downloading.value = { id, at: got / total }
      }
    }
    await Promise.all([next(), next(), next()])
  } finally {
    downloading.value = null
  }
}
export const cancelDownload = () => { downloading.value = null }

export async function removePack(id: string): Promise<void> {
  const parts = index.value?.parts.map((p, i) => ({ p, i })).filter(({ p }) => p.pack === id) ?? []
  const cache = await caches.open(CACHE)
  for (const { i } of parts) { await cache.delete(urlOf(i)); recent.delete(i) }
  const gone = new Set(parts.map(({ p }) => p.name))
  saved.value = new Set([...saved.value].filter((n) => !gone.has(n)))
}

const playable = (c: Clip | null) => !!c && (hasPart(c.part) || online.value)
/** Nghe được câu này bằng kho âm thanh ngay bây giờ (đã có trong máy, hoặc đang có mạng để tải). */
export const hasAudio = (text: string) => !!index.value && !!pieces(text, (t) => playable(index.value!.find(t)))
/** Có kho âm thanh, dù câu cụ thể có thể chưa tải. */
export const audioReady = () => !!index.value && (online.value || saved.value.size > 0 || isNative)

/** Các đoạn mp3 của một câu; rỗng nếu kho không có. */
export async function clipsOf(text: string): Promise<Blob[]> {
  const idx = index.value
  const list = idx && pieces(text, (t) => playable(idx.find(t)))
  if (!list) return []
  return Promise.all(list.map(async (t) => {
    const c = idx.find(t)!
    return new Blob([(await loadPart(c.part)).slice(c.at, c.at + c.size)], { type: 'audio/mpeg' })
  }))
}

/** Nạp trước phần chứa các câu sắp nghe để bấm là có tiếng. */
export function warm(texts: string[]) {
  const idx = index.value
  if (!idx) return
  const parts = new Set(texts.map((t) => idx.find(t)).filter(playable).map((c) => c!.part))
  for (const p of [...parts].slice(0, 3)) void loadPart(p).catch(() => {})
}
