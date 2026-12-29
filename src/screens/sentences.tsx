import { useEffect, useMemo, useState } from 'preact/hooks'
import { blankOf, chunkOptions, stripMarks } from '../data/blank'
import { content, type Reading } from '../data/content'
import { answerFeedback } from '../data/feedback'
import { decompose, toJamo } from '../data/hangul'
import * as R from '../data/repo'
import { canSpeak, speak, speakDialogue, dialogueKey } from '../data/tts'
import { Rom, shortMeaning, ListenButton } from '../ui/components'
import { WordTiles } from '../ui/tiles'

export type SKind = 'ORDER' | 'FILL' | 'LISTEN' | 'MEANING' | 'LISTEN_FILL' | 'DEFINE' | 'PASSAGE_LISTEN' | 'PASSAGE_READ'
export const SKINDS: { id: SKind; title: string; short: string }[] = [
  { id: 'ORDER', title: 'Sắp xếp các cụm từ thành câu đúng', short: 'Sắp xếp câu' },
  { id: 'FILL', title: 'Chọn từ thích hợp điền vào chỗ trống', short: 'Điền từ' },
  { id: 'LISTEN', title: 'Nghe câu và chọn nghĩa đúng', short: 'Nghe hiểu' },
  { id: 'MEANING', title: 'Đọc câu và chọn nghĩa đúng', short: 'Đọc hiểu' },
  { id: 'LISTEN_FILL', title: 'Nghe câu và chọn từ bạn nghe thấy', short: 'Nghe từ' },
  { id: 'DEFINE', title: 'Đọc định nghĩa và chọn từ', short: 'Định nghĩa' },
]
const PASSAGE_KINDS: { id: SKind; title: string; short: string }[] = [
  { id: 'PASSAGE_LISTEN', title: 'Nghe đoạn hội thoại / đoạn văn và trả lời', short: 'Nghe đoạn' },
  { id: 'PASSAGE_READ', title: 'Đọc đoạn văn và trả lời', short: 'Đọc đoạn' },
]
export const kindInfo = (k: SKind) => [...SKINDS, ...PASSAGE_KINDS].find((x) => x.id === k)!

export interface SQuestion {
  kind: SKind
  /** Câu tiếng Hàn đầy đủ (bài DEFINE: từ cần chọn). */
  ko: string
  /** Bản dịch; rỗng với câu của từ điển. */
  vi: string
  /** Các cụm cần sắp xếp. */
  tokens: string[]
  options: string[]
  answer: number
  /** Câu đã khoét chỗ trống, hoặc định nghĩa. */
  prompt: string
  /** Nghĩa của từ cần điền / cần chọn. */
  meaning: string
  passage?: [string, string][]
  passageId?: number
  /** Đoạn nghe: chưa hiện chữ sau khi trả lời, vì còn câu hỏi khác về cùng đoạn. */
  hidden?: boolean
}

function parseJson<T>(json: string): T[] { try { return JSON.parse(json) as T[] } catch { return [] } }
export const isKorean = (s: string) => /[\uac00-\ud7a3]/.test(s)

/** Câu hỏi nghe/đọc đoạn từ một bài đọc. */
export function passageQuestions(r: Reading, kind: SKind): SQuestion[] {
  const paras = parseJson<{ t: [string, string][]; vi: string; sp?: string }>(r.body)
  const lines = paras.map((p) => [p.sp ?? '', p.t.map((x) => x[0]).join(' ')] as [string, string])
  return parseJson<{ q: string; o: string[]; a: number }>(r.questions).map((q) => ({
    kind, ko: lines.map(([s, t]) => (s ? `${s}: ` : '') + t).join('\n'), vi: paras.map((p) => p.vi).join('\n'),
    tokens: [], options: q.o, answer: q.a, prompt: q.q, meaning: '', passage: lines, passageId: r.id,
  }))
}

/** Gộp các cụm ngắn cạnh nhau để bài sắp xếp không quá nhiều mảnh. */
function mergePieces(tokens: string[], max: number): string[] {
  const out = [...tokens]
  while (out.length > max) {
    let best = 0
    let bestLen = Infinity
    for (let i = 0; i < out.length - 1; i++) {
      const l = out[i].length + out[i + 1].length
      if (l < bestLen) { bestLen = l; best = i }
    }
    out.splice(best, 2, `${out[best]} ${out[best + 1]}`)
  }
  return out
}

