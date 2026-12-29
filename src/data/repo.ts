import { GAP_FLAG } from './migrate'
import { content, type BlankRow, type CharInfo, type DictEntry, type Grammar, type SentenceRow, type Situation, type Extra, type Word, type WordBrief } from './content'
import { DAY_MS, Fsrs, MIN_MS, newCard, STATE_LEARNING, STATE_NEW, STATE_RELEARNING, STATE_REVIEW, type Card } from './fsrs'
import { canConjugate } from './conjugate'
import { boxFlag, dueAt, dueFlag, grade } from './grammarReview'
import { grammarGroup, grammarSentenceId, orderRefs, sentenceRef, wordRef, type Ref, type WordInfo } from './sets'
import { hasHangul, isSyllable, romanize } from './hangul'
import { lemmaCandidates } from './lemma'
import { settings } from './settings'
import * as U from './user'

/** Một mục học thống nhất cho từ giáo trình và từ tự thêm. */
export interface StudyItem {
  key: string
  word: string
  /** Cách đọc thật viết bằng Hangul; rỗng nếu đọc đúng như viết. */
  pron: string
  hanja: string
  hanViet: string
  meaning: string
  pos: string
  related: string
  defKo: string
  defVi: string
  level: number
  wordId?: number
  customId?: number
}

export interface SearchHit { word: string; pron: string; hanja: string; meaning: string; pos: string; level: number | null; topic: string; dictId: number | null }

export type PathItem =
  | { kind: 'vocab'; level: number; lesson: number; title: string; preview: string; wordCount: number }
  | { kind: 'grammar'; level: number; id: number; afterLesson: number; title: string }
  | { kind: 'reading'; level: number; id: number; afterLesson: number; title: string; titleKo: string }

export const LEVELS = [1, 2, 3, 4, 5, 6]
export const levelName = (level: number) => `TOPIK ${level}`
export const grammarFlag = (id: number) => `g:${id}`
export const readingFlag = (id: number) => `r:${id}`
export const phraseFlag = (id: number) => `p:${id}`
export const dialogueFlag = (id: number) => `dl:${id}`
export const examFlag = (level: number) => `exam:${level}`
export const wordKey = (s: string) => `w:${s}`
export const customKey = (id: number) => `c:${id}`
export const itemRoute = (p: PathItem) =>
  p.kind === 'vocab' ? `/lesson/${p.level}/${p.lesson}` : p.kind === 'grammar' ? `/grammar/${p.id}` : `/reading/${p.id}`
export const itemLabel = (p: PathItem) =>
  p.kind === 'vocab' ? `${levelName(p.level)} · Bài ${p.lesson}` : p.kind === 'grammar' ? `Ngữ pháp · ${p.title}` : `Bài đọc · ${p.title}`
export const itemKey = (p: PathItem) => (p.kind === 'vocab' ? `v${p.level}-${p.lesson}` : `${p.kind[0]}${p.id}`)

