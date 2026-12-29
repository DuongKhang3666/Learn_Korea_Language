import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { answerFeedback, finishFeedback } from '../data/feedback'
import { checkTyped, hasHangul } from '../data/hangul'
import * as R from '../data/repo'
import { PASS } from '../data/sets'
import { canSpeak, speak, stopSpeaking } from '../data/tts'
import { AnswerBar, EmptyState, ListenButton, Page, ResultHero, Rom, shortMeaning } from '../ui/components'
import { forget, nav, useKept } from '../ui/router'
import { QuestionView, type Question } from './questions'
import { isKorean, SentenceQuestionView, type SQuestion } from './sentences'

/** Một câu trong bài luyện ngắn: trắc nghiệm, tự gõ, hoặc một câu sắp xếp (dùng lại SentenceQuestionView). */
export interface DrillQ {
  /** Yêu cầu của câu hỏi. */
  label: string
  prompt?: ComponentChildren
  options: string[]
  answer: number
  /** Đáp án chấp nhận khi tự gõ; có trường này thì hiện ô gõ thay cho các lựa chọn. */
  accept?: string[]
  /** Đọc ngay khi hiện câu hỏi (bài nghe). */
  listen?: string
  /** Đọc sau khi trả lời. */
  say?: string
  /** Giải thích hiện sau khi trả lời. */
  note?: ComponentChildren
  /** Dòng tóm tắt trong danh sách câu sai. */
  recap: { ko: string; vi: string }
  /** Câu hỏi mức câu, hiển thị bằng SentenceQuestionView. */
  order?: SQuestion
  /** Câu hỏi mức từ, hiển thị bằng QuestionView. */
  word?: Question
  id?: number
}

/** Câu hỏi mức câu → một câu của bài luyện. */
export const sentenceDrill = (q: SQuestion, note?: ComponentChildren): DrillQ =>
  ({ label: '', options: [], answer: 0, order: q, note, recap: q.passage ? { ko: q.options[q.answer], vi: q.prompt } : { ko: q.ko, vi: q.vi || shortMeaning(q.meaning) } })
/** Câu hỏi mức từ → một câu của bài luyện. */
export const wordDrill = (q: Question): DrillQ => ({ label: '', options: [], answer: 0, word: q, recap: { ko: q.item.word, vi: shortMeaning(q.item.meaning) } })

interface DrillState { started: boolean; questions: DrillQ[]; index: number; chosen: number; answered: boolean; wrong: DrillQ[]; right: number }
const EMPTY: DrillState = { started: false, questions: [], index: 0, chosen: -1, answered: false, wrong: [], right: 0 }

interface RunProps {
  id: string; title: string; make: () => DrillQ[]; onAnswer?: (q: DrillQ, ok: boolean) => void
  /** Xong một lượt, percent = phần trăm câu đúng. */
  onDone?: (percent: number) => void
  /** Nút sang bài sau ở màn kết quả. */
  next?: { label: string; go: () => void }
  /** Bài có mốc đạt: màn kết quả ghi rõ đạt hay chưa. */
  scored?: boolean
}

