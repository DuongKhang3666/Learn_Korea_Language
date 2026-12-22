import type { BlankRow } from '../data/content'
import { isSyllable } from '../data/hangul'
import { shuffle, type StudyItem } from '../data/repo'
import { buildQuestion, type QType, type Question } from './questions'

/**
 * Trình tự một bài từ vựng: học 5 từ → hỏi ngay 5 từ đó → nối cặp, lặp lại với 5 từ sau, rồi kiểm tra
 * tổng hợp bằng dạng khó hơn (điền vào câu, ghép âm tiết, phân biệt âm). Chỉ phần tổng hợp được tính điểm
 * và đưa vào lịch ôn, vì lúc đó đã cách lần học đầu vài phút.
 */
export type Step =
  | { kind: 'learn'; item: StudyItem }
  | { kind: 'choice'; item: StudyItem; q: Question; final: boolean }
  | { kind: 'match'; items: StudyItem[] }
  | { kind: 'build'; item: StudyItem; tiles: string[]; final: boolean }
  | { kind: 'fill'; item: StudyItem; row: BlankRow; options: string[]; answer: number; final: boolean }

export type Exercise = Exclude<Step, { kind: 'learn' } | { kind: 'match' }>

export const CHUNK = 5
const EASY: QType[] = ['WORD_TO_MEANING', 'LISTEN_TO_WORD', 'MEANING_TO_WORD']
const isListen = (t: QType) => t.startsWith('LISTEN')

export interface PlanInput {
  words: StudyItem[]
  /** Từ khác để làm đáp án nhiễu. */
  pool: StudyItem[]
  /** Câu có bản dịch, khoét được chỗ trống. */
  blanks: BlankRow[]
  /** Máy đọc được tiếng Hàn; nếu không thì bỏ các câu hỏi nghe. */
  canListen: boolean
}

/** Ghép được từ 2–5 âm tiết, không có dấu cách. */
export const buildable = (word: string) => word.length >= 2 && word.length <= 5 && [...word].every(isSyllable)

function buildStep(item: StudyItem, pool: StudyItem[], final: boolean): Step {
  const own = [...item.word]
  const extra = [...new Set(shuffle(pool).flatMap((p) => [...p.word]).filter((c) => isSyllable(c) && !own.includes(c)))]
  return { kind: 'build', item, final, tiles: shuffle([...own, ...extra.slice(0, own.length >= 4 ? 2 : 3)]) }
}

const tailed = (w: string) => (w.charCodeAt(w.length - 1) - 0xac00) % 28 > 0

function fillStep(item: StudyItem, row: BlankRow, pool: StudyItem[], final: boolean): Step | null {
  const pos = item.pos.split(',')[0]
  // Từ nhiễu cùng loại và cùng có / không có patchim để tiểu từ phía sau không lộ đáp án.
  const others = [...new Set(shuffle(pool).filter((p) => p.word !== item.word && !row.ko.includes(p.word))
    .sort((a, b) => cost(a) - cost(b)).map((p) => p.word))].slice(0, 3)
  function cost(p: StudyItem) { return (p.pos.split(',')[0] === pos ? 0 : 2) + (tailed(p.word) === tailed(item.word) ? 0 : 1) }
  if (others.length < 3) return null
  const options = shuffle([item.word, ...others])
  return { kind: 'fill', item, row, options, answer: options.indexOf(item.word), final }
}

const choice = (item: StudyItem, type: QType, pool: StudyItem[], final: boolean): Step => ({ kind: 'choice', item, q: buildQuestion(item, type, pool), final })

function finalSteps({ words, pool, blanks, canListen }: PlanInput): Step[] {
  const all = [...words, ...pool]
  return shuffle(words).map((w, i) => {
    const row = shuffle(blanks.filter((b) => b.word === w.word && b.vi && b.ko.startsWith(b.word, b.pos)))[0]
    const fill = row ? fillStep(w, row, all, true) : null
    // Xen kẽ các dạng để bài không đơn điệu.
    if (fill && i % 3 !== 2) return fill
    if (buildable(w.word)) return buildStep(w, all, true)
    if (fill) return fill
    return choice(w, canListen ? 'LISTEN_SOUND' : 'MEANING_TO_WORD', all, true)
  })
}

export function planLesson(input: PlanInput, learn: boolean): Step[] {
  if (!learn) return finalSteps(input)
  const { words, pool, canListen } = input
  const all = [...words, ...pool]
  const types = EASY.filter((t) => canListen || !isListen(t))
  const out: Step[] = []
  // Không để lẻ một nhóm quá nhỏ ở cuối (bài 12 từ: 6 + 6 thay vì 5 + 5 + 2).
  const size = Math.ceil(words.length / Math.max(1, Math.round(words.length / CHUNK)))
  for (let i = 0; i < words.length; i += size) {
    const part = words.slice(i, i + size)
    out.push(...part.map((item): Step => ({ kind: 'learn', item })))
    out.push(...shuffle(part).map((w, k) => choice(w, types[(k + i) % types.length], all, false)))
    if (part.length >= 3) out.push({ kind: 'match', items: part })
  }
  return [...out, ...finalSteps(input)]
}

/** Một câu chỉ hỏi lại tối đa chừng này lần, rồi để lịch ôn tập lo tiếp. */
const MAX_AGAIN = 2

/** Câu trả lời sai được hỏi lại ở cuối phần đang làm (trước nhóm từ kế tiếp hoặc cuối bài), không tính điểm lần nữa. */
export function requeue(steps: Step[], index: number, pool: StudyItem[]): Step[] {
  const s = steps[index]
  if (s.kind === 'learn' || s.kind === 'match') return steps
  const asked = steps.slice(0, index + 1).filter((x) => 'item' in x && x.kind === s.kind && x.item === s.item && 'final' in x && x.final === s.final).length
  if (asked > MAX_AGAIN) return steps
  let at = steps.length
  if (!s.final) {
    const k = steps.findIndex((x, i) => i > index && (x.kind !== 'choice' || x.final))
    if (k >= 0) at = k
  }
  const again: Step = s.kind === 'choice' ? choice(s.item, s.q.type, pool, s.final)
    : s.kind === 'build' ? { ...s, tiles: shuffle(s.tiles) }
    : (() => { const options = shuffle(s.options); return { ...s, options, answer: options.indexOf(s.item.word) } })()
  return [...steps.slice(0, at), again, ...steps.slice(at)]
}
