import { useEffect } from 'preact/hooks'
import { Volume2 } from 'lucide-preact'
import { answerFeedback } from '../data/feedback'
import { confusables, pronounce } from '../data/hangul'
import { shuffle, type StudyItem } from '../data/repo'
import { speak } from '../data/tts'
import { Pron, shortMeaning } from '../ui/components'

export type QType = 'WORD_TO_MEANING' | 'MEANING_TO_WORD' | 'LISTEN_TO_WORD' | 'LISTEN_SOUND'
export const QTYPES: { id: QType; title: string }[] = [
  { id: 'WORD_TO_MEANING', title: 'Chọn nghĩa đúng' },
  { id: 'MEANING_TO_WORD', title: 'Chọn từ tiếng Hàn đúng' },
  { id: 'LISTEN_TO_WORD', title: 'Nghe và chọn từ' },
  { id: 'LISTEN_SOUND', title: 'Nghe và chọn chữ viết đúng' },
]

export interface Question { item: StudyItem; type: QType; options: StudyItem[]; answerIndex: number }

export function buildQuestions(targets: StudyItem[], pool: StudyItem[], types: QType[] = QTYPES.map((t) => t.id)): Question[] {
  return targets.map((item, i) => buildQuestion(item, types[(i + Math.floor(Math.random() * types.length)) % types.length], pool))
}

/**
 * Một câu hỏi. Đáp án nhiễu ưu tiên từ cùng loại, cùng số âm tiết (khó đoán hơn). Câu "chọn chữ viết"
 * dùng các biến thể dễ nghe nhầm của chính từ đó (가 / 카 / 까) để luyện tai.
 */
export function buildQuestion(item: StudyItem, type: QType, pool: StudyItem[]): Question {
  const make = (others: StudyItem[]) => {
    const options = shuffle([...others, item])
    return { item, type, options, answerIndex: options.findIndex((o) => o.key === item.key) }
  }
  if (type === 'LISTEN_SOUND') {
    const sounds = new Set([item.pron || pronounce(item.word)])
    // Bỏ biến thể đọc y hệt từ gốc (낫 / 낮) vì nghe không phân biệt được.
    const variants = shuffle(confusables(item.word)).filter((w) => !sounds.has(pronounce(w)) && !!sounds.add(pronounce(w))).slice(0, 3)
    if (variants.length === 3) return make(variants.map((word, k) => ({ ...item, key: `sound:${k}`, word, pron: '' })))
  }
  const seen = new Set<string>()
  const cost = (p: StudyItem) => Math.abs(p.word.length - item.word.length) + (p.pos.split(',')[0] === item.pos.split(',')[0] ? 0 : 2)
  const mine = shortMeaning(item.meaning)
  const others = shuffle(
    pool.filter((p) => p.word !== item.word && shortMeaning(p.meaning) !== mine && !seen.has(p.word) && !!seen.add(p.word)),
  ).sort((a, b) => cost(a) - cost(b)).slice(0, 3)
  return make(others)
}

/** Một câu hỏi trắc nghiệm. `chosen` = -1 khi chưa chọn. */
export function QuestionView({ q, chosen, onChoose }: { q: Question; chosen: number; onChoose: (i: number) => void }) {
  const listen = q.type === 'LISTEN_TO_WORD' || q.type === 'LISTEN_SOUND'
  useEffect(() => { if (listen) speak(q.item.word) }, [q])
  const title = QTYPES.find((t) => t.id === q.type)!.title
  return (
    <div class="question">
      <div class="label accent-primary">{title}</div>
      <div class="q-prompt">
        {q.type === 'WORD_TO_MEANING' && (
          <>
            <div class={`word-face ${q.item.word.length > 4 ? 'long' : ''}`} lang="ko">{q.item.word}</div>
            {chosen >= 0 && <Pron word={q.item.word} pron={q.item.pron} class="pron-m" />}
          </>
        )}
        {q.type === 'MEANING_TO_WORD' && <div class="title-l center">{shortMeaning(q.item.meaning)}</div>}
        {listen && (
          <>
            <button type="button" class="icon-btn tonal xl" aria-label="Nghe lại" onClick={() => speak(q.item.word)}><Volume2 size={44} /></button>
            {q.type === 'LISTEN_SOUND' && <div class="small muted center">{shortMeaning(q.item.meaning)}</div>}
          </>
        )}
      </div>
      <div class="options">
        {q.options.map((opt, i) => {
          const state = chosen < 0 ? '' : i === q.answerIndex ? 'correct' : i === chosen ? 'wrong' : ''
          return (
            <button type="button" key={opt.key} class={`option ${state}`} disabled={chosen >= 0 && !state} onClick={() => {
              if (chosen >= 0) return
              answerFeedback(i === q.answerIndex)
              // Đọc từ sau khi trả lời để nhớ âm (câu nghe đã đọc rồi).
              if (!listen) speak(q.item.word)
              onChoose(i)
            }}>
              {q.type === 'WORD_TO_MEANING' ? <span class="clamp2">{shortMeaning(opt.meaning)}</span> : (
                <span class="opt-word">
                  <span class="title-l" lang="ko">{opt.word}</span>
                  {chosen >= 0 && <Pron word={opt.word} pron={opt.pron} class="small" />}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