const hasTail = (w: string) => !!decompose([...w].pop() ?? '')?.t
/** Số jamo chung ở cùng vị trí: càng nhiều càng dễ nghe nhầm. */
const alike = (a: string, b: string) => {
  const x = toJamo(a)
  const y = toJamo(b)
  let n = 0
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] === y[i]) n++
  return n - Math.abs(x.length - y.length)
}

const EMPTY = { vi: '', tokens: [] as string[], options: [] as string[], answer: -1, prompt: '', meaning: '' }
const pickOptions = (right: string, others: string[]) => {
  const options = R.shuffle([right, ...others])
  return { options, answer: options.indexOf(right) }
}

/** `n` câu hỏi một dạng. `used`: các câu đã dùng trong đề, để không lặp lại. */
function build(level: number, kind: SKind, n: number, used: Set<string>): SQuestion[] {
  const out: SQuestion[] = []
  const add = (q: SQuestion) => { if (out.length < n && !used.has(q.ko)) { used.add(q.ko); out.push(q) } }
  if (kind === 'ORDER') {
    for (const s of R.sentences(level, n * 3 + 10, 3)) {
      const tokens = mergePieces(s.ko.split(' '), 8)
      if (new Set(tokens).size >= 3) add({ ...EMPTY, kind, ko: s.ko, vi: s.vi, tokens })
    }
  } else if (kind === 'LISTEN' || kind === 'MEANING') {
    const rows = R.sentences(level, n * 3 + 20)
    for (const s of rows) {
      // Đáp án nhiễu dài xấp xỉ bản dịch đúng.
      const others = [...new Set(rows.filter((x) => x.vi !== s.vi).map((x) => x.vi))].sort((a, b) => Math.abs(a.length - s.vi.length) - Math.abs(b.length - s.vi.length)).slice(0, 8)
      if (others.length >= 3) add({ ...EMPTY, kind, ko: s.ko, vi: s.vi, ...pickOptions(s.vi, R.shuffle(others).slice(0, 3)) })
    }
  } else if (kind === 'FILL' || kind === 'LISTEN_FILL') {
    const rows = R.blanks(level, n * 2 + 8)
    // Từ nhiễu cùng loại với từ đúng (danh từ với danh từ, trạng từ với trạng từ).
    const kindOf = new Map([
      ...R.levelWords(Math.max(1, level), 400).map((w) => [w.word, w.pos.split(',')[0]] as const),
      ...content.words(rows.map((r) => r.word)).map((w) => [w.word, w.pos.split(',')[0]] as const),
    ])
    for (const r of rows) {
      // Từ nhiễu cùng có / không có patchim để tiểu từ đứng sau không lộ đáp án.
      const fits = R.shuffle([...kindOf.keys()].filter((w) => w !== r.word && kindOf.get(w) === kindOf.get(r.word) && !r.ko.includes(w) && hasTail(w) === hasTail(r.word)))
      fits.sort((a, b) => (kind === 'LISTEN_FILL' ? alike(b, r.word) - alike(a, r.word) : Math.abs(a.length - r.word.length) - Math.abs(b.length - r.word.length)))
      if (fits.length < 3) continue
      add({
        ...EMPTY, kind, ko: r.ko, vi: r.vi, meaning: r.meaning, ...pickOptions(r.word, fits.slice(0, 3)),
        prompt: `${r.ko.slice(0, r.pos)}＿＿${r.ko.slice(r.pos + r.word.length)}`,
      })
    }
  } else if (kind === 'DEFINE') {
    const items = R.targetWords(level, n * 3 + 30)
    for (const it of items) {
      // Từ TOPIK 3 trở lên dùng định nghĩa tiếng Hàn như đề thi; cấp thấp dùng tiếng Việt.
      const def = it.level >= 3 ? it.defKo : it.defVi
      const stem = it.word.replace(/다$/, '')
      if (!def || def.length > 110 || def.includes(stem)) continue
      const same = R.shuffle(items.filter((x) => x.word !== it.word && x.pos.split(',')[0] === it.pos.split(',')[0]))
      if (same.length < 3) continue
      add({ ...EMPTY, kind, ko: it.word, prompt: def, meaning: it.meaning, ...pickOptions(it.word, same.slice(0, 3).map((x) => x.word)) })
    }
  }
  return out
}

