// @ts-expect-error: node:sqlite chỉ có khi chạy test bằng Node
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { achieved, buildExam, charCount, FORMATS, minutesOf, passMark, questionCount, sectionScore, speakingScore, toItem, WRITE_LENGTH, type Mode, type Paper, type Unit } from './exam'

const db = new DatabaseSync('data/content.db', { readOnly: true })
const bank = (db.prepare('SELECT * FROM exam ORDER BY id').all() as { id: number; type: string; body: string }[]).map((r) => ({ id: r.id, type: r.type, ...JSON.parse(r.body) }) as Unit)
const shuffle = <T>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

describe('cấu trúc đề theo NIIED', () => {
  const shape = (p: Paper, m: Mode) => FORMATS[p][m].sections.map((s) => [s.skill, questionCount(s)])
  it('đúng số câu, thời gian và tổng điểm', () => {
    expect(shape(1, 'PBT')).toEqual([['L', 30], ['R', 40]])
    expect(shape(1, 'IBT')).toEqual([['L', 26], ['R', 26]])
    expect(shape(2, 'PBT')).toEqual([['L', 50], ['W', 4], ['R', 50]])
    expect(shape(2, 'IBT')).toEqual([['L', 30], ['W', 3], ['R', 30]])
    expect([minutesOf(FORMATS[1].PBT), minutesOf(FORMATS[1].IBT), minutesOf(FORMATS[2].PBT), minutesOf(FORMATS[2].IBT)]).toEqual([100, 70, 180, 125])
    for (const p of [1, 2] as Paper[]) for (const m of ['PBT', 'IBT'] as Mode[]) {
      const f = FORMATS[p][m]
      expect(f.sections.reduce((n, s) => n + s.max, 0)).toBe(f.total)
      for (const s of f.sections) if (s.points) expect(s.points.reduce((a, b) => a + b, 0)).toBe(s.max)
    }
  })
  it('ngân hàng đủ câu cho mọi đề, không lặp mục, đáp án hợp lệ', () => {
    for (const p of [1, 2] as Paper[]) for (const m of ['PBT', 'IBT', 'SHORT'] as Mode[]) for (let t = 0; t < 20; t++) {
      const secs = buildExam(p, m, bank, {}, shuffle)
      const ids = secs.flat().map((x) => x.id)
      expect(new Set(ids).size).toBe(ids.length)
      secs.forEach((items, i) => {
        const spec = FORMATS[p][m].sections[i]
        expect(spec.skill === 'W' ? items.length : items.reduce((n, x) => n + x.qs.length, 0)).toBe(questionCount(spec))
        for (const it of items) for (const q of it.qs) {
          expect(new Set(q.o).size).toBe(4)
          expect(q.a).toBeGreaterThanOrEqual(0)
        }
      })
    }
  })
  it('câu lâu chưa gặp được ra trước', () => {
    const first = buildExam(2, 'SHORT', bank, {}, shuffle).flat()
    const seen = Object.fromEntries(first.map((x) => [x.id, 1]))
    const second = buildExam(2, 'SHORT', bank, seen, shuffle).flat()
    const reused = second.filter((x) => seen[x.id])
    expect(reused.filter((x) => !(x.type === 'set'))).toEqual([])
  })
})

describe('dạng câu sinh tự động', () => {
  it('sắp xếp: đáp án đúng khôi phục thứ tự gốc', () => {
    for (const u of bank.filter((x) => x.type === 'order')) for (let t = 0; t < 10; t++) {
      const it = toItem(u, shuffle)
      const text = Object.fromEntries(it.lines)
      expect(it.qs[0].o[it.qs[0].a].split(' - ').map((k) => text[k])).toEqual(u.lines.map((l) => l[1]))
    }
  })
  it('chèn câu: bốn vị trí khác nhau, đáp án nằm đúng chỗ [ ]', () => {
    for (const u of bank.filter((x) => x.type === 'insert')) for (let t = 0; t < 10; t++) {
      const it = toItem(u, shuffle)
      const mark = it.qs[0].o[it.qs[0].a]
      const clean = (s: string) => s.replace(/\( [㉠-㉣] \)/g, '').replace(/\s+/g, ' ').trim()
      expect(it.qs[0].o).toHaveLength(4)
      expect(clean(it.lines[0][1].split(`( ${mark} )`)[0])).toBe(u.lines[0][1].split('[ ]')[0].trim())
    }
  })
})

describe('chấm điểm', () => {
  it('mốc điểm từng cấp', () => {
    const lv = (p: Paper, m: Mode, got: number) => achieved(FORMATS[p][m], got, FORMATS[p][m].total).level
    expect([79, 80, 139, 140].map((x) => lv(1, 'PBT', x))).toEqual([0, 1, 1, 2])
    expect([120, 235, 236].map((x) => lv(1, 'IBT', x))).toEqual([0, 1, 2])
    expect([119, 120, 150, 190, 230].map((x) => lv(2, 'PBT', x))).toEqual([0, 3, 4, 5, 6])
    expect([190, 191, 291, 361, 431].map((x) => lv(2, 'IBT', x))).toEqual([0, 3, 4, 5, 6])
    expect(achieved(FORMATS[2].SHORT, 100, 200)).toEqual({ total: 150, level: 4 })
    expect(passMark(120, FORMATS[2].PBT)).toBe(60)
  })
  it('câu bỏ trống tính sai', () => {
    const items = buildExam(1, 'SHORT', bank, {}, shuffle)[0]
    expect(sectionScore(items, [], 100).score).toBe(0)
    expect(sectionScore(items, items.map((x) => x.qs.map((q) => q.a)), 100).score).toBe(100)
  })
  it('TOPIK Nói', () => {
    expect(speakingScore([5, 5, 5, 5, 5, 5])).toEqual({ total: 200, level: 6 })
    expect(speakingScore([])).toEqual({ total: 0, level: 0 })
  })
})

it('bài viết mẫu đúng độ dài yêu cầu', () => {
  for (const u of bank) {
    const r = WRITE_LENGTH[u.type]
    if (!r) continue
    const n = charCount(u.answer!)
    expect([u.id, n, n >= r[0] && n <= r[1]]).toEqual([u.id, n, true])
  }
})
