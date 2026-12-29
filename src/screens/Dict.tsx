import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Check, ChevronRight, Plus, Search, X } from 'lucide-preact'
import { content, type DictEntry } from '../data/content'
import * as R from '../data/repo'
import { motionOn } from '../data/settings'
import { userVersion } from '../data/user'
import { subTopic, topicById, TOPICS } from '../data/topics'
import { ALL, applyFilter, countGroups, filterPath, nextSplit, parseFilter, POS_GROUPS, sections, type Filter, type Section } from '../data/wordGroups'
import { Card, Chip, EmptyState, HanViet, LevelBadge, Page, Pron, SpeakButton, WordDetails, WordFace } from '../ui/components'
import { ConjugationTable } from './Conjugation'
import { IconTile } from '../ui/icons'
import { nav, route } from '../ui/router'
import { ConfuseLinks } from './Traps'

/** Giữ từ đang tra; mỗi nhóm nhớ số dòng đã mở và chỗ đang xem để quay lại đúng chỗ. */
const last: { query: string; found: Filter; seen: Map<string, { shown: number; y: number }> } = { query: '', found: ALL, seen: new Map() }
const STEP = 30
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')
const levelLabel = (l: number) => (l ? R.levelName(l) : 'Ngoài giáo trình')
/** Rời màn này: nhớ chỗ đang xem rồi đi. */
function leave(to: string) {
  const old = last.seen.get(route.value)
  last.seen.set(route.value, { shown: old?.shown ?? STEP, y: window.scrollY })
  nav.go(to)
}

export function Dict() {
  const path = route.value
  const [query, setQuery] = useState(last.query)
  const [results, setResults] = useState<R.SearchHit[]>(() => (last.query.trim() ? R.search(last.query) : []))
  const typed = !!query.trim()
  const chosen = useMemo(() => parseFilter(path), [path])
  // Lọc kết quả tìm tách khỏi nhóm đang duyệt: gõ chữ là tìm trong toàn bộ từ, xoá đi thì về lại nhóm cũ.
  const [found, setFound] = useState(last.found)
  const filter = typed ? found : chosen
  const picked = filterPath(filter) !== '/dict'
  const [, redraw] = useState(0)
  const shown = last.seen.get(path)?.shown ?? STEP

  useEffect(() => {
    if (last.query === query) return
    last.query = query
    last.seen.delete(path)
    if (!query.trim()) { setResults([]); setFound(ALL); return }
    const t = setTimeout(() => setResults(R.search(query)), 200)
    return () => clearTimeout(t)
  }, [query])
  useLayoutEffect(() => {
    const old = last.seen.get(path)
    if (document.documentElement.dataset.nav === 'back') { if (old) window.scrollTo(0, old.y) }
    else if (old) { last.seen.delete(path); redraw((n) => n + 1) }
  }, [path])

  useEffect(() => { last.found = found }, [found])

  /** Nút lọc thay địa chỉ tại chỗ, ô nhóm thì đi sâu thêm một bước. */
  const swap = (f: Partial<Filter>) => {
    if (!typed) return nav.replace(filterPath({ ...chosen, ...f }))
    last.seen.delete(path)
    setFound({ ...found, ...f })
  }
  const open = (f: Partial<Filter>) => leave(filterPath({ ...chosen, ...f }))
  const version = userVersion.value
  const source = useMemo(() => {
    const base = typed ? results : R.courseWords()
    return filter.known === undefined ? base : base.filter((w) => R.isInReview(R.wordKey(w.word)) === filter.known)
  }, [typed, results, filter.known, version])
  const counts = useMemo(() => countGroups(source, filter), [source, filter])
  const list = useMemo(() => (typed || picked ? applyFilter(source, filter) : []), [source, filter, typed, picked])
  const split = typed ? null : nextSplit(list, filter)
  // Đang tìm thì giữ thứ tự sát với từ gõ vào nhất, không chia mục.
  const parts = useMemo(() => (split ? [] : typed ? (list.length ? [{ key: 'all', title: '', items: list }] : []) : sections(list, filter)), [list, typed, filter, split])

  return (
    <div class="page tab-page-full">
      <header class="tab-header column">
        <h1 class="headline">Tra từ</h1>
        <div class="search">
          <Search size={20} />
          <input
            type="search" value={query} enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellcheck={false}
            placeholder="Tiếng Hàn, tiếng Việt, ㅎㄱ, hakgyo…" aria-label="Tìm từ"
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          {query && <button type="button" class="icon-btn sm" aria-label="Xoá" onClick={() => setQuery('')}><X size={18} /></button>}
        </div>
      </header>
      <main class="page-body flush" key={path}>
        {!typed && !picked ? <Browse counts={counts} onPick={open} onTry={setQuery} /> : (
          <>
            {!typed && <Crumbs filter={filter} total={list.length} />}
            {(results.length > 0 || !typed) && <Filters counts={counts} filter={filter} onPick={swap} />}
            {split ? <Tiles split={split} counts={counts} filter={filter} onPick={open} />
              : list.length === 0 ? (
                !typed || (picked && results.length > 0) ? (
                  <>
                    <EmptyState title="Không có từ nào trong nhóm này" body={typed ? `"${query.trim()}" có ${num(results.length)} kết quả ở các nhóm khác.` : 'Chọn mức hoặc loại từ khác, hoặc bỏ lọc.'} />
                    <button type="button" class="btn outlined" onClick={() => swap({ pos: null, level: null, known: undefined })}>Bỏ lọc</button>
                  </>
                ) : <EmptyState title="Không tìm thấy" body="Thử gõ ít chữ hơn, hoặc gõ dạng từ điển (kết thúc bằng 다 với động từ, tính từ)." />
              ) : <Results parts={parts} shown={shown} total={list.length} onMore={() => { last.seen.set(path, { shown: shown + STEP, y: 0 }); redraw((n) => n + 1) }} />}
          </>
        )}
      </main>
    </div>
  )
}

