/**
 * So chữ Whisper nghe được với chữ đúng theo cách đọc thật (값 và 갑 là một), chọn bản đọc tốt nhất của mỗi câu.
 * Ghi chosen.json (khoá → file) và retry.json (các câu chưa đạt, để tạo thêm lượt nữa).
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { decompose, pronounce } from '../../src/data/hangul.ts'
import { spellNumbers } from '../../src/data/numbers.ts'

const cache = join(import.meta.dirname, '../.cache/tts')
const course = new Set(new DatabaseSync(join(import.meta.dirname, '../../data/content.db'), { readOnly: true }).prepare('SELECT word FROM words').all().map((w) => w.word))
const texts = Object.values(JSON.parse(readFileSync(join(cache, 'texts.json'), 'utf8'))).flat()
const file = (key) => `${createHash('sha1').update(key).digest('hex').slice(0, 20)}`

/** Cách đọc tách thành jamo. ㅐ/ㅔ và các vần đọc giống nhau ngày nay coi là một. */
const SAME = { ㅐ: 'ㅔ', ㅒ: 'ㅖ', ㅙ: 'ㅞ', ㅚ: 'ㅞ' }
function jamo(text) {
  const t = pronounce(spellNumbers(text).replace(/[^가-힣]+/g, ''))
  return [...t].flatMap((c) => { const s = decompose(c); return s ? [s.l === 'ㅇ' ? '' : s.l, SAME[s.v] ?? s.v, s.t] : [] }).filter(Boolean)
}
/** Độ giống nhau 0..1 (khoảng cách sửa trên jamo). */
function alike(a, b) {
  if (!a.length || !b.length) return 0
  let row = b.map((_, j) => j + 1)
  a.forEach((x, i) => {
    let diag = i, left = i + 1
    row = row.map((up, j) => { const v = Math.min(up + 1, left + 1, diag + (x === b[j] ? 0 : 1)); diag = up; left = v; return v })
  })
  return Math.max(0, 1 - row.at(-1) / Math.max(a.length, b.length))
}

const turns = readdirSync(join(cache, 'clips')).sort()
const heard = Object.fromEntries(turns.map((t) => {
  const p = join(cache, 'heard', `${t}.jsonl`)
  return [t, new Map(existsSync(p) ? readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map((l) => { const [k, h, f] = JSON.parse(l); return [k, { h, f }] }) : [])]
}))
const clips = Object.fromEntries(turns.map((t) => [t, new Set(readdirSync(join(cache, 'clips', t)).map((f) => f.slice(0, -4)))]))

const chosen = {}, retry = [], report = []
const tally = {}
for (const [key, , say] of texts) {
  const k = file(key)
  const goal = jamo(say)
  const size = [...key.replace(/[^가-힣]/g, '')].length
  const group = size === 1 ? '1 âm tiết' : size <= 4 ? '2–4 âm tiết' : 'câu'
  let best = null
  for (const t of turns) {
    if (!clips[t].has(k)) continue
    const x = heard[t].get(k)
    const like = x ? Math.max(alike(goal, jamo(x.h)), alike(jamo(key), jamo(x.h))) : -1
    const rank = x ? like + Math.max(-10, x.f) / 40 : -2
    if (!best || rank > best.rank) best = { rank, like, t, h: x?.h, f: x?.f }
  }
  if (!best) continue
  chosen[key] = `${best.t}/${k}.mp3`
  const g = (tally[group] ??= { n: 0, exact: 0, near: 0, bad: 0, unheard: 0 })
  g.n++
  if (best.like < 0) g.unheard++
  else if (best.like >= 0.999) g.exact++
  else if (best.like >= 0.85) g.near++
  else { g.bad++; report.push([key, best.h, +best.like.toFixed(2), best.f]) }
  // Âm tiết lẻ không có nghĩa thì máy cũng không nghe ra, tạo lại chẳng biết bản nào hơn.
  if (best.like >= 0 && best.like < (size <= 4 ? 0.999 : 0.9) && (size > 1 || course.has(key))) retry.push(key)
}
writeFileSync(join(cache, 'chosen.json'), JSON.stringify(chosen))
writeFileSync(join(cache, 'retry.json'), JSON.stringify(retry))
writeFileSync(join(cache, 'report.json'), JSON.stringify(report))
console.table(tally)
console.log('Đã chọn', Object.keys(chosen).length, '/', texts.length, '· cần đọc lại', retry.length)
