import { useEffect, useMemo, useState } from 'preact/hooks'
import { Check, ChevronDown } from 'lucide-preact'
import { compose, isSyllable, romanize, toJamo, VOWELS } from '../data/hangul'
import * as R from '../data/repo'
import { JAMO_GROUPS, strokesOf } from '../data/strokes'
import { userVersion } from '../data/user'
import { Card, Chip, EmptyState, Page, Progress, Segmented, SpeakButton, Switch } from '../ui/components'
import { nav, useKept } from '../ui/router'
import { StrokeAnimation, StrokeQuiz } from './strokes'

/**
 * Luyện viết: /writing/ là mục lục chữ (chữ cái, theo bài TOPIK, từ đã học, đã luyện);
 * /writing/<chữ> là phần xem thứ tự nét / tự viết.
 */
export function Writing({ initial }: { initial: string }) {
  return initial.trim() ? <Practice text={initial} /> : <WritingIndex />
}

function SearchForm({ initial = '' }: { initial?: string }) {
  const [input, setInput] = useState(initial)
  return (
    <form class="row gap" onSubmit={(e) => { e.preventDefault(); if (input.trim()) nav.go(`/writing/${input.trim()}`) }}>
      <input class="input grow" lang="ko" value={input} placeholder="Nhập từ muốn luyện viết" aria-label="Từ muốn luyện viết"
        onInput={(e) => setInput((e.target as HTMLInputElement).value)} />
      <button type="submit" class="btn filled" disabled={!input.trim()}>Luyện</button>
    </form>
  )
}

// ---------------------------------------------------------------- mục lục

const TABS = ['Chữ cái', 'Theo bài TOPIK', 'Từ đã học', 'Đã luyện']
const JAMO_INDEX: { title: string; chars: R.WritingChar[] }[] = JAMO_GROUPS.map((g) => ({
  title: g.title, chars: g.list.map((ch) => ({ ch, rom: jamoSound(ch), level: 0, lesson: 0 })),
}))
const ALL_JAMO = JAMO_INDEX.flatMap((g) => g.chars)

/** Âm của một chữ cái: ghép vào âm tiết mẫu (ㄱ → 가, ㅏ → 아). */
function jamoSyllable(ch: string) {
  const vowel = VOWELS.includes(ch)
  return vowel ? compose('ㅇ', ch) : compose(ch, 'ㅏ')
}
function jamoSound(ch: string) {
  const rom = romanize(jamoSyllable(ch))
  return VOWELS.includes(ch) ? rom : ch === 'ㅇ' ? 'ng' : rom.replace(/a$/, '')
}

function groupBy<T, K>(list: T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const x of list) {
    const k = key(x)
    const arr = m.get(k)
    if (arr) arr.push(x)
    else m.set(k, [x])
  }
  return m
}

type IndexState = { tab: number; open: string[] | null; scroll: number }

function WritingIndex() {
  const v = userVersion.value
  const index = useMemo(() => R.writingIndex(), [])
  const practiced = useMemo(() => R.practicedChars(), [v])
  const learned = useMemo(() => new Set(R.learnedChars()), [v])
  const firstTodo = [...ALL_JAMO, ...index].find((c) => !practiced.has(c.ch))
  const [st, set] = useKept<IndexState>('writing-index', () => ({ tab: 0, open: null, scroll: 0 }))
  // Mặc định mở cấp đang học dở.
  const open = new Set(st.open ?? [`L${index.find((c) => !practiced.has(c.ch))?.level ?? 1}`])
  const toggle = (k: string) => {
    if (open.has(k)) open.delete(k)
    else open.add(k)
    set({ open: [...open] })
  }
  const pick = (ch: string) => { st.scroll = window.scrollY; nav.go(`/writing/${ch}`) }

  // Quay lại từ một chữ: trở về đúng chỗ đang xem.
  useEffect(() => { if (st.scroll) requestAnimationFrame(() => window.scrollTo(0, st.scroll)) }, [])

  const total = ALL_JAMO.length + index.length
  const done = [...ALL_JAMO, ...index].filter((c) => practiced.has(c.ch)).length

  return (
    <Page title="Luyện viết">
      <SearchForm />
      <Card tone="primary">
        <div class="title-m">Đã luyện {done} / {total} chữ</div>
        <Progress value={done / Math.max(1, total)} />
        <p class="small">40 chữ cái trước, rồi đến các âm tiết theo lần đầu xuất hiện trong lộ trình TOPIK 1–2. Tự viết xong một chữ sẽ được đánh dấu <Check class="mark" size={16} aria-label="tích" />.</p>
        {firstTodo && (
          <button type="button" class="btn filled block" onClick={() => pick(firstTodo.ch)}>
            Luyện tiếp: <span lang="ko">{firstTodo.ch}</span>{firstTodo.level > 0 && <> · {R.levelName(firstTodo.level)} · Bài {firstTodo.lesson}</>}
          </button>
        )}
      </Card>
      <div class="chips scroll-row" role="tablist">
        {TABS.map((t, i) => <Chip key={t} selected={st.tab === i} onClick={() => set({ tab: i })}>{t}</Chip>)}
      </div>
      {st.tab === 0 && JAMO_INDEX.map((g) => (
        <SubGroup key={g.title} title={`${g.title} · ${g.chars.length} chữ`} chars={g.chars} practiced={practiced} onPick={pick} />
      ))}
      {st.tab === 1 && [...groupBy(index, (c) => c.level)].map(([level, chars]) => {
        const key = `L${level}`
        return (
          <GroupSection key={key} title={R.levelName(level)} subtitle={`${chars.length} chữ mới · ${new Set(chars.map((c) => c.lesson)).size} bài`}
            chars={chars} practiced={practiced} open={open.has(key)} onToggle={() => toggle(key)}>
            {[...groupBy(chars, (c) => c.lesson)].map(([lesson, list]) => (
              <SubGroup key={lesson} title={`Bài ${lesson} · ${list.length} chữ`} chars={list} practiced={practiced} onPick={pick} />
            ))}
          </GroupSection>
        )
      })}
      {st.tab === 2 && <LearnedTab index={index} learned={learned} practiced={practiced} onPick={pick} />}
      {st.tab === 3 && <PracticedTab index={[...ALL_JAMO, ...index]} practiced={practiced} onPick={pick} />}
    </Page>
  )
}

