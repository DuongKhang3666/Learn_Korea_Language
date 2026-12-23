import { useEffect, useState } from 'preact/hooks'
import { Check, ChevronLeft, ChevronRight, ListChecks, Mic, Volume2, X } from 'lucide-preact'
import { content } from '../data/content'
import { achieved, buildExam, charCount, FORMATS, minutesOf, passMark, questionCount, sectionScore, WRITE_LENGTH, type Item, type Mode, type Paper, type Skill, type Unit, type UnitBody } from '../data/exam'
import { finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { canSpeak, speakDialogue, stopSpeaking } from '../data/tts'
import { flags, setFlag } from '../data/user'
import { Card, Chip, Dialog, Page, Progress, Segmented, Slider, TtsWarning, ResultHero } from '../ui/components'
import { nav, route } from '../ui/router'

/** Thi thử theo cấu trúc TOPIK (giấy, máy, đề ngắn). Bài đang làm được lưu trên máy nên tải lại trang vẫn còn. */

interface State {
  phase: 'setup' | 'intro' | 'run' | 'result'
  paper: Paper; mode: Mode
  items: Item[][]
  /** answers[phần][mục][câu] = số thứ tự đáp án. */
  answers: number[][][]
  texts: Record<string, string>
  plays: Record<number, number>
  section: number; at: number; endsAt: number
  /** Điểm tự chấm bài viết theo id. */
  marks: Record<number, number>
  /** Tổng điểm đã được ghi lại chưa. */
  saved: boolean
}

const KEY = 'hoctienghan-exam'
const SEEN = 'hoctienghan-exam-seen'
const MAX_PLAYS = 2
const SKILL: Record<Skill, string> = { L: 'Nghe', R: 'Đọc', W: 'Viết' }
const MODES: { id: Mode; label: string }[] = [{ id: 'SHORT', label: 'Đề ngắn' }, { id: 'PBT', label: 'Thi giấy' }, { id: 'IBT', label: 'Thi máy' }]
const fresh = (): State => ({ phase: 'setup', paper: 1, mode: 'SHORT', items: [], answers: [], texts: {}, plays: {}, section: 0, at: 0, endsAt: 0, marks: {}, saved: false })

function read<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback } catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* chế độ ẩn danh: chỉ giữ trong phiên */ }
}

export const examBank = (): Unit[] => content.exam().map((r) => ({ id: r.id, type: r.type, ...(JSON.parse(r.body) as UnitBody) }))

