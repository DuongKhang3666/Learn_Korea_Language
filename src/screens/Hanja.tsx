import { useMemo } from 'preact/hooks'
import { Shuffle } from 'lucide-preact'
import { evenRanges } from '../data/folds'
import * as R from '../data/repo'
import { userVersion } from '../data/user'
import { Page } from '../ui/components'
import { FoldGroups } from '../ui/groups'
import { LevelChips, useLevel } from '../ui/level'
import { nav } from '../ui/router'
import { Drill, type DrillQ } from './Drill'

/** Chữ Hán gốc: người Việt biết âm Hán Việt nên học theo gốc chữ nhớ được cả chùm từ. */

const known = (h: R.HanjaRow) => h.words.some((w) => R.isInReview(R.wordKey(w.word)))
const byLevel = (level: number) => R.hanjaIndex().filter((h) => h.level === level)

export function HanjaList() {
  userVersion.value
  const [level, setLevel] = useLevel()
  const rows = useMemo(() => byLevel(level), [level])
  const strong = rows.filter((h) => h.words.length > 1)
  const single = rows.length - strong.length
  return (
    <Page title="Chữ Hán gốc" footer={<button type="button" class="btn filled block lg" onClick={() => nav.go(`/hanja-quiz/${level}`)}><Shuffle size={20} /> Đoán nghĩa từ gốc Hán</button>}>
      <p class="muted">Hơn nửa từ tiếng Hàn có gốc Hán. Biết <b lang="ko">학</b> là HỌC thì đoán được <span lang="ko">학생</span> (học sinh), <span lang="ko">대학</span> (đại học), <span lang="ko">학자</span> (học giả).</p>
      <LevelChips value={level} onChange={setLevel} />
      <div class="small muted">{strong.length} chữ gặp lần đầu ở {R.levelName(level)} và có trong ít nhất hai từ, chữ tạo được nhiều từ đứng trước.{single > 0 && ` Còn ${single} chữ chỉ có trong một từ.`}</div>
      <FoldGroups key={level} store={`hanja-${level}`} open="0" unit="chữ" groups={evenRanges(strong.length, 30).map(([a, b], i) => ({
        key: String(i), title: `Chữ ${a + 1}–${b}`, note: strong.slice(a, a + 4).map((h) => h.hanViet.split(/[,;]/)[0].toUpperCase()).join(', '), total: b - a, done: strong.slice(a, b).filter(known).length,
        body: () => strong.slice(a, b).map((h) => (
          <button type="button" class="list-row" key={h.ch} onClick={() => nav.go(`/hanja/${h.ch}`)}>
            <span class="display-s char-col" lang="ko-Hani">{h.ch}</span>
            <span class="grow">
              <span class="title-m block">{h.hanViet.toUpperCase()} <span class="muted" lang="ko">{h.eum}</span></span>
              <span class="small muted clamp2" lang="ko">{h.words.slice(0, 5).map((w) => w.word).join(', ')}</span>
            </span>
            <span class="tag">{h.words.length} từ</span>
          </button>
        )),
      }))} />
    </Page>
  )
}

/** Cho từ và gốc Hán, chọn nghĩa; hoặc cho âm Hàn của chữ, chọn âm Hán Việt. */
export function HanjaQuiz({ level }: { level: number }) {
  const make = (): DrillQ[] => {
    const rows = byLevel(level).filter((h) => h.words.length > 1)
    const names = [...new Set(rows.map((h) => h.hanViet.split(/[,;]/)[0].trim().toUpperCase()))]
    const words = R.shuffle(R.shuffle(rows).slice(0, 40).flatMap((h) => h.words.filter((w) => w.level <= level && w.hanViet).slice(0, 1)))
    const chars = R.shuffle(rows).slice(0, 5).map((h): DrillQ => {
      const right = h.hanViet.split(/[,;]/)[0].trim().toUpperCase()
      const options = R.shuffle([right, ...R.shuffle(names.filter((n) => n !== right)).slice(0, 3)])
      return {
        label: 'Chữ này có âm Hán Việt là gì?', options, answer: options.indexOf(right), recap: { ko: h.words[0].word, vi: `${h.ch} ${right}: ${h.words.slice(0, 3).map((w) => w.hanViet).join(', ')}` },
        prompt: <><div class="display-s" lang="ko-Hani">{h.ch}</div><div class="muted center" lang="ko">{h.eum}: {h.words.slice(0, 3).map((w) => w.word).join(', ')}</div></>,
        note: <><b>{h.ch} {right}</b>{h.meaningVi && `: ${h.meaningVi}`}<br />{h.words.slice(0, 4).map((w) => <span key={w.word} class="block"><span lang="ko">{w.word}</span> ({w.hanViet.toUpperCase()}): {w.meaningVi.split(';')[0]}</span>)}</>,
      }
    })
    const mean = (w: { meaningVi: string }) => w.meaningVi.split(';')[0].trim()
    const seen = new Set<string>()
    const picked = words.filter((w) => !seen.has(w.word) && !!seen.add(w.word))
    const guess = picked.slice(0, 5).map((w): DrillQ => {
      const others = R.shuffle([...new Set(picked.filter((x) => x.word !== w.word).map(mean))].filter((m) => m !== mean(w))).slice(0, 3)
      const options = R.shuffle([mean(w), ...others])
      return {
        label: 'Đoán nghĩa qua gốc Hán', options, answer: options.indexOf(mean(w)), say: w.word, recap: { ko: w.word, vi: `${w.hanViet.toUpperCase()}: ${mean(w)}` },
        prompt: <><div class="display-s" lang="ko">{w.word}</div><div class="title-m muted" lang="ko-Hani">{w.hanja}</div></>,
        note: <><b>{w.hanViet.toUpperCase()}</b>: {w.meaningVi}</>,
      }
    })
    return R.shuffle([...chars, ...guess])
  }
  return <Drill id={`hanja-${level}`} title="Chữ Hán gốc" make={make} />
}