/** Ngày địa phương dạng yyyy-MM-dd. */
export function dayString(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export const today = () => dayString()

const HAN = /\p{Script=Han}/u
export const hanChars = (s: string) => [...new Set([...s].filter((c) => HAN.test(c)))]

function shuffle<T>(a: T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}
export { shuffle }

// ---------------------------------------------------------------- chuyển đổi

export function wordToItem(w: Word): StudyItem {
  return {
    key: wordKey(w.word), word: w.word, pron: w.pron, hanja: w.hanja, hanViet: w.hanViet, meaning: w.meaningVi, pos: w.pos,
    related: w.related, defKo: w.defKo, defVi: w.defVi, level: w.level, wordId: w.id,
  }
}

function customToItem(c: U.CustomWord): StudyItem {
  return {
    key: customKey(c.id), word: c.word, pron: c.pron, hanja: '', hanViet: '', meaning: c.meaning, pos: '',
    related: '', defKo: '', defVi: '', level: 0, customId: c.id,
  }
}

function dictToItem(word: string, list: DictEntry[]): StudyItem {
  const uniq = (f: (d: DictEntry) => string) => [...new Set(list.map(f).filter(Boolean))].slice(0, 2)
  return {
    key: wordKey(word), word, pron: list[0].pron, hanja: uniq((d) => d.hanja).join(' / '), hanViet: uniq((d) => d.hanViet).join(' / '),
    meaning: uniq((d) => d.meaningVi).join('; '), pos: uniq((d) => d.pos).join(', '), related: '', defKo: '', defVi: '', level: 0,
  }
}

export function itemsFor(keys: string[]): Map<string, StudyItem> {
  const out = new Map<string, StudyItem>()
  const names = keys.filter((k) => k.startsWith('w:')).map((k) => k.slice(2))
  content.words(names).forEach((w) => out.set(wordKey(w.word), wordToItem(w)))
  // Từ đã học nhưng không còn trong giáo trình: lấy nghĩa từ từ điển để vẫn ôn được.
  const rest = names.filter((n) => !out.has(wordKey(n)))
  if (rest.length) {
    const found = new Map<string, DictEntry[]>()
    for (const d of content.dictAny(rest)) found.set(d.word, [...(found.get(d.word) ?? []), d])
    found.forEach((list, word) => out.set(wordKey(word), dictToItem(word, list)))
  }
  keys.filter((k) => k.startsWith('c:')).forEach((k) => {
    const c = U.customs.get(Number(k.slice(2)))
    if (c) out.set(k, customToItem(c))
  })
  return out
}

export const item = (key: string) => itemsFor([key]).get(key)

// ---------------------------------------------------------------- lộ trình

let pathCache: PathItem[] | null = null

/** Toàn bộ lộ trình: mỗi cấp gồm các bài từ vựng, xen bài ngữ pháp rồi bài đọc theo afterLesson. */
export function path(): PathItem[] {
  if (pathCache) return pathCache
  const extra = new Map<string, PathItem[]>()
  const add = (p: PathItem & { afterLesson: number }) => {
    const k = `${p.level}:${p.afterLesson}`
    if (!extra.has(k)) extra.set(k, [])
    extra.get(k)!.push(p)
  }
  content.grammarAll().forEach((g) => add({ kind: 'grammar', level: g.level, id: g.id, afterLesson: g.afterLesson, title: g.title }))
  content.readingsAll().forEach((r) => add({ kind: 'reading', level: r.level, id: r.id, afterLesson: r.afterLesson, title: r.title, titleKo: r.titleKo }))
  const out: PathItem[] = []
  content.lessons().forEach((l) => {
    out.push({ kind: 'vocab', level: l.level, lesson: l.lesson, title: l.title, preview: l.preview, wordCount: l.wordCount })
    out.push(...(extra.get(`${l.level}:${l.lesson}`) ?? []))
  })
  return (pathCache = out)
}

export function isDone(p: PathItem) {
  if (p.kind === 'vocab') return !!U.getLesson(p.level, p.lesson)
  return U.flags.has(p.kind === 'grammar' ? grammarFlag(p.id) : readingFlag(p.id))
}

/**
 * Mục học tiếp theo: mục chưa học đầu tiên sau mục đã học xa nhất. Bài mới được chèn vào đoạn đã qua
 * (khi cập nhật nội dung) không kéo người học quay lại; chúng vẫn hiện chưa học trên lộ trình.
 */
export function nextItem(): PathItem | null {
  return pickNext(path(), isDone, settings.value.startLevel, U.flags.has(GAP_FLAG))
}


/**
 * startLevel > 0: người học tự chọn cấp bắt đầu, tìm bài chưa học lần lượt từ cấp đó trở lên.
 * gaps: lấy bài chưa học đầu tiên, không nhảy tới sau bài xa nhất.
 */
export function pickNext(p: PathItem[], done: (x: PathItem) => boolean, startLevel: number, gaps = false): PathItem | null {
  const after = (list: PathItem[]) => {
    if (gaps) return list.find((x) => !done(x))
    let last = -1
    list.forEach((x, i) => { if (done(x)) last = i })
    return list.slice(last + 1).find((x) => !done(x))
  }
  if (startLevel > 0) {
    for (const level of LEVELS) {
      const hit = level >= startLevel && after(p.filter((x) => x.level === level))
      if (hit) return hit
    }
  }
  return after(p) ?? p.find((x) => !done(x)) ?? null
}

/** Số bài từ vựng trong một chặng của lộ trình. */
export const UNIT_SIZE = 5
export interface Unit { level: number; index: number; from: number; to: number; items: PathItem[] }

/** Chia một cấp thành các chặng 5 bài từ vựng, kèm ngữ pháp và bài đọc nằm giữa. */
export function units(level: number): Unit[] {
  const out: Unit[] = []
  for (const x of path()) {
    if (x.level !== level) continue
    const lesson = x.kind === 'vocab' ? x.lesson : x.afterLesson
    const index = Math.floor((lesson - 1) / UNIT_SIZE)
    const u = (out[index] ??= { level, index, from: index * UNIT_SIZE + 1, to: 0, items: [] })
    u.items.push(x)
    if (x.kind === 'vocab') u.to = x.lesson
  }
  return out
}

/** Tên hiển thị của bài từ vựng: chủ đề, hoặc vài từ đầu bài. */
export const lessonTitle = (p: { title: string; preview: string }) => p.title || p.preview
export const nextLesson = () =>
  (path().find((p) => p.kind === 'vocab' && !isDone(p)) as Extract<PathItem, { kind: 'vocab' }> | undefined) ?? null

export const lessonWords = (level: number, lesson: number) => content.lessonWords(level, lesson).map(wordToItem)

/** Ghi nhận có học trong hôm nay (để tính chuỗi ngày) dù không ôn thẻ nào. */
export function markDay() {
  const key = `day:${today()}`
  if (!U.flags.has(key)) U.setFlag(key)
}
const complete = (flag: string) => { U.setFlag(flag); markDay() }
export const completeGrammar = (id: number) => complete(grammarFlag(id))
export const completeReading = (id: number) => complete(readingFlag(id))
export const completePhrases = (id: number) => complete(phraseFlag(id))
export const completeDialogue = (id: number) => complete(dialogueFlag(id))
export const dialogueDone = (id: number) => U.flags.has(dialogueFlag(id))

// ---------------------------------------------------------------- ôn ngữ pháp

let grammarCache: Grammar[] | null = null
export const grammarList = () => (grammarCache ??= content.grammarAll())

/** Bài ngữ pháp đã học và đến hạn ôn, quá hạn lâu nhất trước. */
export function dueGrammar(now = Date.now()) {
  return grammarList().flatMap((g) => {
    const learned = U.flags.get(grammarFlag(g.id))
    if (learned === undefined) return []
    const due = dueAt(learned, U.flags.get(dueFlag(g.id)))
    return due <= now ? [{ g, due }] : []
  }).sort((a, b) => a.due - b.due).map((x) => x.g)
}

export const grammarReviewedToday = () => (U.flags.get('grammar_reviewed') ?? 0) >= new Date().setHours(0, 0, 0, 0)

export function gradeGrammar(id: number, ok: boolean) {
  const r = grade(U.flags.get(boxFlag(id)) ?? 0, ok, Date.now())
  U.setFlag(boxFlag(id), r.box)
  U.setFlag(dueFlag(id), r.due)
  U.setFlag('grammar_reviewed')
}

let situationCache: Situation[] | null = null
export const situations = () => (situationCache ??= content.situations())
export const phrasesDone = (id: number) => U.flags.has(phraseFlag(id))
export const phrasesOf = (s: Situation) => JSON.parse(s.body) as { ko: string; vi: string }[]
export const dialogueOf = (s: Situation) => JSON.parse(s.dialogue || '[]') as { sp: string; ko: string; vi: string }[]

/** Có tình huống giao tiếp nào học trong hôm nay chưa. */
export function phrasesToday() {
  const start = new Date().setHours(0, 0, 0, 0)
  return [...U.flags].some(([k, v]) => (k.startsWith('p:') || k.startsWith('dl:')) && v >= start)
}

/**
 * Hoàn thành bài học. Kết quả kiểm tra cuối bài là lần ôn đầu tiên:
 * đúng → "Được", sai → "Quên" (sẽ được hỏi lại sớm).
 */
export function completeLesson(level: number, lesson: number, results: Map<string, boolean>, score: number) {
  const now = Date.now()
  const f = fsrs()
  for (const [key, correct] of results) {
    const card = U.cards.get(key)
    if (card && card.state !== STATE_NEW) continue
    rateInternal(f, card ?? newCard(key, now), correct ? 3 : 1, now)
  }
  const old = U.getLesson(level, lesson)
  U.putLesson({ level, lesson, completedAt: now, bestScore: Math.max(score, old?.bestScore ?? 0) })
}

// ---------------------------------------------------------------- ôn tập

export const fsrs = () => new Fsrs(settings.value.retention)

const activeCards = () => [...U.cards.values()].filter((c) => !c.suspended)

export const dueCount = (now = Date.now()) => activeCards().filter((c) => c.due <= now).length

export function dueQueue(limit = 300): { card: Card; item: StudyItem }[] {
  const now = Date.now()
  const due = activeCards().filter((c) => c.due <= now).sort((a, b) => a.due - b.due).slice(0, limit)
  // Thẻ trong bước học (tính theo phút) đi trước theo giờ; thẻ ôn theo ngày xáo trộn để không nhớ theo thứ tự bài.
  const learning = due.filter((c) => c.state === STATE_LEARNING || c.state === STATE_RELEARNING)
  const review = shuffle(due.filter((c) => !(c.state === STATE_LEARNING || c.state === STATE_RELEARNING)))
  due.splice(0, due.length, ...learning, ...review)
  const items = itemsFor(due.map((c) => c.key))
  return due.flatMap((card) => {
    const it = items.get(card.key)
    return it ? [{ card, item: it }] : []
  })
}

export const rate = (card: Card, rating: number) => rateInternal(fsrs(), card, rating, Date.now())

function rateInternal(f: Fsrs, card: Card, rating: number, now: number): Card {
  const res = f.review(card, rating, now)
  let updated = res.card
  if (updated.state === STATE_REVIEW) updated = { ...updated, due: roundToDayStart(fuzz(updated.due, now)) }
  U.putCard(updated)
  U.addLog({ cardKey: card.key, rating, reviewedAt: now, day: today(), stateBefore: card.state, scheduledDays: res.scheduledDays })
  return updated
}

/**
 * Lệch ngẫu nhiên khoảng ôn từ 3 ngày trở lên (±5%, ít nhất ±1 ngày) để các từ học cùng bài
 * không đến hạn cùng một ngày, giống "fuzz" của Anki.
 */
function fuzz(due: number, now: number) {
  const days = Math.round((due - now) / DAY_MS)
  if (days < 3) return due
  const delta = Math.max(1, Math.round(days * 0.05))
  return due + (Math.floor(Math.random() * (2 * delta + 1)) - delta) * DAY_MS
}

/** Hoàn tác lần đánh giá vừa rồi: trả thẻ về trạng thái trước và xoá dòng nhật ký. */
export function undo(before: Card) {
  U.putCard(before)
  U.removeLastLog(before.key)
}

/** Quên từ ngần này lần thì coi là "từ hay quên". */
export const LEECH_LAPSES = 3

/** Từ hay quên và thẻ đang tạm ẩn. */
export function leeches(): { card: Card; item: StudyItem }[] {
  const list = [...U.cards.values()].filter((c) => c.lapses >= LEECH_LAPSES || c.suspended)
    .sort((a, b) => b.lapses - a.lapses || a.key.localeCompare(b.key))
  const items = itemsFor(list.map((c) => c.key))
  return list.flatMap((card) => { const it = items.get(card.key); return it ? [{ card, item: it }] : [] })
}

export function setSuspended(key: string, suspended: boolean) {
  const c = U.cards.get(key)
  if (c) U.putCard({ ...c, suspended })
}

/** Đưa thẻ vào hàng ôn ngay (và bỏ tạm ẩn). */
export function reviewNow(key: string) {
  const c = U.cards.get(key)
  if (c) U.putCard({ ...c, due: Date.now(), suspended: false })
}

/** Tỉ lệ nhớ thực tế 30 ngày qua: lượt ôn thẻ đã thuộc, và số lượt không bấm "Quên". */
export function retention() {
  const from = new Date(); from.setDate(from.getDate() - 29)
  const fromDay = dayString(from)
  const logs = U.logs.filter((l) => l.stateBefore === STATE_REVIEW && l.day >= fromDay)
  return { total: logs.length, passed: logs.filter((l) => l.rating > 1).length }
}

/** Thẻ đến hạn ôn tính theo ngày (từ 4 giờ sáng), giống Anki. */
function roundToDayStart(due: number) {
  const d = new Date(due)
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 4, 0, 0, 0)
  if (d < start) start.setDate(start.getDate() - 1)
  return start.getTime()
}

