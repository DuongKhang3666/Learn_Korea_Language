import { useEffect, useMemo, useState } from 'preact/hooks'
import { Mic, Volume2 } from 'lucide-preact'
import { content, type SentenceRow } from '../data/content'
import { answerFeedback, finishFeedback } from '../data/feedback'
import { hasHangul, isSyllable, pronounce, romanize, syllables } from '../data/hangul'
import { lemmaCandidates } from '../data/lemma'
import * as R from '../data/repo'
import { bestMatch, listenOnce, M_NEAR, M_OK, matchScore, recognitionSupported, stopListening, type Mark } from '../data/speech'
import { speak, stopSpeaking } from '../data/tts'
import { Card, Chip, Page, Pron, Rom, shortMeaning } from '../ui/components'
import { forget, useKept } from '../ui/router'
import { WordTiles } from '../ui/tiles'
import { SetResult, type SetRun } from './SentenceSets'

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

/** Các câu của một bài và điểm từng câu; hết câu thì `row` rỗng, lúc đó hiện kết quả. */
export function useRows<T>(run: SetRun, load: (run: SetRun) => T[]) {
  const fresh = () => ({ rows: load(run), index: 0, scores: [] as (number | undefined)[] })
  const [st, set] = useKept(`rows-${run.id}`, fresh)
  const total = st.rows.length
  const scored = st.scores.some((s) => s !== undefined)
  const percent = scored ? Math.round(st.scores.reduce((n: number, s) => n + (s ?? 0), 0) / Math.max(1, total)) : null
  // Rời màn khi đã xem kết quả thì lần sau vào làm lượt mới.
  useEffect(() => () => { if (st.index >= st.rows.length) forget(`rows-${run.id}`) }, [])
  return {
    row: st.rows[st.index] as T | undefined, index: st.index, total, percent,
    /** Chấm lại cùng một câu thì giữ điểm cao hơn. */
    score: (s: number) => { const scores = [...st.scores]; scores[st.index] = Math.max(s, scores[st.index] ?? 0); set({ scores }) },
    next: () => {
      window.scrollTo(0, 0)
      if (st.index + 1 >= total) { finishFeedback(); if (percent !== null) run.finish(percent); else R.markDay() }
      set({ index: st.index + 1 })
    },
    again: () => { window.scrollTo(0, 0); set(fresh()) },
  }
}

/** Đọc câu mới một lần khi nó hiện ra. */
export const useSpeakOnce = (text?: string) => useEffect(() => { if (text) speak(text) }, [text])

const sentenceRows = (run: SetRun) => run.rows()

// ====================================================================== Luyện nói

export function SpeakingRun({ run }: { run: SetRun }) {
  const { row, index, total, percent, score, next, again } = useRows(run, sentenceRows)
  const [showRom, setShowRom] = useState(false)
  const [listening, setListening] = useState(false)
  const [result, setResult] = useState<Best>(null)
  const [error, setError] = useState('')
  useEffect(() => () => { stopSpeaking(); stopListening() }, [])

  if (!row) return <SetResult run={run} percent={percent} count={total} onAgain={again} />
  const listen = async () => {
    stopSpeaking()
    setError('')
    setResult(null)
    setListening(true)
    try {
      const best = bestMatch(row.ko, await listenOnce())
      if (!best) throw new Error('Không nghe thấy gì, hãy thử lại.')
      setResult(best)
      score(best.score)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setListening(false)
    }
  }
  const clear = () => { setResult(null); setError('') }
  const sound = pronounce(row.ko)
  const nearCount = result?.marks.filter((m) => m === M_NEAR).length ?? 0
  return (
    <Page title={run.title} progress={{ at: index, of: total, count: `${index + 1}/${total}` }} footer={
      <div class="row gap">
        <button type="button" class="btn outlined grow lg" disabled={!result} onClick={clear}>Nói lại</button>
        <button type="button" class="btn filled grow lg" disabled={listening} onClick={() => { clear(); next() }}>{index + 1 < total ? 'Câu tiếp' : 'Xem kết quả'}</button>
      </div>
    }>
      {!recognitionSupported && <Card tone="error"><div class="small">Trình duyệt này không hỗ trợ nhận giọng nói. Trên iPhone hãy dùng Safari; trên máy tính dùng Chrome hoặc Edge. Bạn vẫn nghe mẫu và đọc theo được.</div></Card>}
      <div class="step column gap" key={index}>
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
            <div class={`title-m ${result.score >= 75 ? 'accent-ok' : 'accent-error'}`}>{result.score} điểm. {verdict(result.score)}</div>
            <div class="body-l">Máy nghe được: <span lang="ko">{result.text}</span></div>
            <div class="small">Xanh: đúng. Cam: chỉ lệch một phụ âm hoặc nguyên âm. Đỏ: chưa nghe ra.</div>
            {nearCount > 0 && <div class="small accent-near">Có {nearCount} âm gần đúng. Nghe chậm câu mẫu, chú ý âm bật hơi (ㅋㅌㅍㅊ), âm căng (ㄲㄸㅃㅆㅉ) và ㅓ / ㅗ.</div>}
          </Card>
        )}
      </div>
    </Page>
  )
}

// ====================================================================== Viết câu

export function KoreanInput({ value, disabled, onInput }: { value: string; disabled: boolean; onInput: (v: string) => void }) {
  return (
    <textarea class="text-input" lang="ko" rows={3} placeholder="Câu tiếng Hàn của bạn" aria-label="Câu tiếng Hàn của bạn" value={value} disabled={disabled}
      autocapitalize="off" spellcheck={false} onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)} />
  )
}

