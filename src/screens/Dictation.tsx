import { useMemo, useState } from 'preact/hooks'
import { dictations } from '../data/extras'
import { answerFeedback } from '../data/feedback'
import { hasHangul, syllables } from '../data/hangul'
import * as R from '../data/repo'
import { matchScore } from '../data/speech'
import { speak } from '../data/tts'
import { AnswerBar, ListenButton, Page, Rom } from '../ui/components'
import { WordTiles } from '../ui/tiles'
import { SetResult, type SetRun } from './SentenceSets'
import { ColoredSentence, KoreanInput, useRows, useSpeakOnce } from './Skills'

/** Nghe chép: nghe câu rồi ghép các cụm (có vài cụm thừa) hoặc gõ lại cả câu. */
export function DictationRun({ run }: { run: SetRun }) {
  const { row, index, total, percent, score, next, again } = useRows(run, (r) => dictations(r.rows(), R.shuffle))
  const [picked, setPicked] = useState<number[]>([])
  const [text, setText] = useState('')
  const [checked, setChecked] = useState(false)
  const tiles = run.mode === 'tiles'
  const input = tiles && row ? picked.map((i) => row.tiles[i]).join(' ') : text
  const result = useMemo(() => (row && checked ? matchScore(row.ko, input, false) : null), [row, checked])
  useSpeakOnce(row?.ko)

  if (!row) return <SetResult run={run} percent={percent} count={total} onAgain={again} />
  const check = () => {
    const s = matchScore(row.ko, input, false).score
    setChecked(true)
    score(s)
    answerFeedback(s === 100)
    speak(row.ko)
  }
  const go = () => { setPicked([]); setText(''); setChecked(false); next() }
  const extra = result ? syllables(input).length - syllables(row.ko).length : 0
  return (
    <Page title={run.title} progress={{ at: index + (checked ? 1 : 0), of: total, count: `${index + 1}/${total}` }} footer={result
      ? <AnswerBar ok={result.score === 100} label={index + 1 < total ? 'Câu tiếp' : 'Xem kết quả'} onNext={go}>{result.score < 100 && `Đúng ${result.score}%`}</AnswerBar>
      : <button type="button" class="btn filled block lg" disabled={!hasHangul(input)} onClick={check}>Kiểm tra</button>}>
      <div class="step column gap" key={index}>
        <h2 class="q-title">{tiles ? 'Nghe và ghép lại câu' : 'Nghe và gõ lại câu'}</h2>
        <div class="column center">
          <ListenButton sound={row.ko} />
          <button type="button" class="btn text" onClick={() => speak(row.ko, true)}>Nghe chậm</button>
        </div>
        {result && (
          <div class="feedback center">
            <ColoredSentence text={row.ko} marks={result.marks} />
            <Rom text={row.ko} class="small" />
            <div class="small">{row.vi}</div>
            {result.score < 100 && <div class="small muted">Đỏ: thiếu hoặc sai. Cam: chỉ lệch một nét.{extra > 0 && ` Bạn viết thừa ${extra} âm tiết.`}</div>}
            {result.score < 100 && !tiles && <div class="small">Bạn viết: <span lang="ko">{input}</span></div>}
          </div>
        )}
        {tiles ? <WordTiles tokens={row.tiles} picked={picked} onPicked={setPicked} disabled={checked} showBank={!checked} hint="Chạm hoặc kéo các cụm bạn nghe được" />
          : !checked && <KoreanInput value={text} disabled={checked} onInput={setText} />}
      </div>
    </Page>
  )
}