function GroupSection({ title, subtitle, chars, practiced, open, onToggle, children }: {
  title: string; subtitle: string; chars: R.WritingChar[]; practiced: Map<string, number>; open: boolean; onToggle: () => void; children: preact.ComponentChildren
}) {
  const done = chars.filter((c) => practiced.has(c.ch)).length
  return (
    <>
      <section class="card unit">
        <button type="button" class="unit-head" aria-expanded={open} onClick={onToggle}>
          <div class="grow">
            <div class="title-m">{title}</div>
            <div class="small muted">{subtitle}</div>
            <div class="label mt8">Đã luyện {done}/{chars.length} chữ</div>
            <Progress value={done / Math.max(1, chars.length)} />
          </div>
          <ChevronDown />
        </button>
      </section>
      {open && children}
    </>
  )
}

function SubGroup({ title, chars, practiced, onPick }: { title: string; chars: R.WritingChar[]; practiced: Map<string, number>; onPick: (ch: string) => void }) {
  const done = chars.filter((c) => practiced.has(c.ch)).length
  return (
    <div class="char-group">
      <div class="row between">
        <span class="title-s">{title}</span>
        <span class="label">{done}/{chars.length}</span>
      </div>
      <CharGrid chars={chars} practiced={practiced} onPick={onPick} />
    </div>
  )
}

function CharGrid({ chars, practiced, onPick }: { chars: R.WritingChar[]; practiced: Map<string, number>; onPick: (ch: string) => void }) {
  return (
    <div class="char-grid">
      {chars.map((c) => {
        const done = practiced.has(c.ch)
        return (
          <button type="button" key={c.ch} class={`char-tile ${done ? 'done' : ''}`} onClick={() => onPick(c.ch)}
            aria-label={`${c.ch} ${c.rom}${done ? ', đã luyện' : ''}`}>
            {done && <Check class="char-check" size={14} strokeWidth={3} aria-hidden="true" />}
            <span class="char-big" lang="ko">{c.ch}</span>
            <span class="char-rom">{c.rom}</span>
          </button>
        )
      })}
    </div>
  )
}

function LearnedTab({ index, learned, practiced, onPick }: { index: R.WritingChar[]; learned: Set<string>; practiced: Map<string, number>; onPick: (ch: string) => void }) {
  const chars = index.filter((c) => learned.has(c.ch))
  if (!chars.length) return <EmptyState title="Chưa có chữ nào" body="Học xong bài từ vựng đầu tiên, các chữ trong bài sẽ xuất hiện ở đây để bạn luyện viết." />
  return (
    <>
      <p class="small muted">{chars.length} chữ trong các từ bạn đã học. Chữ chưa có dấu <Check class="mark" size={16} aria-label="tích" /> là chữ chưa tự viết lần nào.</p>
      {[...groupBy(chars, (c) => c.level)].map(([level, list]) => (
        <SubGroup key={level} title={R.levelName(level)} chars={list} practiced={practiced} onPick={onPick} />
      ))}
    </>
  )
}

function PracticedTab({ index, practiced, onPick }: { index: R.WritingChar[]; practiced: Map<string, number>; onPick: (ch: string) => void }) {
  const byCh = new Map(index.map((c) => [c.ch, c]))
  const list = [...practiced].sort((a, b) => b[1] - a[1]).flatMap(([ch]) => (byCh.has(ch) ? [byCh.get(ch)!] : []))
  if (!list.length) return <EmptyState title="Chưa luyện chữ nào" body={'Chọn một chữ, bấm "Tự viết" và viết hết các nét — chữ đó sẽ được lưu ở đây.'} />
  const startOfToday = new Date().setHours(0, 0, 0, 0)
  const today = list.filter((c) => practiced.get(c.ch)! >= startOfToday)
  const earlier = list.filter((c) => practiced.get(c.ch)! < startOfToday)
  return (
    <>
      {today.length > 0 && <SubGroup title="Hôm nay" chars={today} practiced={practiced} onPick={onPick} />}
      {earlier.length > 0 && <SubGroup title="Trước đó (mới nhất trước)" chars={earlier} practiced={practiced} onPick={onPick} />}
    </>
  )
}