export function addToReview(key: string) {
  if (U.cards.has(key)) return false
  U.putCard(newCard(key))
  return true
}

export const isInReview = (key: string) => U.cards.has(key)

// ---------------------------------------------------------------- luyện tập

/** Các từ đã học để làm câu hỏi; nếu chưa đủ thì lấy từ TOPIK 1. */
export function practicePool(n: number): StudyItem[] {
  const picked = shuffle(activeCards()).slice(0, n)
  // Câu tự lưu dài quá một cụm từ thì không hợp với câu hỏi mức từ.
  const items = [...itemsFor(picked.map((c) => c.key)).values()].filter((i) => i.word.split(' ').length <= 2)
  if (items.length < 4) items.push(...content.randomWords(1, n - items.length).map(wordToItem))
  const seen = new Set<string>()
  return items.filter((i) => !seen.has(i.word) && !!seen.add(i.word))
}

/** Động từ, tính từ để luyện chia. level 0 = từ đã học, thiếu thì bù bằng TOPIK 1. */
export function verbs(level: number, n: number): StudyItem[] {
  if (level > 0) return content.randomVerbs(level, n).map(wordToItem)
  const keys = shuffle(activeCards()).map((c) => c.key).filter((k) => k.startsWith('w:') && canConjugate(k.slice(2))).slice(0, n)
  const out = [...itemsFor(keys).values()].filter((i) => /động từ|tính từ/.test(i.pos))
  if (out.length < n) out.push(...content.randomVerbs(1, n).map(wordToItem).filter((w) => !out.some((o) => o.word === w.word)).slice(0, n - out.length))
  return out
}

