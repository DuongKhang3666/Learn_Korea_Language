import { useMemo, useState } from 'preact/hooks'
import { Check, ChevronRight, RotateCcw, Search, X } from 'lucide-preact'
import type { Grammar } from '../data/content'
import { canCloze, cloze, distractors, meaningOf } from '../data/grammarReview'
import * as R from '../data/repo'
import { flags, userVersion } from '../data/user'
import { Card, Chip, EmptyState, Page, shortMeaning } from '../ui/components'
import { nav, useKept } from '../ui/router'
import { Drill, type DrillQ } from './Drill'

const COUNT = 10
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/đ/g, 'd')
const learned = (g: Grammar) => flags.has(R.grammarFlag(g.id))

/** Sổ tay ngữ pháp: tra mọi mẫu theo tên, mẫu câu hoặc nghĩa. */
export function GrammarBook() {
  userVersion.value
  const all = R.grammarList()
  const [st, set] = useKept<{ q: string; level: number }>('grammar-book', () => ({ q: '', level: 0 }))
  const due = R.dueGrammar().length
  const q = st.q.trim()
  const index = useMemo(() => all.map((g) => ({ g, text: plain(`${g.title} ${g.pattern}`), ko: `${g.title} ${g.pattern}`.replace(/[()\s-]/g, '') })), [all])
  const list = index.filter(({ g, text, ko }) => (st.level === 0 || g.level === st.level)
    && (!q || text.includes(plain(q)) || (/[가-힣]/.test(q) && ko.includes(q.replace(/[()\s-]/g, ''))))).map((x) => x.g)
  const levels = R.LEVELS.filter((l) => list.some((g) => g.level === l))
  return (
    <Page title="Sổ tay ngữ pháp">
      <label class="search">
        <Search size={20} />
        <input type="search" value={st.q} placeholder="Tìm: nếu, vì, 고 싶다…" aria-label="Tìm ngữ pháp" onInput={(e) => set({ q: (e.target as HTMLInputElement).value })} />
        {st.q && <button type="button" class="icon-btn sm" aria-label="Xoá" onClick={() => set({ q: '' })}><X size={18} /></button>}
      </label>
      <div class="chips scroll-row">
        <Chip selected={st.level === 0} onClick={() => set({ level: 0 })}>Tất cả</Chip>
        {R.LEVELS.map((l) => <Chip key={l} selected={st.level === l} onClick={() => set({ level: l })}>{R.levelName(l)}</Chip>)}
      </div>
      {!q && (
        <Card tone="secondary" onClick={() => nav.go('/grammar-review')}>
          <div class="row gap">
            <RotateCcw size={22} />
            <div class="grow">
              <div class="title-m">Ôn ngữ pháp</div>
              <div class="small">{due ? `${due} mẫu đến hạn ôn` : `Đã học ${all.filter(learned).length}/${all.length} mẫu`}</div>
            </div>
            <ChevronRight size={20} />
          </div>
        </Card>
      )}
      {list.length === 0 && <EmptyState title="Không tìm thấy mẫu nào" body="Thử tìm bằng nghĩa tiếng Việt (vì, nếu, dù) hoặc một phần của mẫu câu (면서, 때문에)." />}
      {levels.map((l) => (
        <section key={l}>
          <h2 class="section-title">{R.levelName(l)}</h2>
          <div class="card hub">
            {list.filter((g) => g.level === l).map((g) => (
              <button type="button" class="list-row" key={g.id} onClick={() => nav.go(`/grammar/${g.id}`)}>
                <span class="grow">
                  <span class="title-s block">{g.title}</span>
                  <span class="small muted block" lang="ko">{g.pattern}</span>
                </span>
                {learned(g) ? <Check size={18} class="accent" aria-label="Đã học" /> : <ChevronRight size={18} class="muted" />}
              </button>
            ))}
          </div>
        </section>
      ))}
    </Page>
  )
}