// ---------------------------------------------------------------- luyện một chữ

function Practice({ text }: { text: string }) {
  const v = userVersion.value
  const [selected, setSelected] = useState(0)
  const chars = useMemo(() => [...new Set([...text].filter((c) => strokesOf(c)))], [text])
  const practiced = useMemo(() => R.practicedChars(), [v])
  const ch = chars[Math.min(selected, chars.length - 1)]

  // Một chữ trong mục lục: có nút sang chữ kế tiếp theo lộ trình.
  const next = useMemo(() => {
    if (chars.length !== 1) return null
    const index = [...ALL_JAMO, ...R.writingIndex()]
    const i = index.findIndex((c) => c.ch === chars[0])
    return i >= 0 ? index[i + 1] ?? null : null
  }, [chars])

  return (
    <Page title={`Luyện viết · ${text}`}>
      <SearchForm key={text} initial={text} />
      {!ch ? (
        <>
          <p>Hãy nhập chữ Hangul, ví dụ: 한국.</p>
          <button type="button" class="btn outlined block" onClick={() => nav.go('/writing/')}>Xem mục lục chữ</button>
        </>
      ) : (
        <>
          {chars.length > 1 && (
            <div class="chips">
              {chars.map((c, i) => <Chip key={c} selected={i === selected} onClick={() => setSelected(i)}><span class="title-l" lang="ko">{c}</span></Chip>)}
            </div>
          )}
          <CharPractice key={ch} ch={ch} practiced={practiced.has(ch)} />
          {next && (
            <button type="button" class="btn filled block" onClick={() => nav.replace(`/writing/${next.ch}`)}>
              Chữ tiếp theo: <span lang="ko">{next.ch}</span> ›
            </button>
          )}
          {chars.length > 1 && <button type="button" class="btn outlined block" onClick={() => nav.go('/writing/')}>Xem mục lục chữ</button>}
        </>
      )}
    </Page>
  )
}

let outlinePref = true

function CharPractice({ ch, practiced }: { ch: string; practiced: boolean }) {
  const strokes = useMemo(() => strokesOf(ch)!, [ch])
  const [mode, setMode] = useState(0)
  const [playKey, setPlayKey] = useState(0)
  const [resetKey, setResetKey] = useState(0)
  const [showOutline, setShowOutline] = useState(outlinePref)
  const [progress, setProgress] = useState({ done: 0, mistakes: 0 })
  const finished = progress.done >= strokes.length

  return (
    <>
      <Card>
        <div class="row gap">
          <span class="display-s char-col" lang="ko">{ch}</span>
          <div class="grow">
            <div class="pron-m">{isSyllable(ch) ? romanize(ch) : jamoSound(ch)}</div>
            <div class="small">{strokes.length} nét{isSyllable(ch) && <> · <span lang="ko">{[...toJamo(ch)].join(' + ')}</span></>}</div>
            {practiced && <div class="label accent"><Check class="mark" size={16} /> Đã tự viết chữ này</div>}
          </div>
          <SpeakButton text={isSyllable(ch) ? ch : jamoSyllable(ch)} />
        </div>
      </Card>
      <Segmented value={mode} options={[{ id: 0, label: 'Xem thứ tự nét' }, { id: 1, label: 'Tự viết' }]}
        onChange={(m) => { setMode(m); setResetKey(resetKey + 1); setPlayKey(playKey + 1) }} />
      <Card class="board">
        {mode === 0
          ? <StrokeAnimation strokes={strokes} playKey={playKey} />
          : <StrokeQuiz strokes={strokes} resetKey={resetKey} showOutline={showOutline} onProgress={(done, mistakes) => {
            setProgress({ done, mistakes })
            if (done >= strokes.length) R.markPracticed(ch)
          }} />}
      </Card>
      {mode === 0 ? (
        <button type="button" class="btn outlined block" onClick={() => setPlayKey(playKey + 1)}>Xem lại</button>
      ) : (
        <>
          <div class="row gap">
            <div class={`title-s grow ${finished ? 'accent' : ''}`}>
              {finished ? `Hoàn thành! Sai ${progress.mistakes} lần` : `Nét ${progress.done + 1}/${strokes.length} · Sai ${progress.mistakes}`}
            </div>
          </div>
          <Switch label="Hiện mẫu" checked={showOutline} onChange={(v) => { outlinePref = v; setShowOutline(v) }} />
          <button type="button" class="btn outlined block" onClick={() => setResetKey(resetKey + 1)}>Viết lại</button>
          <p class="small muted">Viết từng nét theo đúng thứ tự: phụ âm đầu → nguyên âm → patchim; trong mỗi chữ cái, trên trước dưới sau, trái trước phải sau. Sai 3 lần, nét đúng sẽ được gợi ý.</p>
        </>
      )}
    </>
  )
}
