import { useEffect, useMemo, useState } from 'preact/hooks'
import { Check, CircleCheck, Volume2, X } from 'lucide-preact'
import { content, type Reading as ReadingRow } from '../data/content'
import { answerFeedback, finishFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { hasHangul, romanize, syllables } from '../data/hangul'
import { canSpeak, speak, speakDialogue, stopSpeaking } from '../data/tts'
import { userVersion } from '../data/user'
import { Card, Chip, HanViet, LevelBadge, Page, Pron, TtsWarning, Modal, ResultHero } from '../ui/components'
import { nav } from '../ui/router'

type Tok = [string, string]
interface Para { t: Tok[]; vi: string; sp?: string }
interface Question { q: string; o: string[]; a: number }

const paraText = (p: Para) => p.t.map((x) => x[0]).join(' ')

function parse<T>(json: string): T[] {
  try { return JSON.parse(json) as T[] } catch { return [] }
}

export function Reading({ id }: { id: number }) {
  const r = useMemo(() => content.reading(id), [id])
  const paras = useMemo(() => (r ? parse<Para>(r.body) : []), [r])
  const questions = useMemo(() => (r ? parse<Question>(r.questions) : []), [r])
  const [showRom, setShowRom] = useState(false)
  const [showVi, setShowVi] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [done, setDone] = useState(false)
  const [next, setNext] = useState<R.PathItem | null>(null)
  const [lookup, setLookup] = useState<Tok | null>(null)
  useEffect(() => () => stopSpeaking(), [])

  if (!r) return <Page title="Bài đọc"><p>Không tìm thấy bài đọc.</p></Page>
  const title = `Bài đọc · ${R.levelName(r.level)}`

  if (done) {
    const correct = questions.filter((q, i) => answers[i] === q.a).length
    return (
      <Page title={title}>
        <div class="result">
          <ResultHero right={questions.length ? correct : undefined} total={questions.length} title={`Hoàn thành: ${r.title}`} />
          {next && <button type="button" class="btn filled block" onClick={() => nav.replace(R.itemRoute(next))}>Tiếp theo: {R.itemLabel(next)}</button>}
          <button type="button" class="btn outlined block" onClick={() => { setAnswers({}); setDone(false) }}>Đọc lại bài</button>
          <button type="button" class="btn outlined block" onClick={() => nav.back()}>Xong</button>
        </div>
      </Page>
    )
  }

  const allAnswered = questions.every((_, i) => i in answers)
  const size = paras.reduce((n, p) => n + syllables(paraText(p)).length, 0)

  return (
    <Page title={title} footer={
      <button
        type="button" class="btn filled block lg" disabled={!allAnswered}
        onClick={() => { R.completeReading(r.id); finishFeedback(); setNext(R.nextItem()); setDone(true); window.scrollTo(0, 0) }}
      >
        {allAnswered ? 'Hoàn thành bài đọc' : 'Trả lời hết câu hỏi để hoàn thành'}
      </button>
    }>
      <TtsWarning />
      <div class="row gap">
        <div class="grow">
          <h2 class="headline" lang="ko">{r.titleKo}</h2>
          <div class="title-m muted">{r.title}</div>
        </div>
        <LevelBadge level={r.level} />
      </div>
      <div class="small muted">{size} âm tiết · chạm vào một từ để xem nghĩa</div>
      <div class="row gap wrap-row">
        <Chip selected={showRom} onClick={() => setShowRom(!showRom)}>Phiên âm</Chip>
        <Chip selected={showVi} onClick={() => setShowVi(!showVi)}>Bản dịch</Chip>
        <Chip selected={hidden} onClick={() => setHidden(!hidden)}>Ẩn chữ để nghe</Chip>
        <span class="grow" />
        <button type="button" class="btn tonal sm" onClick={() => speakDialogue(paras.map((p) => [p.sp ?? '', paraText(p)] as [string, string]))}><Volume2 size={18} /> Nghe cả bài</button>
      </div>

      <Card>
        <div class={`reading ${hidden ? 'veiled' : ''}`}>
          {paras.map((p, i) => (
            <div class="reading-para" key={i}>
              <div class="row gap align-top">
                <div class={`reading-text ${showRom ? 'ruby' : ''}`} lang="ko">
                  {p.sp && <TokenView tok={[`${p.sp}:`, '']} showRom={showRom} bold />}
                  {p.t.map((t, j) => (
                    <TokenView key={j} tok={t} showRom={showRom} onClick={t[1] ? () => { setLookup(t); if (canSpeak(t[0])) speak(t[0]) } : undefined} />
                  ))}
                </div>
                <button type="button" class="icon-btn" aria-label="Nghe đoạn này" onClick={() => speak(paraText(p))}><Volume2 size={20} /></button>
              </div>
              {showVi && p.vi && <div class="reading-vi">{p.vi}</div>}
            </div>
          ))}
        </div>
      </Card>

      {questions.length > 0 && <h3 class="section-title">Câu hỏi đọc hiểu</h3>}
      {questions.map((q, qi) => {
        const chosen = answers[qi]
        return (
          <Card key={qi}>
            <div class="title-s">{qi + 1}. {q.q}</div>
            <div class="reading-options">
              {q.o.map((opt, oi) => {
                const state = chosen === undefined ? '' : oi === q.a ? 'correct' : oi === chosen ? 'wrong' : ''
                return (
                  <button
                    type="button" key={oi} class={`option left ${state}`} disabled={chosen !== undefined && !state}
                    onClick={() => { if (chosen === undefined) { answerFeedback(oi === q.a); setAnswers({ ...answers, [qi]: oi }) } }}
                  >
                    <span class="grow">{String.fromCharCode(65 + oi)}. {opt}</span>
                    {state === 'correct' && <Check size={20} aria-label="Đáp án đúng" />}
                    {state === 'wrong' && <X size={20} aria-label="Sai" />}
                  </button>
                )
              })}
            </div>
          </Card>
        )
      })}

      {lookup && <WordLookup tok={lookup} onClose={() => setLookup(null)} />}
    </Page>
  )
}

function TokenView({ tok, showRom, bold = false, onClick }: { tok: Tok; showRom: boolean; bold?: boolean; onClick?: () => void }) {
  const body = (
    <>
      {showRom && <span class="tok-rom">{hasHangul(tok[0]) ? romanize(tok[0]) : '\u00a0'}</span>}
      <span class="tok-ko">{tok[0]}</span>
    </>
  )
  if (!onClick) return <span class={`tok ${bold ? 'bold' : ''}`}>{body}</span>
  return <button type="button" class="tok word" onClick={onClick}>{body}</button>
}

/** Bảng tra nhanh: dạng trong bài (먹었어요) → từ trong từ điển (먹다). */
function WordLookup({ tok, onClose }: { tok: Tok; onClose: () => void }) {
  const { word, hit } = useMemo(() => {
    const surface = syllables(tok[0]).join('')
    const direct = R.suggest(tok[1]) ?? R.suggest(surface) ?? R.dictionaryForms(surface)[0] ?? null
    return { word: direct?.word ?? tok[1], hit: direct }
  }, [tok])
  const item = useMemo(() => content.word(word), [word])
  const surface = tok[0].replace(/[.,!?~"“”‘’…]/g, '')
  return (
    <Modal label={word} onClose={onClose}>
      {(close) => <>
        {surface !== word && <div class="small muted" lang="ko">{surface} →</div>}
        <div class="row gap">
          <span class="word-face lg" lang="ko">{word}</span>
          {hit?.level ? <LevelBadge level={hit.level} /> : null}
        </div>
        <Pron word={word} pron={hit?.pron} class="pron-m" />
        {item && <HanViet hanja={item.hanja} hanViet={item.hanViet} left />}
        <p>{hit ? hit.meaning : 'Không tìm thấy trong từ điển (có thể là tên riêng).'}</p>
        <div class="row end gap">
          {hit && <button type="button" class="btn text" onClick={() => close(() => { onClose(); nav.go(`/word/${word}`) })}>Chi tiết</button>}
          <button type="button" class="btn text" onClick={() => close()}>Đóng</button>
        </div>
      </>}
    </Modal>
  )
}

/** Danh sách mọi bài đọc, chia theo cấp. */
export function ReadingList() {
  userVersion.value
  const list = useMemo<ReadingRow[]>(() => content.readingsAll(), [])
  const isRead = (r: ReadingRow) => R.isDone({ kind: 'reading', level: r.level, id: r.id, afterLesson: r.afterLesson, title: r.title, titleKo: r.titleKo })
  const levels = [...new Set(list.map((r) => r.level))]
  return (
    <Page title="Bài đọc">
      <p class="small muted">
        Đã đọc {list.filter(isRead).length}/{list.length} bài. Bài đọc xen giữa lộ trình theo từng cấp, kèm câu hỏi đọc hiểu. Chạm vào từ lạ để xem nghĩa.
      </p>
      {levels.map((level) => {
        const rs = list.filter((r) => r.level === level)
        return (
          <Card key={level}>
            <div class="title-m accent-primary">{R.levelName(level)} · {rs.filter(isRead).length}/{rs.length}</div>
            <div class="list">
            {rs.map((r) => (
              <button type="button" class="list-row" key={r.id} onClick={() => nav.go(`/reading/${r.id}`)}>
                <div class="grow">
                  <div class="title-m">{r.title}</div>
                  <div class="small muted" lang="ko">{r.titleKo}</div>
                </div>
                {isRead(r) && <CircleCheck class="accent" aria-label="Đã đọc" />}
              </button>
            ))}
            </div>
          </Card>
        )
      })}
    </Page>
  )
}
