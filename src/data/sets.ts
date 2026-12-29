import { subTopic, TOPICS } from './topics.ts'
import { POS_GROUPS, posGroups } from './wordGroups.ts'

/**
 * Chia câu và từ của một cấp TOPIK thành các bài cố định khoảng 10 câu. Thuần logic, có test.
 * Điểm từng bài nằm trong cờ "<công cụ>:<cấp>-<cách chia><nhóm>-<số bài>" = phần trăm cao nhất.
 */

/** lc = Luyện câu, vc = Viết câu, nc = Nghe chép, ln = Luyện nói, tv = Trắc nghiệm từ vựng, np = Bài tập ngữ pháp. */
export type Tool = 'lc' | 'vc' | 'nc' | 'ln' | 'tv' | 'np'

/** T = chủ đề, C = loại từ, U = chặng trên lộ trình. */
export type SetBy = 'T' | 'C' | 'U'
export const SET_BY_LABEL: Record<SetBy, string> = { T: 'Chủ đề', U: 'Chặng', C: 'Loại từ' }
export const SET_BYS: SetBy[] = ['T', 'U', 'C']

export const SET_SIZE = 10
/** Nhóm câu rất lớn chỉ lấy chừng này bài đầu, là các câu gặp trước trên lộ trình. */
export const MAX_SETS = 30
/** Từ vựng thì lấy hết. */
export const MAX_WORD_SETS = 90
/** Nhóm ít câu hơn thế này thì bỏ qua. */
export const MIN_GROUP = 5
/** Từ ngần này phần trăm là đạt. */
export const PASS = 70

export interface Ref {
  id: number
  /** Từ (hoặc bài ngữ pháp) mà câu này luyện: hai câu cùng từ không nằm cạnh nhau. */
  word: string
  /** Id chủ đề lớn trong `topics.ts`, rỗng nếu không có. */
  topic: string
  pos: string
  /** Bài trên lộ trình (để xếp thứ tự) và chặng, tính từ 1. */
  lesson: number
  unit: number
}
export interface Group { by: SetBy; key: string; ids: number[] }
export interface WordInfo { word: string; level: number; lesson: number; topic: string; pos: string }

const topicOf = (sub: string) => subTopic(sub)?.topic.id ?? ''
/** Từ để hỏi, từ nối, số đếm có trong hầu hết các câu nên không nói lên chủ đề của câu. */
const VAGUE = new Set(['', 'function', 'describe', 'number'])

/** Từ chính của câu: từ khó nhất, ưu tiên từ có chủ đề rõ và dài hơn. */
export function mainWord(words: string[], info: ReadonlyMap<string, WordInfo>): WordInfo | null {
  const cost = (w: WordInfo) => w.level * 100 - (VAGUE.has(topicOf(w.topic)) ? 50 : 0) + w.word.length
  return words.flatMap((w) => info.get(w) ?? []).sort((a, b) => cost(b) - cost(a))[0] ?? null
}

/** `unitSize`: số bài từ vựng trong một chặng. Câu có từ chính thuộc cấp thấp hơn thì không gắn với chặng nào của cấp này (unit = 0). */
export function sentenceRef(id: number, level: number, words: string[], info: ReadonlyMap<string, WordInfo>, unitSize: number): Ref {
  const w = mainWord(words, info)
  const here = w?.level === level ? w.lesson : 0
  return { id, word: w?.word ?? `#${id}`, topic: w ? topicOf(w.topic) : '', pos: w?.pos ?? '', lesson: here, unit: Math.ceil(here / unitSize) }
}
export const wordRef = (id: number, w: WordInfo, unitSize: number): Ref =>
  ({ id, word: w.word, topic: topicOf(w.topic), pos: w.pos, lesson: w.lesson, unit: Math.ceil(w.lesson / unitSize) })

/** Theo thứ tự lộ trình; câu đầu tiên của mọi từ đứng trước, rồi đến câu thứ hai. */
export function orderRefs(refs: Ref[]): Ref[] {
  const nth = new Map<string, number>()
  return [...refs].sort((a, b) => a.lesson - b.lesson)
    .map((r) => { const n = nth.get(r.word) ?? 0; nth.set(r.word, n + 1); return [n, r] as const })
    .sort((a, b) => a[0] - b[0]).map(([, r]) => r)
}

/** `refs` đã qua `orderRefs`. */
export function groupRefs(refs: Ref[], by: SetBy): Group[] {
  const map = new Map<string, number[]>()
  const put = (k: string, id: number) => { const l = map.get(k); if (l) l.push(id); else map.set(k, [id]) }
  for (const r of refs) {
    if (by === 'T') { if (r.topic) put(r.topic, r.id) } else if (by === 'U') { if (r.unit > 0) put(String(r.unit), r.id) } else if (r.pos) posGroups(r.pos).forEach((c) => put(c, r.id))
  }
  const keys = by === 'T' ? TOPICS.map((t) => t.id) : by === 'C' ? POS_GROUPS.filter((g) => g.id !== 'other').map((g) => g.id) : [...map.keys()].sort((a, b) => Number(a) - Number(b))
  return keys.map((key) => ({ by, key, ids: map.get(key) ?? [] })).filter((g) => g.ids.length >= MIN_GROUP)
}

/** Chia đều thành các bài khoảng SET_SIZE câu. */
export function splitSets(ids: number[], max = MAX_SETS): number[][] {
  const n = Math.min(ids.length, max * SET_SIZE)
  const k = Math.max(1, Math.round(n / SET_SIZE))
  return Array.from({ length: k }, (_, i) => ids.slice(Math.floor((i * n) / k), Math.floor(((i + 1) * n) / k)))
}

export const setFlagKey = (tool: Tool, level: number, by: SetBy, key: string, no: number) => `${tool}:${level}-${by}${key}-${no}`

/** Bài nên làm tiếp (tính từ 1): bài đầu tiên chưa đạt, đạt hết rồi thì bài điểm thấp nhất. `scores`: -1 là chưa làm. */
export function nextSet(scores: number[]): number {
  const todo = scores.findIndex((s) => s < PASS)
  return (todo >= 0 ? todo : scores.indexOf(Math.min(...scores))) + 1
}

/** Ngữ pháp từ TOPIK 3 rải mỏng trên nhiều chặng nên gộp 4 chặng một nhóm. */
export const grammarSpan = (level: number) => (level >= 3 ? 4 : 1)
export function grammarGroup(level: number, unit: number) { return Math.ceil(unit / grammarSpan(level)) }
/** Id của câu ví dụ thứ `i` trong bài ngữ pháp `g`. */
export const grammarSentenceId = (g: number, i: number) => g * 100 + i
