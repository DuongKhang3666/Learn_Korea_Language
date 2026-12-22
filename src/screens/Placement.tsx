import { useState } from 'preact/hooks'
import * as R from '../data/repo'
import { updateSettings } from '../data/settings'
import { setFlag } from '../data/user'
import { Chip, Page, Progress } from '../ui/components'
import { buildQuestions, QuestionView, type Question } from './questions'

const PER_LEVEL = 5
/** Sai từ 2 câu trở lên ở một cấp thì dừng: nên học từ cấp đó. */
const MAX_WRONG = 1

const questionsAt = (level: number): Question[] =>
  buildQuestions(R.levelWords(level, PER_LEVEL), R.distractors(level, 60), ['WORD_TO_MEANING'])

/** Kiểm tra đầu vào: 5 từ mỗi cấp, dừng ở cấp đầu tiên chưa vững. */
export function Placement({ onDone, onBack }: { onDone: (level: number) => void; onBack: () => void }) {
  const [level, setLevel] = useState(1)
  const [qs, setQs] = useState<Question[]>(() => questionsAt(1))
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState(-1)
  const [wrong, setWrong] = useState(0)
  const [result, setResult] = useState(0)

  if (result) {
    return (
      <Page title="Kết quả" onBack={onBack} footer={<button type="button" class="btn filled block lg" onClick={() => onDone(result)}>Bắt đầu từ TOPIK {result}</button>}>
        <div class="result">
          <div class="emoji pop">🧭</div>
          <div class="headline">Nên bắt đầu từ TOPIK {result}</div>
          <p class="muted center">
            {result === 1 ? 'Học lại từ đầu cho chắc. Bài nào đã biết, bấm "Kiểm tra luôn" để qua nhanh.' : `Bạn đã vững phần lớn từ dưới TOPIK ${result}. Các cấp trước vẫn mở để xem lại lúc cần.`}
          </p>
          <div class="chips center">
            {R.LEVELS.map((l) => <Chip key={l} selected={l === result} onClick={() => setResult(l)}>{R.levelName(l)}</Chip>)}
          </div>
        </div>
      </Page>
    )
  }

  const answer = (i: number) => {
    setChosen(i)
    if (i !== qs[index].answerIndex) setWrong(wrong + 1)
  }
  const next = () => {
    if (wrong > MAX_WRONG) return setResult(level)
    if (index + 1 < qs.length) { setIndex(index + 1); setChosen(-1); return }
    if (level === R.LEVELS.length) return setResult(level)
    setLevel(level + 1)
    setQs(questionsAt(level + 1))
    setIndex(0)
    setChosen(-1)
    setWrong(0)
  }
  return (
    <Page title="Kiểm tra trình độ" onBack={onBack} footer={chosen === -1
      ? <button type="button" class="btn outlined block lg" onClick={() => answer(-2)}>Tôi không biết từ này</button>
      : <button type="button" class="btn filled block lg" onClick={next}>Tiếp tục</button>}>
      <div class="row between label"><span>{R.levelName(level)}</span><span>Câu {index + 1}/{qs.length}</span></div>
      <Progress value={((level - 1) * PER_LEVEL + index + 1) / (R.LEVELS.length * PER_LEVEL)} />
      <div class="step" key={`${level}-${index}`}>
        <QuestionView q={qs[index]} chosen={chosen === -2 ? qs[index].answerIndex : chosen} onChoose={answer} />
      </div>
    </Page>
  )
}

/** Lưu cấp bắt đầu. Đã biết từ vựng thì coi như đã đọc được Hangul. */
export function applyStartLevel(level: number, readsHangul: boolean) {
  if (readsHangul) setFlag('hangul_done')
  updateSettings({ startLevel: level })
}