/** Từ khó nhất trong câu: gợi ý khi dịch, hoặc từ phải dùng khi đặt câu. */
const keyWord = (row: SentenceRow) => content.words(row.words.split('|').filter(Boolean)).sort((a, b) => b.level - a.level || b.word.length - a.word.length)[0]

/** run.mode: hint = ghép từ các cụm có sẵn, translate = tự dịch, compose = đặt câu với từ. */
export function WritingRun({ run }: { run: SetRun }) {
  const compose = run.mode === 'compose'
  const hint = run.mode === 'hint'
  const { row, index, total, percent, score, next, again } = useRows(run, (r) => {
    const rows = r.rows().map((s) => ({ ...s, key: keyWord(s) }))
    const seen = new Set<string>()
    return compose ? rows.filter((s) => s.key && !seen.has(s.key.word) && !!seen.add(s.key.word)) : rows
  })
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  const tokens = useMemo(() => (row && hint ? R.shuffle(row.ko.split(' ')) : []), [row])
  const input = hint ? picked.map((i) => tokens[i]).join(' ') : text
  const result = useMemo(() => (row && checked && !compose ? matchScore(row.ko, input, false) : null), [row, checked])
  const samples = useMemo(() => (row?.key && compose ? content.examples(row.key.id).filter((e) => e.ko.length > 7).slice(0, 3) : []), [row])

  if (!row) return <SetResult run={run} percent={percent} count={total} onAgain={again} />
  const used = compose && usesWord(input, row.key!.word)
  const longEnough = compose && syllables(input).length >= row.key!.word.length + 3
  const reset = () => { setText(''); setPicked([]); setChecked(false) }
  const check = () => {
    const s = compose ? (used && longEnough ? 100 : 0) : matchScore(row.ko, input, false).score
    setChecked(true)
    score(s)
    answerFeedback(s >= 75)
  }
  return (
    <Page title={run.title} progress={{ at: index + (checked ? 1 : 0), of: total, count: `${index + 1}/${total}` }} footer={checked ? (
      <div class="row gap">
        <button type="button" class="btn outlined grow lg" onClick={reset}>Viết lại</button>
        <button type="button" class="btn filled grow lg" onClick={() => { reset(); next() }}>{index + 1 < total ? 'Câu tiếp' : 'Xem kết quả'}</button>
      </div>
    ) : <button type="button" class="btn filled block lg" disabled={!hasHangul(input)} onClick={check}>Kiểm tra</button>}>
      <div class="step column gap" key={index}>
        {compose ? (
          <Card>
            <div class="label">Dùng từ sau để đặt một câu:</div>
            <div class="title-l" lang="ko">{row.key!.word}</div>
            <Pron word={row.key!.word} pron={row.key!.pron} class="small" />
            <div class="small">{shortMeaning(row.key!.meaningVi)}</div>
          </Card>
        ) : (
          <Card>
            <div class="label">Dịch sang tiếng Hàn:</div>
            <div class="title-m">{row.vi}</div>
            {!hint && row.key && <div class="small muted">Gợi ý: <span lang="ko">{row.key.word}</span> ({shortMeaning(row.key.meaningVi)}), {row.ko.split(' ').length} cụm từ</div>}
          </Card>
        )}
        {hint ? <WordTiles tokens={tokens} picked={picked} onPicked={setPicked} disabled={checked} showBank={!checked} />
          : <KoreanInput value={text} disabled={checked} onInput={setText} />}
        {result && (
          <Card>
            <div class={`title-m ${result.score >= 75 ? 'accent-ok' : 'accent-error'}`}>{result.score}% giống câu mẫu. {verdict(result.score)}</div>
            <div class="label">Câu mẫu (đỏ: bạn thiếu hoặc viết khác; cam: sai một nét)</div>
            <ColoredSentence text={row.ko} marks={result.marks} />
            <Rom text={row.ko} class="small" />
            {result.score < 100 && <div class="small">Câu của bạn có thể vẫn đúng dù khác câu mẫu (đuôi câu, trật tự từ). Hãy tự so sánh.</div>}
            <div class="row-c">
              <button type="button" class="btn tonal" onClick={() => speak(row.ko)}><Volume2 size={18} /> Câu mẫu</button>
              {result.score < 100 && <button type="button" class="btn outlined" onClick={() => speak(input)}><Volume2 size={18} /> Câu của bạn</button>}
            </div>
          </Card>
        )}
        {checked && compose && (
          <Card>
            <div class={`title-m ${used && longEnough ? 'accent-ok' : 'accent-error'}`}>
              {!used ? <>Chưa thấy từ <span lang="ko">{row.key!.word}</span> trong câu.</> : !longEnough ? 'Câu hơi ngắn, hãy viết đầy đủ hơn (chủ ngữ, tân ngữ…).' : 'Câu đã có từ cần dùng. Hãy so với các câu mẫu bên dưới.'}
            </div>
            <div class="small muted">App chỉ kiểm tra từ có xuất hiện hay không, không chấm ngữ pháp.</div>
            {samples.length > 0 && <div class="label">Câu mẫu</div>}
            {samples.map((s) => <div key={s.id}><div class="body-l" lang="ko">{s.ko}</div>{s.vi && <div class="small muted">{s.vi}</div>}</div>)}
            <button type="button" class="btn tonal" onClick={() => speak(input)}><Volume2 size={18} /> Nghe câu của bạn</button>
          </Card>
        )}
      </div>
    </Page>
  )
}

function usesWord(text: string, word: string) {
  if (text.replace(/ /g, '').includes(word.replace(/ /g, ''))) return true
  return text.split(/\s+/).some((t) => lemmaCandidates(t).includes(word))
}
