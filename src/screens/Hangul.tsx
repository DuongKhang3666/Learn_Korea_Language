import { useEffect, useMemo, useState } from 'preact/hooks'
import { PenLine, Volume2 } from 'lucide-preact'
import { compose, LEADS, pronounce, romanize, VOWELS } from '../data/hangul'
import { answerFeedback } from '../data/feedback'
import * as R from '../data/repo'
import { speak } from '../data/tts'
import { flags, setFlag, userVersion } from '../data/user'
import { Card, Page, Progress, TtsWarning, ListenButton, ResultHero, WordFace } from '../ui/components'
import { nav, useKept } from '../ui/router'

/** Nhập môn bảng chữ: nguyên âm, phụ âm, ghép chữ, patchim, quy tắc đọc và luyện nghe. */

const TABS = ['Nguyên âm', 'Phụ âm', 'Âm đôi, âm ghép', 'Ghép chữ', 'Patchim', 'Biến âm', 'Luyện nghe']

interface Letter { ch: string; say: string; sound: string; tip: string }
const L = (ch: string, say: string, sound: string, tip: string): Letter => ({ ch, say, sound, tip })

const VOWELS_BASIC = [
  L('ㅏ', '아', 'a', 'như "a" trong "ba"'),
  L('ㅑ', '야', 'ya', 'như "da" giọng miền Nam'),
  L('ㅓ', '어', 'eo', 'gần "o" trong "bo", miệng mở, không chu môi'),
  L('ㅕ', '여', 'yeo', 'thêm "y" trước ㅓ'),
  L('ㅗ', '오', 'o', 'như "ô", chu tròn môi'),
  L('ㅛ', '요', 'yo', 'thêm "y" trước ㅗ: "yô"'),
  L('ㅜ', '우', 'u', 'như "u" trong "thu"'),
  L('ㅠ', '유', 'yu', 'thêm "y" trước ㅜ: "yu"'),
  L('ㅡ', '으', 'eu', 'như "ư" trong "thư", môi dẹt'),
  L('ㅣ', '이', 'i', 'như "i" trong "đi"'),
]
const CONSONANTS = [
  L('ㄱ', '가', 'g / k', 'giữa "c" và "g"; đầu từ nghe gần "c"'),
  L('ㄴ', '나', 'n', 'như "n"'),
  L('ㄷ', '다', 'd / t', 'giữa "t" và "đ"; đầu từ nghe gần "t"'),
  L('ㄹ', '라', 'r / l', 'đầu âm tiết rung nhẹ như "r", patchim như "l"'),
  L('ㅁ', '마', 'm', 'như "m"'),
  L('ㅂ', '바', 'b / p', 'giữa "p" và "b"; đầu từ nghe gần "p"'),
  L('ㅅ', '사', 's', 'như "x"; trước ㅣ đọc gần "s" uốn nhẹ'),
  L('ㅇ', '아', '– / ng', 'đầu âm tiết không phát âm, patchim đọc "ng"'),
  L('ㅈ', '자', 'j', 'gần "ch" nhẹ'),
  L('ㅊ', '차', 'ch', '"ch" bật mạnh hơi'),
  L('ㅋ', '카', 'k', '"kh" bật hơi, không cọ họng như "kh" tiếng Việt'),
  L('ㅌ', '타', 't', 'như "th"'),
  L('ㅍ', '파', 'p', '"p" bật mạnh hơi, không phải "ph"'),
  L('ㅎ', '하', 'h', 'như "h"'),
]
const DOUBLES = [
  L('ㄲ', '까', 'kk', '"c" căng, gằn, không bật hơi'),
  L('ㄸ', '따', 'tt', '"t" căng như "tá"'),
  L('ㅃ', '빠', 'pp', '"p" căng, mím chặt môi'),
  L('ㅆ', '싸', 'ss', '"x" căng và kéo dài hơn ㅅ'),
  L('ㅉ', '짜', 'jj', '"ch" căng như "chá"'),
]
const VOWELS_MIXED = [
  L('ㅐ', '애', 'ae', 'như "e" trong "xe"'),
  L('ㅔ', '에', 'e', 'nay đọc gần như giống ㅐ'),
  L('ㅒ', '얘', 'yae', '"ye"'),
  L('ㅖ', '예', 'ye', '"yê", gần như giống ㅒ'),
  L('ㅘ', '와', 'wa', 'ㅗ + ㅏ: "oa"'),
  L('ㅙ', '왜', 'wae', 'ㅗ + ㅐ: "oe"'),
  L('ㅚ', '외', 'oe', 'nay đọc như "uê"'),
  L('ㅝ', '워', 'wo', 'ㅜ + ㅓ: "uơ"'),
  L('ㅞ', '웨', 'we', 'ㅜ + ㅔ: "uê"'),
  L('ㅟ', '위', 'wi', 'ㅜ + ㅣ: "uy"'),
  L('ㅢ', '의', 'ui', '"ưi" đọc liền; trợ từ 의 thường đọc như 에'),
]