type Counts = ReturnType<typeof countGroups>
type Pick = (f: Partial<Filter>) => void

function TopicTiles({ counts, onPick }: { counts: Counts; onPick: Pick }) {
  return (
    <div class="grid2">
      {TOPICS.filter((t) => counts.topic.get(t.id)).map((t) => (
        <button type="button" class="card group-tile topic" key={t.id} onClick={() => onPick({ topic: t.id })}>
          <IconTile name={t.icon} />
          <span class="grow">
            <span class="title-s block">{t.label}</span>
            <span class="small muted block">{num(counts.topic.get(t.id)!)} từ</span>
          </span>
        </button>
      ))}
    </div>
  )
}

function LevelTiles({ counts, onPick }: { counts: Counts; onPick: Pick }) {
  return (
    <div class="grid3">
      {R.LEVELS.filter((l) => counts.level.get(l)).map((l) => (
        <button type="button" class="card group-tile" key={l} onClick={() => onPick({ level: l })}>
          <span class="title-s block">{levelLabel(l)}</span>
          <span class="small muted block">{num(counts.level.get(l)!)} từ</span>
        </button>
      ))}
    </div>
  )
}

/** Chưa gõ gì: duyệt từ trong giáo trình theo mức, chủ đề hoặc loại từ. */
function Browse({ counts, onPick, onTry }: { counts: Counts; onPick: Pick; onTry: (q: string) => void }) {
  return (
    <>
      <p class="small muted">Hơn 54.000 mục từ của Viện Quốc ngữ Hàn Quốc, dùng được khi không có mạng.</p>
      <h2 class="section-title">Theo mức TOPIK</h2>
      <LevelTiles counts={counts} onPick={onPick} />
      <h2 class="section-title">Theo chủ đề</h2>
      <TopicTiles counts={counts} onPick={onPick} />
      <h2 class="section-title">Theo tiến độ</h2>
      <div class="grid2">
        {([[true, 'Từ đã học'], [false, 'Từ chưa học']] as const).map(([known, label]) => (
          <button type="button" class="card group-tile" key={label} onClick={() => onPick({ known })}>
            <span class="title-s block">{label}</span>
            <span class="small muted block">{num(R.courseWords().filter((w) => R.isInReview(R.wordKey(w.word)) === known).length)} từ</span>
          </button>
        ))}
      </div>
      <h2 class="section-title">Theo loại từ</h2>
      <div class="grid2">
        {POS_GROUPS.filter((g) => g.id !== 'other' && counts.pos.get(g.id)).map((g) => (
          <button type="button" class="card group-tile" key={g.id} onClick={() => onPick({ pos: g.id })}>
            <span class="title-s block">{g.label}</span>
            <span class="small muted block"><span lang="ko">{g.ko}</span> · {num(counts.pos.get(g.id)!)} từ</span>
          </button>
        ))}
      </div>
      <h2 class="section-title">Cách tra</h2>
      <div class="list">
        {([['먹었어요', 'từ đã chia, tự tìm về dạng gốc 먹다'], ['ㅎㄱ', 'chỉ gõ phụ âm đầu: 학교, 한국…'], ['trường học', 'nghĩa tiếng Việt'], ['học sinh', 'âm Hán Việt'], ['hakgyo', 'phiên âm La-tinh']] as const).map(([q, note]) => (
          <button type="button" class="list-row" key={q} onClick={() => { onTry(q); window.scrollTo(0, 0) }}>
            <span class="title-m try-q">{q}</span><span class="small muted grow">{note}</span>
          </button>
        ))}
      </div>
    </>
  )
}

