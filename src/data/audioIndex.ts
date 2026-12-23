import { audioKey } from './audioKey.ts'

/**
 * Mục lục kho âm thanh (public/audio/index.bin, do tools/audio/pack.mjs tạo).
 * Cấu trúc: 4 byte độ dài phần JSON (đệm cho chẵn 4) · JSON {parts: [[tên file, số byte, gói], …], n}
 * · n mã băm Uint32 tăng dần · n vị trí Uint32 · n độ dài Uint32 (byte) · n số thứ tự phần Uint16.
 */
export interface Clip { part: number; at: number; size: number }
export interface Part { name: string; bytes: number; pack: string }
export interface AudioIndex { parts: Part[]; find: (text: string) => Clip | null }

/** FNV-1a 32 bit trên các đơn vị UTF-16 của khoá. */
export function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  return (h ^ (h >>> 13)) >>> 0
}

export function parseIndex(buf: ArrayBuffer): AudioIndex {
  const head = new DataView(buf).getUint32(0, true)
  const { parts, n } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, head))) as { parts: [string, number, string][]; n: number }
  const base = 4 + head
  const hashes = new Uint32Array(buf, base, n)
  const at = new Uint32Array(buf, base + n * 4, n)
  const size = new Uint32Array(buf, base + n * 8, n)
  const part = new Uint16Array(buf, base + n * 12, n)
  return {
    parts: parts.map(([name, bytes, pack]) => ({ name, bytes, pack })),
    find(text) {
      const h = hash(audioKey(text))
      let lo = 0, hi = n - 1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (hashes[mid] === h) return { part: part[mid], at: at[mid], size: size[mid] }
        if (hashes[mid] < h) lo = mid + 1
        else hi = mid - 1
      }
      return null
    },
  }
}

/** Dựng file mục lục (dùng trong tools/audio/pack.mjs và test). */
export function buildIndex(parts: Part[], clips: (Clip & { key: string })[]): Uint8Array {
  const rows = clips.map((c) => ({ ...c, h: hash(c.key) })).sort((a, b) => a.h - b.h)
  rows.forEach((r, i) => { if (i && r.h === rows[i - 1].h) throw new Error(`Trùng mã băm: ${r.key} / ${rows[i - 1].key}`) })
  let json = JSON.stringify({ parts: parts.map((p) => [p.name, p.bytes, p.pack]), n: rows.length })
  while (json.length % 4) json += ' '
  const head = new TextEncoder().encode(json)
  const out = new Uint8Array(4 + head.length + rows.length * 14)
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  const base = 4 + head.length
  const n = rows.length
  new Uint32Array(out.buffer, base, n).set(rows.map((r) => r.h))
  new Uint32Array(out.buffer, base + n * 4, n).set(rows.map((r) => r.at))
  new Uint32Array(out.buffer, base + n * 8, n).set(rows.map((r) => r.size))
  new Uint16Array(out.buffer, base + n * 12, n).set(rows.map((r) => r.part))
  return out
}

/** Tìm âm thanh cho một cụm: cả cụm, nếu không có thì ghép từ các mảnh có sẵn (dùng cho số đếm). */
export function pieces(text: string, has: (t: string) => boolean): string[] | null {
  if (has(text)) return [text]
  const words = text.split(' ')
  if (words.length < 2 || words.length > 6) return null
  for (let i = words.length - 1; i > 0; i--) {
    const first = words.slice(0, i).join(' ')
    if (!has(first)) continue
    const rest = pieces(words.slice(i).join(' '), has)
    if (rest) return [first, ...rest]
  }
  return null
}
