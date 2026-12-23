import { describe, expect, it } from 'vitest'
import { BOX_DAYS, canCloze, cloze, distractors, dueAt, fragments, grade, meaningOf, type GrammarRef } from './grammarReview'

const DAY = 86_400_000
const g = (id: number, title: string, pattern: string, level = 1): GrammarRef => ({ id, level, title, pattern })

describe('lịch ôn ngữ pháp', () => {
  it('đúng thì giãn dần, sai thì hỏi lại sớm', () => {
    let box = 0
    for (const days of BOX_DAYS) {
      const r = grade(box, true, 0)
      expect(r.due).toBe(days * DAY)
      box = r.box
    }
    expect(grade(box, true, 0).due).toBe(90 * DAY)
    expect(grade(4, false, 0)).toEqual({ box: 0, due: DAY / 4 })
  })
  it('bài vừa học đến hạn sau một ngày', () => {
    expect(dueAt(1000, undefined)).toBe(1000 + DAY)
    expect(dueAt(1000, 5)).toBe(5)
  })
})

describe('khoét mẫu ngữ pháp trong câu', () => {
  const cut = (ko: string, pattern: string) => { const c = cloze(ko, pattern); return c && `${ko.slice(0, c[0])}_${ko.slice(c[1])}` }
  it('tìm mẩu dài nhất', () => {
    expect(fragments('V + 고 싶어요')).toEqual(['고 싶어요'])
    expect(cut('비가 오지만 가요.', 'V/A + 지만')).toBe('비가 오_ 가요.')
    expect(cut('뭐 먹고 싶어요?', 'V + 고 싶어요')).toBe('뭐 먹_?')
  })
  it('tiểu từ chỉ tính khi đứng cuối cụm', () => {
    expect(cut('이 책은 비싸요.', 'N + 은/는')).toBe('이 책_ 비싸요.')
    expect(cut('은행 앞이에요.', 'N + 은/는')).toBeNull()
  })
  it('đáp án nhiễu không nằm sẵn trong câu và không cùng nhóm nghĩa', () => {
    const all = [
      g(129, 'Nhưng: -지만', 'V/A + 지만'), g(221, 'Bối cảnh, nhưng: -는데', 'V + 는데'), g(110, 'Trợ từ tân ngữ', 'N + 을/를'),
      g(128, 'Và: -고', 'V/A + 고'), g(209, 'Nếu: -(으)면', 'V/A + (으)면'), g(210, 'Vì: -(으)니까', 'V/A + (으)니까'), g(117, 'Quá khứ', 'V/A + 았어요/었어요'),
    ]
    const ids = distractors(all[0], '밥을 먹지만 또 사요.', all, (a) => a).map((x) => x.id)
    expect(ids.sort()).toEqual([128, 209, 210])
    expect(canCloze(all[6])).toBe(false)
  })
  it('lấy phần nghĩa tiếng Việt của tên bài', () => {
    expect(meaningOf('Nếu: -(으)면')).toBe('Nếu')
    expect(meaningOf('Phủ định 안')).toBe('')
  })
})
