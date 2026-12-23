import { content, type WordPos } from './content'
import * as U from './user'

/**
 * Tiến độ bài học lưu theo (cấp, số bài). Khi giáo trình xếp lại theo danh mục mới, số bài cũ không còn đúng,
 * nên tính lại từ các từ đã có thẻ ôn. Tăng số này mỗi khi các bài đã phát hành đổi số hoặc đổi từ.
 */
export const COURSE = 2
export const COURSE_FLAG = 'course'
/** Đặt khi tiến độ được chuyển sang giáo trình xếp lại: các bài đã học nằm rải rác nên phải học bù chỗ hổng trước. */
export const GAP_FLAG = 'course_gap'
/** Bài mới coi như đã học khi ít nhất ngần này phần từ trong bài đã có thẻ ôn. */
const KNOWN = 0.8

/** Các bài của giáo trình mới coi như đã học xong. */
export function mapLessons(words: WordPos[], old: U.LessonProgress[], addedAt: (word: string) => number | undefined): U.LessonProgress[] {
  if (!old.length) return []
  const groups = new Map<string, WordPos[]>()
  for (const w of words) {
    const k = `${w.level}:${w.lesson}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(w)
  }
  const bestScore = Math.round(old.reduce((a, l) => a + l.bestScore, 0) / old.length)
  const first = Math.min(...old.map((l) => l.completedAt))
  return [...groups.values()].flatMap((g) => {
    const known = g.map((w) => addedAt(w.word)).filter((x) => x !== undefined)
    if (known.length < g.length * KNOWN) return []
    return [{ level: g[0].level, lesson: g[0].lesson, completedAt: Math.max(first, ...known), bestScore }]
  })
}

/** Chuyển tiến độ sang giáo trình hiện tại nếu chưa chuyển. Gọi sau khi mở dữ liệu và sau khi khôi phục bản sao lưu. */
export function migrateCourse() {
  if (U.flags.get(COURSE_FLAG) === COURSE) return
  const added = (w: string) => U.cards.get(`w:${w}`)?.addedAt
  // "공부" và "공부하다" là một từ với người học: danh mục mới có thể chỉ dạy một trong hai dạng.
  const either = (w: string) => added(w) ?? added(w.endsWith('하다') ? w.slice(0, -2) : `${w}하다`)
  if (U.lessons.size) {
    U.replaceLessons(mapLessons(content.wordPositions(), [...U.lessons.values()], either))
    U.setFlag(GAP_FLAG)
  }
  U.setFlag(COURSE_FLAG, COURSE)
}
