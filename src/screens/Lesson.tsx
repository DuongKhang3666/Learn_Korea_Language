import { useEffect, useMemo } from 'preact/hooks'
import { Check, Headphones, Layers, PenLine } from 'lucide-preact'
import { content } from '../data/content'
import { finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { settings } from '../data/settings'
import { canSpeak, speak } from '../data/tts'
import { userVersion } from '../data/user'
import { xpInfo } from '../data/xp'
import { Card, Page, Pron, Progress, TopBar, TtsWarning, WordDetails, shortMeaning } from '../ui/components'
import { forget, nav, useKept } from '../ui/router'
import { BuildView, FillView, MatchView } from './exercises'
import { planLesson, requeue, type Step } from './lessonSteps'
import { QuestionView } from './questions'

interface LessonState {
  words: R.StudyItem[]
  pool: R.StudyItem[]
  alreadyDone: boolean
  phase: 'overview' | 'steps' | 'result'
  steps: Step[]
  index: number
  /** Đáp án đã chọn ở bước hiện tại; -1 = chưa trả lời. */
  chosen: number
  ok: boolean
  results: Map<string, boolean>
  next: R.PathItem | null
  /** XP nhận được: bài làm lại không cộng thêm. */
  gained: number
}

export function Lesson({ level, lesson }: { level: number; lesson: number }) {
  userVersion.value
  const key = `lesson-${level}-${lesson}`
  const info = useMemo(() => content.lesson(level, lesson), [level, lesson])
  const [st, set] = useKept<LessonState>(key, () => ({
    words: R.lessonWords(level, lesson), pool: R.distractors(level, 30),
    alreadyDone: R.isDone({ kind: 'vocab', level, lesson, title: '', preview: '', wordCount: 0 }),
    phase: 'overview', steps: [], index: 0, chosen: -1, ok: false, results: new Map(), next: null, gained: 0,
  }))
  const title = `${R.levelName(level)} · Bài ${lesson}`
  const leave = () => { forget(key); nav.back() }

  const start = (learn: boolean) => {
    const blanks = content.blanksFor(st.words.map((w) => w.word), 40, 200)
    set({ steps: planLesson({ words: st.words, pool: st.pool, blanks, canListen: canSpeak() }, learn), index: 0, chosen: -1, results: new Map(), phase: 'steps' })
    window.scrollTo(0, 0)
  }

  const answer = (chosen: number, ok: boolean) => {
    const s = st.steps[st.index]
    if (s.kind === 'learn') return
    if (s.kind === 'match') return set({ chosen: 0, ok: true })
    // Chỉ tính lần trả lời đầu tiên của phần kiểm tra tổng hợp.
    if (s.final && !st.results.has(s.item.key)) st.results.set(s.item.key, ok)
    set({ chosen, ok, steps: ok ? st.steps : requeue(st.steps, st.index, [...st.words, ...st.pool]) })
  }

  const forward = () => {
    window.scrollTo(0, 0)
    if (st.index + 1 < st.steps.length) return set({ index: st.index + 1, chosen: -1 })
    const correct = [...st.results.values()].filter(Boolean).length
    const before = xpInfo().total
    R.completeLesson(level, lesson, st.results, st.words.length ? Math.floor((correct * 100) / st.words.length) : 0)
    finishFeedback()
    set({ phase: 'result', next: R.nextItem(), gained: xpInfo().total - before })
  }

  if (st.phase === 'overview') return <Overview st={st} title={title} name={info?.title ?? ''} onQuiz={() => start(false)} onLearn={() => start(true)} onBack={leave} />
  if (st.phase === 'steps') {
    const s = st.steps[st.index]
    const back = st.steps[st.index - 1]?.kind === 'learn'
    return (
      <Page title={title} onBack={leave} footer={s.kind === 'learn' ? (
        <div class="row gap">
          {back && <button type="button" class="btn outlined" onClick={() => set({ index: st.index - 1, chosen: -1 })}>Trước</button>}
          <button type="button" class="btn filled lg grow" onClick={forward}>{st.steps[st.index + 1]?.kind === 'learn' ? 'Từ tiếp theo' : 'Luyện các từ vừa học'}</button>
        </div>
      ) : st.chosen >= 0 && (
        <div class="answer-bar">
          <div class={`feedback ${st.ok ? 'ok' : 'bad'}`} role="status">
            {s.kind === 'match' ? 'Ghép đúng hết rồi! 👏' : st.ok ? 'Chính xác! 👍' : (
              <span>Đáp án: <b lang="ko">{s.item.word}</b>{s.item.pron && <span lang="ko"> [{s.item.pron}]</span>} — {shortMeaning(s.item.meaning)}</span>
            )}
          </div>
          <button type="button" class="btn filled block lg" onClick={forward}>{st.index + 1 < st.steps.length ? 'Tiếp tục' : 'Xem kết quả'}</button>
        </div>
      )}>
        <Progress value={(st.index + (st.chosen >= 0 ? 1 : 0)) / st.steps.length} />
        <div class="step" key={st.index}>
          {s.kind === 'learn' && <LearnCard item={s.item} />}
          {s.kind === 'choice' && <QuestionView q={s.q} chosen={st.chosen} onChoose={(i) => answer(i, i === s.q.answerIndex)} />}
          {s.kind === 'match' && <MatchView items={s.items} onDone={() => answer(0, true)} />}
          {s.kind === 'build' && <BuildView item={s.item} tiles={s.tiles} answered={st.chosen >= 0} onAnswer={(ok) => answer(0, ok)} />}
          {s.kind === 'fill' && (
            <FillView ko={s.row.ko} vi={s.row.vi} pos={s.row.pos} word={s.item.word} options={s.options} answer={s.answer} chosen={st.chosen}
              onChoose={(i) => answer(i, i === s.answer)} />
          )}
        </div>
      </Page>
    )
  }

  const correct = [...st.results.values()].filter(Boolean).length
  const wrong = st.words.filter((w) => st.results.get(w.key) === false)
  return (
    <Page title={title} onBack={leave}>
      <div class="result">
        <div class="emoji pop">{correct === st.words.length ? '🎉' : '💪'}</div>
        <div class="headline">Hoàn thành bài {lesson}!</div>
        <div class="grid3">
          <div class="stat"><b>{correct}/{st.words.length}</b><span>từ đúng</span></div>
          <div class="stat"><b>+{st.gained}</b><span>XP</span></div>
          <div class="stat"><b>{R.streak()}</b><span>ngày liên tiếp</span></div>
        </div>
        <p class="muted center">Các từ đã vào lịch ôn tập. Từ trả lời sai sẽ được hỏi lại sớm hơn.</p>
        {wrong.length > 0 && (
          <Card>
            <div class="title-s">Cần chú ý</div>
            {wrong.map((w) => (
              <div class="row gap mt8" key={w.key}>
                <span class="title-l word-col" lang="ko">{w.word}</span>
                <div class="grow"><Pron word={w.word} pron={w.pron} /><div class="small">{w.meaning}</div></div>
              </div>
            ))}
          </Card>
        )}
        {st.next && (
          <button type="button" class="btn filled block lg" onClick={() => { forget(key); nav.replace(R.itemRoute(st.next!)) }}>
            Tiếp theo: {R.itemLabel(st.next)}
          </button>
        )}
        <button type="button" class="btn outlined block" onClick={() => start(false)}>Kiểm tra lại</button>
        <button type="button" class="btn text block" onClick={leave}>Xong</button>
      </div>
    </Page>
  )
}

function Overview({ st, title, name, onQuiz, onLearn, onBack }: { st: LessonState; title: string; name: string; onQuiz: () => void; onLearn: () => void; onBack: () => void }) {
  const s = settings.value
  const newToday = R.newToday()
  return (
    <div class="page">
      <TopBar title={title} onBack={onBack} />
      <main class="page-body">
        <TtsWarning />
        {!st.alreadyDone && newToday >= s.newPerDay && (
          <Card tone="tertiary">
            <div class="title-s">Hôm nay bạn đã học {newToday} từ mới</div>
            <p class="small">Mục tiêu là {s.newPerDay} từ. Học thêm vẫn được, nhưng vài ngày tới số từ cần ôn sẽ tăng nhanh.</p>
          </Card>
        )}
        {st.alreadyDone && <div class="small accent row gap"><Check size={18} /> Bạn đã học bài này. Có thể xem lại hoặc kiểm tra lại.</div>}
        <div>
          <h2 class="headline">{name || `${st.words.length} từ mới`}</h2>
          <div class="lesson-flow">
            <span><Layers size={16} /> 5 từ một nhóm</span>
            <span><Headphones size={16} /> Nghe, nối cặp</span>
            <span><PenLine size={16} /> Dùng trong câu</span>
          </div>
        </div>
        <Card>
          <div class="list">
            {st.words.map((w) => (
              <button type="button" class="list-row" key={w.key} onClick={() => speak(w.word)}>
                <span class="word-col title-l" lang="ko">{w.word}</span>
                <span class="grow">
                  <Pron word={w.word} pron={w.pron} />
                  <span class="small muted ellipsis block">{w.meaning}</span>
                </span>
              </button>
            ))}
          </div>
        </Card>
      </main>
      <div class="page-footer">
        <div class="row gap">
          <button type="button" class="btn outlined" onClick={onQuiz}>Kiểm tra luôn</button>
          <button type="button" class="btn filled lg grow" onClick={onLearn}>{st.alreadyDone ? 'Học lại' : 'Bắt đầu học'}</button>
        </div>
      </div>
    </div>
  )
}

function LearnCard({ item }: { item: R.StudyItem }) {
  useEffect(() => { if (settings.value.autoPlayAudio) speak(item.word) }, [item.key])
  return <Card><WordDetails item={item} /></Card>
}