/** Độ dài câu tối đa (ký tự, kể cả dấu cách) cho bài mức câu. */
export const maxSentenceLen = (level: number) => [24, 20, 26, 32, 38][level] ?? 46

const learnedWords = () => new Set(activeCards().filter((c) => c.key.startsWith('w:')).map((c) => c.key.slice(2)))

let sentenceCache: SentenceRow[] | null = null
const allSentences = () => (sentenceCache ??= content.sentencesAll())
const tokens = (s: SentenceRow) => s.ko.split(' ').length

/**
 * Câu có bản dịch (sắp xếp câu, nghe hiểu, luyện nói, viết câu). level 0 = câu gồm các từ đã học,
 * ưu tiên câu không còn từ lạ; thiếu thì bù bằng câu TOPIK 1.
 */
export function sentences(level: number, n: number, minTokens = 2): SentenceRow[] {
  const pool = allSentences().filter((s) => tokens(s) >= minTokens)
  if (level > 0) return shuffle(pool.filter((s) => s.level === level && s.ko.length <= maxSentenceLen(level) + 12)).slice(0, n)
  const known = learnedWords()
  // Từ quen nhưng ngữ pháp của cấp trên thì vẫn khó: không lấy câu quá cấp cao nhất đã học.
  const top = Math.max(1, ...[...known].map((w) => wordInfo().get(w)?.level ?? 0))
  const ranked = shuffle(pool.filter((s) => s.level <= top)).map((s) => {
    const ws = s.words.split('|').filter(Boolean)
    const hit = ws.filter((w) => known.has(w)).length
    return { s, hit, miss: ws.length - hit }
  }).filter((x) => x.hit > 0).sort((a, b) => a.miss - b.miss).slice(0, n * 3)
  const out = shuffle(ranked).slice(0, n).map((x) => x.s)
  if (out.length < n) out.push(...shuffle(pool.filter((s) => s.level === 1 && s.ko.length <= 18 && !out.includes(s))).slice(0, n - out.length))
  return out
}

