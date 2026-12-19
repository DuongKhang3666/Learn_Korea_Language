import { useMemo, useState } from 'preact/hooks'
import { content } from '../data/content'
import * as R from '../data/repo'
import { speak } from '../data/tts'
import { Card, ExampleRow, Page, Progress, Rom, TtsWarning } from '../ui/components'
import { nav } from '../ui/router'

interface GrammarExample { ko: string; tokens: string[]; vi: string }

function parseExamples(json: string): GrammarExample[] {
  try {
    return (JSON.parse(json) as { ko: string; vi: string }[]).map((o) => ({ ...o, tokens: o.ko.split(' ') }))
  } catch {
    return []
  }
}

/** Văn bản có **in đậm**. */
function RichText({ text }: { text: string }) {
  return <p class="body-l">{text.split('**').map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p))}</p>
}

export function Grammar({ id }: { id: number }) {
  const g = useMemo(() => content.grammar(id), [id])
  const examples = useMemo(() => (g ? parseExamples(g.examples) : []), [g])
  const [mode, setMode] = useState<'read' | 'practice' | 'done'>('read')
  const [next, setNext] = useState<R.PathItem | null>(null)

  if (!g) return <Page title="Ngữ pháp"><p>Không tìm thấy bài ngữ pháp.</p></Page>
  const title = `Ngữ pháp · ${R.levelName(g.level)}`

  if (mode === 'done') {
    return (
      <Page title={title}>
        <div class="result">
          <div class="emoji">🎉</div>
          <div class="title-l center">Hoàn thành: {g.title}</div>
          <Card tone="secondary">
            <div class="label">Ghi nhớ</div>
            <div class="title-m">{g.pattern}</div>
          </Card>
          {next && <button type="button" class="btn filled block" onClick={() => nav.replace(R.itemRoute(next))}>Tiếp theo: {R.itemLabel(next)}</button>}
          <button type="button" class="btn outlined block" onClick={() => setMode('read')}>Xem lại bài</button>
          <button type="button" class="btn outlined block" onClick={() => nav.back()}>Xong</button>
        </div>
      </Page>
    )
  }

  if (mode === 'practice') {
    return (
      <Page title={title}>
        <OrderingPractice examples={examples} onDone={() => { R.completeGrammar(g.id); setNext(R.nextItem()); setMode('done') }} />
      </Page>
    )
  }

  return (
    <Page title={title} footer={
      <button type="button" class="btn filled block lg" disabled={examples.length === 0} onClick={() => setMode('practice')}>Luyện tập: sắp xếp câu</button>
    }>
      <TtsWarning />
      <h2 class="headline" lang="vi">{g.title}</h2>
      <div class="pattern" lang="ko">{g.pattern}</div>
      {g.body.split('\n').filter((l) => l.trim()).map((l, i) => <RichText key={i} text={l.trim()} />)}
      <h3 class="section-title">Ví dụ</h3>
      <Card>
        <div class="examples flush">
          {examples.map((ex, i) => <ExampleRow key={i} ko={ex.ko} vi={ex.vi} />)}
        </div>
      </Card>
    </Page>
  )
}

/** Bài tập: chạm các cụm từ theo đúng thứ tự để tạo thành câu. */
function OrderingPractice({ examples, onDone }: { examples: GrammarExample[]; onDone: () => void }) {
  // Chỉ dùng câu có từ 3 phần trở lên cho bài sắp xếp.
  const items = useMemo(() => {
    const long = examples.filter((e) => e.tokens.length >= 3)
    return long.length ? long : examples
  }, [examples])
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const ex = items[index]
  const pool = useMemo(() => {
    const idx = ex.tokens.map((_, i) => i)
    let s = R.shuffle(idx)
    for (let t = 0; t < 5 && ex.tokens.length > 1 && s.every((v, i) => v === i); t++) s = R.shuffle(idx)
    return s
  }, [index])

  const nextSentence = () => {
    if (index + 1 >= items.length) return onDone()
    setIndex(index + 1); setChosen([]); setChecked(null)
  }
  const check = () => {
    const ok = chosen.map((i) => ex.tokens[i]).join(' ') === ex.ko
    setChecked(ok)
    speak(ex.ko)
  }

  return (
    <>
      <Progress value={(index + 1) / items.length} />
      <div class="label accent-primary">Câu {index + 1}/{items.length} · Sắp xếp thành câu đúng</div>
      <Card><div class="title-m">{ex.vi}</div></Card>
      <div class="answer-box" aria-label="Câu đang ghép">
        {chosen.map((i) => (
          <button type="button" key={i} class="token outlined" lang="ko" onClick={() => checked === null && setChosen(chosen.filter((x) => x !== i))}>{ex.tokens[i]}</button>
        ))}
      </div>
      <div class="token-pool">
        {pool.filter((i) => !chosen.includes(i)).map((i) => (
          <button type="button" key={i} class="token filled" lang="ko" onClick={() => { if (checked === null) { setChosen([...chosen, i]); speak(ex.tokens[i]) } }}>{ex.tokens[i]}</button>
        ))}
      </div>
      {checked === null ? (
        <button type="button" class="btn filled block" disabled={chosen.length !== ex.tokens.length} onClick={check}>Kiểm tra</button>
      ) : (
        <>
          <Card tone={checked ? 'secondary' : 'error'}>
            <div class="title-s">{checked ? 'Chính xác! 👍' : 'Chưa đúng. Câu đúng là:'}</div>
            <div class="title-l" lang="ko">{ex.ko}</div>
            <Rom text={ex.ko} />
          </Card>
          <div class="row gap">
            {!checked && <button type="button" class="btn text" onClick={() => { setChosen([]); setChecked(null) }}>Thử lại</button>}
            <button type="button" class="btn filled grow" onClick={nextSentence}>{index + 1 < items.length ? 'Câu tiếp' : 'Hoàn thành'}</button>
          </div>
        </>
      )}
    </>
  )
}
