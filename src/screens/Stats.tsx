import { useMemo } from 'preact/hooks'
import { BookOpen, Brain, ChevronRight, Drama, FileText, Flame, MessagesSquare, Network, TriangleAlert, Trophy } from 'lucide-preact'
import { STATE_LEARNING, STATE_RELEARNING, STATE_REVIEW } from '../data/fsrs'
import { content } from '../data/content'
import * as R from '../data/repo'
import { flags, userVersion } from '../data/user'
import { settings } from '../data/settings'
import { Card, Page, Progress } from '../ui/components'
import { FoldCard, useFolds } from '../ui/groups'
import { nav } from '../ui/router'

interface Badge { icon: typeof Flame; unit: string; title: string; desc: string; value: number; goal: number }

/** Huy hiệu tính từ dữ liệu sẵn có. */
function achievements(words: number, mature: number, streak: number, grammar: number, readings: number, phrases: number, dialogues: number, examPassed: number[]): Badge[] {
  return [
    ...[10, 100, 500, 1000, 3000, 6000, 10000].map((g) => ({ icon: BookOpen, unit: 'từ', title: `Học ${g} từ`, desc: `Đã học ${words}/${g} từ`, value: words, goal: g })),
    ...[100, 1000, 3000].map((g) => ({ icon: Brain, unit: 'thuộc', title: `Thuộc ${g} từ`, desc: `Từ ở trạng thái ôn tập: ${mature}/${g}`, value: mature, goal: g })),
    ...[3, 7, 30, 100, 365].map((g) => ({ icon: Flame, unit: 'ngày', title: `Chuỗi ${g} ngày`, desc: `Chuỗi hiện tại: ${streak}/${g} ngày`, value: streak, goal: g })),
    ...[10, 50, 100, R.grammarList().length].map((g) => ({ icon: Network, unit: 'ngữ pháp', title: `${g} bài ngữ pháp`, desc: `Đã xong ${grammar}/${g}`, value: grammar, goal: g })),
    ...[5, 25, 70, content.readingsAll().length].map((g) => ({ icon: FileText, unit: 'bài đọc', title: `${g} bài đọc`, desc: `Đã xong ${readings}/${g}`, value: readings, goal: g })),
    ...[5, 15, 30, R.situations().length].map((g) => ({ icon: MessagesSquare, unit: 'tình huống', title: `${g} tình huống giao tiếp`, desc: `Đã xong ${phrases}/${g}`, value: phrases, goal: g })),
    ...[5, 20, R.situations().length].map((g) => ({ icon: Drama, unit: 'đóng vai', title: `Đóng vai ${g} hội thoại`, desc: `Đã xong ${dialogues}/${g}`, value: dialogues, goal: g })),
    ...R.LEVELS.map((l) => {
      const ok = examPassed.includes(l)
      return { icon: Trophy, unit: '', title: `Đậu thi thử ${R.levelName(l)}`, desc: ok ? 'Đạt từ 60 điểm' : 'Chưa đạt', value: ok ? 1 : 0, goal: 1 }
    }),
  ]
}

/** Lời khuyên theo tỉ lệ nhớ thực tế so với mức mong muốn. */
export function retentionAdvice(total: number, passed: number, target: number) {
  if (total < 30) return `Tỉ lệ nhớ thực tế: cần ít nhất 30 lượt ôn từ đã thuộc để đánh giá (hiện có ${total}). Mục tiêu: ${target}%.`
  const r = Math.floor((passed * 100) / total)
  return `Tỉ lệ nhớ thực tế 30 ngày: ${r}% (mục tiêu ${target}%). ` + (
    r < target - 5 ? 'Thấp hơn mục tiêu — nên giảm số từ mới mỗi ngày và ôn đều đặn hơn.'
      : r > target + 4 ? 'Cao hơn mục tiêu — bạn có thể tăng số từ mới mỗi ngày.'
        : 'Đúng nhịp, cứ giữ như hiện tại.')
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <Card class="stat-tile">
      <div class="stat-value">{value}</div>
      <div class="small">{label}</div>
    </Card>
  )
}

