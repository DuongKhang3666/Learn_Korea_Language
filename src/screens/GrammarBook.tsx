import { useMemo, useState } from 'preact/hooks'
import { ChevronRight, RotateCcw, Search, X } from 'lucide-preact'
import type { Grammar } from '../data/content'
import { groupInOrder } from '../data/folds'
import { canCloze, cloze, distractors, meaningOf } from '../data/grammarReview'
import * as R from '../data/repo'
import { grammarGroup, grammarSpan } from '../data/sets'
import { flags, userVersion } from '../data/user'
import { Card, Chip, EmptyState, Page, shortMeaning } from '../ui/components'
import { FoldGroups, Tick } from '../ui/groups'
import { LevelChips, useLevel } from '../ui/level'
import { nav, useKept } from '../ui/router'
import { Drill, sentenceDrill, type DrillQ } from './Drill'
import { rowQuestion, type SKind } from './sentences'

const COUNT = 10
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/đ/g, 'd')
const learned = (g: Grammar) => flags.has(R.grammarFlag(g.id))

/** Sổ tay ngữ pháp: mọi mẫu của một cấp chia theo chặng, hoặc tìm theo tên, mẫu câu, nghĩa trong cả sáu cấp. */
export function GrammarBook() {
  userVersion.value
  const all = R.grammarList()
  const [level, setLevel] = useLevel()
  const [st, set] = useKept<{ q: string }>('grammar-book', () => ({ q: '' }))
  const due = R.dueGrammar().length
  const q = st.q.trim()
  const index = useMemo(() => all.map((g) => ({ g, text: plain(`${g.title} ${g.pattern}`), ko: `${g.title} ${g.pattern}`.replace(/[()\s-]/g, '') })), [all])
  const list = q ? index.filter(({ text, ko }) => text.includes(plain(q)) || (/[가-힣]/.test(q) && ko.includes(q.replace(/[()\s-]/g, '')))).map((x) => x.g) : all.filter((g) => g.level === level)
  const units = R.units(level).length
  const span = grammarSpan(level)
  const groups = q ? [] : groupInOrder(list, (g) => String(grammarGroup(level, Math.ceil(g.afterLesson / R.UNIT_SIZE))))
  const row = (g: Grammar) => (
    <button type="button" class="list-row" key={g.id} onClick={() => nav.go(`/grammar/${g.id}`)}>
      <span class="grow">
        <span class="title-s block">{g.title}</span>
        <span class="small muted block" lang="ko">{g.pattern}</span>
      </span>
      {q && <span class="tag">{R.levelName(g.level)}</span>}
      <Tick id={R.grammarFlag(g.id)} done={learned(g)} label="Đã học" />
    </button>
  )
  return (
    <Page title="Sổ tay ngữ pháp">
      <label class="search">
        <Search size={20} />
        <input type="search" value={st.q} placeholder="Tìm: nếu, vì, 고 싶다…" aria-label="Tìm ngữ pháp" onInput={(e) => set({ q: (e.target as HTMLInputElement).value })} />
        {st.q && <button type="button" class="icon-btn sm" aria-label="Xoá" onClick={() => set({ q: '' })}><X size={18} /></button>}
      </label>
      {!q && (
        <>
          <Card tone="tertiary" onClick={() => nav.go('/grammar-review')}>
            <div class="row gap">
              <RotateCcw size={22} />
              <div class="grow">
                <div class="title-m">Ôn ngữ pháp</div>
                <div class="small">{due ? `${due} mẫu đến hạn ôn` : `Đã học ${all.filter(learned).length}/${all.length} mẫu`}</div>
              </div>
              <ChevronRight size={20} />
            </div>
          </Card>
          <LevelChips value={level} onChange={setLevel} />
          <FoldGroups key={level} store={`grammar-${level}`} unit="mẫu" open={(groups.find(([, gs]) => !gs.every(learned)) ?? groups[0])?.[0]} groups={groups.map(([key, gs]) => ({
            key, title: span === 1 ? `Chặng ${key}` : `Chặng ${(Number(key) - 1) * span + 1}–${Math.min(Number(key) * span, units)}`, total: gs.length, done: gs.filter(learned).length, body: () => gs.map(row),
          }))} />
        </>
      )}
      {q && (list.length === 0 ? <EmptyState title="Không tìm thấy mẫu nào" body="Thử tìm bằng nghĩa tiếng Việt (vì, nếu, dù) hoặc một phần của mẫu câu (면서, 때문에)." />
        : <Card class="hub fold-card">{list.map(row)}</Card>)}
    </Page>
  )
}