/** Câu khoét được chỗ trống. level 0 = của các từ đã học. */
export function blanks(level: number, n: number): BlankRow[] {
  const max = maxSentenceLen(level)
  const rows = level > 0 ? content.randomBlanks(level, max, n * 2) : content.blanksFor(shuffle([...learnedWords()]).slice(0, 400), max, n * 2)
  if (rows.length < n) rows.push(...content.randomBlanks(Math.max(1, level), 30, n * 2))
  const seen = new Set<string>()
  return shuffle(rows).filter((r) => r.ko.startsWith(r.word, r.pos) && !seen.has(r.ko) && !!seen.add(r.ko)).slice(0, n)
}

/** Từ để hỏi định nghĩa / đặt câu. level 0 = từ đã học. */
export const targetWords = (level: number, n: number) => (level > 0 ? levelWords(level, n) : practicePool(n))

export const levelWords = (level: number, n: number) => content.randomWordsAt(level, n).map(wordToItem)

export const distractors = (level: number, n: number) => content.randomWords(Math.max(level, 1), n).map(wordToItem)

// ---------------------------------------------------------------- bài cố định (sets.ts)

let briefCache: WordBrief[] | null = null
const brief = () => (briefCache ??= content.wordsBrief())
let infoCache: Map<string, WordInfo> | null = null
/** Cấp, bài, chủ đề, loại từ của mọi từ trong giáo trình. */
export const wordInfo = () => (infoCache ??= new Map(brief().map((w) => [w.word, w])))