const BATCHIM: { sound: string; from: string; tip: string; words: [string, string][] }[] = [
  { sound: 'ㄱ', from: 'ㄱ ㅋ ㄲ ㄳ ㄺ', tip: 'như "c" trong "các"', words: [['책', 'sách'], ['부엌', 'bếp'], ['밖', 'bên ngoài'], ['닭', 'con gà']] },
  { sound: 'ㄴ', from: 'ㄴ ㄵ ㄶ', tip: 'như "n" trong "an"', words: [['산', 'núi'], ['많다', 'nhiều']] },
  { sound: 'ㄷ', from: 'ㄷ ㅅ ㅆ ㅈ ㅊ ㅌ ㅎ', tip: 'như "t" trong "át"', words: [['옷', 'áo'], ['꽃', 'hoa'], ['끝', 'cuối'], ['낮', 'ban ngày']] },
  { sound: 'ㄹ', from: 'ㄹ ㄼ ㄽ ㄾ ㅀ', tip: 'cong lưỡi chạm vòm miệng, giữ lại', words: [['물', 'nước'], ['여덟', 'tám']] },
  { sound: 'ㅁ', from: 'ㅁ ㄻ', tip: 'như "m" trong "am"', words: [['밤', 'đêm'], ['삶', 'cuộc sống']] },
  { sound: 'ㅂ', from: 'ㅂ ㅍ ㅄ ㄿ', tip: 'như "p" trong "áp"', words: [['밥', 'cơm'], ['앞', 'phía trước'], ['값', 'giá tiền']] },
  { sound: 'ㅇ', from: 'ㅇ', tip: 'như "ng" trong "ang"', words: [['방', 'phòng'], ['강', 'sông']] },
]

