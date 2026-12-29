import { useEffect, useMemo } from 'preact/hooks'
import { content, type Reading } from '../data/content'
import * as R from '../data/repo'
import { PASS } from '../data/sets'
import { stopSpeaking } from '../data/tts'
import { flags, userVersion } from '../data/user'
import { Card, EmptyState, Page, Progress, TtsWarning } from '../ui/components'
import { FoldGroups, Tick } from '../ui/groups'
import { LevelChips, useLevel } from '../ui/level'
import { nav } from '../ui/router'
import { Drill, sentenceDrill, type DrillQ } from './Drill'
import { readingGroups } from './Reading'
import { passageQuestions, rowQuestion } from './sentences'

/** Nghe đoạn văn: nghe cả bài đọc khi chưa thấy chữ rồi trả lời. Cờ "nd:<id bài đọc>" = phần trăm cao nhất. */

const flagOf = (id: number) => `nd:${id}`
const passed = (r: { id: number }) => (flags.get(flagOf(r.id)) ?? -1) >= PASS

export function ListenList() {
  userVersion.value
  const all = useMemo(() => content.readingsAll(), [])
  const [level, setLevel] = useLevel()
  const rows = all.filter((r) => r.level === level)
  const groups = useMemo(() => readingGroups(rows), [level])
  const done = rows.filter(passed).length
  const next = rows.find((r) => !passed(r))
  return (
    <Page title="Nghe đoạn văn">
      <p class="muted">Nghe cả đoạn khi chưa thấy chữ, trả lời câu hỏi, rồi nghe lại từng câu. Từ {PASS}% là đạt.</p>
      <TtsWarning />
      <LevelChips value={level} onChange={setLevel} />
      <Card tone="secondary">
        <div class="title-m">{R.levelName(level)}: đã đạt {done}/{rows.length} bài</div>
        <Progress value={done / Math.max(1, rows.length)} />
        {next && <button type="button" class="btn filled block" onClick={() => nav.go(`/listen/${next.id}`)}>Nghe: {next.title}</button>}
      </Card>
      <FoldGroups key={level} store={`listen-${level}`} open={groups.find((g) => next && g.rows.includes(next))?.key} groups={groups.map((g) => ({
        key: g.key, title: g.title, mark: g.mark, total: g.rows.length, done: g.rows.filter(passed).length,
        body: () => g.rows.map((r) => {
          const best = flags.get(flagOf(r.id))
          return (
            <button type="button" class="list-row" key={r.id} onClick={() => nav.go(`/listen/${r.id}`)}>
              <span class="grow"><span class="title-m block">{r.title}</span><span class="small muted block">{best === undefined ? 'Chưa nghe' : `Cao nhất ${best}%`}</span></span>
              <Tick id={flagOf(r.id)} done={passed(r)} label="Đã đạt" />
            </button>
          )
        }),
      }))} />
    </Page>
  )
}

/** Câu hỏi về cả đoạn (chỉ câu cuối mới hiện chữ), sau đó nghe riêng tối đa 4 câu của đoạn. */
function questionsOf(r: Reading): DrillQ[] {
  const whole = passageQuestions(r, 'PASSAGE_LISTEN')
  const vi = whole[0]?.vi.split('\n') ?? []
  const lines = (whole[0]?.passage ?? []).map(([, ko], i) => ({ ko, vi: vi[i] ?? '', level: r.level })).filter((l) => l.vi)
  return [
    ...whole.map((q, i) => ({ ...q, hidden: i + 1 < whole.length })),
    ...R.shuffle(lines).flatMap((l) => rowQuestion(l, 'LISTEN', lines) ?? []).slice(0, 4),
  ].map((q) => sentenceDrill(q))
}

export function ListenRun({ id }: { id: number }) {
  useEffect(() => stopSpeaking, [])
  const r = useMemo(() => content.reading(id), [id])
  const next = useMemo(() => {
    const list = r ? content.readingsAll().filter((x) => x.level === r.level) : []
    return list[list.findIndex((x) => x.id === id) + 1]
  }, [id])
  if (!r) return <Page title="Nghe đoạn văn"><EmptyState title="Không có bài này" body="Hãy chọn bài khác trong danh sách." /></Page>
  return (
    <Drill id={`listen-${id}`} title={r.title} make={() => questionsOf(r)} scored onDone={(p) => R.saveBest(flagOf(id), p)}
      next={next && { label: `Bài tiếp: ${next.title}`, go: () => nav.replace(`/listen/${next.id}`) }} />
  )
}
