import { useEffect, useMemo, useState } from 'preact/hooks'
import { CircleAlert, Shuffle } from 'lucide-preact'
import type { Extra } from '../data/content'
import { confuseData, extraFlag, fillQuestions, mistakeData, type FillQuestion } from '../data/extras'
import { answerFeedback, finishFeedback } from '../data/feedback'
import { groupInOrder } from '../data/folds'
import * as R from '../data/repo'
import { stopSpeaking } from '../data/tts'
import { flags, setFlag, userVersion } from '../data/user'
import { AnswerBar, Card, EmptyState, ExampleRow, Page, Progress, ResultHero, Rom, SpeakButton } from '../ui/components'
import { Tick } from '../ui/groups'
import { LevelChips, useLevel } from '../ui/level'
import { nav, useKept } from '../ui/router'
import { Drill, type DrillQ } from './Drill'

/** Từ dễ nhầm và Tìm chỗ sai. Nội dung soạn ở tools/curated/confuse.txt, mistakes.txt. */

const COUNT = 10
const solved = (e: Extra) => flags.has(extraFlag(e))
/** Mục chưa làm đúng đứng trước. */
const unsolvedFirst = (list: Extra[]) => [...R.shuffle(list.filter((e) => !solved(e))), ...R.shuffle(list.filter(solved))]

// ====================================================================== Từ dễ nhầm

export function ConfuseList() {
  userVersion.value
  const [level, setLevel] = useLevel()
  const rows = R.extras('cf').filter((e) => e.level === level)
  const done = rows.filter(solved).length
  return (
    <Page title="Từ dễ nhầm" footer={<button type="button" class="btn filled block lg" onClick={() => nav.go(`/confuse-quiz/l${level}`)}><Shuffle size={20} /> Làm {COUNT} câu của {R.levelName(level)}</button>}>
      <p class="muted">Các từ và mẫu câu nghĩa gần giống nhau, dùng lẫn là sai. Xem khác nhau ở đâu rồi điền thử vào câu.</p>
      <LevelChips value={level} onChange={setLevel} />
      <Card tone="tertiary">
        <div class="title-m">{R.levelName(level)}: đã phân biệt được {done}/{rows.length} nhóm</div>
        <Progress value={done / Math.max(1, rows.length)} />
      </Card>
      <Card class="hub fold-card">
        {rows.map((e) => (
          <button type="button" class="list-row" key={e.id} onClick={() => nav.go(`/confuse/${e.id}`)}>
            <span class="grow"><span class="title-m block" lang="ko">{e.title}</span><span class="small muted block">{confuseData(e).tip}</span></span>
            <Tick id={extraFlag(e)} done={solved(e)} label="Đã làm đúng hết" />
          </button>
        ))}
      </Card>
    </Page>
  )
}

export function ConfusePage({ id }: { id: number }) {
  const e = R.extras('cf').find((x) => x.id === id)
  if (!e) return <Page title="Từ dễ nhầm"><EmptyState title="Không có nhóm từ này" body="Hãy chọn nhóm khác trong danh sách." /></Page>
  const d = confuseData(e)
  const info = R.wordInfo()
  const grammar = R.grammarList().filter((g) => d.g.includes(g.id))
  return (
    <Page title="Từ dễ nhầm" footer={<button type="button" class="btn filled block lg" onClick={() => nav.go(`/confuse-quiz/${id}`)}>Làm {d.q.length} câu phân biệt</button>}>
      <h2 class="headline" lang="ko">{e.title}</h2>
      <Card tone="tertiary"><div class="body-l">{d.tip}</div></Card>
      {d.w.map((w) => (
        <Card key={w.w}>
          <div class="row gap">
            {info.has(w.w) ? <button type="button" class="link title-l grow" lang="ko" onClick={() => nav.go(`/word/${w.w}`)}>{w.w}</button> : <span class="title-l grow" lang="ko">{w.w}</span>}
            <SpeakButton text={w.w} small />
          </div>
          <div>{w.d}</div>
          <div class="examples flush">{w.ex.map(([ko, vi]) => <ExampleRow key={ko} ko={ko} vi={vi} save />)}</div>
        </Card>
      ))}
      {d.n.map((n) => <Card tone="muted" key={n}><div class="row gap align-top"><CircleAlert size={20} /><div class="small grow">{n}</div></div></Card>)}
      {grammar.length > 0 && (
        <Card class="hub fold-card">
          {grammar.map((g) => (
            <button type="button" class="list-row" key={g.id} onClick={() => nav.go(`/grammar/${g.id}`)}>
              <span class="grow"><span class="title-s block">{g.title}</span><span class="small muted block">Bài ngữ pháp, {R.levelName(g.level)}</span></span>
            </button>
          ))}
        </Card>
      )}
    </Page>
  )
}

