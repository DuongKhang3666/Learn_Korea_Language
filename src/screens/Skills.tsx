import { useEffect, useMemo, useState } from 'preact/hooks'
import { Mic, Volume2 } from 'lucide-preact'
import { content, type SentenceRow } from '../data/content'
import { hasHangul, isSyllable, pronounce, romanize, syllables } from '../data/hangul'
import { lemmaCandidates } from '../data/lemma'
import * as R from '../data/repo'
import { bestMatch, listenOnce, M_NEAR, M_OK, matchScore, recognitionSupported, stopListening, type Mark } from '../data/speech'
import { speak, stopSpeaking } from '../data/tts'
import { Card, Chip, Page, Pron, Rom, shortMeaning } from '../ui/components'
import { nav } from '../ui/router'

type Best = ReturnType<typeof bestMatch> | null

/** Câu mẫu tô màu theo kết quả chấm từng âm tiết. */
export function ColoredSentence({ text, marks }: { text: string; marks: Mark[] }) {
  let k = 0
  return (
    <div class="title-l center" lang="ko">
      {[...text].map((c, i) => {
        if (!isSyllable(c)) return <span key={i}>{c}</span>
        const m = marks[k++]
        return <span key={i} class={m === M_OK ? 'accent-ok' : m === M_NEAR ? 'accent-near' : 'accent-error'}>{c}</span>
      })}
    </div>
  )
}

export const verdict = (s: number) => (s >= 90 ? 'Xuất sắc!' : s >= 75 ? 'Tốt lắm!' : s >= 50 ? 'Khá, thử lại cho chuẩn hơn nhé.' : 'Chưa đúng, nghe mẫu rồi thử lại.')

function LevelPicker({ level, onPick }: { level: number; onPick: (l: number) => void }) {
  return (
    <div class="chips">
      <Chip selected={level === 0} onClick={() => onPick(0)}>Từ đã học</Chip>
      {R.LEVELS.map((l) => <Chip key={l} selected={level === l} onClick={() => onPick(l)}>{R.levelName(l)}</Chip>)}
    </div>
  )
}

/** Danh sách bài đang luyện; hết thì nạp loạt mới. */
function useRows<T>(level: number, load: (level: number) => T[]) {
  const [rows, setRows] = useState<T[]>(() => load(level))
  const [index, setIndex] = useState(0)
  const reload = (l = level) => { setRows(load(l)); setIndex(0) }
  const next = () => { if (index + 1 < rows.length) setIndex(index + 1); else reload() }
  return { row: rows[index] as T | undefined, reload, next }
}
const loadSentences = (level: number): SentenceRow[] => R.sentences(level, 20)
const loadWords = (level: number): R.StudyItem[] => R.targetWords(level, 20).filter((w) => !!w.wordId)

// ====================================================================== Luyện nói

