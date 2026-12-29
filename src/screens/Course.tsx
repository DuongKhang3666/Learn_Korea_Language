import { useEffect, useRef, useState } from 'preact/hooks'
import { BookOpen, Check, ChevronDown, FileText, Languages, Network, Trophy } from 'lucide-preact'
import { groupInOrder, unitFamily } from '../data/folds'
import * as R from '../data/repo'
import { settings, updateSettings } from '../data/settings'
import { flags, userVersion } from '../data/user'
import { Card, Collapse, Progress, toast } from '../ui/components'
import { nav } from '../ui/router'

const LEVEL_DESC: Record<number, [string, string]> = {
  1: ['Sơ cấp', 'Chào hỏi, số đếm, gia đình, ăn uống, đi lại'],
  2: ['Sơ cấp', 'Sinh hoạt hằng ngày, mua sắm, công sở'],
  3: ['Trung cấp', 'Trao đổi chủ đề quen thuộc, đọc tin ngắn'],
  4: ['Trung cấp', 'Phim, báo, công việc, quan hệ xã hội'],
  5: ['Cao cấp', 'Thảo luận, văn bản chuyên môn'],
  6: ['Cao cấp', 'Học thuật, thời sự, văn chương'],
}

/** Cấp đang xem và các chặng đang mở, giữ khi rời màn hình. */
let shownLevel: number | null = null
const opened = new Map<string, boolean>()