const noteOf = (g: Grammar) => <><b>{g.title}</b><br /><span lang="ko">{g.pattern}</span></>

/** Khoét mẫu ngữ pháp trong câu, chọn mẫu đúng. null: câu này không khoét chắc chắn được. */
function clozeQuestion(g: Grammar, e: { ko: string; vi: string }): DrillQ | null {
  const at = canCloze(g) && cloze(e.ko, g.pattern)
  const others = at ? distractors(g, e.ko, R.grammarList(), R.shuffle).map((x) => x.pattern) : []
  if (!at || others.length < 3) return null
  const options = R.shuffle([g.pattern, ...others])
  return {
    options, answer: options.indexOf(g.pattern), id: g.id, label: 'Chọn mẫu ngữ pháp cho chỗ trống', say: e.ko, recap: e,
    prompt: <><div class="sent-l" lang="ko">{e.ko.slice(0, at[0])}<span class="gap-blank" aria-label="chỗ trống" />{e.ko.slice(at[1])}</div><div class="small muted center">{e.vi}</div></>,
    note: <>{noteOf(g)}<br /><span lang="ko">{e.ko}</span></>,
  }
}

const MIX = ['FILL', 'ORDER', 'FILL', 'LISTEN', 'FILL', 'MEANING']
/** Bài tập ngữ pháp: mỗi câu ví dụ một câu hỏi. Câu không khoét được mẫu thì chuyển sang sắp xếp hoặc đọc hiểu. */
export function grammarQuestions(items: R.GrammarSentence[], mode: string): DrillQ[] {
  const pool = R.grammarSentences().map((x) => ({ ko: x.ko, vi: x.vi, level: x.g.level }))
  return items.flatMap((x, i) => {
    const kinds = [mode === 'mix' ? MIX[i % MIX.length] : mode, 'ORDER', 'MEANING']
    for (const k of kinds) {
      if (k === 'FILL') { const q = clozeQuestion(x.g, x); if (q) return [q]; continue }
      const near = pool.filter((p) => Math.abs(p.level - x.g.level) <= 1)
      const q = rowQuestion({ ko: x.ko, vi: x.vi, level: x.g.level }, k as SKind, near)
      if (q) return [{ ...sentenceDrill(q, noteOf(x.g)), id: x.g.id }]
    }
    return []
  })
}

/** Câu hỏi ôn một mẫu: khoét mẫu trong câu ví dụ, sắp xếp câu, hoặc chọn mẫu theo nghĩa. */
function question(g: Grammar): DrillQ | null {
  const examples = R.shuffle(JSON.parse(g.examples) as { ko: string; vi: string }[])
  for (const e of examples) { const q = clozeQuestion(g, e); if (q) return q }
  for (const e of examples) { const q = rowQuestion({ ...e, level: g.level }, 'ORDER', []); if (q) return { ...sentenceDrill(q, noteOf(g)), id: g.id } }
  const meaning = meaningOf(g.title)
  const others = meaning ? distractors(g, examples[0]?.ko ?? '', R.grammarList(), R.shuffle).map((x) => x.pattern) : []
  if (others.length < 3) return null
  const options = R.shuffle([g.pattern, ...others])
  return { options, answer: options.indexOf(g.pattern), id: g.id, label: 'Mẫu nào có nghĩa này?', prompt: <div class="title-l center">{shortMeaning(meaning)}</div>, note: noteOf(g), recap: { ko: examples[0].ko, vi: `${g.title}: ${examples[0].vi}` } }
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
    for (const g of pool) { if (out.length >= COUNT) break; const q = question(g); if (q) out.push(q) }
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
