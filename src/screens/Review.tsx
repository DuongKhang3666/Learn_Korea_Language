import { useEffect, useRef, useState } from 'preact/hooks'
import { Check, ChevronDown, Undo2, X } from 'lucide-preact'
import { formatInterval, type Card as SrsCard } from '../data/fsrs'
import { checkTyped, initials } from '../data/hangul'
import * as R from '../data/repo'
import { effectiveMode, motionOn, REVIEW_MODES, settings, updateSettings, type ReviewMode } from '../data/settings'
import { speak } from '../data/tts'
import { Card, ListenButton, Progress, ResultHero, shortMeaning, TtsWarning, WordDetails, WordFace } from '../ui/components'
import { nav, useKept } from '../ui/router'

type Verdict = ReturnType<typeof checkTyped>
interface Entry { card: SrsCard; item: R.StudyItem }
interface ReviewState {
  queue: Entry[]; current: Entry | null; revealed: boolean; done: number; previews: number[]; loaded: boolean
  /** Lần đánh giá gần nhất (thẻ trước khi đánh giá) để Hoàn tác. */
  last: Entry | null
  /** Kết quả gõ từ của thẻ hiện tại. */
  typed: { input: string; verdict: Verdict } | null
  hint: boolean
}

const RATINGS = [
  { label: 'Quên', cls: 'again' },
  { label: 'Khó', cls: 'hard' },
  { label: 'Được', cls: 'good' },
  { label: 'Dễ', cls: 'easy' },
]