export function Course() {
  userVersion.value
  const next = R.nextItem()
  const [level, setLevel] = useState(shownLevel ?? next?.level ?? 1)
  const [, redraw] = useState(0)
  const current = useRef<HTMLButtonElement>(null)
  const pick = (l: number) => { shownLevel = l; setLevel(l) }

  const units = R.units(level)
  const items = units.flatMap((u) => u.items)
  const count = (kind: R.PathItem['kind']) => {
    const list = items.filter((p) => p.kind === kind)
    return `${list.filter(R.isDone).length}/${list.length}`
  }
  const done = items.filter(R.isDone).length

  // Mở màn hình ở đúng chỗ đang học.
  useEffect(() => { requestAnimationFrame(() => { if (window.scrollY === 0) current.current?.scrollIntoView({ block: 'center' }) }) }, [])

  const unitCard = (u: R.Unit) => {
    const k = `${level}-${u.index}`
    const n = u.items.filter(R.isDone).length
    const full = n === u.items.length
    const topics = [...new Set(u.items.flatMap((p) => (p.kind === 'vocab' ? [p.title || p.preview.split(' · ')[0]] : [])))]
    const here = !!next && u.items.includes(next)
    const open = opened.get(k) ?? (here || (u.index === 0 && next?.level !== level))
    return (
      <section class={`card unit ${here ? 'here' : ''}`} key={k}>
        <button type="button" class="unit-head" aria-expanded={open} onClick={() => { opened.set(k, !open); redraw((x) => x + 1) }}>
          <span class={`unit-no ${full ? 'done' : ''}`} style={{ '--p': n / u.items.length }}>{full ? <Check size={20} /> : u.index + 1}</span>
          <span class="grow">
            <span class="title-m block">Chặng {u.index + 1}</span>
            {topics.length > 0 && <span class="small ellipsis block">{topics.join(', ')}</span>}
            <span class="small muted">Bài {u.from}–{u.to}{n > 0 && ` · xong ${n}/${u.items.length}`}</span>
          </span>
          <ChevronDown size={22} />
        </button>
        <Collapse open={open}>{() => (
          <div class="path">
            {u.items.map((p) => {
              const isDone = R.isDone(p)
              const isNext = next === p
              return (
                <button type="button" key={R.itemKey(p)} ref={isNext ? current : undefined} class={`path-row is-${p.kind} ${isDone ? 'done' : ''} ${isNext ? 'next' : ''}`} onClick={() => nav.go(R.itemRoute(p))}>
                  <span class="node">{isDone ? <Check size={18} aria-label="Đã học" /> : p.kind === 'grammar' ? <Network size={18} /> : p.kind === 'reading' ? <FileText size={18} /> : <BookOpen size={18} />}</span>
                  <span class="grow">
                    <span class="path-kind">{p.kind === 'vocab' ? `Bài ${p.lesson} · ${p.wordCount} từ` : p.kind === 'grammar' ? 'Ngữ pháp' : 'Bài đọc'}</span>
                    <span class="title-s block">{p.kind === 'vocab' ? p.title || <span lang="ko">{p.preview}</span> : p.title}</span>
                    {p.kind === 'vocab' && p.title && <span class="small muted ellipsis block" lang="ko">{p.preview}</span>}
                  </span>
                  {isNext && <span class="btn gold sm">Học</span>}
                </button>
              )
            })}
          </div>
        )}</Collapse>
      </section>
    )
  }

  return (
    <main class="page-body tab-page">
      <h1 class="headline">Lộ trình</h1>
      <div class="level-tabs" role="tablist" aria-label="Cấp TOPIK">
        {R.LEVELS.map((l) => (
          <button type="button" role="tab" key={l} aria-selected={l === level} class={l === level ? 'on' : ''} onClick={() => pick(l)}>
            <span class="tiny">TOPIK</span><b>{l}</b>
          </button>
        ))}
      </div>

      <Card tone="primary">
        <div class="row between">
          <div class="title-m">{LEVEL_DESC[level][0]}</div>
          <b>{Math.floor((done * 100) / Math.max(1, items.length))}%</b>
        </div>
        <div class="small">{LEVEL_DESC[level][1]}</div>
        <Progress value={done / Math.max(1, items.length)} />
        <div class="small">{count('vocab')} bài từ vựng · {count('grammar')} ngữ pháp · {count('reading')} bài đọc</div>
        <div class="row gap wrap-row">
          <button type="button" class="btn sm on-primary" onClick={() => nav.go(`/exam?level=${level}`)}><Trophy size={16} /> Kiểm tra</button>
          {next && next.level !== level && (
            <button type="button" class="btn sm on-primary" onClick={() => { updateSettings({ startLevel: level }); toast(`Bài tiếp theo sẽ lấy từ TOPIK ${level}`) }}>Học từ cấp này</button>
          )}
          {settings.value.startLevel === 0 && level === 1 && done === 0 && (
            <button type="button" class="btn sm on-primary" onClick={() => nav.go('/placement')}>Kiểm tra trình độ</button>
          )}
        </div>
      </Card>

      {level === 1 && (
        <Card onClick={() => nav.go('/hangul')}>
          <div class="row gap">
            <span class="icon-circle"><Languages size={20} /></span>
            <div class="grow">
              <div class="title-m">Nhập môn: bảng chữ Hangul</div>
              <div class="small muted">Nguyên âm, phụ âm, ghép chữ, patchim, quy tắc đọc</div>
            </div>
            {flags.has('hangul_done') && <Check class="accent" aria-label="Đã học" />}
          </div>
        </Card>
      )}

      {groupInOrder(units, (u) => unitFamily(u.index + 1, units.length)).map(([family, us]) => {
        if (!family) return us.map(unitCard)
        const k = `${level}:${family}`
        const all = us.flatMap((u) => u.items)
        const n = all.filter(R.isDone).length
        const open = opened.get(k) ?? (next?.level === level ? all.includes(next) : us[0].index === 0)
        return (
          <section class="unit-block" key={k}>
            <button type="button" class="card unit-block-head" aria-expanded={open} onClick={() => { opened.set(k, !open); redraw((x) => x + 1) }}>
              <span class="grow">
                <span class="title-m block">{family}</span>
                <span class="small muted block">Bài {us[0].from}–{us[us.length - 1].to}{n > 0 && `, xong ${n}/${all.length}`}</span>
              </span>
              {n === all.length && <Check size={20} class="accent" aria-label="Đã xong hết" />}
              <ChevronDown size={22} class="turn" />
            </button>
            <Collapse open={open}>{() => <div class="unit-block-body">{us.map(unitCard)}</div>}</Collapse>
          </section>
        )
      })}
    </main>
  )
}
