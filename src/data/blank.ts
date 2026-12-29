import { hasHangul } from './hangul.ts'

/** Khoét chỗ trống trong câu. Thuần logic, có test. */

/** `word`: từ trong giáo trình đứng nguyên dạng; rỗng khi khoét cả cụm (động từ đã chia). */
export interface Blank { at: number; text: string; word: string }

export const stripMarks = (tok: string) => tok.replace(/^[^가-힣0-9A-Za-z]+|[^가-힣0-9A-Za-z]+$/g, '')

/**
 * Chỗ nên khoét: danh từ, trạng từ của giáo trình đứng đầu một cụm và chỉ xuất hiện một lần, từ dài nhất trước.
 * Không có thì khoét cả cụm dài nhất.
 */
export function blankOf(ko: string, words: string[]): Blank | null {
  const starts = new Set<number>()
  let at = 0
  for (const tok of ko.split(' ')) { starts.add(at + tok.search(/[가-힣]/)); at += tok.length + 1 }
  const whole = [...new Set(words)].filter((w) => w.length > 1 && !w.endsWith('다')).sort((a, b) => b.length - a.length)
  for (const w of whole) {
    const i = ko.indexOf(w)
    if (i >= 0 && starts.has(i) && i === ko.lastIndexOf(w)) return { at: i, text: w, word: w }
  }
  const toks = ko.split(' ').map(stripMarks).filter((t) => t.length > 1 && hasHangul(t) && !/\d/.test(t) && ko.indexOf(t) === ko.lastIndexOf(t))
  const best = toks.sort((a, b) => b.length - a.length)[0]
  return best ? { at: ko.indexOf(best), text: best, word: '' } : null
}

/**
 * Cụm nhiễu cho chỗ khoét cả cụm: cùng âm tiết cuối (cùng đuôi câu, tiểu từ) để không loại được bằng ngữ pháp,
 * dài gần bằng nhau. `pool`: các cụm lấy từ câu khác.
 */
export function chunkOptions(right: string, ko: string, pool: string[]): string[] {
  const end = right[right.length - 1]
  const cost = (t: string) => (t.endsWith(end) ? 0 : 10) + Math.abs(t.length - right.length)
  return [...new Set(pool)].filter((t) => t.length > 1 && t !== right && !ko.includes(t) && !/\d/.test(t)).sort((a, b) => cost(a) - cost(b)).slice(0, 3)
}