export function Review() {
  const [st, set] = useKept<ReviewState>('review', () => ({ queue: [], current: null, revealed: false, done: 0, previews: [], loaded: false, last: null, typed: null, hint: false }))
  const [menu, setMenu] = useState(false)
  /** Mức vừa chọn, trong lúc thẻ bay đi (Quên/Khó sang trái, Được/Dễ sang phải). */
  const [leaving, setLeaving] = useState(0)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const mode = settings.value.reviewMode

  const advance = (queue: Entry[], extra: Partial<ReviewState> = {}) => {
    const [current = null, ...rest] = queue
    set({ ...extra, queue: rest, current, revealed: false, typed: null, hint: false, previews: current ? R.fsrs().preview(current.card, Date.now()) : [] })
  }
  const reload = () => advance(R.dueQueue(), { loaded: true, last: null })

  // Quay lại tab sau khi học bài mới: nạp lại hàng đợi nếu đang trống.
  useEffect(() => { if (!st.current) reload() }, [])

  const rate = (rating: number) => {
    const cur = st.current
    if (!cur) return
    const updated = R.rate(cur.card, rating)
    const queue = [...st.queue]
    // Thẻ còn trong bước học (vài phút) được hỏi lại ngay trong phiên này.
    if (R.isShortStep(updated)) queue.splice(Math.min(queue.length, 3 + Math.floor(queue.length / 3)), 0, { card: updated, item: cur.item })
    advance(queue, { done: st.done + 1, last: cur })
  }

  /** Thẻ bay đi rồi mới sang thẻ sau; bấm thêm trong lúc đó không tính. */
  const choose = (rating: number) => {
    if (timer.current) return
    if (!motionOn()) return rate(rating)
    setLeaving(rating)
    timer.current = window.setTimeout(() => { timer.current = 0; setLeaving(0); rate(rating); window.scrollTo(0, 0) }, 160)
  }

  /** Hoàn tác: trả thẻ về như trước khi đánh giá và hỏi lại thẻ đó. */
  const undo = () => {
    const last = st.last
    if (!last) return
    R.undo(last.card)
    const queue = st.queue.filter((e) => e.card.key !== last.card.key)
    if (st.current) queue.unshift(st.current)
    advance([last, ...queue], { done: Math.max(0, st.done - 1), last: null })
  }

  const submitTyped = (input: string) =>
    set({ revealed: true, typed: input.trim() ? { input: input.trim(), verdict: checkTyped(input, st.current!.item.word) } : null })

  const cur = st.current
  const curMode = cur ? effectiveMode(mode, cur.item.key, cur.card.reps) : mode
  // Chiều Hàn → Nghĩa đã hiện sẵn từ nên không có gì để gõ.
  const typeAnswer = settings.value.typeAnswer
  const typing = typeAnswer && curMode !== 'KO_TO_VI'
  const remaining = st.queue.length + (cur ? 1 : 0)

  useEffect(() => {
    if (!cur) return
    const front = !st.revealed
    if (curMode === 'LISTEN' ? front : !front && settings.value.autoPlayAudio) speak(cur.item.word)
  }, [cur?.item.key, cur?.card.reps, st.revealed])

  // Phím tắt trên máy tính: Space = hiện đáp án, 1–4 = đánh giá.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!st.current || (e.target as HTMLElement).tagName === 'INPUT') return
      if (!st.revealed && typing) return
      if (!st.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); set({ revealed: true }) }
      else if (st.revealed && ['1', '2', '3', '4'].includes(e.key)) choose(Number(e.key))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div class="page tab-page-full">
      <header class="tab-header">
        <div class="grow">
          <h1 class="headline">Ôn tập</h1>
          {st.loaded && <div class="small muted">Còn {remaining} · Đã ôn {st.done}</div>}
        </div>
        {st.last && <button type="button" class="icon-btn" aria-label="Hoàn tác" title="Hoàn tác" onClick={undo}><Undo2 size={22} /></button>}
        <div class="menu-wrap">
          <button type="button" class="btn text" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {REVIEW_MODES.find((m) => m.id === mode)!.label} <ChevronDown size={16} />
          </button>
          {menu && (
            <div class="menu" role="menu">
              {REVIEW_MODES.map((m) => (
                <button type="button" role="menuitemradio" aria-checked={m.id === mode} class={m.id === mode ? 'on' : ''}
                  onClick={() => { setMenu(false); updateSettings({ reviewMode: m.id }) }}>{m.label}</button>
              ))}
              <hr />
              <button type="button" role="menuitemcheckbox" aria-checked={typeAnswer} class={typeAnswer ? 'on' : ''}
                onClick={() => { setMenu(false); updateSettings({ typeAnswer: !typeAnswer }) }}>
                {typeAnswer ? <Check size={16} /> : null} Gõ từ trước khi xem đáp án
              </button>
            </div>
          )}
        </div>
        {cur && <Progress value={st.done / Math.max(1, st.done + remaining)} />}
      </header>
      {menu && <div style={{ position: 'fixed', inset: 0, zIndex: 9 }} onClick={() => setMenu(false)} />}

      {!cur ? <Finished done={st.done} onReload={reload} /> : (
        <>
          <main class="page-body">
            <TtsWarning />
            <Card key={`${cur.item.key}-${cur.card.reps}-${st.revealed}`} class={`review-card ${st.revealed ? 'back' : 'front'} ${remaining > 1 ? 'more' : ''} ${leaving ? (leaving <= 2 ? 'leaving left' : 'leaving right') : ''}`} onClick={st.revealed || typing ? undefined : () => set({ revealed: true })}>
              {!st.revealed ? (
                <>
                  <Front item={cur.item} mode={curMode} hint={st.hint} onHint={() => set({ hint: true })} />
                  {!typing && <div class="label muted">Chạm để xem đáp án</div>}
                </>
              ) : (
                <>
                  {st.typed && <TypedResult {...st.typed} target={cur.item.word} />}
                  <WordDetails item={cur.item} />
                </>
              )}
            </Card>
          </main>
          <div class="page-footer above-nav">
            {!st.revealed && typing ? <AnswerInput key={cur.item.key + cur.card.reps} onSubmit={submitTyped} /> : !st.revealed ? (
              <button type="button" class="btn filled block lg" onClick={() => set({ revealed: true })}>Hiện đáp án</button>
            ) : (
              <div class="ratings">
                {RATINGS.map((r, i) => (
                  <button type="button" key={r.cls} class={`rating ${r.cls}`} onClick={() => choose(i + 1)}>
                    <span class="title-s">{r.label}</span>
                    {st.previews[i] !== undefined && <span class="tiny">{formatInterval(st.previews[i])}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Front({ item, mode, hint, onHint }: { item: R.StudyItem; mode: ReviewMode; hint: boolean; onHint: () => void }) {
  if (mode === 'KO_TO_VI' || mode === 'MIXED') return <WordFace text={item.word} />
  if (mode === 'VI_TO_KO') return (
    <div class="col center gap-s">
      <div class="title-l center">{shortMeaning(item.meaning)}</div>
      <div class="label muted">{[...item.word.replace(/ /g, '')].length} âm tiết{item.pos && ` · ${item.pos}`}</div>
      {hint
        ? <div class="title-s accent-tertiary">{item.hanViet && <>Hán Việt: {item.hanViet.toUpperCase()} · </>}Phụ âm đầu: <span lang="ko">{initials(item.word)}</span></div>
        : <button type="button" class="btn text" onClick={(e) => { e.stopPropagation(); onHint() }}>Gợi ý</button>}
    </div>
  )
  return (
    <ListenButton sound={item.word} />
  )
}

function AnswerInput({ onSubmit }: { onSubmit: (s: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form class="col gap-s" onSubmit={(e) => { e.preventDefault(); onSubmit(text) }}>
      <input class="input" value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} autoFocus
        lang="ko" placeholder="Gõ từ tiếng Hàn" autocomplete="off" autocapitalize="off" spellcheck={false} aria-label="Gõ từ tiếng Hàn" />
      <div class="row gap">
        <button type="button" class="btn outlined grow" onClick={() => onSubmit('')}>Không nhớ</button>
        <button type="submit" class="btn filled grow">Kiểm tra</button>
      </div>
    </form>
  )
}

function TypedResult({ input, verdict, target }: { input: string; verdict: Verdict; target: string }) {
  if (verdict === 'OK') return <div class="title-s center accent-ok typed-result"><Check class="mark" size={18} /> Đúng: <span lang="ko">{input}</span></div>
  if (verdict === 'NEAR') return <div class="title-s center accent-near typed-result">Gần đúng: <span lang="ko">{input} → {target}</span> · nên chọn Khó hoặc Quên</div>
  return <div class="title-s center accent-error typed-result"><X class="mark" size={18} /> Bạn gõ: <span lang="ko">{input} → {target}</span> · nên chọn Quên</div>
}

function Finished({ done, onReload }: { done: number; onReload: () => void }) {
  const next = R.nextLesson()
  return (
    <main class="page-body result">
      {done > 0 ? <ResultHero title={`Xong! Bạn đã ôn ${done} lượt`} /> : <div class="title-l center mt12">Chưa có từ nào cần ôn</div>}
      <p class="muted center">Từ sắp quên sẽ tự xuất hiện ở đây đúng lúc. Trong lúc chờ, hãy học thêm từ mới hoặc luyện tập.</p>
      {next && (
        <button type="button" class="btn filled block" onClick={() => nav.go(`/lesson/${next.level}/${next.lesson}`)}>
          Học bài mới: {R.levelName(next.level)} · Bài {next.lesson}
        </button>
      )}
      <button type="button" class="btn outlined block" onClick={() => nav.go('/quiz')}>Làm trắc nghiệm</button>
      <button type="button" class="btn text" onClick={onReload}>Kiểm tra lại</button>
    </main>
  )
}