export function Speaking() {
  const [level, setLevel] = useState(0)
  const { row, reload, next } = useRows(level, loadSentences)
  const [showRom, setShowRom] = useState(false)
  const [listening, setListening] = useState(false)
  const [result, setResult] = useState<Best>(null)
  const [error, setError] = useState('')
  const [stats, setStats] = useState({ done: 0, total: 0 })
  useEffect(() => () => { stopSpeaking(); stopListening() }, [])

  const listen = async () => {
    if (!row) return
    stopSpeaking()
    setError('')
    setResult(null)
    setListening(true)
    try {
      const best = bestMatch(row.ko, await listenOnce())
      if (!best) throw new Error('Không nghe thấy gì, hãy thử lại.')
      setResult(best)
      setStats((s) => ({ done: s.done + 1, total: s.total + best.score }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setListening(false)
    }
  }
  const clear = () => { setResult(null); setError('') }
  const sound = row ? pronounce(row.ko) : ''
  const nearCount = result?.marks.filter((m) => m === M_NEAR).length ?? 0

  return (
    <Page title="Luyện nói" onBack={() => nav.back()}>
      <p class="body-l">Nghe câu mẫu, bấm micro và đọc to. App nhận giọng nói rồi chấm từng âm tiết theo cách đọc thật.</p>
      <LevelPicker level={level} onPick={(l) => { setLevel(l); reload(l); clear() }} />
      {stats.done > 0 && <div class="label accent-primary">Đã luyện {stats.done} câu · điểm trung bình {Math.floor(stats.total / stats.done)}</div>}
      {!recognitionSupported && <Card tone="error"><div class="small">Trình duyệt này không hỗ trợ nhận giọng nói. Trên iPhone hãy dùng Safari; trên máy tính dùng Chrome hoặc Edge. Bạn vẫn có thể nghe mẫu rồi đọc theo.</div></Card>}
      {!row ? <p>Chưa có câu phù hợp — hãy chọn cấp khác.</p> : (
        <>
          <Card>
            {result ? <ColoredSentence text={row.ko} marks={result.marks} /> : <div class="title-l center" lang="ko">{row.ko}</div>}
            {sound !== row.ko && <div class="small center muted" lang="ko">[{sound}]</div>}
            {showRom && <div class="pron small center">{romanize(row.ko)}</div>}
            <div class="small center">{row.vi}</div>
            <div class="row-c">
              <button type="button" class="btn tonal" onClick={() => speak(row.ko)}><Volume2 size={18} /> Nghe mẫu</button>
              <button type="button" class="btn outlined" onClick={() => speak(row.ko, true)}>Nghe chậm</button>
              <Chip selected={showRom} onClick={() => setShowRom(!showRom)}>Phiên âm</Chip>
            </div>
          </Card>
          <div class="center">
            <button type="button" class={`icon-btn tonal xl ${listening ? 'on' : ''}`} aria-label="Bấm để nói" disabled={!recognitionSupported || listening} onClick={listen}><Mic size={40} /></button>
            <div class="label">{listening ? 'Đang nghe…' : 'Bấm để nói'}</div>
          </div>
          {error && <div class="small accent-error center" role="alert">{error}</div>}
          {result && (
            <Card>
              <div class={`title-m ${result.score >= 75 ? 'accent-ok' : 'accent-error'}`}>{result.score} điểm — {verdict(result.score)}</div>
              <div class="body-l">Máy nghe được: <span lang="ko">{result.text}</span></div>
              <div class="small">Xanh: đúng · Cam: chỉ lệch một phụ âm hoặc nguyên âm · Đỏ: chưa nghe ra.</div>
              {nearCount > 0 && <div class="small accent-near">Có {nearCount} âm gần đúng — nghe chậm câu mẫu, chú ý âm bật hơi (ㅋㅌㅍㅊ), âm căng (ㄲㄸㅃㅆㅉ) và ㅓ / ㅗ.</div>}
            </Card>
          )}
          <div class="row-c">
            <button type="button" class="btn outlined" disabled={!result} onClick={clear}>Thử lại</button>
            <button type="button" class="btn filled" onClick={() => { clear(); next() }}>Câu tiếp</button>
          </div>
        </>
      )}
    </Page>
  )
}

// ====================================================================== Viết câu

export function SentenceWriting() {
  const [mode, setMode] = useState<0 | 1>(0)
  return (
    <Page title="Viết câu" onBack={() => nav.back()}>
      <div class="chips">
        <Chip selected={mode === 0} onClick={() => setMode(0)}>Dịch Việt → Hàn</Chip>
        <Chip selected={mode === 1} onClick={() => setMode(1)}>Đặt câu với từ</Chip>
      </div>
      {mode === 0 ? <Translate /> : <MakeSentence />}
    </Page>
  )
}

function KoreanInput({ value, disabled, onInput }: { value: string; disabled: boolean; onInput: (v: string) => void }) {
  return (
    <textarea class="text-input" lang="ko" rows={3} placeholder="Câu tiếng Hàn của bạn" aria-label="Câu tiếng Hàn của bạn" value={value} disabled={disabled}
      onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)} />
  )
}