const fillDrill = (q: FillQuestion): DrillQ => ({
  label: 'Chọn từ đúng cho chỗ trống', options: q.options, answer: q.answer, say: q.ko, id: q.group.id, recap: { ko: q.ko, vi: q.vi },
  prompt: <><div class="sent-l" lang="ko">{q.before}<span class="gap-blank" aria-label="chỗ trống" />{q.after}</div><div class="small muted center">{q.vi}</div></>,
  note: <><b lang="ko">{q.ko}</b><br />{q.tip}<br /><button type="button" class="btn text sm" onClick={() => nav.go(`/confuse/${q.group.id}`)}>Xem lại nhóm này</button></>,
})

/** mode = "l3": 10 câu trộn của TOPIK 3; hoặc id của một nhóm: mọi câu của nhóm đó. */
export function ConfuseQuiz({ mode }: { mode: string }) {
  useEffect(() => stopSpeaking, [])
  const level = mode.startsWith('l') ? Number(mode.slice(1)) : 0
  const all = R.extras('cf')
  const at = all.findIndex((e) => e.id === Number(mode))
  const [misses] = useState(() => new Set<number>())
  const make = () => {
    misses.clear()
    if (!level) return all[at] ? R.shuffle(fillQuestions(all[at], R.shuffle)).map(fillDrill) : []
    // Mỗi nhóm một câu trước, thiếu mới lấy câu thứ hai.
    const by = unsolvedFirst(all.filter((e) => e.level === level)).map((e) => R.shuffle(fillQuestions(e, R.shuffle)))
    return [0, 1, 2].flatMap((i) => by.flatMap((qs) => qs[i] ?? [])).slice(0, COUNT).map(fillDrill)
  }
  const following = level ? undefined : all[at + 1]
  return (
    <Drill id={`confuse-${mode}`} title="Từ dễ nhầm" make={make} scored={!level}
      onAnswer={(q, ok) => { if (!ok && q.id) misses.add(q.id) }}
      // Đúng hết các câu của một nhóm mới tính là phân biệt được.
      onDone={() => { if (!level && all[at] && !misses.size) setFlag(extraFlag(all[at])) }}
      next={following && { label: `Nhóm tiếp: ${following.title}`, go: () => nav.replace(`/confuse/${following.id}`) }} />
  )
}

// ====================================================================== Tìm chỗ sai

export function MistakeTopics() {
  userVersion.value
  const [level, setLevel] = useLevel()
  const all = R.extras('er')
  const rows = all.filter((e) => e.level === level)
  const done = rows.filter(solved).length
  return (
    <Page title="Tìm chỗ sai" footer={<button type="button" class="btn filled block lg" onClick={() => nav.go(`/mistakes/l${level}`)}><Shuffle size={20} /> Làm {COUNT} câu của {R.levelName(level)}</button>}>
      <p class="muted">Mỗi câu có một lỗi người Việt hay mắc. Chạm vào chỗ sai, app chỉ cách sửa và lý do.</p>
      <LevelChips value={level} onChange={setLevel} />
      <Card tone="tertiary">
        <div class="title-m">{R.levelName(level)}: đã tìm đúng {done}/{rows.length} câu</div>
        <Progress value={done / Math.max(1, rows.length)} />
      </Card>
      <Card class="hub fold-card">
        {groupInOrder(rows, (e) => e.topic).map(([topic, list]) => {
          const n = list.filter(solved).length
          return (
            <button type="button" class="list-row" key={topic} onClick={() => nav.go(`/mistakes/${topic}-${level}`)}>
              <span class="grow"><span class="title-m block">{list[0].title}</span><span class="small muted block">{n ? `Đúng ${n}/${list.length} câu` : `${list.length} câu`}</span></span>
              <Tick id={`er:${topic}${level}`} done={n === list.length} label="Đã đúng hết" />
            </button>
          )
        })}
      </Card>
    </Page>
  )
}

interface MState { items: Extra[]; index: number; chosen: number; wrong: Extra[] }