/** Câu dùng được cho mọi dạng bài: có từ 3 cụm trở lên và không quá dài so với cấp. */
const fitsSet = (s: SentenceRow) => tokens(s) >= 3 && s.ko.length <= maxSentenceLen(s.level) + 12

const refCache = new Map<string, Ref[]>()
const cachedRefs = (key: string, make: () => Ref[]) => {
  if (!refCache.has(key)) refCache.set(key, orderRefs(make()))
  return refCache.get(key)!
}
export const sentenceRefs = (level: number) => cachedRefs(`s${level}`, () =>
  allSentences().filter((s) => s.level === level && fitsSet(s)).map((s) => sentenceRef(s.id, level, s.words.split('|').filter(Boolean), wordInfo(), UNIT_SIZE)))
export const wordRefs = (level: number) => cachedRefs(`w${level}`, () => brief().filter((w) => w.level === level).map((w) => wordRef(w.id, w, UNIT_SIZE)))

/** Câu ví dụ của một bài ngữ pháp. */
export interface GrammarSentence { id: number; g: Grammar; ko: string; vi: string }
let grammarSentenceCache: GrammarSentence[] | null = null
export const grammarSentences = () => (grammarSentenceCache ??= grammarList().flatMap((g) =>
  (JSON.parse(g.examples) as { ko: string; vi: string }[]).map((e, i) => ({ id: grammarSentenceId(g.id, i), g, ko: e.ko, vi: e.vi }))))
export const grammarRefs = (level: number) => cachedRefs(`g${level}`, () => grammarSentences().filter((x) => x.g.level === level)
  .map((x) => ({ id: x.id, word: `g${x.g.id}`, topic: '', pos: '', lesson: x.g.afterLesson, unit: grammarGroup(level, Math.ceil(x.g.afterLesson / UNIT_SIZE)) })))

export const sentencesById = (ids: number[]) => { const want = new Set(ids); return allSentences().filter((s) => want.has(s.id)) }
export const wordsById = (ids: number[]) => content.wordsById(ids).map(wordToItem)
/** Câu của các bài ngữ pháp đã học; chưa học bài nào thì lấy TOPIK 1. */
export function learnedGrammarSentences(n: number) {
  const known = grammarSentences().filter((x) => U.flags.has(grammarFlag(x.g.id)))
  return shuffle(known.length ? known : grammarSentences().filter((x) => x.g.level === 1)).slice(0, n)
}

/** Lưu phần trăm cao nhất của một bài và tính là có học hôm nay. */
export function saveBest(flag: string, percent: number) {
  U.setFlag(flag, Math.max(percent, U.flags.get(flag) ?? 0))
  markDay()
}

const extraCache = new Map<Extra['kind'], Extra[]>()
export function extras(kind: Extra['kind']) {
  if (!extraCache.has(kind)) extraCache.set(kind, content.extras(kind))
  return extraCache.get(kind)!
}

/** Chữ Hán gốc có trong từ của giáo trình, chữ nào có trong nhiều từ hơn đứng trước. level = cấp thấp nhất có chữ này. */
export interface HanjaRow extends CharInfo { level: number; words: WordBrief[] }
let hanjaCache: HanjaRow[] | null = null
export function hanjaIndex(): HanjaRow[] {
  if (hanjaCache) return hanjaCache
  const by = new Map<string, WordBrief[]>()
  for (const w of brief()) for (const c of hanChars(w.hanja)) by.set(c, [...(by.get(c) ?? []), w])
  return (hanjaCache = content.charsAll().flatMap((c) => {
    const words = by.get(c.ch)
    return words && c.hanViet ? [{ ...c, level: words[0].level, words }] : []
  }).sort((a, b) => b.words.length - a.words.length || a.level - b.level))
}

// ---------------------------------------------------------------- tra từ

const wordHit = (w: WordBrief): SearchHit => ({ word: w.word, pron: w.pron, hanja: w.hanja, meaning: w.meaningVi, pos: w.pos, level: w.level, topic: w.topic, dictId: null })
const dictHit = (d: DictEntry): SearchHit => ({ word: d.word, pron: d.pron, hanja: d.hanja, meaning: d.meaningVi, pos: d.pos, level: null, topic: '', dictId: d.id })
const plainRom = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')
/** Không khớp mục nào (để bỏ qua một vế của câu LIKE). */
const NONE = '\u0001'