/** Dịch câu tiếng Việt sang tiếng Hàn, so với câu mẫu. */
function Translate() {
  const [level, setLevel] = useState(0)
  const { row, reload, next } = useRows(level, loadSentences)
  const [input, setInput] = useState('')
  const [checked, setChecked] = useState(false)
  const [stats, setStats] = useState({ done: 0, good: 0 })
  const reset = () => { setInput(''); setChecked(false) }
  const result = useMemo(() => (row && checked ? matchScore(row.ko, input, false) : null), [row, checked])
  const hint = useMemo(() => {
    const ws = row?.words.split('|').filter(Boolean) ?? []
    return content.words(ws).sort((a, b) => b.level - a.level || b.word.length - a.word.length)[0]
  }, [row])

  if (!row) return <><LevelPicker level={level} onPick={(l) => { setLevel(l); reload(l); reset() }} /><p>Chưa có câu phù hợp — hãy chọn cấp khác.</p></>
  const check = () => {
    setChecked(true)
    const ok = matchScore(row.ko, input, false).score >= 75
    setStats((s) => ({ done: s.done + 1, good: s.good + (ok ? 1 : 0) }))
  }
  return (
    <>
      <LevelPicker level={level} onPick={(l) => { setLevel(l); reload(l); reset() }} />
      {stats.done > 0 && <div class="label accent-primary">Đã làm {stats.done} câu · đạt {stats.good}</div>}
      <Card>
        <div class="label">Dịch sang tiếng Hàn:</div>
        <div class="title-m">{row.vi}</div>
        {hint && <div class="small muted">Gợi ý: <span lang="ko">{hint.word}</span> ({shortMeaning(hint.meaningVi)}) · {row.ko.split(' ').length} cụm từ</div>}
      </Card>
      <KoreanInput value={input} disabled={checked} onInput={setInput} />
      {!checked && <button type="button" class="btn filled block" disabled={!hasHangul(input)} onClick={check}>Kiểm tra</button>}
      {result && (
        <Card>
          <div class={`title-m ${result.score >= 75 ? 'accent-ok' : 'accent-error'}`}>{result.score}% giống câu mẫu — {verdict(result.score)}</div>
          <div class="label">Câu mẫu (đỏ: bạn thiếu hoặc viết khác; cam: sai một nét):</div>
          <ColoredSentence text={row.ko} marks={result.marks} />
          <Rom text={row.ko} class="small" />
          <div class="small">Câu dịch có thể đúng dù khác câu mẫu (đuôi câu, trật tự từ) — hãy tự so sánh.</div>
          <div class="row-c">
            <button type="button" class="btn tonal" onClick={() => speak(row.ko)}><Volume2 size={18} /> Câu mẫu</button>
            <button type="button" class="btn outlined" onClick={() => speak(input)}><Volume2 size={18} /> Câu của bạn</button>
          </div>
        </Card>
      )}
      <div class="row-c">
        <button type="button" class="btn outlined" disabled={!checked} onClick={reset}>Làm lại</button>
        <button type="button" class="btn filled" onClick={() => { reset(); next() }}>Câu tiếp</button>
      </div>
    </>
  )
}

/** Đặt một câu có dùng từ cho trước; app kiểm tra từ có xuất hiện (kể cả dạng đã chia). */
function MakeSentence() {
  const [level, setLevel] = useState(0)
  const { row, reload, next } = useRows(level, loadWords)
  const [input, setInput] = useState('')
  const [checked, setChecked] = useState(false)
  const reset = () => { setInput(''); setChecked(false) }
  const samples = useMemo(() => (row?.wordId ? content.examples(row.wordId).filter((e) => e.ko.length > 7).slice(0, 3) : []), [row])

  const picker = <LevelPicker level={level} onPick={(l) => { setLevel(l); reload(l); reset() }} />
  if (!row) return <>{picker}<p>Chưa có từ phù hợp — hãy chọn cấp khác.</p></>
  const used = usesWord(input, row.word)
  const longEnough = syllables(input).length >= row.word.length + 3
  return (
    <>
      {picker}
      <Card>
        <div class="label">Dùng từ sau để đặt một câu:</div>
        <div class="title-l" lang="ko">{row.word}</div>
        <Pron word={row.word} pron={row.pron} class="small" />
        <div class="small">{shortMeaning(row.meaning)}</div>
      </Card>
      <KoreanInput value={input} disabled={checked} onInput={setInput} />
      {!checked && <button type="button" class="btn filled block" disabled={!hasHangul(input)} onClick={() => setChecked(true)}>Kiểm tra</button>}
      {checked && (
        <Card>
          <div class={`title-m ${used && longEnough ? 'accent-ok' : 'accent-error'}`}>
            {!used ? <>Chưa thấy từ <span lang="ko">{row.word}</span> trong câu.</> : !longEnough ? 'Câu hơi ngắn, hãy viết đầy đủ hơn (chủ ngữ, tân ngữ…).' : 'Câu đã có từ cần dùng. Hãy so với các câu mẫu bên dưới.'}
          </div>
          <div class="small muted">App chỉ kiểm tra từ có xuất hiện hay không, không chấm ngữ pháp.</div>
          {samples.length > 0 && <div class="label">Câu mẫu:</div>}
          {samples.map((s) => <div key={s.id}><div class="body-l" lang="ko">{s.ko}</div>{s.vi && <div class="small muted">{s.vi}</div>}</div>)}
          <button type="button" class="btn tonal" onClick={() => speak(input)}><Volume2 size={18} /> Nghe câu của bạn</button>
        </Card>
      )}
      <div class="row-c">
        <button type="button" class="btn outlined" disabled={!checked} onClick={reset}>Làm lại</button>
        <button type="button" class="btn filled" onClick={() => { reset(); next() }}>Từ tiếp</button>
      </div>
    </>
  )
}

function usesWord(text: string, word: string) {
  if (text.replace(/ /g, '').includes(word.replace(/ /g, ''))) return true
  return text.split(/\s+/).some((t) => lemmaCandidates(t).includes(word))
}