/** Bài luyện một tình huống giao tiếp: nghe, đọc hiểu và sắp xếp câu, mỗi câu một lần. */
export function phraseQuestions(items: { ko: string; vi: string }[], n = 10): SQuestion[] {
  return R.shuffle(items).slice(0, n).map(({ ko, vi }, i) => {
    const tokens = ko.split(' ')
    if (i % 3 === 2 && new Set(tokens).size >= 3) return { ...EMPTY, kind: 'ORDER', ko, vi, tokens }
    const others = R.shuffle(items.filter((x) => x.vi !== vi)).slice(0, 3).map((x) => x.vi)
    return { ...EMPTY, kind: i % 3 === 1 || !canSpeak(ko) ? 'MEANING' : 'LISTEN', ko, vi, ...pickOptions(vi, others) }
  })
}

interface Row { ko: string; vi: string; words?: string; level: number }

/** Một câu cho trước → một câu hỏi. `pool`: các câu khác để lấy đáp án nhiễu. null: câu này không hợp với dạng đó. */
export function rowQuestion(s: Row, kind: SKind, pool: Row[]): SQuestion | null {
  const base = { ...EMPTY, kind, ko: s.ko, vi: s.vi }
  if ((kind === 'LISTEN' || kind === 'LISTEN_FILL') && !canSpeak(s.ko)) return null
  if (kind === 'ORDER') {
    const tokens = mergePieces(s.ko.split(' '), 8)
    return new Set(tokens).size >= 3 ? { ...base, tokens } : null
  }
  if (kind === 'LISTEN' || kind === 'MEANING') {
    const others = [...new Set(R.shuffle(pool).map((x) => x.vi))].filter((v) => v !== s.vi).sort((a, b) => Math.abs(a.length - s.vi.length) - Math.abs(b.length - s.vi.length)).slice(0, 8)
    return others.length >= 3 ? { ...base, ...pickOptions(s.vi, R.shuffle(others).slice(0, 3)) } : null
  }
  if (kind !== 'FILL' && kind !== 'LISTEN_FILL') return null
  const b = blankOf(s.ko, s.words?.split('|').filter(Boolean) ?? [])
  if (!b) return null
  const prompt = `${s.ko.slice(0, b.at)}＿＿${s.ko.slice(b.at + b.text.length)}`
  if (!b.word) {
    const others = chunkOptions(b.text, s.ko, R.shuffle(pool).slice(0, 300).flatMap((x) => x.ko.split(' ').map(stripMarks)))
    return others.length >= 3 ? { ...base, prompt, ...pickOptions(b.text, others) } : null
  }
  const info = R.wordInfo()
  const me = info.get(b.word)
  const pos = me?.pos.split(',')[0]
  // Từ nhiễu cùng loại, cùng có hoặc không có patchim để tiểu từ đứng sau không lộ đáp án.
  const fits = R.shuffle([...info.values()].filter((w) => w.word !== b.word && w.pos.split(',')[0] === pos && Math.abs(w.level - s.level) <= 1 && !s.ko.includes(w.word) && hasTail(w.word) === hasTail(b.word)))
  fits.sort((x, y) => (kind === 'LISTEN_FILL' ? alike(y.word, b.word) - alike(x.word, b.word) : Math.abs(x.word.length - b.word.length) - Math.abs(y.word.length - b.word.length)))
  return fits.length >= 3 ? { ...base, prompt, ...pickOptions(b.word, fits.slice(0, 3).map((w) => w.word)) } : null
}