/** Tra từ: Hangul (cả dạng đã chia), phụ âm đầu (ㅎㄱ), phiên âm La-tinh, chữ Hán hoặc nghĩa tiếng Việt. */
export function search(raw: string): SearchHit[] {
  const q = raw.trim()
  if (!q) return []
  const hits = new Map<string, SearchHit>()
  const put = (h: SearchHit) => {
    const old = hits.get(h.word)
    if (!old) hits.set(h.word, { ...h })
    // Từ đồng âm trong từ điển gộp một dòng, nên giữ loại từ của mọi mục để lọc không sót.
    else if (old.dictId && h.pos && !old.pos.split(', ').includes(h.pos)) old.pos = old.pos ? `${old.pos}, ${h.pos}` : h.pos
  }
  const korean = hasHangul(q)
  const onlyInitials = /^[ㄱ-ㅎ]{2,}$/.test(q)
  const rom = korean || /[^\x20-\x7e]/.test(q) ? '' : plainRom(q)
  if (korean || HAN.test(q) || rom) {
    const word = onlyInitials || rom ? NONE : q
    const exact = korean && !onlyInitials ? dictionaryForms(q) : []
    const words = content.searchWords(word, rom || NONE, onlyInitials ? q : NONE)
    words.filter((w) => w.word === q).forEach((w) => put(wordHit(w)))
    exact.forEach(put)
    const dict = content.searchDict(word, rom || NONE, onlyInitials ? q : NONE)
    dict.filter((d) => d.word === q).forEach((d) => put(dictHit(d)))
    words.forEach((w) => put(wordHit(w)))
    dict.forEach((d) => put(dictHit(d)))
  }
  if (!korean && !HAN.test(q) && q.length >= 2) {
    const vi = q.toLowerCase()
    const byMeaning = [...content.searchWordsMeaning(vi).map(wordHit), ...content.searchDictMeaning(vi).map(dictHit)]
    // Gõ có dấu hoặc nhiều chữ thì gần như chắc chắn là tiếng Việt: đưa kết quả theo nghĩa lên trước.
    if (!rom || q.includes(' ')) {
      const old = [...hits.values()]
      hits.clear()
      byMeaning.forEach(put)
      old.forEach(put)
    } else byMeaning.forEach(put)
  }
  return [...hits.values()]
}

let hits: SearchHit[] | null = null
/** Mọi từ trong giáo trình, để duyệt theo loại từ và mức TOPIK. */
export const courseWords = () => (hits ??= brief().map(wordHit))

/** Dạng từ điển của một từ đã chia hoặc gắn tiểu từ: 먹었어요 → 먹다. */
export function dictionaryForms(q: string): SearchHit[] {
  if (q.includes(' ') || [...q].filter(isSyllable).length < 2) return []
  const cands = lemmaCandidates(q)
  const words = new Map(content.words(cands).map((w) => [w.word, wordHit(w)]))
  const dict = new Map<string, SearchHit>()
  content.dictAny(cands).forEach((d) => { if (!dict.has(d.word) && !d.word.startsWith('-')) dict.set(d.word, dictHit(d)) })
  return cands.flatMap((c) => words.get(c) ?? dict.get(c) ?? []).filter((h) => h.word.length >= Math.min(2, q.length - 1)).slice(0, 3)
}

export function suggest(text: string): SearchHit | null {
  const s = text.trim()
  if (!s) return null
  const w = content.word(s)
  if (w) return wordHit(w)
  const d = content.dictExact(s)[0]
  return d ? dictHit(d) : null
}

export function chars(text: string): CharInfo[] {
  const list = hanChars(text)
  if (list.length === 0) return []
  const found = new Map(content.chars(list).map((c) => [c.ch, c]))
  return list.flatMap((c) => (found.has(c) ? [found.get(c)!] : []))
}

// ---------------------------------------------------------------- luyện viết

/** Cờ đánh dấu đã tự viết xong một chữ (lưu thời điểm, đi kèm file sao lưu). */
export const writingFlag = (ch: string) => `wr:${ch}`

/** Một âm tiết trong mục lục luyện viết, xếp theo lần đầu xuất hiện trong lộ trình. */
export interface WritingChar { ch: string; rom: string; level: number; lesson: number }

/** Viết tay chỉ cần thạo ở sơ cấp: lấy âm tiết của các từ TOPIK 1–2. */
const WRITING_LEVELS = 2
let writingIndexCache: WritingChar[] | null = null

export function writingIndex(): WritingChar[] {
  if (writingIndexCache) return writingIndexCache
  const out = new Map<string, WritingChar>()
  for (const w of content.wordPositions()) {
    if (w.level > WRITING_LEVELS) break
    for (const ch of w.word) if (isSyllable(ch) && !out.has(ch)) out.set(ch, { ch, rom: romanize(ch), level: w.level, lesson: w.lesson })
  }
  return (writingIndexCache = [...out.values()])
}