/** Nhóm còn nhiều từ: mời chọn nhóm nhỏ hơn thay vì đổ cả danh sách ra. */
function Tiles({ split, counts, filter, onPick }: { split: 'topic' | 'sub' | 'level'; counts: Counts; filter: Filter; onPick: Pick }) {
  if (split === 'topic') return <TopicTiles counts={counts} onPick={onPick} />
  if (split === 'level') return <LevelTiles counts={counts} onPick={onPick} />
  return (
    <div class="list">
      {topicById(filter.topic!)!.subs.filter((s) => counts.sub.get(s.id)).map((s) => (
        <button type="button" class="list-row" key={s.id} onClick={() => onPick({ sub: s.id })}>
          <span class="title-m grow">{s.label}</span>
          <span class="small muted">{num(counts.sub.get(s.id)!)} từ</span>
          <ChevronRight size={20} class="muted" />
        </button>
      ))}
    </div>
  )
}

/** Đang ở đâu: Tất cả › Ăn uống › Món ăn. Bấm một chặng để về lại chặng đó, vẫn giữ mức và loại từ. */
function Crumbs({ filter, total }: { filter: Filter; total: number }) {
  const topic = filter.topic ? topicById(filter.topic) : undefined
  const sub = filter.sub ? subTopic(filter.sub)?.sub : undefined
  const steps = [
    { label: 'Tất cả', to: filter.topic ? filterPath({ ...filter, topic: null, sub: null }) : '/dict' },
    ...(topic ? [{ label: topic.label, to: filterPath({ ...filter, sub: null }) }] : []),
    ...(sub ? [{ label: sub.label, to: '' }] : []),
  ]
  return (
    <nav class="crumbs" aria-label="Nhóm đang xem">
      {steps.map((s, i) => {
        const here = i > 0 && i === steps.length - 1
        return (
          <span key={i} class="crumb">
            {i > 0 && <ChevronRight size={16} class="muted" />}
            {here ? <b aria-current="page">{s.label}</b> : <button type="button" onClick={() => leave(s.to)}>{s.label}</button>}
          </span>
        )
      })}
      <span class="small muted total">{num(total)} từ</span>
    </nav>
  )
}

