import { ChevronDown } from 'lucide-preact'
import { alsoRight, conjugate, formInfo, FORMS, HONOR_WORD, isBoth, kindOf, RULES, ruleOf, wrongForms, type FormId, type VerbKind } from '../data/conjugate'
import * as R from '../data/repo'
import { speak } from '../data/tts'
import { Card, Chip, Rom, Segmented, shortMeaning, WordFace } from '../ui/components'
import { useKept } from '../ui/router'
import { Drill, type DrillQ } from './Drill'

const COUNT = 10
const DEFAULT: FormId[] = ['yo', 'past', 'future', 'formal']
/** Từ thuộc hai loại thì các dạng này khác nhau theo nghĩa, không đem ra hỏi. */
const BY_KIND: FormId[] = ['modNow', 'modPast', 'plain', 'lets']

const kindLabel = (k: VerbKind) => (k === 'verb' ? 'động từ' : 'tính từ')

function makeQuestions(level: number, forms: FormId[], typed: boolean): DrillQ[] {
  const pool = R.verbs(level, 80).flatMap((w) => { const kind = kindOf(w.word, w.pos); return kind ? [{ w, kind }] : [] })
  // Từ bất quy tắc hay sai hơn nên chiếm khoảng một nửa số câu; đuôi 하다 dễ nên chỉ giữ hai từ.
  const rule = new Map(pool.map((p) => [p.w.word, ruleOf(p.w.word, p.kind)]))
  const odd = pool.filter((p) => !['regular', 'ha'].includes(rule.get(p.w.word)!))
  const plain = pool.filter((p) => rule.get(p.w.word) === 'regular')
  const ha = pool.filter((p) => rule.get(p.w.word) === 'ha')
  const mix = R.shuffle([...odd.slice(0, 5), ...ha.slice(0, 2), ...plain.slice(0, 5)])
  const rest = pool.filter((p) => !mix.includes(p))
  const out: DrillQ[] = []
  for (const { w, kind } of [...mix, ...rest]) {
    if (out.length >= COUNT) break
    const usable = forms.filter((f) => conjugate(w.word, kind, f) && !(isBoth(w.pos) && BY_KIND.includes(f)) && !(f === 'honor' && HONOR_WORD[w.word]))
    if (!usable.length) continue
    const form = usable[Math.floor(Math.random() * usable.length)]
    const right = conjugate(w.word, kind, form)!
    const wrong = R.shuffle(wrongForms(w.word, kind, form).slice(0, 4)).slice(0, 3)
    if (wrong.length < 3) continue
    const options = R.shuffle([right, ...wrong])
    const info = formInfo(form)
    const r = RULES.find((x) => x.id === ruleOf(w.word, kind))!
    out.push({
      label: `${info.title} · ${info.ending}`, options, answer: options.indexOf(right), say: right,
      accept: typed ? [right, ...alsoRight(w.word, kind, form)] : undefined,
      prompt: (
        <>
          <WordFace text={w.word} />
          <div class="center">{shortMeaning(w.meaning)}</div>
          <div class="tiny muted">{kindLabel(kind)}</div>
        </>
      ),
      note: <><b>{r.title}.</b> {r.note}</>,
      recap: { ko: `${w.word} → ${right}`, vi: `${shortMeaning(w.meaning)} · ${info.title}` },
    })
  }
  return out
}

/** Luyện chia động từ, tính từ. */
export function Conjugation() {
  const [st, set] = useKept<{ level: number; forms: FormId[]; mode: 'pick' | 'type' }>('conj-setup', () => ({ level: 0, forms: DEFAULT, mode: 'pick' }))
  const toggle = (f: FormId) => {
    if (!st.forms.includes(f)) set({ forms: [...st.forms, f] })
    else if (st.forms.length > 1) set({ forms: st.forms.filter((x) => x !== f) })
  }
  return (
    <Drill id="conj" title="Chia động từ" make={() => makeQuestions(st.level, st.forms, st.mode === 'type')} setup={
      <>
        <p class="body-l">Cho một động từ hoặc tính từ, chọn dạng chia đúng. Khoảng một nửa số câu là từ bất quy tắc.</p>
        <Card>
          <div class="title-s">Đuôi cần luyện</div>
          {[...new Set(FORMS.map((f) => f.group))].map((g) => (
            <div key={g}>
              <div class="small muted">{g}</div>
              <div class="chips mt8">
                {FORMS.filter((f) => f.group === g).map((f) => (
                  <Chip key={f.id} selected={st.forms.includes(f.id)} onClick={() => toggle(f.id)}>
                    <span><b lang="ko">{f.ending}</b> <span class="tiny">{f.title}</span></span>
                  </Chip>
                ))}
              </div>
            </div>
          ))}
        </Card>
        <Card>
          <div class="title-s">Từ</div>
          <div class="chips">
            <Chip selected={st.level === 0} onClick={() => set({ level: 0 })}>Từ đã học</Chip>
            {R.LEVELS.map((l) => <Chip key={l} selected={st.level === l} onClick={() => set({ level: l })}>{R.levelName(l)}</Chip>)}
          </div>
        </Card>
        <Card>
          <div class="title-s">Cách trả lời</div>
          <Segmented value={st.mode} options={[{ id: 'pick', label: 'Chọn đáp án' }, { id: 'type', label: 'Tự gõ' }]} onChange={(mode) => set({ mode })} />
        </Card>
        <details class="card">
          <summary class="title-s">Quy tắc chia và các nhóm bất quy tắc</summary>
          {RULES.map((r) => <p class="small" key={r.id}><b>{r.title}.</b> {r.note}</p>)}
        </details>
      </>
    } />
  )
}

/** Bảng chia của một từ, gập lại trên trang từ. */
export function ConjugationTable({ word, pos }: { word: string; pos: string }) {
  const kind = kindOf(word, pos)
  if (!kind) return null
  const rule = RULES.find((r) => r.id === ruleOf(word, kind))!
  const rows = FORMS.flatMap((f) => {
    const form = conjugate(word, kind, f.id)
    if (!form) return []
    const other = isBoth(pos) && word !== '있다' && f.id === 'modNow' ? conjugate(word, kind === 'verb' ? 'adj' : 'verb', f.id) : null
    return [{ f, form, extra: other && other !== form ? `${kind === 'verb' ? 'nghĩa tính từ' : 'nghĩa động từ'}: ${other}` : f.id === 'honor' && HONOR_WORD[word] ? `thường dùng ${HONOR_WORD[word]}` : '' }]
  })
  return (
    <details class="card conj">
      <summary class="row between">
        <span><span class="title-m block">Bảng chia</span><span class="small muted">{rule.title} · {conjugate(word, kind, 'yo')}, {conjugate(word, kind, 'past')}…</span></span>
        <ChevronDown size={20} class="muted" />
      </summary>
      <p class="small">{rule.note}</p>
      <div class="list">
        {rows.map(({ f, form, extra }) => (
          <button type="button" class="list-row" key={f.id} aria-label={`Nghe ${form}`} onClick={() => speak(form)}>
            <span class="grow"><span class="small block">{f.title}</span><span class="tiny muted" lang="ko">{f.ending}</span></span>
            <span class="conj-form">
              <span class="title-m block" lang="ko">{form}</span>
              <Rom text={form} class="tiny" />
              {extra && <span class="tiny muted block">{extra}</span>}
            </span>
          </button>
        ))}
      </div>
    </details>
  )
}
