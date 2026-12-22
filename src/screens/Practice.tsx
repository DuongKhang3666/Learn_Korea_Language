import { useEffect, useState } from 'preact/hooks'
import { content } from '../data/content'
import * as R from '../data/repo'
import { Card, Chip, Dialog, Page, Progress } from '../ui/components'
import { nav, route, useKept } from '../ui/router'
import { flags, setFlag } from '../data/user'
import { loadQuestions, passageQuestions, SentenceQuestionView, SKINDS, WrongList, type SKind, type SQuestion } from './sentences'

// ====================================================================== Luyện câu

interface PState { started: boolean; questions: SQuestion[]; index: number; answered: boolean; chosen: number; correct: number; wrong: SQuestion[]; level: number; count: number; kinds: SKind[] }

export function SentencePractice() {
  const [st, set] = useKept<PState>('sentences', () => ({
    started: false, questions: [], index: 0, answered: false, chosen: -1, correct: 0, wrong: [], level: 0, count: 10,
    kinds: ['ORDER', 'FILL', 'LISTEN', 'MEANING'],
  }))
  const start = () => {
    const questions = loadQuestions(st.level, st.kinds.length ? st.kinds : SKINDS.map((k) => k.id), st.count)
    set({ questions, index: 0, answered: false, chosen: -1, correct: 0, wrong: [], started: true })
  }
  const leave = () => { set({ started: false }); nav.back() }
  const toggle = (k: SKind) => {
    if (st.kinds.includes(k)) { if (st.kinds.length > 1) set({ kinds: st.kinds.filter((x) => x !== k) }) }
    else set({ kinds: [...st.kinds, k] })
  }

  if (!st.started) {
    return (
      <Page title="Luyện câu" onBack={leave} footer={<button type="button" class="btn filled block lg" onClick={start}>Bắt đầu</button>}>
        <p class="body-l">Luyện dùng từ trong câu: sắp xếp câu, điền từ, nghe hiểu, đọc hiểu và đoán từ theo định nghĩa.</p>
        <Card>
          <div class="title-s">Nguồn câu</div>
          <div class="chips">
            <Chip selected={st.level === 0} onClick={() => set({ level: 0 })}>Từ đã học</Chip>
            {R.LEVELS.map((l) => <Chip key={l} selected={st.level === l} onClick={() => set({ level: l })}>{R.levelName(l)}</Chip>)}
          </div>
        </Card>
        <Card>
          <div class="title-s">Dạng bài</div>
          <div class="chips">{SKINDS.map((k) => <Chip key={k.id} selected={st.kinds.includes(k.id)} onClick={() => toggle(k.id)}>{k.short}</Chip>)}</div>
        </Card>
        <Card>
          <div class="title-s">Số câu</div>
          <div class="chips">{[10, 20, 30].map((n) => <Chip key={n} selected={st.count === n} onClick={() => set({ count: n })}>{n} câu</Chip>)}</div>
        </Card>
      </Page>
    )
  }

  if (st.index >= st.questions.length) {
    const total = st.questions.length
    return (
      <Page title="Luyện câu" onBack={leave}>
        <div class="result">
          <div class="display accent-primary">{st.correct}/{total}</div>
          <div class="title-m center">
            {total === 0 ? 'Chưa có câu phù hợp — hãy chọn cấp khác.' : st.correct === total ? 'Tuyệt vời! Không sai câu nào.' : st.correct * 10 >= total * 7 ? 'Tốt lắm! Tiếp tục phát huy.' : 'Cần luyện thêm một chút nhé.'}
          </div>
          <WrongList items={st.wrong} />
          <button type="button" class="btn filled block" onClick={start}>Làm lượt mới</button>
          <button type="button" class="btn outlined block" onClick={leave}>Xong</button>
        </div>
      </Page>
    )
  }

  const q = st.questions[st.index]
  return (
    <Page title="Luyện câu" onBack={leave} footer={st.answered && (
      <button type="button" class="btn filled block" onClick={() => set({ index: st.index + 1, answered: false, chosen: -1 })}>
        {st.index + 1 < st.questions.length ? 'Câu tiếp' : 'Xem kết quả'}
      </button>
    )}>
      <Progress value={(st.index + 1) / st.questions.length} />
      <SentenceQuestionView key={st.index} q={q} answered={st.answered} chosen={st.chosen} reveal onAnswer={(c, ok) => set({
        answered: true, chosen: c, correct: st.correct + (ok ? 1 : 0), wrong: ok ? st.wrong : [...st.wrong, q],
      })} />
    </Page>
  )
}