/** code = "l3" (cả cấp) hoặc "<chủ đề>-3". */
export function MistakeDrill({ code }: { code: string }) {
  useEffect(() => stopSpeaking, [])
  const [topic, lv] = code.startsWith('l') && !code.includes('-') ? ['', code.slice(1)] : code.split('-')
  const make = (): MState => ({ items: unsolvedFirst(R.extras('er').filter((e) => e.level === Number(lv) && (!topic || e.topic === topic))).slice(0, COUNT), index: 0, chosen: -1, wrong: [] })
  const [st, set] = useKept<MState>(`mistakes-${code}`, make)
  const total = st.items.length
  const again = () => { window.scrollTo(0, 0); set(make()) }
  useEffect(() => () => { if (st.index >= st.items.length) set(make()) }, [])
  if (!total) return <Page title="Tìm chỗ sai"><EmptyState title="Chưa có câu nào ở phần này" body="Hãy chọn cấp khác." /></Page>
  if (st.index >= total) {
    return (
      <Page title="Tìm chỗ sai">
        <div class="result">
          <ResultHero right={total - st.wrong.length} total={total} title={`Tìm đúng ${total - st.wrong.length}/${total} câu`} />
          {st.wrong.length > 0 && (
            <Card>
              <div class="title-s">Câu cần xem lại</div>
              {st.wrong.map((e) => { const d = mistakeData(e); return <div class="mt8" key={e.id}><div class="title-m" lang="ko">{d.ko}</div><div class="small muted">{d.vi}</div><div class="small">{d.n}</div></div> })}
            </Card>
          )}
          <button type="button" class="btn filled block" onClick={again}>Làm lượt mới</button>
          <button type="button" class="btn text block" onClick={() => nav.back()}>Xong</button>
        </div>
      </Page>
    )
  }
  const e = st.items[st.index]
  const d = mistakeData(e)
  const answered = st.chosen >= 0
  const ok = d.b.includes(st.chosen)
  const choose = (i: number) => {
    if (answered) return
    const right = d.b.includes(i)
    answerFeedback(right)
    if (right) setFlag(extraFlag(e))
    set({ chosen: i, wrong: right ? st.wrong : [...st.wrong, e] })
  }
  const next = () => {
    window.scrollTo(0, 0)
    if (st.index + 1 >= total) { R.markDay(); finishFeedback() }
    set({ index: st.index + 1, chosen: -1 })
  }
  return (
    <Page title="Tìm chỗ sai" progress={{ at: st.index + (answered ? 1 : 0), of: total, count: `${st.index + 1}/${total}` }}
      footer={answered && <AnswerBar ok={ok} label={st.index + 1 < total ? 'Câu tiếp' : 'Xem kết quả'} onNext={next} />}>
      <div class="step question" key={st.index}>
        <h2 class="q-title">Chạm vào chỗ sai trong câu</h2>
        <div class="q-prompt">
          <div class="err-line" lang="ko">
            {d.w.map((w, i) => (
              <button type="button" key={i} class={`err-tok ${!answered ? '' : d.b.includes(i) ? 'bad' : i === st.chosen ? 'miss' : ''}`} disabled={answered} onClick={() => choose(i)}>{w}</button>
            ))}
          </div>
          <div class="muted center">{d.vi}</div>
        </div>
        {answered && (
          <Card tone="secondary">
            <div class="label">Câu đúng</div>
            <div class="row gap"><div class="grow"><div class="title-l" lang="ko">{d.ko}</div><Rom text={d.ko} class="small" /></div><SpeakButton text={d.ko} small /></div>
            <div>{d.n}</div>
          </Card>
        )}
      </div>
    </Page>
  )
}

// ====================================================================== Gợi ý trên trang từ

/** Các nhóm dễ nhầm có từ này. */
export function ConfuseLinks({ word }: { word: string }) {
  const list = useMemo(() => R.extras('cf').filter((e) => confuseData(e).w.some((w) => w.w === word)), [word])
  if (!list.length) return null
  return (
    <Card class="hub fold-card">
      {list.map((e) => (
        <button type="button" class="list-row" key={e.id} onClick={() => nav.go(`/confuse/${e.id}`)}>
          <span class="icon-circle tertiary"><CircleAlert size={20} /></span>
          <span class="grow"><span class="title-s block">Dễ nhầm với <span lang="ko">{confuseData(e).w.map((w) => w.w).filter((w) => w !== word).join(', ')}</span></span><span class="small muted block">{confuseData(e).tip}</span></span>
        </button>
      ))}
    </Card>
  )
}