/** Các âm tiết nằm trong những từ giáo trình đã đưa vào ôn tập. */
export function learnedChars(): string[] {
  const out = new Set<string>()
  U.cards.forEach((_, k) => { if (k.startsWith('w:')) for (const ch of k.slice(2)) if (isSyllable(ch)) out.add(ch) })
  return [...out]
}

/** Chữ đã tự viết xong → thời điểm. */
export function practicedChars(): Map<string, number> {
  const out = new Map<string, number>()
  U.flags.forEach((v, k) => { if (k.startsWith('wr:')) out.set(k.slice(3), v) })
  return out
}

export const markPracticed = (ch: string) => U.setFlag(writingFlag(ch))

// ---------------------------------------------------------------- từ của tôi

export function addCustom(word: string, pron: string, meaning: string, note: string, review: boolean) {
  const id = U.insertCustom({ word: word.trim(), pron: pron.trim(), meaning: meaning.trim(), note: note.trim(), createdAt: Date.now() })
  if (review) addToReview(customKey(id))
  return id
}

/** Từ tự thêm trùng với câu này, nếu đã lưu. */
export const savedCustom = (word: string) => [...U.customs.values()].find((c) => c.word === word)

/** Lưu một câu vào Từ của tôi để ôn, hoặc bỏ lưu. Trả về trạng thái mới. */
export function toggleSaved(ko: string, vi: string) {
  const old = savedCustom(ko)
  if (old) { deleteCustom(old.id); return false }
  addCustom(ko, '', vi, '', true)
  return true
}

export function deleteCustom(id: number) {
  U.deleteCustom(id)
  U.deleteCard(customKey(id))
}

// ---------------------------------------------------------------- thống kê

export const reviewsToday = () => { const d = today(); return U.logs.filter((l) => l.day === d).length }
export const newToday = () => { const d = today(); return U.logs.filter((l) => l.day === d && l.stateBefore === 0).length }

/** Những ngày có học (yyyy-mm-dd). */
export function learnedDays() {
  const days = new Set(U.logs.map((l) => l.day))
  U.flags.forEach((v, k) => {
    if (k.startsWith('day:')) days.add(k.slice(4))
    // Bản cũ chưa có cờ day: thì lấy ngày hoàn thành ngữ pháp, bài đọc, tình huống.
    else if (/^[grp]:/.test(k)) days.add(dayString(new Date(v)))
  })
  return days
}

/** Chuỗi ngày học liên tiếp (tính cả hôm nay nếu đã học, nếu không thì tính đến hôm qua). */
export function streak(days = learnedDays()) {
  const d = new Date()
  if (!days.has(dayString(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(dayString(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export function dayCounts(days: number) {
  const from = new Date()
  from.setDate(from.getDate() - (days - 1))
  const fromDay = dayString(from)
  const m = new Map<string, { total: number; correct: number }>()
  U.logs.forEach((l) => {
    if (l.day < fromDay) return
    const e = m.get(l.day) ?? { total: 0, correct: 0 }
    e.total++
    if (l.rating > 1) e.correct++
    m.set(l.day, e)
  })
  return m
}

export function stateCounts() {
  const out = [0, 0, 0, 0]
  U.cards.forEach((c) => { out[c.state] = (out[c.state] ?? 0) + 1 })
  return out
}

export function levelProgress() {
  const learned = [...U.cards.keys()].filter((k) => k.startsWith('w:')).map((k) => k.slice(2))
  const byLevel = new Map<number, number>()
  content.levelCountsFor(learned).forEach((r) => byLevel.set(r.level, (byLevel.get(r.level) ?? 0) + r.total))
  return content.levelCounts().map((r) => ({ level: r.level, total: r.total, learned: byLevel.get(r.level) ?? 0 }))
}

export function forecast(days: number) {
  const now = Date.now()
  const out = new Array(days).fill(0)
  activeCards().forEach((c) => {
    if (c.due > now && c.due <= now + days * DAY_MS) out[Math.min(days - 1, Math.floor((c.due - now) / DAY_MS))]++
  })
  return out
}

/** Thẻ còn trong bước học (vài phút) được hỏi lại ngay trong phiên ôn. */
export const isShortStep = (card: Card) => card.due - Date.now() < 20 * MIN_MS