// ====================================================================== Thi thử TOPIK

/** Cấu trúc đề theo cấp: (nghe từ, nghe câu, điền từ, đọc hiểu, sắp xếp câu, số đoạn nghe, số đoạn đọc, định nghĩa). */
const examPlan = (level: number) => (level <= 2 ? [5, 7, 8, 6, 4, 1, 1, 0] : level <= 4 ? [7, 6, 10, 5, 5, 2, 2, 5] : [8, 6, 12, 4, 6, 2, 2, 8])
/** Mỗi đoạn có 2 câu hỏi. */
const examCount = (p: number[]) => p.slice(0, 5).reduce((a, b) => a + b, 0) + (p[5] + p[6]) * 2 + p[7]
export const examMinutes = (level: number) => [0, 20, 22, 30, 35, 40, 45][level] ?? 45

interface Section { name: string; questions: SQuestion[] }
interface EState { phase: 'setup' | 'run' | 'result'; level: number; sections: Section[]; flat: [number, SQuestion][]; index: number; answered: boolean; chosen: number; results: boolean[]; endsAt: number }

const best = (l: number) => flags.get(R.examFlag(l)) ?? -1

function sectionScores(st: EState) {
  let k = 0
  return st.sections.map((s) => {
    const r = st.results.slice(k, k + s.questions.length); k += s.questions.length
    return s.questions.length ? Math.floor((r.filter(Boolean).length * 100) / s.questions.length) : 0
  })
}
const totalScore = (st: EState) => { const s = sectionScores(st); return s.length ? Math.floor(s.reduce((a, b) => a + b, 0) / s.length) : 0 }