const RULES: { title: string; body: string; words: [string, string][] }[] = [
  { title: 'Nối âm', body: 'Patchim gặp âm tiết bắt đầu bằng ㅇ thì chuyển sang làm phụ âm đầu của âm tiết sau.', words: [['음악', 'âm nhạc'], ['한국어', 'tiếng Hàn'], ['읽어요', 'đọc']] },
  { title: 'Căng âm', body: 'Sau patchim đọc là ㄱ, ㄷ, ㅂ thì ㄱ ㄷ ㅂ ㅅ ㅈ đọc thành ㄲ ㄸ ㅃ ㅆ ㅉ.', words: [['학교', 'trường học'], ['식당', 'nhà ăn'], ['숙제', 'bài tập']] },
  { title: 'Mũi hoá', body: 'Patchim ㄱ, ㄷ, ㅂ đứng trước ㄴ, ㅁ đọc thành ㅇ, ㄴ, ㅁ.', words: [['한국말', 'tiếng Hàn'], ['감사합니다', 'cảm ơn'], ['작년', 'năm ngoái']] },
  { title: 'ㄹ đọc thành ㄴ', body: 'Sau ㅁ, ㅇ (và ㄱ, ㅂ), phụ âm đầu ㄹ đọc thành ㄴ.', words: [['음료수', 'nước uống'], ['정류장', 'trạm xe'], ['대통령', 'tổng thống']] },
  { title: 'Lưỡi hoá', body: 'ㄴ đứng cạnh ㄹ thì cả hai đọc thành ㄹ.', words: [['연락', 'liên lạc'], ['신라', 'Silla (nước Tân La)'], ['설날', 'Tết Nguyên đán']] },
  { title: 'Bật hơi', body: 'ㅎ gặp ㄱ, ㄷ, ㅂ, ㅈ thì gộp thành ㅋ, ㅌ, ㅍ, ㅊ.', words: [['축하', 'chúc mừng'], ['좋다', 'tốt, thích'], ['입학', 'nhập học']] },
  { title: 'ㅎ câm', body: 'Patchim ㅎ trước nguyên âm thì không đọc.', words: [['좋아요', 'tốt, thích'], ['많이', 'nhiều'], ['싫어요', 'ghét']] },
  { title: 'Vòm hoá', body: 'Patchim ㄷ, ㅌ gặp 이 thì đọc thành ㅈ, ㅊ.', words: [['같이', 'cùng nhau'], ['굳이', 'cố tình'], ['해돋이', 'bình minh']] },
]

export function Hangul() {
  userVersion.value
  const [st, set] = useKept('hangul', () => ({ tab: 0 }))
  const go = (tab: number) => { set({ tab }); window.scrollTo(0, 0) }
  const last = st.tab === TABS.length - 1
  const finish = () => {
    if (!flags.has('hangul_done')) setFlag('hangul_done', Date.now())
    const next = R.nextItem()
    if (next) nav.replace(R.itemRoute(next))
    else nav.back()
  }
  return (
    <Page title="Bảng chữ Hangul" footer={last
      ? <button type="button" class="btn filled block lg" onClick={finish}>Tôi đã đọc được, học tiếp</button>
      : <button type="button" class="btn filled block lg" onClick={() => go(st.tab + 1)}>Tiếp: {TABS[st.tab + 1]}</button>}>
      <div class="tabs" role="tablist">
        {TABS.map((t, i) => <button type="button" role="tab" key={t} aria-selected={st.tab === i} class={st.tab === i ? 'on' : ''} onClick={() => set({ tab: i })}>{t}</button>)}
      </div>
      <TtsWarning />
      {st.tab === 0 && (
        <>
          <p class="small">Hangul là chữ ghép vần như tiếng Việt, mỗi khối vuông là một âm tiết. Nguyên âm được tạo từ nét đứng, nét ngang và nét ngắn. Chạm vào chữ để nghe, bấm bút để tập viết.</p>
          <LetterGrid list={VOWELS_BASIC} />
        </>
      )}
      {st.tab === 1 && (
        <>
          <p class="small">Phụ âm không đứng một mình, nên ở đây phát âm kèm ㅏ. Hình chữ mô phỏng khẩu hình: ㄱ là gốc lưỡi nâng lên, ㅁ là miệng khép, ㅇ là cổ họng mở.</p>
          <LetterGrid list={CONSONANTS} />
        </>
      )}
      {st.tab === 2 && (
        <>
          <h2 class="section-title">5 phụ âm căng</h2>
          <LetterGrid list={DOUBLES} />
          <ThreeWay />
          <h2 class="section-title">11 nguyên âm ghép</h2>
          <LetterGrid list={VOWELS_MIXED} />
        </>
      )}
      {st.tab === 3 && <Composer />}
      {st.tab === 4 && (
        <>
          <p class="small">Patchim (받침) là phụ âm đứng dưới đáy khối chữ. Viết được gần hết các phụ âm nhưng chỉ đọc thành <b>7 âm</b>.</p>
          {BATCHIM.map((b) => (
            <Card key={b.sound}>
              <div class="row gap">
                <span class="sound-symbol" lang="ko">{b.sound}</span>
                <div class="grow">
                  <div class="title-s" lang="ko">{b.from}</div>
                  <div class="small muted">{b.tip}</div>
                </div>
              </div>
              <WordChips words={b.words} />
            </Card>
          ))}
        </>
      )}
      {st.tab === 5 && (
        <>
          <p class="small">Khi các âm tiết đứng cạnh nhau, cách đọc thay đổi cho dễ nói. Không cần thuộc ngay: app luôn ghi cách đọc thật trong ngoặc vuông.</p>
          {RULES.map((r) => (
            <Card key={r.title}>
              <div class="title-m">{r.title}</div>
              <div class="small">{r.body}</div>
              <WordChips words={r.words} />
            </Card>
          ))}
        </>
      )}
      {last && <ListeningQuiz />}
    </Page>
  )
}

