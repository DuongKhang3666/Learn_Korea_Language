import * as R from './repo'
import { flags, lessons, logs } from './user'

/**
 * Điểm kinh nghiệm (XP) và cấp độ — tính từ dữ liệu đã có, không lưu riêng.
 */
export const XP = { review: 2, lesson: 20, grammar: 15, reading: 25, phrases: 15, dialogue: 10 }

const total = (reviews: number, lessonCount: number, grammar: number, readings: number, phrases: number, dialogues: number) =>
  reviews * XP.review + lessonCount * XP.lesson + grammar * XP.grammar + readings * XP.reading + phrases * XP.phrases + dialogues * XP.dialogue

/** XP cần để đạt cấp [level]: 0, 100, 300, 600, 1000… */
export const forLevel = (level: number) => 50 * level * (level - 1)

export function levelOf(xp: number) {
  let l = 1
  while (forLevel(l + 1) <= xp) l++
  return l
}

export const titleOf = (level: number) =>
  level < 5 ? '새싹 · Mầm non' : level < 10 ? '초보 · Tân thủ' : level < 20 ? '중수 · Trung thủ' : level < 35 ? '고수 · Cao thủ' : '달인 · Bậc thầy'

export function xpInfo() {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const t0 = start.getTime()
  const today = R.dayString(new Date())
  const fl = [...flags.entries()]
  const g = fl.filter(([k]) => k.startsWith('g:'))
  const r = fl.filter(([k]) => k.startsWith('r:'))
  const p = fl.filter(([k]) => k.startsWith('p:'))
  const d = fl.filter(([k]) => k.startsWith('dl:'))
  const ls = [...lessons.values()]
  const all = total(logs.length, ls.length, g.length, r.length, p.length, d.length)
  const day = total(logs.filter((l) => l.day === today).length, ls.filter((l) => l.completedAt >= t0).length, g.filter(([, v]) => v >= t0).length, r.filter(([, v]) => v >= t0).length, p.filter(([, v]) => v >= t0).length, d.filter(([, v]) => v >= t0).length)
  const level = levelOf(all)
  return { total: all, today: day, level, title: titleOf(level), into: all - forLevel(level), size: forLevel(level + 1) - forLevel(level) }
}
