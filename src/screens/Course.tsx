import { useState } from 'preact/hooks'
import { Check, ChevronDown, ChevronUp, Languages } from 'lucide-preact'
import * as R from '../data/repo'
import { flags, userVersion } from '../data/user'
import { Card, Progress } from '../ui/components'
import { nav } from '../ui/router'

const LEVEL_DESC: Record<number, string> = {
  1: 'Sơ cấp · chào hỏi, số đếm, gia đình, ăn uống, đi lại',
  2: 'Sơ cấp · sinh hoạt hằng ngày, mua sắm, công sở',
  3: 'Trung cấp · trao đổi chủ đề quen thuộc, đọc tin ngắn',
  4: 'Trung cấp · phim, báo, công việc, quan hệ xã hội',
  5: 'Cao cấp · thảo luận, văn bản chuyên môn',
  6: 'Cao cấp · học thuật, thời sự, văn chương',
}

let openLevel: number | null = null

export function Course() {
  userVersion.value
  const path = R.path()
  const next = R.nextItem()
  const [expanded, setExpanded] = useState<number | null>(openLevel ?? next?.level ?? 1)
  const toggle = (level: number) => {
    const v = expanded === level ? null : level
    openLevel = v
    setExpanded(v)
  }
  const levels = [...new Set(path.map((p) => p.level))].sort((a, b) => a - b)
  const vocab = path.filter((p) => p.kind === 'vocab')
  const words = vocab.reduce((s, p) => s + (p.kind === 'vocab' ? p.wordCount : 0), 0)

  return (
    <main class="page-body tab-page">
      <h1 class="headline">Lộ trình học</h1>
      <div class="muted">Theo cấp TOPIK 1 → 6 · {words.toLocaleString('vi-VN')} từ · {vocab.length} bài từ vựng · {path.filter((p) => p.kind === 'grammar').length} bài ngữ pháp · {path.filter((p) => p.kind === 'reading').length} bài đọc</div>

      <Card onClick={() => nav.go('/hangul')}>
        <div class="row gap">
          <span class="icon-circle tertiary"><Languages size={20} /></span>
          <div class="grow">
            <div class="title-m">Nhập môn: bảng chữ Hangul</div>
            <div class="small">Nguyên âm, phụ âm, ghép chữ, patchim, quy tắc đọc</div>
          </div>
          {flags.has('hangul_done') && <Check class="accent" aria-label="Đã học" />}
        </div>
      </Card>

      {levels.map((level) => {
        const items = path.filter((p) => p.level === level)
        const ls = items.filter((p) => p.kind === 'vocab')
        const gs = items.filter((p) => p.kind === 'grammar')
        const rs = items.filter((p) => p.kind === 'reading')
        const done = ls.filter(R.isDone).length
        const open = expanded === level
        return (
          <section class="card level-card" key={level}>
            <button type="button" class="level-head" aria-expanded={open} onClick={() => toggle(level)}>
              <div class="grow">
                <div class="level-name">{R.levelName(level)}</div>
                <div class="small">{LEVEL_DESC[level]}</div>
                <Progress value={ls.length ? done / ls.length : 0} />
                <div class="label">
                  {done}/{ls.length} bài · {ls.reduce((s, p) => s + (p.kind === 'vocab' ? p.wordCount : 0), 0)} từ · {gs.filter(R.isDone).length}/{gs.length} ngữ pháp · {rs.filter(R.isDone).length}/{rs.length} bài đọc
                </div>
              </div>
              {open ? <ChevronUp /> : <ChevronDown />}
            </button>
            {open && (
              <div class="bubbles">
                {items.map((p) => {
                  const isDone = R.isDone(p)
                  const isNext = next === p
                  const label = p.kind === 'vocab' ? String(p.lesson) : p.kind === 'grammar' ? '문법' : '읽기'
                  const name = p.kind === 'vocab' ? `Bài ${p.lesson}${p.title ? ': ' + p.title : ''}` : p.kind === 'grammar' ? `Ngữ pháp: ${p.title}` : `Bài đọc: ${p.title}`
                  return (
                    <button
                      type="button"
                      key={R.itemKey(p)}
                      class={`bubble ${isDone ? 'done' : isNext ? 'next' : p.kind === 'vocab' ? '' : `for-${p.kind}`}`}
                      aria-label={name + (isDone ? ' (đã học)' : '')}
                      title={p.title || undefined}
                      onClick={() => nav.go(R.itemRoute(p))}
                    >
                      {isDone ? <Check size={20} /> : label}
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </main>
  )
}