/** Câu hỏi cho một mẫu: khoét mẫu trong câu ví dụ, chọn mẫu theo nghĩa, hoặc sắp xếp câu. */
function question(g: Grammar, all: Grammar[]): DrillQ | null {
  const examples = R.shuffle(JSON.parse(g.examples) as { ko: string; vi: string }[])
  const note = <><b>{g.title}</b><br /><span lang="ko">{g.pattern}</span></>
  const pick = (ko: string) => {
    const others = distractors(g, ko, all, R.shuffle).map((x) => x.pattern)
    const options = R.shuffle([g.pattern, ...others])
    return others.length === 3 ? { options, answer: options.indexOf(g.pattern) } : null
  }
  if (canCloze(g)) {
    for (const e of examples) {
      const at = cloze(e.ko, g.pattern)
      const o = at && pick(e.ko)
      if (!at || !o) continue
      return {
        ...o, id: g.id, label: 'Chọn mẫu ngữ pháp cho chỗ trống', say: e.ko, recap: e,
        prompt: <><div class="sent-l" lang="ko">{e.ko.slice(0, at[0])}<span class="gap-blank" aria-label="chỗ trống" />{e.ko.slice(at[1])}</div><div class="small muted center">{e.vi}</div></>,
        note: <>{note}<br /><span lang="ko">{e.ko}</span></>,
      }
    }
  }
  const e = examples.find((x) => { const t = x.ko.split(' '); return t.length >= 3 && new Set(t).size >= 3 })
  if (e) return { id: g.id, label: '', options: [], answer: 0, recap: e, note, order: { kind: 'ORDER', ko: e.ko, vi: e.vi, tokens: e.ko.split(' '), options: [], answer: -1, prompt: '', meaning: '' } }
  const meaning = meaningOf(g.title)
  const o = meaning ? pick(examples[0]?.ko ?? '') : null
  return o && { ...o, id: g.id, label: 'Mẫu nào có nghĩa này?', prompt: <div class="title-l center">{shortMeaning(meaning)}</div>, note, recap: { ko: examples[0].ko, vi: `${g.title} · ${examples[0].vi}` } }
}

export function GrammarReview() {
  const all = R.grammarList()
  const [level, setLevel] = useState(0)
  userVersion.value
  const due = R.dueGrammar()
  const known = all.filter(learned)
  const make = () => {
    // Mẫu đến hạn trước, rồi đến mẫu đã học khác; chưa học mẫu nào thì lấy TOPIK 1.
    const pool = level ? R.shuffle(all.filter((g) => g.level === level))
      : [...due, ...R.shuffle(known.filter((g) => !due.includes(g))), ...R.shuffle(all.filter((g) => g.level === 1 && !learned(g)))]
    const out: DrillQ[] = []
    for (const g of pool) { if (out.length >= COUNT) break; const q = question(g, all); if (q) out.push(q) }
    return R.shuffle(out)
  }
  return (
    <Drill id="grammar" title="Ôn ngữ pháp" make={make} onAnswer={(q, ok) => { if (q.id && flags.has(R.grammarFlag(q.id))) R.gradeGrammar(q.id, ok) }} setup={
      <>
        <p class="body-l">Gặp lại các mẫu đã học trong câu. Trả lời đúng thì mẫu đó hỏi lại thưa dần, sai thì hỏi lại sớm.</p>
        <Card tone="secondary">
          <div class="title-m">{due.length ? `${due.length} mẫu đến hạn ôn` : 'Chưa có mẫu nào đến hạn'}</div>
          <div class="small">Đã học {known.length}/{all.length} mẫu.</div>
        </Card>
        <Card>
          <div class="title-s">Phạm vi</div>
          <div class="chips">
            <Chip selected={level === 0} onClick={() => setLevel(0)}>Đã học</Chip>
            {R.LEVELS.map((l) => <Chip key={l} selected={level === l} onClick={() => setLevel(l)}>{R.levelName(l)}</Chip>)}
          </div>
        </Card>
      </>
    } />
  )
}