/** Đề bài mặc định của từng dạng (tiếng Hàn như đề thật, kèm nghĩa). */
const PROMPTS: Record<string, [string, string]> = {
  'L:answer': ['다음을 듣고 물음에 맞는 대답을 고르십시오.', 'Chọn câu trả lời đúng cho câu hỏi'],
  'L:reply': ['다음을 듣고 이어지는 말을 고르십시오.', 'Chọn lời nói tiếp theo'],
  'L:place': ['여기는 어디입니까? 알맞은 것을 고르십시오.', 'Hội thoại diễn ra ở đâu?'],
  'L:topic': ['다음은 무엇에 대해 말하고 있습니까?', 'Họ đang nói về điều gì?'],
  'L:match': ['다음을 듣고 내용과 같은 것을 고르십시오.', 'Chọn câu đúng với nội dung nghe'],
  'L:main': ['다음을 듣고 중심 생각을 고르십시오.', 'Chọn ý chính'],
  'L:action': ['다음을 듣고 이어서 할 행동을 고르십시오.', 'Người đó sẽ làm gì tiếp theo?'],
  'L:set': ['다음을 듣고 물음에 답하십시오.', 'Nghe một bài, trả lời các câu hỏi'],
  'R:about': ['무엇에 대한 이야기입니까?', 'Đoạn này nói về điều gì?'],
  'R:blank': ['(   )에 들어갈 가장 알맞은 것을 고르십시오.', 'Chọn từ hoặc cụm từ điền vào chỗ trống'],
  'R:notice': ['다음을 읽고 맞지 않는 것을 고르십시오.', 'Chọn câu KHÔNG đúng'],
  'R:match': ['다음의 내용과 같은 것을 고르십시오.', 'Chọn câu đúng với nội dung'],
  'R:main': ['다음을 읽고 중심 생각을 고르십시오.', 'Chọn ý chính'],
  'R:order': ['다음을 순서대로 맞게 배열한 것을 고르십시오.', 'Xếp các câu theo đúng thứ tự'],
  'R:set': ['다음을 읽고 물음에 답하십시오.', 'Đọc một bài, trả lời các câu hỏi'],
  'R:grammar': ['(   )에 들어갈 가장 알맞은 것을 고르십시오.', 'Chọn ngữ pháp điền vào chỗ trống'],
  'R:same': ['밑줄 친 부분과 의미가 비슷한 것을 고르십시오.', 'Chọn cách nói gần nghĩa với phần gạch chân'],
  'R:ad': ['다음은 무엇에 대한 글인지 고르십시오.', 'Đoạn quảng cáo hoặc thông báo này nói về gì?'],
  'R:headline': ['다음 신문 기사의 제목을 가장 잘 설명한 것을 고르십시오.', 'Chọn câu giải thích đúng nhất cho tiêu đề báo'],
  'R:theme': ['다음 글의 주제로 가장 알맞은 것을 고르십시오.', 'Chọn chủ đề của bài'],
  'R:insert': ['주어진 문장이 들어갈 곳으로 가장 알맞은 것을 고르십시오.', 'Đặt câu cho sẵn vào vị trí thích hợp'],
  'W:write51': ['㉠과 ㉡에 들어갈 말을 각각 한 문장으로 쓰십시오.', 'Viết một câu cho mỗi chỗ trống'],
  'W:write52': ['㉠과 ㉡에 들어갈 말을 각각 한 문장으로 쓰십시오.', 'Viết một câu cho mỗi chỗ trống'],
  'W:write53': ['자료를 보고 200~300자의 글을 쓰십시오.', 'Viết đoạn văn tả số liệu, 200–300 ký tự'],
  'W:write54': ['주제에 대해 600~700자의 글을 쓰십시오.', 'Viết bài luận, 600–700 ký tự'],
}

/** Thanh kéo đang ở 0 thì kéo về 0 không phát sự kiện, nên cần nút riêng. */
export const MarkZero = ({ show, onClick }: { show: boolean; onClick: () => void }) => (show ? <button type="button" class="btn text sm" onClick={onClick}>Cho 0 điểm</button> : null)

/** Chữ có <u>gạch chân</u> trong đề; ô trống "( ㉠ )" không bị ngắt dòng ở giữa. */
function Rich({ text }: { text: string }) {
  return <>{text.replace(/\(\s*[㉠-㉣]?\s*\)/g, (m) => m.replace(/\s/g, '\u00a0')).split(/<u>(.+?)<\/u>/).map((t, i) => (i % 2 ? <u key={i}>{t}</u> : t))}</>
}

