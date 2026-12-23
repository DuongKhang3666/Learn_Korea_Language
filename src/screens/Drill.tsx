import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { answerFeedback, finishFeedback } from '../data/feedback'
import { checkTyped, hasHangul } from '../data/hangul'
import * as R from '../data/repo'
import { canSpeak, speak } from '../data/tts'
import { AnswerBar, ListenButton, Page, ResultHero, Rom } from '../ui/components'
import { nav, useKept } from '../ui/router'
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
  order?: SQuestion
  id?: number
}

interface DrillState { questions: DrillQ[]; index: number; chosen: number; answered: boolean; wrong: DrillQ[]; right: number }
const EMPTY: DrillState = { questions: [], index: 0, chosen: -1, answered: false, wrong: [], right: 0 }

/** Khung chung: chọn cách luyện → làm từng câu → kết quả. `setup` là nội dung màn chọn. */
export function Drill({ id, title, setup, make, onAnswer }: {
  id: string; title: string; setup: ComponentChildren; make: () => DrillQ[]; onAnswer?: (q: DrillQ, ok: boolean) => void
}) {
  const [st, set] = useKept<DrillState>(`drill-${id}`, () => ({ ...EMPTY }))
  const leave = () => { set({ ...EMPTY }); nav.back() }
  const start = () => { window.scrollTo(0, 0); set({ ...EMPTY, questions: make() }) }

  if (!st.questions.length) {
    return <Page title={title} onBack={leave} footer={<button type="button" class="btn filled block lg" onClick={start}>Bắt đầu</button>}>{setup}</Page>
  }
  if (st.index >= st.questions.length) {
    const total = st.questions.length
    return (
      <Page title={title} onBack={leave}>
        <div class="result">
          <ResultHero right={st.right} total={total} title={`Đúng ${st.right}/${total} câu`} />
          {st.wrong.length > 0 && (
            <div class="card left">
              <div class="title-s">Câu làm sai</div>
              {st.wrong.map((q, i) => (
                <div class="mt8" key={i}>
                  <button type="button" class="link title-m" lang="ko" onClick={() => speak(q.recap.ko)}>{q.recap.ko}</button>
                  <Rom text={q.recap.ko} class="small" />
                  <div class="small muted">{q.recap.vi}</div>
                </div>
              ))}
            </div>
          )}
          <button type="button" class="btn filled block" onClick={start}>Làm lượt mới</button>
          <button type="button" class="btn outlined block" onClick={() => set({ ...EMPTY })}>Đổi cách luyện</button>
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
    const done = st.index + 1 >= st.questions.length
    if (done) { R.markDay(); finishFeedback() }
    set({ index: st.index + 1, chosen: -1, answered: false })
  }
  return (
    <Page title={title} onBack={() => set({ ...EMPTY })} progress={{ at: st.index + (st.answered ? 1 : 0), of: st.questions.length, count: `${st.index + 1}/${st.questions.length}` }}
      footer={st.answered && <AnswerBar ok={!st.wrong.includes(q)} label={st.index + 1 < st.questions.length ? 'Câu tiếp' : 'Xem kết quả'} onNext={next} />}>
      <div class="step" key={st.index}>
      {q.order
        ? <SentenceQuestionView key={st.index} q={q.order} answered={st.answered} chosen={st.chosen} reveal onAnswer={answer} />
        : <DrillView key={st.index} q={q} answered={st.answered} chosen={st.chosen} onAnswer={answer} />}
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
