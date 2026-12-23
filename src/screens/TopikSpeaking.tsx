import { useEffect, useRef, useState } from 'preact/hooks'
import { Mic, Volume2 } from 'lucide-preact'
import { SPEAKING, speakingScore, speakingSets } from '../data/exam'
import { answerFeedback, finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { speakDialogue, stopSpeaking } from '../data/tts'
import { flags, setFlag } from '../data/user'
import { Card, Dialog, Page, Progress, Slider, TtsWarning } from '../ui/components'
import { nav } from '../ui/router'
import { examBank, Lines, MarkZero } from './TopikExam'

/** Ghi âm một câu trả lời; máy không cho dùng micro thì vẫn làm bài được, chỉ không có bản nghe lại. */
function useRecorder() {
  const stream = useRef<MediaStream | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const urls = useRef<string[]>([])
  useEffect(() => () => {
    if (rec.current?.state === 'recording') rec.current.stop()
    stream.current?.getTracks().forEach((t) => t.stop())
    urls.current.forEach((u) => URL.revokeObjectURL(u))
  }, [])
  return {
    async open() {
      try { stream.current ??= await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { stream.current = null }
      return stream.current !== null && typeof MediaRecorder !== 'undefined'
    },
    start(onDone: (url: string) => void) {
      if (!stream.current || typeof MediaRecorder === 'undefined') return
      try {
        const r = new MediaRecorder(stream.current)
        const chunks: Blob[] = []
        r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
        r.onstop = () => { if (!chunks.length) return; const u = URL.createObjectURL(new Blob(chunks, { type: r.mimeType })); urls.current.push(u); onDone(u) }
        r.start()
        rec.current = r
      } catch { rec.current = null }
    },
    stop() { if (rec.current?.state === 'recording') rec.current.stop(); rec.current = null },
    close() { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null },
  }
}

type Phase = 'setup' | 'question' | 'prepare' | 'answer' | 'result'
const FLAG = 'topik:speaking'
const LEVEL_WORDS = ['Không nói được', 'Vài từ rời', 'Được một phần', 'Đủ ý, còn lỗi', 'Tốt', 'Trôi chảy, đủ ý']

/** TOPIK Nói: nghe câu hỏi → chuẩn bị → nói, có đồng hồ như bài thi; cuối bài tự chấm theo bài mẫu. */
export function TopikSpeaking() {
  const [bank] = useState(examBank)
  const sets = speakingSets(bank)
  const [setId, setSetId] = useState(sets[0])
  const [phase, setPhase] = useState<Phase>('setup')
  const [at, setAt] = useState(0)
  const [endsAt, setEndsAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [audio, setAudio] = useState<Record<number, string>>({})
  const [marks, setMarks] = useState<number[]>([])
  const [canRecord, setCanRecord] = useState(true)
  const [quit, setQuit] = useState(false)
  const rec = useRecorder()
  const tasks = bank.filter((u) => u.type.startsWith('speak') && Math.floor(u.id / 100) === setId)
  const task = tasks[at]
  const [prepare, answer] = SPEAKING.times[at]

  useEffect(() => () => stopSpeaking(), [])
  /** Dòng đầu: "gợi ý tiếng Việt | lời dẫn tiếng Hàn"; các dòng sau là lời thoại. */
  const split = (u: (typeof tasks)[number]) => {
    const [a, b] = u.lines[0][1].split(' | ')
    // Câu kể chuyện theo tranh: mỗi tranh một dòng.
    return { hint: b ? a.replace(/ → (?=[②-⑨])/g, '\n') : '', ko: b ?? a, talk: u.lines.slice(1) }
  }
  const listen = () => { const { ko, talk } = split(task); speakDialogue([['', ko], ...talk]) }
  useEffect(() => { if (phase === 'question') listen() }, [phase, at])

  const count = (p: Phase, seconds: number) => { setNow(Date.now()); setEndsAt(Date.now() + seconds * 1000); setPhase(p) }
  const talk = () => { stopSpeaking(); answerFeedback(true); count('answer', answer); const i = at; rec.start((url) => setAudio((a) => ({ ...a, [i]: url }))) }
  const next = () => {
    rec.stop()
    window.scrollTo(0, 0)
    if (at + 1 < tasks.length) { setAt(at + 1); return setPhase('question') }
    rec.close()
    finishFeedback()
    R.markDay()
    setPhase('result')
  }
  useEffect(() => {
    if (phase !== 'prepare' && phase !== 'answer') return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [phase])
  useEffect(() => {
    if (now < endsAt) return
    if (phase === 'prepare') talk()
    else if (phase === 'answer') next()
  }, [now])

  if (phase === 'setup') {
    const start = async () => { setCanRecord(await rec.open()); setAt(0); setAudio({}); setMarks([]); setPhase('question') }
    const best = flags.get(FLAG)
    return (
      <Page title="TOPIK Nói" onBack={() => nav.back()} footer={<button type="button" class="btn filled block lg" onClick={() => void start()}><Mic size={20} /> Bắt đầu đề {sets.indexOf(setId) + 1}</button>}>
        <TtsWarning />
        <p class="body-l">6 câu, mỗi câu có thời gian chuẩn bị rồi thời gian nói. App ghi âm để bạn nghe lại và tự chấm theo bài mẫu.</p>
        <div class="row gap">{sets.map((s, i) => <button type="button" key={s} class={`chip ${s === setId ? 'selected' : ''}`} aria-pressed={s === setId} onClick={() => setSetId(s)}>Đề {i + 1}</button>)}</div>
        <Card>
          {SPEAKING.names.map((n, i) => <div class="score-row" key={n}><span>{i + 1}. {n}</span><span class="small muted">chuẩn bị {SPEAKING.times[i][0]}s · nói {SPEAKING.times[i][1]}s</span></div>)}
        </Card>
        {best !== undefined && <div class="title-s accent-primary">Cao nhất: {best}/{SPEAKING.total}</div>}
        <p class="small muted">Bản ghi âm chỉ nằm trong máy và mất khi rời màn hình. Tranh trong đề thật được thay bằng mô tả.</p>
      </Page>
    )
  }

  if (phase === 'result') {
    const done = tasks.every((_, i) => marks[i] !== undefined)
    const { total, level } = speakingScore(marks)
    return (
      <Page title="Kết quả TOPIK Nói" onBack={() => setPhase('setup')} footer={(
        <button type="button" class="btn filled block" disabled={!done} onClick={() => { setFlag(FLAG, Math.max(flags.get(FLAG) ?? 0, total)); setPhase('setup') }}>{done ? 'Lưu điểm' : 'Chấm đủ 6 câu để lưu điểm'}</button>
      )}>
        <div class="result">
          <div class="display accent-primary">{total}<span class="title-m">/{SPEAKING.total}</span></div>
          <div class="title-m center">{!done ? 'Tự chấm từng câu bên dưới' : level ? `Ước lượng cấp ${level}` : 'Chưa đạt cấp 1'}</div>
        </div>
        {!canRecord && <p class="small muted">Không ghi âm được vì app chưa được dùng micro.</p>}
        {tasks.map((u, i) => {
          const { hint, ko, talk: lines } = split(u)
          return (
            <Card key={u.id}>
              <div class="title-s">{i + 1}. {SPEAKING.names[i]}</div>
              {hint && <div class="small pre">{hint}</div>}
              <Lines lines={[['', ko], ...lines]} />
              {audio[i] && <audio controls src={audio[i]} aria-label={`Bài nói câu ${i + 1}`} />}
              <div class="row between"><span class="label">Bài mẫu</span><button type="button" class="btn text sm" onClick={() => speakDialogue([['', u.answer!]])}><Volume2 size={16} /> Nghe</button></div>
              <div class="pre" lang="ko">{u.answer}</div>
              <div class="small muted">{u.note}</div>
              <div class="row between"><span class="title-s">{marks[i] === undefined ? 'Kéo để chấm' : LEVEL_WORDS[marks[i]]}</span><MarkZero show={marks[i] === undefined} onClick={() => setMarks(tasks.map((_, k) => (k === i ? 0 : marks[k])))} /><b>{marks[i] ?? '–'}/5</b></div>
              <Slider label={`Điểm câu ${i + 1}`} min={0} max={5} step={1} value={marks[i] ?? 0} onInput={(v) => setMarks(tasks.map((_, k) => (k === i ? v : marks[k])))} />
            </Card>
          )
        })}
      </Page>
    )
  }

  const left = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const { hint, ko, talk: lines } = split(task)
  return (
    <Page title={`Câu ${at + 1}/${tasks.length} · ${SPEAKING.names[at]}`} onBack={() => setQuit(true)} footer={
      phase === 'question' ? <button type="button" class="btn filled block lg" onClick={() => { stopSpeaking(); count('prepare', prepare) }}>Chuẩn bị ({prepare} giây)</button>
        : phase === 'prepare' ? <button type="button" class="btn filled block lg" onClick={talk}><Mic size={20} /> Nói luôn</button>
          : <button type="button" class="btn filled block lg" onClick={next}>{at + 1 < tasks.length ? 'Xong, câu tiếp' : 'Xong bài'}</button>
    }>
      <Progress value={(at + 1) / tasks.length} />
      {hint && <p class="body-l pre">{hint}</p>}
      <Lines lines={[['', ko], ...lines]} />
      {phase === 'question' ? <button type="button" class="btn tonal block" onClick={listen}><Volume2 size={20} /> Nghe lại câu hỏi</button> : (
        <div class={`speak-clock ${phase}`} role="timer">
          <div class="label">{phase === 'prepare' ? 'Chuẩn bị' : canRecord ? 'Đang ghi âm, hãy nói' : 'Hãy nói'}</div>
          <div class="display">{left}</div>
          <Progress value={left / (phase === 'prepare' ? prepare : answer)} />
        </div>
      )}
      {quit && <Dialog title="Bỏ bài nói?" body="Các bản ghi âm của lượt này sẽ mất." confirm="Bỏ bài" onConfirm={() => { rec.stop(); rec.close(); stopSpeaking(); setQuit(false); setPhase('setup') }} onCancel={() => setQuit(false)} />}
    </Page>
  )
}