/** Khung chung: chọn cách luyện → làm từng câu → kết quả. `setup` là nội dung màn chọn; không có thì vào làm ngay. */
export function Drill({ id, title, setup, make, onAnswer, onDone, next: following, scored }: RunProps & { setup?: ComponentChildren }) {
  const key = `drill-${id}`
  const [st, set] = useKept<DrillState>(key, () => (setup ? { ...EMPTY } : { ...EMPTY, started: true, questions: make() }))
  const leave = () => { stopSpeaking(); forget(key); nav.back() }
  // Lùi bằng phím Back khi đã xem kết quả: lần sau vào làm lượt mới.
  useEffect(() => () => { if (st.started && st.index >= st.questions.length) forget(key) }, [])
  const start = () => { window.scrollTo(0, 0); set({ ...EMPTY, started: true, questions: make() }) }

  if (!st.started) {
    return <Page title={title} onBack={leave} footer={<button type="button" class="btn filled block lg" onClick={start}>Bắt đầu</button>}>{setup}</Page>
  }
  if (!st.questions.length) return <Page title={title} onBack={leave}><EmptyState title="Chưa có câu nào ở phần này" body="Hãy chọn cấp hoặc nhóm khác." /></Page>
  const total = st.questions.length
  if (st.index >= total) {
    const percent = Math.round((st.right * 100) / total)
    return (
      <Page title={title} onBack={leave}>
        <div class="result">
          <ResultHero right={st.right} total={total} title={!scored ? `Đúng ${st.right}/${total} câu` : percent >= PASS ? `Đạt, đúng ${percent}%` : `Đúng ${percent}%, cần ${PASS}% để đạt`} />
          {st.wrong.length > 0 && (
            <div class="card left">
              <div class="title-s">Câu làm sai</div>
              {st.wrong.map((q, i) => (
                <div class="mt8" key={i}>
                  <button type="button" class="link title-m" lang={hasHangul(q.recap.ko) ? 'ko' : undefined} onClick={() => speak(q.recap.ko)}>{q.recap.ko}</button>
                  {hasHangul(q.recap.ko) && <Rom text={q.recap.ko} class="small" />}
                  <div class="small muted">{q.recap.vi}</div>
                </div>
              ))}
            </div>
          )}
          {following && <button type="button" class="btn filled block" onClick={() => { forget(key); following.go() }}>{following.label}</button>}
          <button type="button" class={`btn block ${following ? 'outlined' : 'filled'}`} onClick={start}>{scored ? 'Làm lại' : 'Làm lượt mới'}</button>
          {setup && <button type="button" class="btn outlined block" onClick={() => set({ ...EMPTY })}>Đổi cách luyện</button>}
          <button type="button" class="btn text block" onClick={leave}>Xong</button>
        </div>
      </Page>
    )
  }

  const q = st.questions[st.index]
  const answer = (choice: number, ok: boolean) => {
    if (st.answered) return
    onAnswer?.(q, ok)
    set({ answered: true, chosen: choice, right: st.right + (ok ? 1 : 0), wrong: ok ? st.wrong : [...st.wrong, q] })
  }
  const next = () => {
    window.scrollTo(0, 0)
    if (st.index + 1 >= total) { R.markDay(); finishFeedback(); onDone?.(Math.round((st.right * 100) / total)) }
    set({ index: st.index + 1, chosen: -1, answered: false })
  }
  return (
    <Page title={title} onBack={setup ? () => { stopSpeaking(); set({ ...EMPTY }) } : leave} progress={{ at: st.index + (st.answered ? 1 : 0), of: total, count: `${st.index + 1}/${total}` }}
      footer={st.answered && (
        <AnswerBar ok={!st.wrong.includes(q)} label={st.index + 1 < total ? 'Câu tiếp' : 'Xem kết quả'} onNext={next}>
          {q.word && <><b lang="ko">{q.word.item.word}</b>: {shortMeaning(q.word.item.meaning)}</>}
        </AnswerBar>
      )}>
      <div class="step" key={st.index}>
        {q.word ? <QuestionView q={q.word} chosen={st.chosen} onChoose={(i) => answer(i, i === q.word!.answerIndex)} />
          : q.order ? <SentenceQuestionView q={q.order} answered={st.answered} chosen={st.chosen} reveal onAnswer={answer} />
            : <DrillView q={q} answered={st.answered} chosen={st.chosen} onAnswer={answer} />}
      </div>
      {st.answered && q.note && <div class="drill-note">{q.note}</div>}
    </Page>
  )
}

function DrillView({ q, answered, chosen, onAnswer }: { q: DrillQ; answered: boolean; chosen: number; onAnswer: (choice: number, ok: boolean) => void }) {
  const [input, setInput] = useState('')
  useEffect(() => { if (q.listen) speak(q.listen) }, [q])
  const submit = (choice: number, ok: boolean) => {
    answerFeedback(ok)
    if (q.say && canSpeak(q.say)) speak(q.say)
    onAnswer(choice, ok)
  }
  const verdict = q.accept ? best(input, q.accept) : 'WRONG'
  return (
    <div class="question">
      <h2 class="q-title">{q.label}</h2>
      <div class="q-prompt">
        {q.listen && (
          <div class="row-c">
            <ListenButton sound={q.listen} />
            <button type="button" class="btn text" onClick={() => speak(q.listen!, true)}>Nghe chậm</button>
          </div>
        )}
        {q.prompt}
      </div>
      {q.accept ? (
        <form class="column gap" onSubmit={(e) => { e.preventDefault(); if (!answered && hasHangul(input)) submit(0, verdict === 'OK') }}>
          <input class="input center" lang="ko" autocomplete="off" autocapitalize="off" spellcheck={false} placeholder="Gõ bằng chữ Hàn" aria-label="Câu trả lời"
            value={input} disabled={answered} onInput={(e) => setInput((e.target as HTMLInputElement).value)} />
          {!answered && <button type="submit" class="btn filled block" disabled={!hasHangul(input)}>Kiểm tra</button>}
          {answered && (
            <div class={`feedback ${verdict === 'OK' ? 'ok' : 'bad'}`}>
              {verdict !== 'OK' && <div class="small">{verdict === 'NEAR' ? 'Gần đúng, sai một nét chữ. Đáp án:' : 'Đáp án:'}</div>}
              <div class="title-l" lang="ko">{q.accept[0]}</div>
              <Rom text={q.accept[0]} class="small" />
            </div>
          )}
        </form>
      ) : (
        <div class="options">
          {q.options.map((opt, i) => {
            const state = !answered ? '' : i === q.answer ? 'correct' : i === chosen ? 'wrong' : ''
            return (
              <button type="button" key={opt} class={`option ${state}`} disabled={answered && !state} onClick={() => !answered && submit(i, i === q.answer)}>
                <span class={isKorean(opt) ? 'title-m' : 'title-l'} lang={isKorean(opt) ? 'ko' : undefined}>{opt}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function best(input: string, accept: string[]) {
  const all = accept.map((a) => checkTyped(input, a))
  return all.includes('OK') ? 'OK' : all.includes('NEAR') ? 'NEAR' : 'WRONG'
}