/** Hai hàng nút lọc: mức và loại từ, kèm số từ. Bấm lại nút đang chọn để bỏ. */
function Filters({ counts, filter, onPick }: { counts: Counts; filter: Filter; onPick: Pick }) {
  const levels = [...R.LEVELS, 0].filter((l) => counts.level.get(l) || filter.level === l)
  const kinds = POS_GROUPS.filter((g) => counts.pos.get(g.id) || filter.pos === g.id)
  const box = useRef<HTMLDivElement>(null)
  // Nút đang chọn có thể nằm ngoài mép phải: cuộn ngang tới nó.
  useEffect(() => {
    box.current?.querySelectorAll<HTMLElement>('.chip.selected').forEach((c) => {
      const row = c.parentElement!
      row.scrollTo({ left: c.offsetLeft - row.offsetLeft - (row.clientWidth - c.offsetWidth) / 2, behavior: motionOn() ? 'smooth' : 'auto' })
    })
  }, [filter])
  return (
    <div class="word-filters" ref={box}>
      <div class="chips scroll-row" role="group" aria-label="Mức TOPIK">
        <Chip selected={filter.level === null} onClick={() => onPick({ level: null })}>Mọi mức</Chip>
        {levels.map((l) => (
          <Chip key={l} selected={filter.level === l} onClick={() => onPick({ level: filter.level === l ? null : l })}>
            {levelLabel(l)} <span class="count">{num(counts.level.get(l) ?? 0)}</span>
          </Chip>
        ))}
      </div>
      <div class="chips scroll-row" role="group" aria-label="Đã học hay chưa">
        {([[undefined, 'Tất cả'], [true, 'Đã học'], [false, 'Chưa học']] as const).map(([k, label]) => (
          <Chip key={label} selected={filter.known === k} onClick={() => onPick({ known: k })}>{label}</Chip>
        ))}
      </div>
      <div class="chips scroll-row" role="group" aria-label="Loại từ">
        <Chip selected={!filter.pos} onClick={() => onPick({ pos: null })}>Mọi loại từ</Chip>
        {kinds.map((g) => (
          <Chip key={g.id} selected={filter.pos === g.id} onClick={() => onPick({ pos: filter.pos === g.id ? null : g.id })}>
            {g.label} <span class="count">{num(counts.pos.get(g.id) ?? 0)}</span>
          </Chip>
        ))}
      </div>
    </div>
  )
}

/** Danh sách có tiêu đề nhóm, mỗi lần mở thêm một đoạn ngắn. */
function Results({ parts, shown, total, onMore }: { parts: Section<R.SearchHit>[]; shown: number; total: number; onMore: () => void }) {
  let left = shown
  return (
    <>
      {parts.map((s) => {
        if (left <= 0) return null
        const rows = s.items.slice(0, left)
        left -= rows.length
        // Chỉ có một mục thì tiêu đề lặp lại dòng phía trên.
        const title = parts.length < 2 ? '' : s.level !== undefined ? levelLabel(s.level) : s.title
        return (
          <section key={s.key}>
            {title && <h2 class="section-title">{title} <span class="small muted">{num(s.items.length)} từ</span></h2>}
            <div class="list">{rows.map((h) => <HitRow key={h.word} h={h} />)}</div>
          </section>
        )
      })}
      {shown < total && (
        <button type="button" class="btn outlined more" onClick={onMore}>Xem thêm {Math.min(STEP, total - shown)} từ{total - shown > STEP && <span class="count"> (còn {num(total - shown)})</span>}</button>
      )}
    </>
  )
}

function HitRow({ h }: { h: R.SearchHit }) {
  return (
    <button type="button" class="list-row" onClick={() => leave(`/word/${h.word}`)}>
      <span class="grow">
        <span class="row gap-s wrap-row">
          <span class="title-l" lang="ko">{h.word}</span>
          {h.hanja && <span class="small muted" lang="ko-Hani">{h.hanja}</span>}
          <LevelBadge level={h.level} />
          {h.pos && <span class="tag">{h.pos}</span>}
        </span>
        <Pron word={h.word} pron={h.pron} class="small" />
        <span class="small muted clamp2 block">{h.meaning}</span>
      </span>
    </button>
  )
}

function parseSenses(e: DictEntry): [string, string][] {
  try { return JSON.parse(e.senses) as [string, string][] } catch { return [] }
}

function Entry({ e, many }: { e: DictEntry; many: boolean }) {
  const senses = parseSenses(e)
  return (
    <div class="dict-entry">
      <div class="row gap-s wrap-row">
        <span class="title-m" lang="ko">{e.word}{many && e.hom > 0 && <sup>{e.hom}</sup>}</span>
        <Pron word={e.word} pron={e.pron} class="small" />
        {e.pos && <span class="tag">{e.pos}</span>}
      </div>
      <HanViet hanja={e.hanja} hanViet={e.hanViet} left />
      <ol class="defs">
        {senses.map(([gloss, def], i) => (
          <li key={i}>{gloss ? <b>{gloss}</b> : null}{def && <div class={gloss ? 'small muted' : ''}>{def}</div>}</li>
        ))}
      </ol>
    </div>
  )
}