export function Exam() {
  const [st, set] = useKept<EState>('exam', () => ({
    phase: 'setup', level: 1, sections: [], flat: [], index: 0, answered: false, chosen: -1, results: [], endsAt: 0,
  }))
  const [now, setNow] = useState(Date.now())
  const [confirm, setConfirm] = useState(false)
  // Mở từ lộ trình (/exam?level=3): chọn sẵn cấp đó.
  useEffect(() => {
    const asked = Number(/level=(\d)/.exec(route.value)?.[1])
    if (asked && st.phase === 'setup') set({ level: asked })
  }, [])

  const finish = () => {
    if (st.phase !== 'run') return
    const results = [...st.results]
    while (results.length < st.flat.length) results.push(false)
    const next = { ...st, results, phase: 'result' as const }
    const sc = totalScore(next)
    setFlag(R.examFlag(st.level), Math.max(best(st.level), sc))
    set({ results, phase: 'result' })
  }

  useEffect(() => {
    if (st.phase !== 'run') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [st.phase])
  useEffect(() => { if (st.phase === 'run' && now >= st.endsAt) finish() }, [now])

  const start = () => {
    const p = examPlan(st.level)
    const used = new Set<string>()
    const take = (kind: SKind, n: number) => loadQuestions(st.level, [kind], n, used)
    const all = content.readingsAll().map((r) => [Math.abs(r.level - st.level) * 1000 + Math.random() * 1000, r] as const).sort((a, b) => a[0] - b[0]).map(([, r]) => r)
    const passL = all.slice(0, p[5])
    const passR = all.slice(p[5], p[5] + p[6])
    const listen = [...take('LISTEN_FILL', p[0]), ...take('LISTEN', p[1]), ...passL.flatMap((r) => passageQuestions(r, 'PASSAGE_LISTEN'))]
    const read = [...take('FILL', p[2]), ...take('DEFINE', p[7]), ...take('MEANING', p[3]), ...passR.flatMap((r) => passageQuestions(r, 'PASSAGE_READ'))]
    const write = take('ORDER', p[4])
    const sections = [
      { name: 'Nghe', questions: listen },
      { name: 'Đọc', questions: read },
      { name: 'Viết · sắp xếp câu', questions: write },
    ].filter((s) => s.questions.length)
    const flat = sections.flatMap((s, si) => s.questions.map((q) => [si, q] as [number, SQuestion]))
    setNow(Date.now())
    set({ phase: 'run', sections, flat, index: 0, answered: false, chosen: -1, results: [], endsAt: Date.now() + examMinutes(st.level) * 60000 })
  }

  const answer = (c: number, ok: boolean) => {
    if (st.answered) return
    set({ answered: true, chosen: c, results: [...st.results, ok] })
    setTimeout(() => {
      if (st.index + 1 < st.flat.length) set({ index: st.index + 1, answered: false, chosen: -1 })
      else finish()
    }, 350)
  }

  if (st.phase === 'setup') {
    return (
      <Page title="Thi thử TOPIK" onBack={() => nav.back()} footer={<button type="button" class="btn filled block lg" onClick={start}>Bắt đầu thi {R.levelName(st.level)}</button>}>
        <p class="body-l">Đề thi thử theo dạng bài TOPIK rút gọn, gồm 3 phần: Nghe, Đọc và Viết (sắp xếp câu). Có tính giờ, không hiện đáp án cho đến khi nộp bài. Đạt từ 60 điểm trở lên là đậu.</p>
        {R.LEVELS.map((l) => {
          const p = examPlan(l)
          const b = best(l)
          return (
            <Card key={l} class={`exam-level ${st.level === l ? 'on' : ''}`} onClick={() => set({ level: l })}>
              <div style={{ flex: 1 }}>
                <div class="title-m">{R.levelName(l)}</div>
                <div class="small">~{examCount(p)} câu · {examMinutes(l)} phút · Nghe {p[0] + p[1]} câu + {p[5]} đoạn, Đọc {p[2] + p[3] + p[7]} câu + {p[6]} đoạn, Viết {p[4]}</div>
              </div>
              {b >= 0 && <div class={`label center ${b >= 60 ? 'accent-ok' : 'accent-error'}`}>Cao nhất<br />{b}</div>}
            </Card>
          )
        })}
      </Page>
    )
  }

  if (st.phase === 'result') {
    const sc = totalScore(st)
    const wrong = st.flat.filter((_, i) => st.results[i] === false).map(([, q]) => q)
    return (
      <Page title={`Thi thử ${R.levelName(st.level)}`} onBack={() => set({ phase: 'setup' })}>
        <div class="result">
          <div class="display accent-primary">{sc} điểm</div>
          <div class="title-m center">{sc >= 60 ? `Đậu! Bạn đã sẵn sàng cho ${R.levelName(st.level)}.` : 'Chưa đạt (cần 60). Ôn thêm rồi thử lại nhé.'}</div>
          <Card>
            {st.sections.map((s, i) => {
              const v = sectionScores(st)[i]
              return <div class="score-row" key={i}><span>{s.name}</span><b class={v >= 60 ? 'accent-ok' : 'accent-error'}>{v}/100</b></div>
            })}
          </Card>
          <WrongList items={wrong} />
          <button type="button" class="btn filled block" onClick={start}>Làm đề mới</button>
          <button type="button" class="btn outlined block" onClick={() => set({ phase: 'setup' })}>Xong</button>
        </div>
      </Page>
    )
  }

  const left = Math.max(0, Math.round((st.endsAt - now) / 1000))
  const [si, q] = st.flat[st.index]
  return (
    <Page
      title={`Thi thử ${R.levelName(st.level)}`}
      onBack={() => setConfirm(true)}
      right={<span class={`title-m ${left < 60 ? 'accent-error' : ''}`} style={{ paddingRight: '12px' }}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
      footer={<button type="button" class="btn text block" onClick={() => setConfirm(true)}>Nộp bài</button>}
    >
      <div class="exam-head">
        <span class="title-s">Phần {si + 1}: {st.sections[si].name}</span>
        <span class="label">Câu {st.index + 1}/{st.flat.length}</span>
      </div>
      <Progress value={(st.index + 1) / st.flat.length} />
      <SentenceQuestionView key={st.index} q={q} answered={st.answered} chosen={st.chosen} reveal={false} onAnswer={answer} />
      {confirm && (
        <Dialog title="Nộp bài?" body="Các câu chưa làm sẽ tính là sai." confirm="Nộp bài"
          onConfirm={() => { setConfirm(false); finish() }} onCancel={() => setConfirm(false)} />
      )}
    </Page>
  )
}
