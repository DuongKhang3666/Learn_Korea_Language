import { describe, expect, it } from 'vitest'
import { TOPICS, topicOfCat } from './topics'
import { ALL, applyFilter, countGroups, filterPath, nextSplit, parseFilter, posGroups, sections } from './wordGroups'

const words = [
  { word: '학교', pos: 'danh từ', level: 1, topic: 'school' }, { word: '오늘', pos: 'danh từ, trạng từ', level: 1, topic: 'time' }, { word: '가다', pos: 'động từ', level: 1, topic: 'moving' },
  { word: '경제', pos: 'danh từ', level: 3, topic: 'economy' }, { word: '것', pos: 'danh từ phụ thuộc', level: 1, topic: 'pointer' }, { word: '가관', pos: 'danh từ', level: null, topic: '' }, { word: '뭔가', pos: '', level: 2, topic: 'pointer' }, { word: '첫째', pos: 'số từ', level: 2, topic: 'order' },
]
const names = (l: { word: string }[]) => l.map((w) => w.word)

describe('nhóm từ', () => {
  it('một từ có thể thuộc hai loại, nhãn lạ hoặc trống vào nhóm chưa phân loại', () => {
    expect(posGroups('danh từ, trạng từ')).toEqual(['noun', 'adv'])
    expect(posGroups('danh từ, danh từ phụ thuộc')).toEqual(['noun'])
    expect(posGroups('tục ngữ')).toEqual(['phrase'])
    expect(posGroups('')).toEqual(['other'])
    expect(posGroups('nhãn lạ')).toEqual(['other'])
  })

  it('lọc theo loại từ, mức, chủ đề và kết hợp', () => {
    expect(names(applyFilter(words, { ...ALL, pos: 'adv' }))).toEqual(['오늘'])
    expect(names(applyFilter(words, { ...ALL, level: 0 }))).toEqual(['가관'])
    expect(names(applyFilter(words, { ...ALL, pos: 'noun', level: 1 }))).toEqual(['학교', '오늘', '것'])
    expect(names(applyFilter(words, { ...ALL, topic: 'number' }))).toEqual(['오늘', '첫째'])
    expect(names(applyFilter(words, { ...ALL, topic: 'number', sub: 'time' }))).toEqual(['오늘'])
  })

  it('số trên mỗi nút bằng đúng số từ hiện ra khi bấm nút đó', () => {
    for (const f of [ALL, { ...ALL, pos: 'noun' as const }, { ...ALL, pos: 'noun' as const, level: 1 }, { ...ALL, level: 3 }, { ...ALL, topic: 'number' }, { ...ALL, topic: 'number', sub: 'time' }]) {
      const c = countGroups(words, f)
      c.pos.forEach((n, pos) => expect(applyFilter(words, { ...f, pos }).length).toBe(n))
      c.level.forEach((n, level) => expect(applyFilter(words, { ...f, level }).length).toBe(n))
      c.topic.forEach((n, topic) => expect(applyFilter(words, { ...f, topic, sub: null }).length).toBe(n))
      c.sub.forEach((n, sub) => expect(applyFilter(words, { ...f, topic: null, sub }).length).toBe(n))
    }
  })

  it('chia mục không làm mất hay lặp từ', () => {
    for (const f of [{ ...ALL, level: 1 }, { ...ALL, pos: 'noun' as const }, { ...ALL, pos: 'noun' as const, level: 1 }, { ...ALL, topic: 'number' }, { ...ALL, topic: 'number', sub: 'time' }]) {
      const list = applyFilter(words, f)
      expect(names(sections(list, f).flatMap((s) => s.items)).sort()).toEqual(names(list).sort())
    }
    expect(sections(applyFilter(words, { ...ALL, level: 1 }), { ...ALL, level: 1 }).map((s) => s.key)).toEqual(['noun', 'verb'])
    expect(sections(applyFilter(words, { ...ALL, pos: 'noun' }), { ...ALL, pos: 'noun' }).map((s) => s.level)).toEqual([1, 3, 0])
    expect(sections(applyFilter(words, { ...ALL, topic: 'number' }), { ...ALL, topic: 'number' }).map((s) => s.title)).toEqual(['Thời gian', 'Thứ tự'])
  })

  it('danh sách dài thì chia tiếp theo chủ đề, nhóm nhỏ rồi mức', () => {
    const many = (n: number, topic: string) => Array.from({ length: n }, (_, i) => ({ word: `${topic}${i}`, pos: 'danh từ', level: 1, topic }))
    const food = [...many(30, 'dish'), ...many(30, 'fruit')]
    expect(nextSplit(food, { ...ALL, level: 1 })).toBe('topic')
    expect(nextSplit(food, { ...ALL, topic: 'food' })).toBe('sub')
    expect(nextSplit(many(60, 'dish'), { ...ALL, topic: 'food', sub: 'dish' })).toBe('level')
    expect(nextSplit(many(60, 'dish'), { ...ALL, topic: 'food', sub: 'dish', level: 1 })).toBeNull()
    expect(nextSplit(many(20, 'dish'), { ...ALL, topic: 'food' })).toBeNull()
  })

  it('địa chỉ giữ đúng nhóm đang xem, giá trị lạ bị bỏ qua', () => {
    for (const f of [ALL, { ...ALL, level: 0 }, { pos: 'noun' as const, level: 2, topic: 'food', sub: 'dish' }]) expect(parseFilter(filterPath(f))).toEqual(f)
    expect(filterPath(ALL)).toBe('/dict')
    expect(parseFilter('/dict?t=la&l=9&p=x')).toEqual(ALL)
  })
})

describe('chủ đề', () => {
  it('id và phân loại không trùng nhau', () => {
    const subs = TOPICS.flatMap((t) => t.subs)
    const cats = subs.flatMap((s) => s.cats)
    for (const l of [TOPICS.map((t) => t.id), subs.map((s) => s.id), cats]) expect(new Set(l).size).toBe(l.length)
    expect(topicOfCat('식생활 > 음식')).toBe('dish')
    expect(topicOfCat('문화 > 문화 생활 장소')).toBe('venue')
  })
})
