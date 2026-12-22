import { describe, expect, it, vi } from 'vitest'
import type { BlankRow } from '../data/content'
import { pickNext, type PathItem, type StudyItem } from '../data/repo'
import { buildable, planLesson, requeue } from './lessonSteps'

// Các module giao diện đọc window, document ngay khi nạp; test chạy trong Node nên cần bản giả.
vi.hoisted(() => {
  const noop = () => {}
  Object.assign(globalThis, {
    document: { documentElement: { dataset: {} }, addEventListener: noop },
    location: { hash: '' }, history: {}, window: globalThis, addEventListener: noop,
  })
})

const item = (word: string, i: number) => ({ key: `w:${word}`, word, pron: '', meaning: `nghĩa ${i}`, pos: 'danh từ', level: 1 }) as StudyItem
const words = ['학교', '학생', '책', '의자', '책상', '나라', '한국', '사람', '친구', '이름'].map(item)
const pool = ['가방', '물', '커피', '우유', '시간', '오늘', '내일', '아침'].map((w, i) => item(w, i + 20))
const blanks = [{ word: '학교', ko: '저는 학교에 가요.', vi: 'Tôi đến trường.', pos: 3 }] as BlankRow[]
const input = { words, pool, blanks, canListen: true }

describe('planLesson', () => {
  const steps = planLesson(input, true)
  it('học mỗi từ một lần, hỏi tổng hợp mỗi từ một lần', () => {
    expect(steps.filter((s) => s.kind === 'learn').length).toBe(10)
    const final = steps.flatMap((s) => ('final' in s && s.final ? [s.item.word] : []))
    expect(final.sort()).toEqual(words.map((w) => w.word).sort())
  })
  it('chỉ hỏi từ đã học, chia hai nhóm', () => {
    const seen = new Set<string>()
    for (const s of steps) {
      if (s.kind === 'learn') seen.add(s.item.word)
      else if (s.kind === 'match') expect(s.items.every((x) => seen.has(x.word))).toBe(true)
      else expect(seen.has(s.item.word)).toBe(true)
    }
    expect(steps.filter((s) => s.kind === 'match').length).toBe(2)
  })
  it('đáp án luôn có mặt và đúng vị trí', () => {
    for (const s of steps) {
      if (s.kind === 'fill') expect(s.options[s.answer]).toBe(s.item.word)
      if (s.kind === 'build') for (const c of s.item.word) expect(s.tiles).toContain(c)
    }
  })
  it('máy không có giọng Hàn thì không hỏi câu nghe', () => {
    const all = planLesson({ ...input, canListen: false }, true)
    expect(all.some((s) => s.kind === 'choice' && s.q.type.startsWith('LISTEN'))).toBe(false)
  })
  it('kiểm tra luôn thì bỏ phần học', () => expect(planLesson(input, false).length).toBe(10))
  it('bài ít từ vẫn chạy', () => expect(planLesson({ ...input, words: words.slice(0, 1), blanks: [] }, true).length).toBe(3))
})

describe('requeue', () => {
  it('hỏi lại câu sai trong cùng phần, tối đa 2 lần', () => {
    let steps = planLesson(input, true)
    const first = steps.findIndex((s) => s.kind === 'choice')
    const target = steps[first]
    const same = () => steps.filter((s) => s.kind === 'choice' && target.kind === 'choice' && s.item === target.item && !s.final)
    for (let i = first; steps[i].kind === 'choice'; i++) if (same().includes(steps[i] as never)) steps = requeue(steps, i, pool)
    expect(same().length).toBe(3)
    expect(steps.findIndex((s) => s.kind === 'match')).toBe(first + 7)
  })
})

describe('buildable', () => {
  it.each([['학교', true], ['책', false], ['안녕히 가세요', false], ['TV', false]])('%s → %s', (w, ok) => expect(buildable(w)).toBe(ok))
})

describe('pickNext', () => {
  const p = [1, 1, 2, 2, 3].map((level, i) => ({ kind: 'vocab', level, lesson: i }) as PathItem)
  const done = (...ids: number[]) => (x: PathItem) => x.kind === 'vocab' && ids.includes(x.lesson)
  it('tự động: tiếp sau bài xa nhất', () => expect(pickNext(p, done(0, 2), 0)).toBe(p[3]))
  it('bắt đầu từ cấp đã chọn', () => expect(pickNext(p, done(), 2)).toBe(p[2]))
  it('xong cấp đã chọn thì lên cấp sau', () => expect(pickNext(p, done(2, 3), 2)).toBe(p[4]))
  it('hết các cấp trên thì quay lại bài bỏ sót', () => expect(pickNext(p, done(2, 3, 4), 2)).toBe(p[0]))
  it('xong tất cả', () => expect(pickNext(p, done(0, 1, 2, 3, 4), 2)).toBe(null))
})