const MIX: SKind[] = ['ORDER', 'FILL', 'LISTEN', 'MEANING', 'LISTEN_FILL']
/** Mỗi câu một câu hỏi. mode: một dạng, hoặc "mix" để đổi dạng theo từng câu. Câu không hợp dạng đã chọn thì đổi sang dạng khác. */
export function rowQuestions(rows: Row[], mode: string, pool: Row[], mix = MIX): SQuestion[] {
  return rows.flatMap((s, i) => {
    const turn = mode === 'mix' ? [...mix.slice(i % mix.length), ...mix.slice(0, i % mix.length)] : [mode as SKind, 'MEANING' as SKind, 'ORDER' as SKind]
    for (const k of turn) { const q = rowQuestion(s, k, pool); if (q) return [q] }
    return []
  })
}

/** `n` câu hỏi trộn đều các dạng đã chọn. Dạng nào thiếu câu thì bù bằng các dạng còn lại. */
export function loadQuestions(level: number, kinds: SKind[], n: number, used = new Set<string>()): SQuestion[] {
  const share = Math.ceil(n / kinds.length)
  const out = kinds.flatMap((k) => build(level, k, share, used))
  for (const k of kinds) if (out.length < n) out.push(...build(level, k, n - out.length, used))
  return (kinds.length > 1 ? R.shuffle(out) : out).slice(0, n)
}

