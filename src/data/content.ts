import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'

/**
 * Dữ liệu nội dung (chỉ đọc): data/content.db do tools/build-content.mjs tạo, nén gzip.
 * Lần đầu tải về rồi giữ trong Cache Storage để lần sau mở offline.
 */

declare const __CONTENT_URL__: string
declare const __CONTENT_GZ_SIZE__: number

export interface Word {
  id: number; word: string
  /** Cách đọc thật viết bằng Hangul, rỗng nếu đọc đúng như viết. */
  pron: string
  rom: string; ini: string; hanja: string; hanViet: string; meaningVi: string; pos: string
  /** Các dạng khác (N하다, N되다…), cách nhau bằng ", ". */
  related: string
  defKo: string; defVi: string; level: number; lesson: number; orderInLevel: number
  /** Id nhóm nhỏ trong `topics.ts`. */
  topic: string
}
/** vi rỗng = câu của từ điển, không có bản dịch. pos ≥ 0: vị trí từ trong câu (khoét được chỗ trống). */
export interface Example { id: number; wordId: number; ko: string; vi: string; pos: number }
/** Câu ví dụ kèm từ đích, dùng cho bài điền từ. */
export interface BlankRow { id: number; ko: string; vi: string; pos: number; word: string; meaning: string; level: number }
/** Câu có bản dịch; words = các từ giáo trình trong câu, cách nhau bằng "|". */
export interface SentenceRow { id: number; level: number; ko: string; vi: string; words: string }
/** Chữ Hán (hanja): âm Hán Việt, âm Hàn, nghĩa ngắn. */
export interface CharInfo { ch: string; hanViet: string; eum: string; meaningVi: string }
export interface DictEntry { id: number; word: string; hom: number; pos: string; pron: string; hanja: string; hanViet: string; meaningVi: string; senses: string }
export interface Grammar { id: number; level: number; afterLesson: number; orderNo: number; title: string; pattern: string; body: string; examples: string }
/**
 * Bài đọc: body = JSON [{t: [[cụm từ, dạng từ điển], …], vi, sp?}] (mỗi phần tử là một đoạn / một lượt thoại),
 * questions = JSON [{q, o: [...], a}].
 */
export interface Reading { id: number; level: number; afterLesson: number; orderNo: number; title: string; titleKo: string; body: string; questions: string }
/** preview: vài từ đầu bài, để nhận ra bài không có chủ đề riêng. */
export interface LessonInfo { level: number; lesson: number; title: string; preview: string; wordCount: number }
/** Một tình huống giao tiếp: body = JSON [{ko, vi}], dialogue = JSON [{sp, ko, vi}] (sp "나" là vai người học). */
export interface Situation { id: number; grp: string; icon: string; title: string; titleKo: string; tip: string; body: string; dialogue: string }
/** Một mục trong ngân hàng đề thi thử; body: xem `UnitBody` trong exam.ts. */
export interface ExamRow { id: number; type: string; body: string }
export interface LevelCount { level: number; total: number }
export type WordBrief = Pick<Word, 'id' | 'word' | 'pron' | 'hanja' | 'hanViet' | 'meaningVi' | 'pos' | 'level' | 'lesson' | 'topic'>
/** Nội dung luyện thêm: kind "cf" = từ dễ nhầm, "er" = câu sai; topic = mã nhóm (câu sai); data: xem extras.ts. */
export interface Extra { id: number; kind: 'cf' | 'er'; level: number; topic: string; title: string; data: string }
export interface WordPos { word: string; level: number; lesson: number }

const CACHE = 'hoctienghan-content'
/** Lấy rộng để đếm và lọc theo nhóm không sót từ; màn hình chỉ vẽ dần từng đoạn. */
const SEARCH_MAX = 2000

async function gunzip(data: Uint8Array): Promise<Uint8Array> {
  // Một số máy chủ gửi kèm Content-Encoding: gzip nên trình duyệt đã tự giải nén.
  if (data[0] !== 0x1f || data[1] !== 0x8b) return data
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const { gunzipSync } = await import('fflate')
  return gunzipSync(data)
}

/** File dữ liệu là gzip, hoặc SQLite nếu trình duyệt đã tự giải nén. Trang lỗi của máy chủ hay bản lưu dở thì không phải. */
const looksValid = (d: Uint8Array) => d.length > 1_000_000 && ((d[0] === 0x1f && d[1] === 0x8b) || (d[0] === 0x53 && d[1] === 0x51))