export function Stats() {
  const v = userVersion.value
  const folds = useFolds('stats', () => ['days', 'levels'])
  const data = useMemo(() => {
    const states = R.stateCounts()
    const days = R.dayCounts(30)
    const values: { day: string; total: number; correct: number }[] = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = R.dayString(d)
      values.push({ day: key, ...(days.get(key) ?? { total: 0, correct: 0 }) })
    }
    return { states, values, levels: R.levelProgress(), forecast: R.forecast(14), streak: R.streak(), ret: R.retention(), leeches: R.leeches().length }
  }, [v])

  const total = data.states.reduce((a, b) => a + b, 0)
  const mature = data.states[STATE_REVIEW]
  const learning = data.states[STATE_LEARNING] + data.states[STATE_RELEARNING]
  const target = Math.round(settings.value.retention * 100)
  const reviews30 = data.values.reduce((s, d) => s + d.total, 0)
  const correct30 = data.values.reduce((s, d) => s + d.correct, 0)
  const maxDay = Math.max(1, ...data.values.map((d) => d.total))
  const maxF = Math.max(1, ...data.forecast)

  return (
    <Page title="Thống kê">
      <div class="grid2">
        <Tile value={String(data.streak)} label="ngày liên tiếp" />
        <Tile value={String(total)} label="từ đã học" />
        <Tile value={String(mature)} label="đã thuộc (ôn tập)" />
        <Tile value={data.ret.total ? `${Math.floor((data.ret.passed * 100) / data.ret.total)}%` : '—'} label="tỉ lệ nhớ (30 ngày)" />
      </div>
      {learning > 0 && <div class="small">Đang học: {learning} từ</div>}
      <Card><div>{retentionAdvice(data.ret.total, data.ret.passed, target)}</div></Card>
      {data.leeches > 0 && (
        <Card onClick={() => nav.go('/leeches')}>
          <div class="row gap"><span class="icon-circle gold"><TriangleAlert size={20} /></span><div class="grow"><div class="title-s">{data.leeches} từ hay quên</div><div class="small muted">Xem danh sách, ôn riêng hoặc tạm ẩn</div></div><ChevronRight size={20} /></div>
        </Card>
      )}

      <h2 class="section-title">Thành tích</h2>
      {(() => {
        const keys = [...flags.keys()]
        const passed = R.LEVELS.filter((l) => (flags.get(R.examFlag(l)) ?? -1) >= 60)
        const badges = achievements(total, mature, data.streak, keys.filter((k) => k.startsWith('g:')).length, keys.filter((k) => k.startsWith('r:')).length, keys.filter((k) => k.startsWith('p:')).length, keys.filter((k) => k.startsWith('dl:')).length, passed)
        const got = badges.filter((b) => b.value >= b.goal)
        const rest = badges.filter((b) => b.value < b.goal)
        // Gần đạt nhất lên trước: mục tiêu trong tầm tay mới kéo mình học tiếp.
        const near = [...rest].sort((a, b) => b.value / b.goal - a.value / a.goal).slice(0, 3)
        const row = (b: Badge) => (
          <div class="badge-row" key={b.title}>
            <span class="icon-circle"><b.icon size={20} /></span>
            <div class="grow">
              <div class="title-s">{b.title}</div>
              <div class="small muted">{b.desc}</div>
              <Progress value={b.value / b.goal} />
            </div>
          </div>
        )
        return (
          <>
            {got.length > 0 && (
              <Card>
                <div class="label">Đã nhận {got.length}/{badges.length} huy hiệu</div>
                <div class="seals mt12">
                  {got.map((b) => <div class="seal" key={b.title} title={b.title}><span><b.icon size={22} /></span>{b.unit ? `${b.goal} ${b.unit}` : b.title.replace('Đậu thi thử ', '')}</div>)}
                </div>
              </Card>
            )}
            {near.length > 0 && <Card><div class="label">Sắp đạt</div>{near.map(row)}</Card>}
            {rest.length > near.length && (
              <details class="card">
                <summary class="title-s">Các huy hiệu còn lại ({rest.length - near.length})</summary>
                {rest.filter((b) => !near.includes(b)).map(row)}
              </details>
            )}
          </>
        )
      })()}

      <FoldCard pad title="Lượt ôn 30 ngày qua" sub={`${reviews30} lượt, nhớ đúng ${correct30}`} on={folds.has('days')} onToggle={() => folds.toggle('days')}>{() => <>
        <div class="bars" role="img" aria-label={`Tổng ${reviews30} lượt ôn trong 30 ngày, nhớ đúng ${correct30}`}>
          {data.values.map((d) => (
            <div class="bar-col" key={d.day} title={`${d.day}: ${d.total} lượt, nhớ ${d.correct}`}>
              <div class="bar miss" style={{ height: `${((d.total - d.correct) / maxDay) * 100}%` }} />
              <div class="bar ok" style={{ height: `${(d.correct / maxDay) * 100}%` }} />
            </div>
          ))}
        </div>
        <div class="row between tiny mt8"><span>30 ngày trước</span><span>Hôm nay</span></div>
        <div class="row gap tiny mt8"><span class="legend ok" /> Nhớ <span class="legend miss" /> Quên</div>
      </>}</FoldCard>

      <FoldCard pad title="Dự báo 14 ngày tới" sub={`${data.forecast.reduce((a, b) => a + b, 0)} lượt ôn`} on={folds.has('next')} onToggle={() => folds.toggle('next')}>{() => <>
        <div class="bars short" role="img" aria-label={`Tổng ${data.forecast.reduce((a, b) => a + b, 0)} lượt trong 14 ngày tới`}>
          {data.forecast.map((n, i) => (
            <div class="bar-col" key={i} title={`${n} từ`}><div class="bar primary" style={{ height: `${(n / maxF) * 100}%` }} /></div>
          ))}
        </div>
        <div class="row between tiny mt8"><span>Ngày mai</span><span>Tổng: {data.forecast.reduce((a, b) => a + b, 0)} lượt</span></div>
      </>}</FoldCard>

      <FoldCard pad title="Tiến độ theo cấp" sub={'Số từ đã học của từng cấp TOPIK'} on={folds.has('levels')} onToggle={() => folds.toggle('levels')}>{() => <>
        {data.levels.map((lp) => (
          <div class="row gap level-row" key={lp.level}>
            <span class="title-s level-label">{R.levelName(lp.level)}</span>
            <div class="grow">
              <Progress value={lp.learned / Math.max(1, lp.total)} />
              <div class="tiny">{lp.learned}/{lp.total} từ</div>
            </div>
          </div>
        ))}
      </>}</FoldCard>
    </Page>
  )
}
