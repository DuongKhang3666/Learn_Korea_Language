import { describe, expect, it } from 'vitest'
import { mapLessons } from './migrate'

const words = [
  ...['가', '나', '다', '라', '마'].map((word) => ({ word, level: 1, lesson: 1 })),
  ...['바', '사', '아', '자', '차'].map((word) => ({ word, level: 1, lesson: 2 })),
  ...['카', '타'].map((word) => ({ word, level: 2, lesson: 1 })),
]
const old = [{ level: 1, lesson: 3, completedAt: 100, bestScore: 80 }, { level: 1, lesson: 4, completedAt: 200, bestScore: 100 }]

describe('chuyển tiến độ sang giáo trình mới', () => {
  it('bài có từ 80% từ đã học thì coi như xong', () => {
    const known = new Map([['가', 110], ['나', 120], ['다', 130], ['라', 140], ['바', 150], ['사', 160], ['아', 170]])
    expect(mapLessons(words, old, (w) => known.get(w))).toEqual([{ level: 1, lesson: 1, completedAt: 140, bestScore: 90 }])
  })
  it('chưa học bài nào thì không tự đánh dấu bài nào, dù đã thêm từ lẻ', () => {
    expect(mapLessons(words, [], () => 1)).toEqual([])
  })
})