/** Một câu hỏi mức câu. reveal = hiện đáp án sau khi trả lời (luyện tập); false = chế độ thi. */
export function SentenceQuestionView({ q, answered, chosen, reveal, onAnswer }: {
  q: SQuestion; answered: boolean; chosen: number; reveal: boolean; onAnswer: (choice: number, ok: boolean) => void
}) {
  // Lúc thi không báo đúng sai.
  const submit = (choice: number, ok: boolean) => { if (reveal) answerFeedback(ok); onAnswer(choice, ok) }
  const passage = q.kind === 'PASSAGE_LISTEN' || q.kind === 'PASSAGE_READ'
  const listen = q.kind === 'LISTEN' || q.kind === 'LISTEN_FILL'
  useEffect(() => { if (listen) speak(q.ko) }, [q])
  useEffect(() => { if (q.kind === 'PASSAGE_LISTEN' && q.passage) speakDialogue(q.passage) }, [q.passageId, q.kind])
  const show = answered && reveal
  return (
    <div class="question">
      <h2 class="q-title">{kindInfo(q.kind).title}</h2>
      {q.kind === 'ORDER' ? <OrderView q={q} answered={answered} reveal={reveal} onAnswer={submit} /> : (
        <>
          <div class="q-prompt">
            {passage && (
              <>
                {q.kind === 'PASSAGE_LISTEN' && (
                  <ListenButton sound={dialogueKey(q.passage ?? [])} onPlay={() => q.passage && speakDialogue(q.passage)} />
                )}
                {(q.kind === 'PASSAGE_READ' || (show && !q.hidden)) && (
                  <div class="passage" lang="ko">{q.ko.split('\n').map((l, i) => <div key={i}>{l}</div>)}</div>
                )}
                {show && !q.hidden && <div class="small muted">{q.vi.split('\n').map((l, i) => <div key={i}>{l}</div>)}</div>}
                <div class="title-m center">{q.prompt}</div>
              </>
            )}
            {listen && (
              <div class="row-c">
                <ListenButton sound={q.ko} />
                <button type="button" class="btn text" onClick={() => speak(q.ko, true)}>Nghe chậm</button>
              </div>
            )}
            {(q.kind === 'FILL' || q.kind === 'LISTEN_FILL') && <Cloze text={q.prompt} word={show ? q.options[q.answer] : ''} />}
            {q.kind === 'MEANING' && <div class="sent-l" lang="ko">{q.ko}</div>}
            {q.kind === 'DEFINE' && <div class="body-l center" lang={isKorean(q.prompt) ? 'ko' : 'vi'}>{q.prompt}</div>}
            {q.kind === 'FILL' && reveal && (
              // Câu không có bản dịch: gợi ý bằng nghĩa của từ cần điền để chỉ có một đáp án đúng.
              <div class="small muted center">{q.vi || `Từ cần điền: ${shortMeaning(q.meaning)}`}</div>
            )}
            {show && !passage && (
              <>
                {(q.kind === 'LISTEN' || q.kind === 'DEFINE') && <div class="title-l center" lang="ko">{q.ko}</div>}
                <Rom text={q.ko} class="small" />
                {(q.kind === 'LISTEN_FILL' || q.kind === 'LISTEN') && <div class="small center">{q.vi || `${q.options[q.answer]}: ${shortMeaning(q.meaning)}`}</div>}
                {q.kind === 'DEFINE' && <div class="small center">{shortMeaning(q.meaning)}</div>}
              </>
            )}
          </div>
          <div class="options">
            {q.options.map((opt, i) => {
              const state = !answered ? '' : !reveal ? (i === chosen ? 'picked' : '') : i === q.answer ? 'correct' : i === chosen ? 'wrong' : ''
              return (
                <button type="button" key={i} class={`option ${state}`} disabled={answered && !state} onClick={() => !answered && submit(i, i === q.answer)}>
                  {isKorean(opt) ? <span class="title-l" lang="ko">{opt}</span> : <span>{opt}</span>}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function OrderView({ q, answered, reveal, onAnswer }: { q: SQuestion; answered: boolean; reveal: boolean; onAnswer: (c: number, ok: boolean) => void }) {
  const joined = (list: number[]) => list.map((i) => q.tokens[i]).join(' ')
  const shuffled = useMemo(() => {
    const idx = q.tokens.map((_, i) => i)
    let s = R.shuffle(idx)
    for (let t = 0; t < 10 && joined(s) === q.ko; t++) s = R.shuffle(idx)
    return s
  }, [q])
  const [picked, setPicked] = useState<number[]>([])
  const ok = joined(picked) === q.ko
  return (
    <>
      <div class="body-l center">{q.vi}</div>
      <WordTiles tokens={q.tokens} bank={shuffled} picked={picked} onPicked={setPicked} disabled={answered} showBank={!answered} />
      {!answered ? (
        <div class="row-c">
          <button type="button" class="btn outlined" disabled={!picked.length} onClick={() => setPicked([])}>Xếp lại</button>
          <button type="button" class="btn filled" disabled={picked.length !== q.tokens.length} onClick={() => { onAnswer(0, ok); if (reveal) speak(q.ko) }}>Kiểm tra</button>
        </div>
      ) : reveal && (
        <div class="center">
          {!ok && <div class="label">Câu mẫu</div>}
          <div class="title-l" lang="ko">{q.ko}</div>
          <Rom text={q.ko} class="small" />
          {!ok && <div class="tiny muted">Tiếng Hàn khá tự do về trật tự từ; động từ luôn đứng cuối câu.</div>}
        </div>
      )}
    </>
  )
}

/** Câu có chỗ trống ＿＿; trả lời xong (word) thì từ đúng rơi vào chỗ trống. */
export function Cloze({ text, word }: { text: string; word: string }) {
  const [before, after] = text.split('＿＿')
  return <div class="sent-l" lang="ko">{before}{word ? <b class="gap-word">{word}</b> : <span class="gap-blank" aria-label="chỗ trống" />}{after}</div>
}

/** Danh sách câu làm sai ở màn kết quả. */
export function WrongList({ items }: { items: SQuestion[] }) {
  if (!items.length) return null
  return (
    <div class="card left">
      <div class="title-s">Câu làm sai</div>
      {items.map((q, i) => (
        <div class="mt8" key={i}>
          <div class="label accent-primary">{kindInfo(q.kind).short}</div>
          {q.passage && <div class="small">{q.prompt} — <b>Đáp án: {q.options[q.answer]}</b></div>}
          {q.kind === 'DEFINE' && <div class="small">{q.prompt}</div>}
          {q.passage
            ? <button type="button" class="link small" onClick={() => speakDialogue(q.passage!)}>Nghe lại đoạn</button>
            : <button type="button" class="link title-m" lang="ko" onClick={() => speak(q.ko)}>{q.ko}</button>}
          {!q.passage && <Rom text={q.ko} class="small" />}
          {!q.passage && q.vi && <div class="small">{q.vi}</div>}
          {q.meaning && <div class="small"><b lang="ko">{q.options[q.answer]}</b>: {shortMeaning(q.meaning)}</div>}
        </div>
      ))}
    </div>
  )
}