/** Chi tiết một từ: nghĩa trong giáo trình, mục từ điển, quán ngữ, thêm vào ôn tập. */
export function WordPage({ word }: { word: string }) {
  userVersion.value
  const data = useMemo(() => {
    const w = content.word(word)
    const dict = content.dictExact(word)
    return { item: w ? R.wordToItem(w) : null, dict, idioms: [...word].length >= 1 && dict.length ? content.idioms(word + ' ') : [], forms: dict.length || w ? [] : R.dictionaryForms(word) }
  }, [word])
  const inReview = R.isInReview(R.wordKey(word))
  const it = data.item

  return (
    <Page title={word}>
      {it ? (
        <>
          <Card>
            <div class="row end"><LevelBadge level={it.level} /></div>
            <WordDetails item={it} />
          </Card>
          <ConjugationTable word={it.word} pos={it.pos} />
          {inReview ? (
            <button type="button" class="btn outlined block" disabled><Check size={18} /> Đã có trong lịch ôn tập</button>
          ) : (
            <button type="button" class="btn filled block" onClick={() => R.addToReview(it.key)}><Plus size={18} /> Thêm vào ôn tập</button>
          )}
        </>
      ) : (
        <>
          <Card>
            <div class="column center"><WordFace text={word} /><SpeakButton text={word} /></div>
          </Card>
          <button type="button" class="btn filled block" onClick={() => nav.go(`/add/${word}`)}><Plus size={18} /> Thêm vào Từ của tôi</button>
        </>
      )}
      <ConfuseLinks word={word} />
      {data.forms.length > 0 && (
        <Card>
          <div class="title-s">Có thể là dạng chia của</div>
          <div class="list">
            {data.forms.map((h) => (
              <button type="button" class="list-row" key={h.word} onClick={() => nav.go(`/word/${h.word}`)}>
                <span class="title-l word-col" lang="ko">{h.word}</span><span class="small grow clamp2">{h.meaning}</span>
              </button>
            ))}
          </div>
        </Card>
      )}
      {data.dict.length > 0 && (
        <>
          <h2 class="section-title">Từ điển</h2>
          <Card>{data.dict.map((d) => <Entry key={d.id} e={d} many={data.dict.length > 1} />)}</Card>
        </>
      )}
      {data.idioms.length > 0 && (
        <>
          <h2 class="section-title">Quán ngữ, tục ngữ</h2>
          <Card>{data.idioms.map((d) => <Entry key={d.id} e={d} many={false} />)}</Card>
        </>
      )}
    </Page>
  )
}

/** Các từ trong giáo trình có chung một chữ Hán gốc: 學 HỌC → 학생, 학교, 대학… */
export function HanjaPage({ ch }: { ch: string }) {
  userVersion.value
  const info = useMemo(() => R.chars(ch)[0], [ch])
  const words = useMemo(() => content.wordsWithHanja(ch), [ch])
  return (
    <Page title={`Từ cùng gốc ${ch}`}>
      <Card>
        <div class="row gap">
          <span class="display-s char-col" lang="ko-Hani">{ch}</span>
          <div class="grow">
            {info?.hanViet && <div class="title-l">{info.hanViet.toUpperCase()}</div>}
            {info?.eum && <div>Âm Hàn: <b lang="ko">{info.eum}</b></div>}
            {info?.meaningVi && <div class="small muted">{info.meaningVi}</div>}
          </div>
        </div>
        <p class="small muted">Hơn nửa từ vựng tiếng Hàn gốc Hán nên biết âm Hán Việt của một chữ là đoán được nhiều từ.</p>
      </Card>
      <div class="label">{words.length} từ trong giáo trình</div>
      <div class="list">
        {words.map((w) => (
          <button type="button" class="list-row" key={w.id} onClick={() => nav.go(`/word/${w.word}`)}>
            <span class="grow">
              <span class="row gap-s">
                <span class="title-l" lang="ko">{w.word}</span>
                <span class="small muted" lang="ko-Hani">{w.hanja}</span>
                {R.isInReview(R.wordKey(w.word)) && <Check size={16} class="accent" aria-label="Đã học" />}
              </span>
              {w.hanViet && <span class="tiny accent-tertiary block">{w.hanViet.toUpperCase()}</span>}
              <span class="small muted clamp2 block">{w.meaningVi}</span>
            </span>
            <LevelBadge level={w.level} />
          </button>
        ))}
      </div>
    </Page>
  )
}
