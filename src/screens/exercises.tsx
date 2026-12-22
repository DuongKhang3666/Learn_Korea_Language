import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Volume2 } from 'lucide-preact'
import { answerFeedback } from '../data/feedback'
import { shuffle, type StudyItem } from '../data/repo'
import { speak } from '../data/tts'
import { Pron, Rom, shortMeaning } from '../ui/components'

/** Ghép các âm tiết thành từ theo nghĩa. */
export function BuildView({ item, tiles, answered, onAnswer }: { item: StudyItem; tiles: string[]; answered: boolean; onAnswer: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number[]>([])
  const word = picked.map((i) => tiles[i]).join('')
  const pick = (i: number) => {
    if (answered) return
    const next = [...picked, i]
    setPicked(next)
    if (next.length < item.word.length) return
    const ok = next.map((k) => tiles[k]).join('') === item.word
    answerFeedback(ok)
    speak(item.word)
    onAnswer(ok)
  }
  return (
    <div class="question">
      <div class="label accent-primary">Ghép âm tiết thành từ</div>
      <div class="q-prompt">
        <div class="title-l center">{shortMeaning(item.meaning)}</div>
        <div class="slots" lang="ko">
          {[...item.word].map((c, i) => {
            const got = word[i]
            const state = !answered ? '' : got === c ? 'correct' : 'wrong'
            return (
              <button type="button" key={i} class={`slot ${state}`} aria-label={got ? `Bỏ ${got}` : 'Ô trống'} disabled={answered || !got}
                onClick={() => setPicked(picked.slice(0, i))}>{got ?? ''}</button>
            )
          })}
        </div>
        {answered && <Pron word={item.word} pron={item.pron} class="pron-m" />}
      </div>
      <div class="tiles" lang="ko">
        {tiles.map((t, i) => (
          <button type="button" key={i} class="syllable" disabled={answered || picked.includes(i)} onClick={() => pick(i)}>{t}</button>
        ))}
      </div>
    </div>
  )
}

/** Nối từ tiếng Hàn với nghĩa. */
export function MatchView({ items, onDone }: { items: StudyItem[]; onDone: () => void }) {
  const left = useMemo(() => shuffle(items), [items])
  const right = useMemo(() => shuffle(items), [items])
  const [solved, setSolved] = useState<string[]>([])
  const [sel, setSel] = useState<{ side: 0 | 1; key: string } | null>(null)
  const [miss, setMiss] = useState<[string, string] | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const tap = (side: 0 | 1, item: StudyItem) => {
    if (solved.includes(item.key) || miss) return
    if (side === 0) speak(item.word)
    if (!sel || sel.side === side) return setSel({ side, key: item.key })
    setSel(null)
    if (sel.key === item.key) {
      answerFeedback(true)
      const next = [...solved, item.key]
      setSolved(next)
      if (next.length === items.length) onDone()
    } else {
      answerFeedback(false)
      setMiss(side === 0 ? [item.key, sel.key] : [sel.key, item.key])
      timer.current = window.setTimeout(() => setMiss(null), 600)
    }
  }
  const cls = (side: 0 | 1, key: string) =>
    solved.includes(key) ? 'solved' : miss?.[side] === key ? 'wrong' : sel?.side === side && sel.key === key ? 'picked' : ''

  return (
    <div class="question">
      <div class="label accent-primary">Nối từ với nghĩa</div>
      <div class="match">
        {left.map((l, i) => [
          <button type="button" key={`l${l.key}`} class={`option ${cls(0, l.key)}`} disabled={solved.includes(l.key)} onClick={() => tap(0, l)}>
            <span class="title-m" lang="ko">{l.word}</span>
          </button>,
          <button type="button" key={`r${right[i].key}`} class={`option ${cls(1, right[i].key)}`} disabled={solved.includes(right[i].key)} onClick={() => tap(1, right[i])}>
            <span class="clamp2 small">{shortMeaning(right[i].meaning)}</span>
          </button>,
        ])}
      </div>
    </div>
  )
}

/** Điền từ vừa học vào câu có bản dịch. */
export function FillView({ ko, vi, pos, word, options, answer, chosen, onChoose }: {
  ko: string; vi: string; pos: number; word: string; options: string[]; answer: number; chosen: number; onChoose: (i: number) => void
}) {
  const answered = chosen >= 0
  return (
    <div class="question">
      <div class="label accent-primary">Điền từ vào câu</div>
      <div class="q-prompt">
        <div class="sent-l" lang="ko">
          {ko.slice(0, pos)}
          {answered ? <b class="accent-primary">{word}</b> : <span class="gap-blank" aria-label="chỗ trống" />}
          {ko.slice(pos + word.length)}
        </div>
        {answered && <Rom text={ko} class="small" />}
        <div class="muted center">{vi}</div>
        {answered && <button type="button" class="icon-btn tonal sm" aria-label="Nghe câu" onClick={() => speak(ko)}><Volume2 size={18} /></button>}
      </div>
      <div class="options two">
        {options.map((opt, i) => {
          const state = !answered ? '' : i === answer ? 'correct' : i === chosen ? 'wrong' : ''
          return (
            <button type="button" key={opt} class={`option ${state}`} disabled={answered && !state} onClick={() => {
              if (answered) return
              answerFeedback(i === answer)
              speak(ko)
              onChoose(i)
            }}><span class="title-m" lang="ko">{opt}</span></button>
          )
        })}
      </div>
    </div>
  )
}