/** Tải (hoặc lấy từ bộ nhớ đệm) file dữ liệu, báo tiến độ 0..1. */
async function fetchContent(onProgress: (p: number) => void): Promise<Uint8Array> {
  const url = new URL(__CONTENT_URL__, document.baseURI).href
  let cache: Cache | null = null
  try {
    cache = await caches.open(CACHE)
    const hit = await cache.match(url)
    if (hit) {
      const saved = new Uint8Array(await hit.arrayBuffer())
      if (looksValid(saved)) { onProgress(1); return saved }
      await cache.delete(url) // bản lưu hỏng: tải lại
    }
  } catch {
    cache = null
  }

  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Không tải được dữ liệu (${res.status})`)
  const total = Number(res.headers.get('content-length')) || __CONTENT_GZ_SIZE__
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    got += value.length
    onProgress(Math.min(0.99, got / total))
  }
  const buf = new Uint8Array(got)
  let off = 0
  for (const c of chunks) { buf.set(c, off); off += c.length }

  if (!looksValid(buf)) throw new Error('Dữ liệu tải về bị lỗi')

  if (cache) {
    const save = () => cache.put(url, new Response(buf as BlobPart, { headers: { 'content-type': 'application/gzip' } }))
    try {
      // Bản cũ do service worker xoá khi bản mới đã sẵn sàng; chỉ xoá ở đây nếu không còn chỗ.
      await save().catch(async () => {
        for (const req of await cache.keys()) if (req.url !== url) await cache.delete(req)
        await save()
      })
    } catch { /* hết dung lượng: lần sau tải lại */ }
  }
  onProgress(1)
  return buf
}

let db: Database

export async function openContent(onProgress: (p: number) => void) {
  const [SQL, gz] = await Promise.all([initSqlJs({ locateFile: () => wasmUrl }), fetchContent(onProgress)])
  db = new SQL.Database(await gunzip(gz))
}

function all<T>(sql: string, params: SqlValue[] = []): T[] {
  const st = db.prepare(sql)
  try {
    st.bind(params)
    const out: T[] = []
    while (st.step()) out.push(st.getAsObject() as T)
    return out
  } finally {
    st.free()
  }
}

const one = <T>(sql: string, params: SqlValue[] = []): T | undefined => all<T>(sql, params)[0]

/** Chia danh sách dài cho câu IN (...). */
function inChunks<T>(list: string[], f: (marks: string, chunk: string[]) => T[]): T[] {
  const out: T[] = []
  for (let i = 0; i < list.length; i += 500) {
    const chunk = list.slice(i, i + 500)
    out.push(...f(chunk.map(() => '?').join(','), chunk))
  }
  return out
}

const DICT_COLS = 'id, word, hom, pos, pron, hanja, hanViet, meaningVi, senses'
const BLANK = `SELECT e.id, e.ko, e.vi, e.pos, w.word, w.meaningVi AS meaning, w.level FROM examples e JOIN words w ON w.id = e.wordId
  WHERE e.pos >= 0 AND length(e.ko) BETWEEN 8 AND ?`

export const content = {
  lessons: () => all<LessonInfo>('SELECT * FROM lessons ORDER BY level, lesson'),
  lesson: (level: number, lesson: number) => one<LessonInfo>('SELECT * FROM lessons WHERE level = ? AND lesson = ?', [level, lesson]),
  levelCounts: () => all<LevelCount>('SELECT level, COUNT(*) AS total FROM words GROUP BY level ORDER BY level'),
  lessonWords: (level: number, lesson: number) =>
    all<Word>('SELECT * FROM words WHERE level = ? AND lesson = ? ORDER BY orderInLevel', [level, lesson]),
  word: (w: string) => one<Word>('SELECT * FROM words WHERE word = ?', [w]),
  words: (list: string[]) => inChunks(list, (m, c) => all<Word>(`SELECT * FROM words WHERE word IN (${m})`, c)),
  levelCountsFor: (list: string[]) =>
    inChunks(list, (m, c) => all<LevelCount>(`SELECT level, COUNT(*) AS total FROM words WHERE word IN (${m}) GROUP BY level`, c)),
  randomWords: (maxLevel: number, n: number) => all<Word>('SELECT * FROM words WHERE level <= ? ORDER BY RANDOM() LIMIT ?', [maxLevel, n]),
  randomWordsAt: (level: number, n: number) => all<Word>('SELECT * FROM words WHERE level = ? ORDER BY RANDOM() LIMIT ?', [level, n]),
  /** Động từ và tính từ của một cấp, để luyện chia. */
  randomVerbs: (level: number, n: number) =>
    all<Word>(`SELECT * FROM words WHERE level = ? AND word LIKE '%다' AND (pos LIKE '%động từ%' OR pos LIKE '%tính từ%') ORDER BY RANDOM() LIMIT ?`, [level, n]),
  wordsWithHanja: (ch: string) => all<Word>(`SELECT * FROM words WHERE hanja LIKE '%' || ? || '%' ORDER BY level, orderInLevel LIMIT 80`, [ch]),
  /** Mọi từ trong giáo trình theo thứ tự học, để duyệt theo nhóm. */
  wordsBrief: () => all<WordBrief>('SELECT id, word, pron, hanja, hanViet, meaningVi, pos, level, lesson, topic FROM words ORDER BY level, orderInLevel'),
  wordPositions: () => all<WordPos>('SELECT word, level, lesson FROM words ORDER BY level, orderInLevel'),

  sentencesAll: () => all<SentenceRow>('SELECT * FROM sentences ORDER BY id'),
  randomBlanks: (level: number, maxLen: number, n: number) => all<BlankRow>(`${BLANK} AND w.level = ? ORDER BY RANDOM() LIMIT ?`, [maxLen, level, n]),
  blanksFor: (list: string[], maxLen: number, n: number) =>
    inChunks(list, (m, c) => all<BlankRow>(`${BLANK} AND w.word IN (${m}) ORDER BY RANDOM() LIMIT ?`, [maxLen, ...c, n])),
  examples: (wordId: number) => all<Example>('SELECT * FROM examples WHERE wordId = ? ORDER BY id', [wordId]),
  wordsById: (ids: number[]) => (ids.length ? all<Word>(`SELECT * FROM words WHERE id IN (${ids.map(() => '?').join(',')})`, ids) : []),
  extras: (kind: Extra['kind']) => all<Extra>('SELECT * FROM extras WHERE kind = ? ORDER BY id', [kind]),
  charsAll: () => all<CharInfo>('SELECT * FROM chars'),
  chars: (list: string[]) => inChunks(list, (m, c) => all<CharInfo>(`SELECT * FROM chars WHERE ch IN (${m})`, c)),

  searchWords: (q: string, rom: string, ini: string) =>
    all<Word>(
      `SELECT * FROM words WHERE word LIKE ?1 || '%' OR hanja LIKE ?1 || '%' OR rom LIKE ?2 || '%' OR ini LIKE ?3 || '%'
       ORDER BY word != ?1, length(word), level LIMIT ${SEARCH_MAX}`, [q, rom, ini]),
  searchWordsMeaning: (q: string) =>
    all<Word>(`SELECT * FROM words WHERE meaningVi LIKE '%' || ?1 || '%' OR hanViet LIKE ?1 || '%'
      ORDER BY (meaningVi = ?1 OR meaningVi LIKE ?1 || ',%' OR meaningVi LIKE ?1 || ';%') DESC, level, length(meaningVi) LIMIT ${SEARCH_MAX}`, [q]),
  searchDict: (q: string, rom: string, ini: string) =>
    all<DictEntry>(
      `SELECT ${DICT_COLS} FROM dict WHERE word LIKE ?1 || '%' OR hanja LIKE ?1 || '%' OR rom LIKE ?2 || '%' OR ini LIKE ?3 || '%'
       ORDER BY word != ?1, length(word), id LIMIT ${SEARCH_MAX}`, [q, rom, ini]),
  searchDictMeaning: (q: string) =>
    all<DictEntry>(`SELECT ${DICT_COLS} FROM dict WHERE meaningVi LIKE '%' || ?1 || '%' OR hanViet LIKE ?1 || '%'
      ORDER BY (meaningVi LIKE ?1 || '%') DESC, length(meaningVi), id LIMIT ${SEARCH_MAX}`, [q]),
  dictExact: (w: string) => all<DictEntry>(`SELECT ${DICT_COLS} FROM dict WHERE word = ? ORDER BY id`, [w]),
  dictAny: (list: string[]) => inChunks(list, (m, c) => all<DictEntry>(`SELECT ${DICT_COLS} FROM dict WHERE word IN (${m}) ORDER BY id`, c)),
  /** Quán ngữ, tục ngữ bắt đầu bằng từ này. */
  idioms: (w: string) => all<DictEntry>(`SELECT ${DICT_COLS} FROM dict WHERE pos IN ('quán ngữ', 'tục ngữ') AND word LIKE ? || '%' ORDER BY length(word) LIMIT 8`, [w]),

  grammarAll: () => all<Grammar>('SELECT * FROM grammar ORDER BY level, afterLesson, orderNo'),
  grammar: (id: number) => one<Grammar>('SELECT * FROM grammar WHERE id = ?', [id]),
  readingsAll: () => all<Reading>('SELECT * FROM readings ORDER BY level, afterLesson, orderNo'),
  reading: (id: number) => one<Reading>('SELECT * FROM readings WHERE id = ?', [id]),
  counts: () => one<{ words: number; sentences: number }>('SELECT (SELECT COUNT(*) FROM words) AS words, (SELECT COUNT(*) FROM sentences) AS sentences')!,
  exam: () => all<ExamRow>('SELECT * FROM exam ORDER BY id'),
  situations: () => all<Situation>('SELECT * FROM phrases ORDER BY id'),
}
