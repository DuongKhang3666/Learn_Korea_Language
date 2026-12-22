import { useEffect, useMemo, useState } from 'preact/hooks'
import { Check, Lightbulb, Volume2 } from 'lucide-preact'
import type { Situation } from '../data/content'
import { finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { speak, speakDialogue, stopSpeaking } from '../data/tts'
import { userVersion } from '../data/user'
import { XP } from '../data/xp'
import { Card, Chip, Page, Progress, Rom, SpeakButton, TtsWarning } from '../ui/components'
import { forget, nav, useKept } from '../ui/router'
import { phraseQuestions, SentenceQuestionView, WrongList, type SQuestion } from './sentences'

/** Danh sách tình huống giao tiếp, chia theo nhóm. */
export function PhraseList() {
  userVersion.value
  const list = R.situations()
  const groups = [...new Set(list.map((s) => s.grp))]
  return (
    <Page title="Giao tiếp">
      <p class="muted">Mẫu câu dùng được ngay. Đã học {list.filter((s) => R.phrasesDone(s.id)).length}/{list.length} tình huống.</p>
      {groups.map((g) => (
        <section key={g}>
          <h2 class="section-title">{g}</h2>
          <div class="grid2">
            {list.filter((s) => s.grp === g).map((s) => (
              <Card key={s.id} class="situation" onClick={() => nav.go(`/phrases/${s.id}`)}>
                <span class="situation-icon" aria-hidden="true">{s.icon}</span>
                <span class="title-s">{s.title}</span>
                <span class="small muted" lang="ko">{s.titleKo}</span>
                {R.phrasesDone(s.id) && <span class="situation-done"><Check size={16} aria-label="Đã học" /></span>}
              </Card>
            ))}
          </div>
        </section>
      ))}
    </Page>
  )
}

interface PState { phase: 'read' | 'quiz' | 'result'; questions: SQuestion[]; index: number; chosen: number; answered: boolean; wrong: SQuestion[]; gained: number }

export function PhrasePage({ id }: { id: number }) {
  const all = R.situations()
  const s = all.find((x) => x.id === id)
  const [st, set] = useKept<PState>(`phrases-${id}`, () => ({ phase: 'read', questions: [], index: 0, chosen: -1, answered: false, wrong: [], gained: 0 }))
  useEffect(() => () => stopSpeaking(), [])
  if (!s) return <Page title="Giao tiếp"><p>Không tìm thấy tình huống.</p></Page>

  const leave = () => { forget(`phrases-${id}`); nav.back() }
  const start = () => {
    stopSpeaking()
    window.scrollTo(0, 0)
    set({ phase: 'quiz', questions: phraseQuestions(R.phrasesOf(s)), index: 0, chosen: -1, answered: false, wrong: [] })
  }
  const next = () => {
    window.scrollTo(0, 0)
    if (st.index + 1 < st.questions.length) return set({ index: st.index + 1, chosen: -1, answered: false })
    const gained = R.phrasesDone(s.id) ? 0 : XP.phrases
    R.completePhrases(s.id)
    finishFeedback()
    set({ phase: 'result', gained })
  }

  if (st.phase === 'quiz') {
    return (
      <Page title={s.title} onBack={() => set({ phase: 'read' })} footer={st.answered && (
        <button type="button" class="btn filled block lg" onClick={next}>{st.index + 1 < st.questions.length ? 'Tiếp tục' : 'Xem kết quả'}</button>
      )}>
        <Progress value={(st.index + (st.answered ? 1 : 0)) / st.questions.length} />
        <SentenceQuestionView key={st.index} q={st.questions[st.index]} answered={st.answered} chosen={st.chosen} reveal
          onAnswer={(c, ok) => set({ chosen: c, answered: true, wrong: ok ? st.wrong : [...st.wrong, st.questions[st.index]] })} />
      </Page>
    )
  }

  if (st.phase === 'result') {
    const following = all[all.indexOf(s) + 1]
    return (
      <Page title={s.title} onBack={leave}>
        <div class="result">
          <div class="emoji pop">{st.wrong.length ? '💬' : '🎉'}</div>
          <div class="headline">Xong tình huống này!</div>
          <div class="title-m">Đúng {st.questions.length - st.wrong.length}/{st.questions.length} câu{st.gained > 0 && ` · +${st.gained} XP`}</div>
          <WrongList items={st.wrong} />
          {following && <button type="button" class="btn filled block lg" onClick={() => { forget(`phrases-${id}`); nav.replace(`/phrases/${following.id}`) }}>Tiếp theo: {following.icon} {following.title}</button>}
          <button type="button" class="btn outlined block" onClick={() => set({ phase: 'read' })}>Xem lại mẫu câu</button>
          <button type="button" class="btn text block" onClick={leave}>Xong</button>
        </div>
      </Page>
    )
  }
  return <ReadPhrases s={s} onStart={start} onBack={leave} />
}

function ReadPhrases({ s, onStart, onBack }: { s: Situation; onStart: () => void; onBack: () => void }) {
  const items = useMemo(() => R.phrasesOf(s), [s])
  const [hide, setHide] = useState(false)
  const [shown, setShown] = useState<number[]>([])
  return (
    <Page title={`${s.icon} ${s.title}`} onBack={onBack} footer={<button type="button" class="btn filled block lg" onClick={onStart}>Luyện các câu này</button>}>
      <TtsWarning />
      {s.tip && <Card tone="secondary"><div class="row gap align-top"><Lightbulb size={20} /><div class="small grow">{s.tip}</div></div></Card>}
      <div class="row gap wrap-row">
        <Chip selected={hide} onClick={() => { setHide(!hide); setShown([]) }}>Ẩn nghĩa</Chip>
        <span class="grow" />
        <button type="button" class="btn tonal sm" onClick={() => speakDialogue(items.map((x) => ['', x.ko]))}><Volume2 size={18} /> Nghe tất cả</button>
      </div>
      <Card>
        <div class="list">
          {items.map((x, i) => (
            <div class="list-row phrase" key={x.ko}>
              <button type="button" class="link grow" onClick={() => { speak(x.ko); if (hide) setShown([...shown, i]) }}>
                <span class="title-m block" lang="ko">{x.ko}</span>
                <Rom text={x.ko} class="small" />
                <span class={`small block ${hide && !shown.includes(i) ? 'veiled' : ''}`}>{x.vi}</span>
              </button>
              <SpeakButton text={x.ko} small slow label="Nghe chậm" />
            </div>
          ))}
        </div>
      </Card>
      <p class="small muted center">Chạm vào câu để nghe, bấm loa để nghe chậm.</p>
    </Page>
  )
}

