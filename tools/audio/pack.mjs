/**
 * Gộp các mp3 đã chọn (tools/.cache/tts/chosen.json: khoá → đường dẫn trong clips/) thành các phần ~1 MB
 * trong public/audio/ kèm mục lục index.bin. Tên phần có mã băm nội dung nên phần không đổi thì máy người dùng khỏi tải lại.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildIndex } from '../../src/data/audioIndex.ts'

const here = import.meta.dirname
const cache = join(here, '../.cache/tts')
const out = join(here, '../../public/audio')
const texts = JSON.parse(readFileSync(join(cache, 'texts.json'), 'utf8'))
const chosen = JSON.parse(readFileSync(join(cache, 'chosen.json'), 'utf8'))
const LIMIT = 1024 * 1024

mkdirSync(out, { recursive: true })
const parts = []
const clips = []
let missing = 0
for (const [pack, items] of Object.entries(texts)) {
  let bufs = [], size = 0, n = 0, total = 0
  const flush = () => {
    if (!size) return
    const data = Buffer.concat(bufs)
    const name = `${pack}-${String(n++).padStart(3, '0')}-${createHash('sha256').update(data).digest('hex').slice(0, 8)}.bin`
    writeFileSync(join(out, name), data)
    parts.push({ name, bytes: size, pack })
    total += size
    bufs = []; size = 0
  }
  for (const [key] of items) {
    if (!chosen[key]) { missing++; continue }
    const b = readFileSync(join(cache, 'clips', chosen[key]))
    if (size + b.length > LIMIT) flush()
    clips.push({ key, part: parts.length, at: size, size: b.length })
    bufs.push(b); size += b.length
  }
  flush()
  console.log(pack, items.length, 'câu,', (total / 1048576).toFixed(1), 'MB,', n, 'phần')
}
// Phần câu đã lên git thì giữ lại dù không còn dùng: app Android bản cũ vẫn tải chúng từ GitHub Pages theo tên.
const released = execFileSync('git', ['ls-files', '.'], { cwd: out, encoding: 'utf8' }).split('\n').filter((f) => /^s\d-/.test(f))
const keep = new Set([...parts.map((p) => p.name), ...released, 'index.bin', 'LICENSE.txt'])
for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(join(out, f))
writeFileSync(join(out, 'index.bin'), buildIndex(parts, clips))
console.log(`${clips.length} câu, thiếu ${missing}`)