function LetterGrid({ list }: { list: Letter[] }) {
  return (
    <div class="letter-grid">
      {list.map((x) => (
        <div class="letter" key={x.ch}>
          <button type="button" class="letter-main" aria-label={`Nghe ${x.ch}`} onClick={() => speak(x.say)}>
            <span class="letter-ch" lang="ko">{x.ch}</span>
            <span class="title-s accent-primary">{x.sound}</span>
            <span class="tiny">{x.tip}</span>
          </button>
          <button type="button" class="icon-btn sm letter-pen" aria-label={`Tập viết ${x.ch}`} onClick={() => nav.go(`/writing/${x.ch}`)}><PenLine size={16} /></button>
        </div>
      ))}
    </div>
  )
}

/** So sánh ba kiểu phụ âm: thường, bật hơi, căng. */
function ThreeWay() {
  const rows = [['가', '카', '까'], ['다', '타', '따'], ['바', '파', '빠'], ['자', '차', '짜'], ['사', '', '싸']]
  return (
    <Card tone="muted">
      <div class="title-s">Phân biệt ba kiểu phụ âm</div>
      <div class="small muted">Để tay trước miệng: âm bật hơi thấy rõ luồng gió, âm căng thì không có gió và giọng cao hơn.</div>
      <div class="three-way">
        <span class="label">Thường</span><span class="label">Bật hơi</span><span class="label">Căng</span>
        {rows.flat().map((s, i) => (s ? <button type="button" key={i} class="chip lg" lang="ko" onClick={() => speak(s)}>{s}</button> : <span key={i} />))}
      </div>
    </Card>
  )
}

function WordChips({ words }: { words: [string, string][] }) {
  return (
    <div class="list">
      {words.map(([w, vi]) => {
        const real = pronounce(w)
        return (
          <button type="button" class="list-row" key={w} onClick={() => speak(w)}>
            <span class="title-m" lang="ko">{w}</span>
            {real !== w && <span class="pron" lang="ko">[{real}]</span>}
            <span class="small muted grow">{vi}</span>
            <Volume2 size={18} class="accent-primary" />
          </button>
        )
      })}
    </div>
  )
}

const TAIL_CHOICES = ['', 'ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ']