export function Lines({ lines }: { lines: [string, string][] }) {
  return <div class="passage exam-text" lang="ko">{lines.map(([sp, t], i) => <div key={i}>{sp && <b>{sp.startsWith('(') ? sp : `${sp}:`} </b>}<Rich text={t} /></div>)}</div>
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
const answered = (it: Item, a: number[] | undefined, texts: Record<string, string>) =>
  it.qs.length ? it.qs.every((_, j) => (a?.[j] ?? -1) >= 0) : (parts(it).some((k) => texts[k]?.trim()))
/** Ô trả lời của câu viết: câu 51, 52 có hai chỗ trống. */
const parts = (it: Item) => (WRITE_LENGTH[it.type] ? [`${it.id}`] : [`${it.id}a`, `${it.id}b`])

export function TopikExam() {
  const [st, setSt] = useState<State>(() => ({ ...fresh(), ...read<Partial<State>>(KEY, {}) }))
  const [now, setNow] = useState(Date.now())
  const [ask, setAsk] = useState<'' | 'submit' | 'quit'>('')
  const set = (patch: Partial<State>) => setSt((s) => { const n = { ...s, ...patch }; write(KEY, n); return n })
  const f = FORMATS[st.paper][st.mode]

  useEffect(() => () => stopSpeaking(), [])
  useEffect(() => {
    const asked = Number(/paper=([12])/.exec(route.value)?.[1])
    if (asked && st.phase === 'setup') set({ paper: asked as Paper })
  }, [])
  useEffect(() => {
    if (st.phase !== 'run') return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [st.phase])
  const goto = (at: number) => { stopSpeaking(); set({ at }); window.scrollTo(0, 0) }

  const start = () => {
    const seen = read<Record<number, number>>(SEEN, {})
    const items = buildExam(st.paper, st.mode, examBank(), seen, R.shuffle)
    for (const it of items.flat()) seen[it.id] = Date.now()
    write(SEEN, seen)
    set({ ...fresh(), phase: 'intro', paper: st.paper, mode: st.mode, items, answers: items.map(() => []) })
    window.scrollTo(0, 0)
  }
  const endSection = () => {
    stopSpeaking()
    setAsk('')
    window.scrollTo(0, 0)
    if (st.section + 1 < f.sections.length) return set({ phase: 'intro', section: st.section + 1, at: 0 })
    finishFeedback()
    R.markDay()
    const writing = f.sections.some((s) => s.skill === 'W')
    if (!writing) record({})
    // Câu viết bỏ trống thì chắc chắn 0 điểm, khỏi phải chấm.
    const blank = st.items.flat().filter((x) => !x.qs.length && !answered(x, undefined, st.texts))
    set({ phase: 'result', saved: !writing, marks: Object.fromEntries(blank.map((x) => [x.id, 0])) })
  }
  useEffect(() => { if (st.phase === 'run' && now >= st.endsAt) endSection() }, [now])

  const scores = (marks: Record<number, number>) => f.sections.map((s, i) => {
    if (s.skill !== 'W') return { ...sectionScore(st.items[i], st.answers[i], s.max), max: s.max, skill: s.skill, done: true }
    const ids = st.items[i].map((x) => x.id)
    return { right: 0, total: 0, score: ids.reduce((n, id) => n + (marks[id] ?? 0), 0), max: s.max, skill: s.skill, done: ids.every((id) => marks[id] !== undefined) }
  })
  /** Ghi điểm cao nhất và đánh dấu các cấp đã đạt (chỉ đề đủ số câu mới tính là đạt cấp). */
  const record = (marks: Record<number, number>) => {
    const sc = scores(marks)
    const { total, level } = achieved(f, sc.reduce((n, s) => n + s.score, 0), sc.reduce((n, s) => n + s.max, 0))
    const key = `topik:${st.paper}:${st.mode}`
    setFlag(key, Math.max(flags.get(key) ?? 0, total))
    if (st.mode === 'SHORT') return
    for (const [l] of f.cuts) if (l <= level) setFlag(R.examFlag(l), Math.max(flags.get(R.examFlag(l)) ?? 0, passMark(total, f)))
  }

  if (st.phase === 'setup') {
    const best = flags.get(`topik:${st.paper}:${st.mode}`)
    return (
      <Page title="Thi thử TOPIK" onBack={() => nav.back()} footer={<button type="button" class="btn filled block lg" onClick={start}>Bắt đầu · {minutesOf(f)} phút</button>}>
        <Segmented value={st.paper} options={[{ id: 1 as Paper, label: 'TOPIK I (cấp 1–2)' }, { id: 2 as Paper, label: 'TOPIK II (cấp 3–6)' }]} onChange={(paper) => set({ paper })} />
        <Segmented value={st.mode} options={MODES} onChange={(mode) => set({ mode })} />
        <Card>
          <div class="title-m">{f.title}</div>
          {f.sections.map((s) => (
            <div class="score-row" key={s.skill}><span>{SKILL[s.skill]}</span><span>{questionCount(s)} câu · {s.minutes} phút · {s.max} điểm</span></div>
          ))}
          <div class="small muted">Mốc đạt: {f.cuts.map(([l, c]) => `cấp ${l} từ ${c}`).join(', ')} (trên {f.total} điểm).</div>
          {best !== undefined && <div class="title-s accent-primary">Cao nhất: {best}/{f.total}</div>}
        </Card>
        <TtsWarning />
        <p class="small muted">
          {st.mode === 'SHORT' ? 'Đề ngắn để làm thử nhanh, không có phần Viết. Điểm được quy đổi nên chỉ để ước lượng.' : 'Số câu, thời gian và mốc điểm theo cấu trúc do NIIED công bố. Điểm nghe và đọc là quy đổi theo số câu đúng.'}
          {' '}Câu hỏi do app soạn, không phải đề đã thi; câu có tranh được thay bằng câu chữ. Phần nghe được phát tối đa {MAX_PLAYS} lần mỗi bài.
        </p>
        <Card onClick={() => nav.go('/topik/speaking')}><div class="row gap"><Mic size={20} /><div class="grow"><div class="title-s">TOPIK Nói</div><div class="small muted">6 câu, khoảng 15 phút</div></div><ChevronRight size={18} /></div></Card>
        <Card onClick={() => nav.go('/exam')}><div class="row gap"><ListChecks size={20} /><div class="grow"><div class="title-s">Kiểm tra theo cấp</div><div class="small muted">Bám sát từ vựng từng cấp trong app</div></div><ChevronRight size={18} /></div></Card>
      </Page>
    )
  }

  const quit = <Dialog title="Bỏ bài thi?" body="Bài đang làm sẽ bị xoá và không tính điểm." confirm="Bỏ bài" onConfirm={() => { stopSpeaking(); setAsk(''); set({ ...fresh(), paper: st.paper, mode: st.mode }) }} onCancel={() => setAsk('')} />
  const sec = f.sections[st.section]
  const items = st.items[st.section]

  if (st.phase === 'intro') {
    const begin = () => { setNow(Date.now()); set({ phase: 'run', at: 0, endsAt: Date.now() + sec.minutes * 60_000 }); window.scrollTo(0, 0) }
    return (
      <Page title={f.title} onBack={() => setAsk('quit')} footer={<button type="button" class="btn filled block lg" onClick={begin}>Bắt đầu phần {SKILL[sec.skill]}</button>}>
        <div class="result">
          <div class="label">Phần {st.section + 1}/{f.sections.length}</div>
          <div class="display accent-primary">{SKILL[sec.skill]}</div>
          <div class="title-m">{questionCount(sec)} câu · {sec.minutes} phút</div>
          <p class="center">
            {sec.skill === 'L' ? `Bấm Nghe để phát, mỗi bài tối đa ${MAX_PLAYS} lần. Đọc trước đáp án rồi hãy nghe.`
              : sec.skill === 'W' ? 'Viết bằng bàn phím tiếng Hàn. Cuối bài có bài mẫu để bạn tự chấm.'
                : 'Bạn có thể bỏ qua câu khó rồi quay lại trong lúc còn giờ.'}
          </p>
          <p class="center small muted">Hết giờ, app tự chuyển sang phần sau. Đồng hồ vẫn chạy khi bạn rời màn hình.</p>
        </div>
        {ask === 'quit' && quit}
      </Page>
    )
  }

  if (st.phase === 'result') return <Result st={st} scores={scores(st.marks)} set={set} record={record} onAgain={start} onExit={() => set({ ...fresh(), paper: st.paper, mode: st.mode })} />

  // ---------------------------------------------------------------- đang làm bài
  const left = Math.max(0, Math.ceil((st.endsAt - now) / 1000))
  const it = items[st.at]
  const mine = st.answers[st.section]
  /** Số của câu hỏi đầu tiên trong mục. */
  const numberOf = (i: number) => items.slice(0, i).reduce((n, x) => n + (x.qs.length || 1), 0) + 1
  // Một bài nghe hoặc bài đọc có thể kèm nhiều câu hỏi: ghi cả khoảng, ví dụ "9–10".
  const labelOf = (i: number) => { const n = numberOf(i), k = items[i].qs.length; return k > 1 ? `${n}–${n + k - 1}` : `${n}` }
  const first = numberOf(st.at)
  const missing = items.reduce((n, x, i) => n + (x.qs.length ? x.qs.filter((_, j) => (mine[i]?.[j] ?? -1) < 0).length : answered(x, undefined, st.texts) ? 0 : 1), 0)
  const last = st.at + 1 === items.length
  const pick = (j: number, k: number) => {
    const next = mine.slice()
    next[st.at] = it.qs.map((_, x) => (x === j ? k : next[st.at]?.[x] ?? -1))
    set({ answers: st.answers.map((a, i) => (i === st.section ? next : a)) })
  }
  return (
    <Page title={`Phần ${SKILL[sec.skill]}`} onBack={() => setAsk('quit')}
      right={<span role="timer" class={`title-m ${left < 60 ? 'accent-error' : ''}`} style={{ paddingRight: '12px' }}>{clock(left)}</span>}
      footer={(
        <div class="row gap">
          <button type="button" class="btn tonal" aria-label="Câu trước" disabled={st.at === 0} onClick={() => goto(st.at - 1)}><ChevronLeft size={20} /></button>
          <button type="button" class="btn filled grow" onClick={() => (last ? setAsk('submit') : goto(st.at + 1))}>{last ? 'Nộp phần này' : 'Câu tiếp'}</button>
          {!last && <button type="button" class="btn text" onClick={() => setAsk('submit')}>Nộp</button>}
        </div>
      )}>
      <div class="exam-head">
        <span class="title-s">Câu {it.qs.length > 1 ? `${first}–${first + it.qs.length - 1}` : first}/{questionCount(sec)}</span>
        <span class="label">{missing ? `Còn ${missing} câu chưa làm` : 'Đã làm hết'}</span>
      </div>
      <Progress value={(st.at + 1) / items.length} />
      <ItemView key={it.id} it={it} skill={sec.skill} answers={mine[st.at]} onPick={pick} plays={st.plays[it.id] ?? 0}
        onPlay={() => { speakDialogue(it.lines); set({ plays: { ...st.plays, [it.id]: (st.plays[it.id] ?? 0) + 1 } }) }}
        texts={st.texts} onText={(k, v) => set({ texts: { ...st.texts, [k]: v } })} />
      <nav class="exam-map" aria-label="Danh sách câu">
        {items.map((x, i) => (
          <button type="button" key={x.id} class={`${i === st.at ? 'now' : ''} ${answered(x, mine[i], st.texts) ? 'done' : ''}`} aria-label={`Câu ${labelOf(i)}${answered(x, mine[i], st.texts) ? ', đã làm' : ''}`} onClick={() => goto(i)}>{labelOf(i)}</button>
        ))}
      </nav>
      {ask === 'quit' && quit}
      {ask === 'submit' && <Dialog title={`Nộp phần ${SKILL[sec.skill]}?`} body={missing ? `Còn ${missing} câu chưa làm, sẽ tính là sai. Nộp rồi thì không quay lại được.` : 'Nộp rồi thì không quay lại phần này được.'} confirm="Nộp" onConfirm={endSection} onCancel={() => setAsk('')} />}
    </Page>
  )
}

interface ItemProps { it: Item; skill: Skill; answers?: number[]; onPick: (q: number, option: number) => void; plays: number; onPlay: () => void; texts: Record<string, string>; onText: (key: string, value: string) => void }
function ItemView({ it, skill, answers, onPick, plays, onPlay, texts, onText }: ItemProps) {
  const [ko, vi] = PROMPTS[`${skill}:${it.type}`] ?? ['', '']
  const len = WRITE_LENGTH[it.type]
  return (
    <div class="question">
      <div><div class="title-s" lang="ko">{ko}</div><div class="small muted">{vi}</div></div>
      {it.ins && <div class="passage exam-insert" lang="ko">{it.ins}</div>}
      {skill !== 'L' ? <Lines lines={it.lines} /> : canSpeak(...it.lines.map((l) => l[1])) ? (
        <button type="button" class="btn tonal block lg" disabled={plays >= MAX_PLAYS} onClick={onPlay}><Volume2 size={20} /> {plays >= MAX_PLAYS ? 'Đã nghe đủ số lần' : plays ? 'Nghe lại (lần cuối)' : 'Nghe'}</button>
      ) : <><p class="small muted">Chưa có âm thanh của bài này nên hiện lời thoại thay cho phần nghe.</p><Lines lines={it.lines} /></>}
      {it.qs.map((q, j) => (
        <div class="question" key={j}>
          {q.q && <div class="title-s" lang="ko">{it.qs.length > 1 ? `${j + 1}. ` : ''}<Rich text={q.q} /></div>}
          <div class={`options ${it.type === 'insert' ? 'four' : ''}`} role="radiogroup">
            {q.o.map((o, k) => <button type="button" key={o} role="radio" aria-checked={answers?.[j] === k} lang="ko" class={`option ${it.type === 'insert' ? '' : 'left'} ${answers?.[j] === k ? 'picked' : ''}`} onClick={() => onPick(j, k)}>{it.type !== 'insert' && <span class="muted">{'①②③④'[k]}</span>} {o}</button>)}
          </div>
        </div>
      ))}
      {!it.qs.length && (len ? (
        <label class="field">
          <span class="field-label">{charCount(texts[it.id] ?? '')} ký tự (cần {len[0]}–{len[1]})</span>
          <textarea class="text-input" lang="ko" rows={len[0] > 300 ? 14 : 8} value={texts[it.id] ?? ''} onInput={(e) => onText(`${it.id}`, e.currentTarget.value)} />
        </label>
      ) : parts(it).map((k, i) => (
        <label class="field" key={k}><span class="field-label">{'㉠㉡'[i]}</span><textarea class="text-input" lang="ko" rows={2} value={texts[k] ?? ''} onInput={(e) => onText(k, e.currentTarget.value)} /></label>
      )))}
    </div>
  )
}

type Score = { right: number; total: number; score: number; max: number; skill: Skill; done: boolean }
function Result({ st, scores, set, record, onAgain, onExit }: { st: State; scores: Score[]; set: (p: Partial<State>) => void; record: (m: Record<number, number>) => void; onAgain: () => void; onExit: () => void }) {
  const f = FORMATS[st.paper][st.mode]
  const [all, setAll] = useState(false)
  const counted = scores.filter((s) => s.done)
  const { total, level } = achieved(f, counted.reduce((n, s) => n + s.score, 0), counted.reduce((n, s) => n + s.max, 0))
  const partial = counted.length < scores.length
  const w = f.sections.findIndex((s) => s.skill === 'W')
  const next = f.cuts.find(([l]) => l > level)
  const wrongOf = (i: number) => st.items[i].map((it, k) => ({ it, a: st.answers[i][k] ?? [] })).filter(({ it, a }) => all || it.qs.some((q, j) => a[j] !== q.a))
  return (
    <Page title="Kết quả" onBack={onExit} footer={<div class="row gap"><button type="button" class="btn outlined grow" onClick={onExit}>Xong</button><button type="button" class="btn filled grow" onClick={onAgain}>Làm đề mới</button></div>}>
      <div class="result">
        <ResultHero right={total} total={f.total} title={`${level ? `Tương đương TOPIK cấp ${level}` : `Chưa đạt cấp ${f.cuts[0][0]}`}${partial ? ' (tạm tính)' : ''}`} />
        {next && <div class="small muted center">Cần {next[1]} điểm để đạt cấp {next[0]}, còn thiếu {next[1] - total}.</div>}
        {st.mode === 'SHORT' && <div class="small muted center">Đề ngắn chỉ để ước lượng.</div>}
      </div>
      <Card>
        {scores.map((s) => (
          <div class="score-row" key={s.skill}><span>{SKILL[s.skill]}{s.total > 0 && <span class="small muted"> · đúng {s.right}/{s.total}</span>}</span><b>{s.done ? `${s.score}/${s.max}` : 'Chưa chấm'}</b></div>
        ))}
      </Card>
      {w >= 0 && (
        <>
          <h2 class="title-l">Tự chấm bài viết</h2>
          <p class="small muted">So bài của bạn với bài mẫu: đủ ý, đúng ngữ pháp, đúng độ dài, dùng đuôi câu văn viết. App không chấm tự động được phần này.</p>
          {st.items[w].map((it, i) => {
            const max = f.sections[w].points![i]
            const len = WRITE_LENGTH[it.type]
            const text = parts(it).map((k, n) => (len ? '' : '㉠㉡'[n] + ' ') + (st.texts[k]?.trim() || '(bỏ trống)')).join('\n')
            return (
              <Card key={it.id}>
                <Lines lines={it.lines} />
                <div class="label">Bài của bạn{len && ` · ${charCount(st.texts[it.id] ?? '')} ký tự`}</div>
                <div class="pre" lang="ko">{text}</div>
                <div class="label">Bài mẫu</div>
                <div class="pre" lang="ko">{it.model}</div>
                <div class="small muted">{it.note}</div>
                <div class="row between"><span class="title-s">Điểm tự chấm</span><MarkZero show={st.marks[it.id] === undefined} onClick={() => set({ marks: { ...st.marks, [it.id]: 0 }, saved: false })} /><b>{st.marks[it.id] ?? '–'}/{max}</b></div>
                <Slider label={`Điểm câu viết ${i + 1}`} min={0} max={max} step={1} value={st.marks[it.id] ?? 0} onInput={(v) => set({ marks: { ...st.marks, [it.id]: v }, saved: false })} />
              </Card>
            )
          })}
          <button type="button" class="btn filled block" disabled={st.saved || partial} onClick={() => { record(st.marks); set({ saved: true }); window.scrollTo(0, 0) }}>{st.saved ? 'Đã lưu điểm' : partial ? 'Chấm hết các câu để lưu điểm' : 'Lưu điểm'}</button>
        </>
      )}
      <div class="row between"><h2 class="title-l">Xem lại</h2><Chip selected={all} onClick={() => setAll(!all)}>Hiện cả câu đúng</Chip></div>
      {f.sections.map((s, i) => s.skill !== 'W' && (
        <section key={s.skill} class="question">
          <div class="title-s">{SKILL[s.skill]}</div>
          {wrongOf(i).length === 0 && <p class="muted">Không sai câu nào.</p>}
          {wrongOf(i).map(({ it, a }) => (
            <Card key={it.id}>
              <div class="small muted">{PROMPTS[`${s.skill}:${it.type}`]?.[1]}</div>
              {it.ins && <div class="passage exam-insert" lang="ko">{it.ins}</div>}
              <Lines lines={it.lines} />
              {s.skill === 'L' && canSpeak(...it.lines.map((l) => l[1])) && <button type="button" class="btn text sm" onClick={() => speakDialogue(it.lines)}><Volume2 size={16} /> Nghe lại</button>}
              {it.qs.map((q, j) => (
                <div key={j} class="exam-review">
                  {q.q && <div class="title-s" lang="ko">{q.q}</div>}
                  {a[j] !== q.a && <div class="accent-error" lang="ko"><X class="mark" size={16} aria-label="Bạn chọn" /> {a[j] >= 0 ? q.o[a[j]] : 'Bỏ trống'}</div>}
                  <div class="accent-ok" lang="ko"><Check class="mark" size={16} aria-label="Đáp án" /> {q.o[q.a]}</div>
                </div>
              ))}
              <div class="small">{it.note}</div>
            </Card>
          ))}
        </section>
      ))}
    </Page>
  )
}
