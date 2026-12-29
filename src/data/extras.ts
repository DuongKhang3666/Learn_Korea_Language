import type { Extra } from './content'

/** Nội dung luyện thêm (bảng `extras`): từ dễ nhầm và câu sai. Cờ tiến độ: "cf:<id>", "er:<id>". */

export const extraFlag = (e: { kind: string; id: number }) => `${e.kind}:${e.id}`

/** w = các từ trong nhóm, n = ghi chú, q = câu điền từ, g = bài ngữ pháp liên quan. */
export interface Confuse {
  tip: string
  w: { w: string; d: string; ex: [ko: string, vi: string][] }[]
  n: string[]
  q: { s: string; a: string; o: string[]; vi: string }[]
  g: number[]
}
export const confuseData = (e: Extra): Confuse => JSON.parse(e.data)

export interface FillQuestion { group: Extra; tip: string; before: string; after: string; ko: string; vi: string; options: string[]; answer: number }

export function fillQuestions(group: Extra, shuffle: <T>(a: T[]) => T[]): FillQuestion[] {
  const d = confuseData(group)
  return d.q.map((q) => {
    const options = shuffle(q.o)
    const [before, after] = q.s.split('___')
    return { group, tip: d.tip, before, after, ko: before + q.a + after, vi: q.vi, options, answer: options.indexOf(q.a) }
  })
}

/** w = các cụm của câu sai, b = vị trí cụm sai, ko = câu đúng, n = lý do. */
export interface Mistake { w: string[]; b: number[]; ko: string; vi: string; n: string }
export const mistakeData = (e: Extra): Mistake => JSON.parse(e.data)

// ---------------------------------------------------------------- nghe chép

export interface Dictation { ko: string; vi: string; words: string[]; tiles: string[] }

/** tiles = các cụm của câu trộn với vài cụm lấy ở câu khác. */
export function dictations(rows: { ko: string; vi: string }[], shuffle: <T>(a: T[]) => T[]): Dictation[] {
  return rows.map((r, i) => {
    const words = r.ko.split(' ')
    const others = [...new Set(shuffle(rows.filter((_, j) => j !== i).flatMap((x) => x.ko.split(' '))))].filter((t) => !words.includes(t) && !/[.?!]$/.test(t))
    return { ko: r.ko, vi: r.vi, words, tiles: shuffle([...words, ...others.slice(0, words.length > 6 ? 3 : 2)]) }
  })
}