/** Ghép chữ: chọn phụ âm đầu, nguyên âm, patchim và nghe kết quả. */
function Composer() {
  const [l, setL] = useState('ㅎ')
  const [v, setV] = useState('ㅏ')
  const [t, setT] = useState('ㄴ')
  const out = compose(l, v, t)
  const pick = (a: string, b: string, c: string) => { setL(a); setV(b); setT(c); speak(compose(a, b, c)) }
  const row = (title: string, list: readonly string[], value: string, on: (x: string) => void) => (
    <div>
      <div class="label">{title}</div>
      <div class="chips jamo-row">
        {list.map((x) => <button type="button" key={x} class={`chip ${x === value ? 'selected' : ''}`} aria-pressed={x === value} lang="ko" onClick={() => on(x)}>{x || 'không'}</button>)}
      </div>
    </div>
  )
  return (
    <>
      <p class="small">Mỗi âm tiết = phụ âm đầu + nguyên âm, có thể thêm patchim. Nguyên âm đứng (ㅏㅓㅣ…) nằm bên phải, nguyên âm nằm (ㅗㅜㅡ…) nằm bên dưới. Âm tiết bắt đầu bằng nguyên âm thì thêm ㅇ câm ở đầu.</p>
      <Card class="board">
        <button type="button" class="compose-out" aria-label={`Nghe ${out}`} onClick={() => speak(out)}>
          <WordFace text={out} cell={128} />
          <span class="row gap-s center"><Volume2 size={20} /> {romanize(out)}</span>
        </button>
      </Card>
      {row('Phụ âm đầu', LEADS, l, (x) => pick(x, v, t))}
      {row('Nguyên âm', VOWELS, v, (x) => pick(l, x, t))}
      {row('Patchim', TAIL_CHOICES, t, (x) => pick(l, v, x))}
      <button type="button" class="btn outlined block" onClick={() => nav.go(`/writing/${out}`)}><PenLine size={18} /> Tập viết <span lang="ko">{out}</span></button>
    </>
  )
}

/** Các nhóm âm dễ nhầm với người Việt. */
const PAIRS = [['가', '카', '까'], ['다', '타', '따'], ['바', '파', '빠'], ['자', '차', '짜'], ['사', '싸', '자'], ['어', '오', '으'], ['거', '고', '그'], ['더', '도', '두'], ['여', '요', '유'], ['나', '라', '다'], ['우', '으', '오'], ['와', '워', '위'], ['간', '감', '강'], ['밥', '반', '밤'], ['물', '문', '묵'], ['시', '씨', '지']]
const ROUND = 10

function ListeningQuiz() {
  const [seed, setSeed] = useState(0)
  const qs = useMemo(() => R.shuffle(PAIRS).slice(0, ROUND).map((options) => ({ options, answer: Math.floor(Math.random() * options.length) })), [seed])
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState(-1)
  const [correct, setCorrect] = useState(0)
  const q = qs[i]
  useEffect(() => { if (q) speak(q.options[q.answer]) }, [q])
  if (!q) return (
    <div class="result">
      <ResultHero right={correct} total={qs.length} title={`Đúng ${correct}/${qs.length} câu`} />
      <p class="muted">{correct >= 8 ? 'Tai bạn đã quen âm Hàn rồi.' : 'Âm thường, bật hơi và căng cần thời gian để quen — cứ học tiếp và quay lại luyện sau.'}</p>
      <button type="button" class="btn outlined block" onClick={() => { setSeed(seed + 1); setI(0); setChosen(-1); setCorrect(0) }}>Luyện lại</button>
    </div>
  )
  return (
    <div class="question">
      <Progress value={i / qs.length} />
      <div class="row between"><h2 class="q-title">Nghe và chọn chữ đúng</h2><span class="label">{i + 1}/{qs.length}</span></div>
      <div class="q-prompt">
        <ListenButton sound={q.options[q.answer]} />
      </div>
      <div class="options three">
        {q.options.map((o, k) => (
          <button type="button" key={o} class={`option ${chosen < 0 ? '' : k === q.answer ? 'correct' : k === chosen ? 'wrong' : ''}`}
            onClick={() => {
              if (chosen >= 0) { speak(o); return }
              setChosen(k)
              answerFeedback(k === q.answer)
              if (k === q.answer) setCorrect(correct + 1)
            }}>
            <span class="headline" lang="ko">{o}</span>
          </button>
        ))}
      </div>
      {chosen >= 0 && <div class="small muted center">Chạm vào từng chữ để nghe so sánh.</div>}
      <button type="button" class="btn filled block" disabled={chosen < 0} onClick={() => { setChosen(-1); setI(i + 1) }}>Câu tiếp</button>
    </div>
  )
}
