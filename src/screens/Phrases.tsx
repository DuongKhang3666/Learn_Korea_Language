import { useEffect, useMemo, useState } from 'preact/hooks'
import { ChevronRight, Drama, Lightbulb, Volume2 } from 'lucide-preact'
import type { Situation } from '../data/content'
import { finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { speak, speakDialogue, stopSpeaking } from '../data/tts'
import { userVersion } from '../data/user'
import { XP } from '../data/xp'
import { Card, Chip, Page, Rom, SaveButton, SpeakButton, TtsWarning, AnswerBar, CountUp, ResultHero } from '../ui/components'
import { FoldGroups, Tick } from '../ui/groups'
import { IconTile } from '../ui/icons'
import { forget, nav, useKept } from '../ui/router'
import { phraseQuestions, SentenceQuestionView, WrongList, type SQuestion } from './sentences'

/** Danh sách tình huống giao tiếp, chia theo nhóm. roleplay: mở phần đóng vai thay vì mẫu câu. */
export function PhraseList({ roleplay = false }: { roleplay?: boolean }) {
  userVersion.value
  const list = R.situations()
  const groups = [...new Set(list.map((s) => s.grp))]
  const done = roleplay ? R.dialogueDone : R.phrasesDone
  const count = list.filter((s) => done(s.id)).length
  const next = list.find((s) => !done(s.id))
  const to = (s: Situation) => `/${roleplay ? 'roleplay' : 'phrases'}/${s.id}`
  return (
    <Page title={roleplay ? 'Đóng vai hội thoại' : 'Giao tiếp'}>
      <p class="muted">{roleplay ? `App nói một vai, bạn nói vai còn lại. Đã xong ${count}/${list.length} hội thoại.` : `Mẫu câu dùng được ngay. Đã học ${count}/${list.length} tình huống.`}</p>
      {next && <button type="button" class="btn filled block" onClick={() => nav.go(to(next))}>{count ? 'Tiếp theo' : 'Bắt đầu'}: {next.title}</button>}
      <FoldGroups store={roleplay ? 'roleplays' : 'phrases'} open={next?.grp} unit={roleplay ? 'hội thoại' : 'tình huống'} groups={groups.map((g) => {
        const rows = list.filter((s) => s.grp === g)
        return {
          key: g, title: g, mark: <IconTile name={rows[0].icon} tone="secondary" />, total: rows.length, done: rows.filter((s) => done(s.id)).length,
          body: () => rows.map((s) => (
            <button type="button" class="list-row" key={s.id} onClick={() => nav.go(to(s))}>
              <span class="grow"><span class="title-m block">{s.title}</span><span class="small muted block" lang="ko">{s.titleKo}</span></span>
              <Tick id={to(s)} done={done(s.id)} label="Đã học" />
            </button>
          )),
        }
      })} />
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
      <Page title={s.title} onBack={() => set({ phase: 'read' })} progress={{ at: st.index + (st.answered ? 1 : 0), of: st.questions.length, count: `${st.index + 1}/${st.questions.length}` }}
        footer={st.answered && <AnswerBar ok={!st.wrong.includes(st.questions[st.index])} label={st.index + 1 < st.questions.length ? 'Tiếp tục' : 'Xem kết quả'} onNext={next} />}>
        <div class="step" key={st.index}><SentenceQuestionView q={st.questions[st.index]} answered={st.answered} chosen={st.chosen} reveal
          onAnswer={(c, ok) => set({ chosen: c, answered: true, wrong: ok ? st.wrong : [...st.wrong, st.questions[st.index]] })} /></div>
      </Page>
    )
  }

  if (st.phase === 'result') {
    const following = all[all.indexOf(s) + 1]
    return (
      <Page title={s.title} onBack={leave}>
        <div class="result">
          <ResultHero right={st.questions.length - st.wrong.length} total={st.questions.length} title="Xong tình huống này" />
          {st.gained > 0 && <div class="stat gold" style={{ alignSelf: 'stretch' }}><b>+<CountUp to={st.gained} /></b><span>XP</span></div>}
          <WrongList items={st.wrong} />
          {!R.dialogueDone(s.id) && <button type="button" class="btn filled block lg" onClick={() => nav.go(`/roleplay/${s.id}`)}><Drama size={20} /> Đóng vai hội thoại này</button>}
          {following && <button type="button" class={`btn block lg ${R.dialogueDone(s.id) ? 'filled' : 'tonal'}`} onClick={() => { forget(`phrases-${id}`); nav.replace(`/phrases/${following.id}`) }}>Tiếp theo: {following.title}</button>}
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
    <Page title={s.title} onBack={onBack} footer={<button type="button" class="btn filled block lg" onClick={onStart}>Luyện các câu này</button>}>
      <TtsWarning />
      {s.tip && <Card tone="secondary"><div class="row gap align-top"><Lightbulb size={20} /><div class="small grow">{s.tip}</div></div></Card>}
      <Card tone="muted" onClick={() => nav.go(`/roleplay/${s.id}`)}>
        <div class="row gap"><Drama size={22} /><div class="grow"><div class="title-s">Đóng vai hội thoại</div><div class="small muted">Dùng các câu này trong một cuộc nói chuyện</div></div><ChevronRight size={20} /></div>
      </Card>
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
              <SaveButton ko={x.ko} vi={x.vi} />
              <SpeakButton text={x.ko} small slow label="Nghe chậm" />
            </div>
          ))}
        </div>
      </Card>
      <p class="small muted center">Chạm vào câu để nghe, bấm loa để nghe chậm, bấm dấu trang để đưa câu vào lịch ôn.</p>
    </Page>
  )
}

