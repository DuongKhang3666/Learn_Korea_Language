import { useEffect, useState } from 'preact/hooks'
import { Eye, Mic, Volume2 } from 'lucide-preact'
import { finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { bestMatch, listenOnce, recognitionSupported, stopListening } from '../data/speech'
import { dialogueKey, speak, speakDialogue, speaking, spokenLine, stopSpeaking } from '../data/tts'
import { XP } from '../data/xp'
import { Card, Chip, Page, Rom, SaveButton, SpeakButton, TtsWarning, CountUp, ResultHero } from '../ui/components'
import { forget, nav, useKept } from '../ui/router'
import { ColoredSentence, verdict } from './Skills'

type Best = NonNullable<ReturnType<typeof bestMatch>>
interface RState { phase: 'intro' | 'play' | 'result'; at: number; scores: number[]; gained: number }
const ME = '나'

/** Đóng vai: app đọc lời người kia, người học nói lời của mình (hoặc nghe mẫu rồi nói theo). */
export function Roleplay({ id }: { id: number }) {
  const all = R.situations()
  const s = all.find((x) => x.id === id)
  const key = `roleplay-${id}`
  const [st, set] = useKept<RState>(key, () => ({ phase: 'intro', at: 0, scores: [], gained: 0 }))
  const [hide, setHide] = useState(false)
  const lines = s ? R.dialogueOf(s) : []
  const line = lines[st.at]
  const mine = line?.sp === ME

  useEffect(() => () => { stopSpeaking(); stopListening() }, [])
  // Lời người kia tự đọc khi tới lượt.
  useEffect(() => { if (st.phase === 'play' && line && !mine) speak(line.ko) }, [st.phase, st.at])
  useEffect(() => { if (st.phase === 'play') document.querySelector('.turn-now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [st.phase, st.at])

  if (!s || !lines.length) return <Page title="Đóng vai"><p>Không tìm thấy hội thoại.</p></Page>
  const leave = () => { forget(key); nav.back() }
  const start = () => { stopSpeaking(); set({ phase: 'play', at: 0, scores: [] }) }
  const next = (score?: number) => {
    const scores = score === undefined ? st.scores : [...st.scores, score]
    if (st.at + 1 < lines.length) return set({ at: st.at + 1, scores })
    const gained = R.dialogueDone(id) ? 0 : XP.dialogue
    R.completeDialogue(id)
    finishFeedback()
    window.scrollTo(0, 0)
    set({ phase: 'result', scores, gained })
  }

  if (st.phase === 'intro') {
    const talk = lines.map((l) => [l.sp, l.ko] as [string, string])
    const now = speaking.value === dialogueKey(talk) ? spokenLine.value : lines.findIndex((l) => l.ko === speaking.value)
    return (
      <Page title={s.title} onBack={leave} footer={<button type="button" class="btn filled block lg" onClick={start}>Bắt đầu đóng vai</button>}>
        <TtsWarning />
        <p class="muted">Nghe trước một lượt. Sau đó app đọc lời người kia, còn bạn nói các câu bên phải.</p>
        <div class="row gap wrap-row">
          <Chip selected={hide} onClick={() => setHide(!hide)}>Ẩn nghĩa</Chip>
          <span class="grow" />
          <button type="button" class="btn tonal sm" onClick={() => speakDialogue(talk)}><Volume2 size={18} /> Nghe cả hội thoại</button>
        </div>
        <div class="chat">
          {lines.map((l, i) => (
            <div class={`bubble ${l.sp === ME ? 'me' : ''} ${i === now ? 'spoken' : ''}`} key={i}>
              {l.sp !== ME && <div class="tiny muted" lang="ko">{l.sp}</div>}
              <button type="button" class="link title-m" lang="ko" onClick={() => speak(l.ko)}>{l.ko}</button>
              <Rom text={l.ko} class="small" />
              <div class={`small ${hide ? 'veiled' : ''}`}>{l.vi}</div>
            </div>
          ))}
        </div>
      </Page>
    )
  }

  if (st.phase === 'result') {
    const avg = st.scores.length ? Math.round(st.scores.reduce((a, b) => a + b, 0) / st.scores.length) : 0
    const following = all[all.indexOf(s) + 1]
    return (
      <Page title={s.title} onBack={leave}>
        <div class="result">
          <ResultHero right={st.scores.length ? avg : undefined} total={100} unit=" điểm" title="Xong hội thoại" />
          <p class="muted">{st.scores.length ? 'Đây là điểm phát âm trung bình của bạn.' : 'Lần sau thử nói bằng micro để được chấm phát âm.'}</p>
          {st.gained > 0 && <div class="stat gold" style={{ alignSelf: 'stretch' }}><b>+<CountUp to={st.gained} /></b><span>XP</span></div>}
          {following && <button type="button" class="btn filled block lg" onClick={() => { forget(key); nav.replace(`/roleplay/${following.id}`) }}>Tiếp theo: {following.title}</button>}
          <button type="button" class="btn outlined block" onClick={start}>Đóng vai lại</button>
          <button type="button" class="btn text block" onClick={leave}>Xong</button>
        </div>
      </Page>
    )
  }

  return (
    <Page title={s.title} onBack={() => { stopSpeaking(); set({ phase: 'intro' }) }} progress={{ at: st.at, of: lines.length }} footer={!mine && (
      <button type="button" class="btn filled block lg" onClick={() => next()}>{st.at + 1 < lines.length ? 'Tiếp tục' : 'Xem kết quả'}</button>
    )}>
      <div class="chat">
        {lines.slice(0, st.at).map((l, i) => (
          <div class={`bubble past ${l.sp === ME ? 'me' : ''}`} key={i}>
            <button type="button" class="link title-s" lang="ko" onClick={() => speak(l.ko)}>{l.ko}</button>
          </div>
        ))}
        {!mine ? (
          <div class="bubble turn-now step" key={st.at}>
            <div class="tiny muted" lang="ko">{line.sp}</div>
            <div class="row gap align-top">
              <div class="grow"><div class="title-l" lang="ko">{line.ko}</div><Rom text={line.ko} class="small" /><div class="small">{line.vi}</div></div>
              <SpeakButton text={line.ko} small />
            </div>
          </div>
        ) : <MyTurn key={st.at} ko={line.ko} vi={line.vi} last={st.at + 1 >= lines.length} onNext={next} />}
      </div>
    </Page>
  )
}

/** Lượt của người học: chỉ thấy nghĩa, nói bằng micro hoặc mở câu mẫu. */
function MyTurn({ ko, vi, last, onNext }: { ko: string; vi: string; last: boolean; onNext: (score?: number) => void }) {
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [got, setGot] = useState<Best | null>(null)
  const [error, setError] = useState('')
  const talk = async () => {
    stopSpeaking()
    setError(''); setGot(null); setBusy(true)
    try {
      const b = bestMatch(ko, await listenOnce())
      if (!b) throw new Error('Không nghe thấy gì, hãy thử lại.')
      setGot(b); setShown(true)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div class="turn-now step column gap">
      <Card tone="primary">
        <div class="label">Đến lượt bạn nói</div>
        <div class="title-m">{vi}</div>
        {shown && (
          <>
            {got ? <ColoredSentence text={ko} marks={got.marks} /> : <div class="title-l center" lang="ko">{ko}</div>}
            <div class="center"><Rom text={ko} class="small" /></div>
            <div class="row-c"><SpeakButton text={ko} /><SaveButton ko={ko} vi={vi} /></div>
          </>
        )}
        {got && <div class="title-s center">{got.score} điểm — {verdict(got.score)}</div>}
      </Card>
      {error && <div class="small accent-error center" role="alert">{error}</div>}
      {recognitionSupported && (
        <div class="center">
          <button type="button" class={`icon-btn tonal xl ${busy ? 'on' : ''}`} aria-label="Bấm để nói" disabled={busy} onClick={talk}><Mic size={40} /></button>
          <div class="label">{busy ? 'Đang nghe…' : got ? 'Nói lại' : 'Bấm để nói'}</div>
        </div>
      )}
      <div class="row-c">
        {!shown && <button type="button" class="btn outlined" onClick={() => { setShown(true); speak(ko) }}><Eye size={18} /> Xem câu mẫu</button>}
        {shown && <button type="button" class="btn filled block" onClick={() => onNext(got?.score)}>{last ? 'Xem kết quả' : 'Tiếp tục'}</button>}
      </div>
    </div>
  )
}
