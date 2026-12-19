import { compose, decompose, pronounce, syllables } from './hangul'
import { spellNumbers } from './numbers'
import { isNative } from './platform'

// ---------------------------------------------------------------- nhận giọng nói

type WebRecognition = {
  lang: string; interimResults: boolean; maxAlternatives: number
  start(): void; abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type Ctor = new () => WebRecognition
const globals = (typeof window === 'undefined' ? {} : window) as unknown as Record<string, Ctor | undefined>
const WebCtor = globals.SpeechRecognition ?? globals.webkitSpeechRecognition

export const recognitionSupported = isNative || !!WebCtor

const plugin = () => import('@capacitor-community/speech-recognition')
let active: WebRecognition | null = null

export function stopListening() {
  active?.abort()
  active = null
  if (isNative) void plugin().then(({ SpeechRecognition }) => SpeechRecognition.stop()).catch(() => {})
}

/** Nghe một lần, trả về các phương án nhận dạng. Lỗi được ném ra kèm câu thông báo tiếng Việt. */
export async function listenOnce(): Promise<string[]> {
  if (isNative) {
    const { SpeechRecognition: sr } = await plugin()
    if (!(await sr.available()).available) throw new Error('Máy chưa có dịch vụ nhận giọng nói. Hãy cài hoặc cập nhật ứng dụng Google.')
    if ((await sr.requestPermissions()).speechRecognition !== 'granted') throw new Error('Chưa cho phép dùng micro. Hãy bật quyền Micro cho app trong Cài đặt của máy.')
    try {
      return (await sr.start({ language: 'ko-KR', maxResults: 5, popup: false, partialResults: false })).matches ?? []
    } catch {
      throw new Error('Không nghe rõ, hãy thử lại.')
    }
  }
  if (!WebCtor) throw new Error('Trình duyệt này không hỗ trợ nhận giọng nói.')
  return new Promise((resolve, reject) => {
    const r = new WebCtor()
    active = r
    let got: string[] = []
    r.lang = 'ko-KR'
    r.interimResults = false
    r.maxAlternatives = 5
    r.onresult = (e) => { got = Array.from(e.results[0] ?? [], (x) => x.transcript) }
    r.onerror = (e) => reject(new Error(
      e.error === 'not-allowed' ? 'Chưa cho phép dùng micro. Hãy bật quyền micro cho trang này.'
        : e.error === 'no-speech' ? 'Không nghe thấy gì, hãy thử lại.'
          : e.error === 'network' ? 'Nhận giọng nói cần có mạng.' : 'Không nhận được giọng nói, hãy thử lại.'))
    r.onend = () => { active = null; resolve(got) }
    r.start()
  })
}

// ---------------------------------------------------------------- chấm từng âm tiết

export const M_MISS = 0
export const M_OK = 1
/** Chỉ lệch một phụ âm hoặc nguyên âm (가 ↔ 카, 어 ↔ 오). */
export const M_NEAR = 2
export type Mark = 0 | 1 | 2

const near = (a: string, b: string) => {
  const x = decompose(a)!
  const y = decompose(b)!
  return Number(x.l !== y.l) + Number(x.v !== y.v) + Number(x.t !== y.t) === 1
}
const MERGED: Record<string, string> = { ㅐ: 'ㅔ', ㅒ: 'ㅖ', ㅙ: 'ㅞ', ㅚ: 'ㅞ' }
/** ㅐ và ㅔ (cùng ㅒ ㅖ, ㅙ ㅞ ㅚ) nay đọc như nhau nên không tính là sai. */
const merge = (ch: string) => {
  const d = decompose(ch)!
  return compose(d.l, MERGED[d.v] ?? d.v, d.t)
}

/**
 * Căn câu nhận được với câu mẫu theo từng âm tiết. `bySound`: so theo cách đọc thật (luyện nói),
 * ngược lại so theo chữ viết (viết câu). Trả về trạng thái từng âm tiết của câu mẫu và điểm 0–100.
 */
export function matchScore(target: string, got: string, bySound: boolean): { marks: Mark[]; score: number } {
  const norm = (s: string) => (bySound ? syllables(pronounce(spellNumbers(s))).map(merge) : syllables(s))
  const a = norm(target)
  const b = norm(got)
  if (!a.length) return { marks: [], score: 0 }
  const points = (i: number, j: number) => (a[i] === b[j] ? 2 : near(a[i], b[j]) ? 1 : 0)
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const k = points(i, j)
      dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1], k ? dp[i + 1][j + 1] + k : 0)
    }
  }
  const marks = new Array<Mark>(a.length).fill(M_MISS)
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const k = points(i, j)
    if (k && dp[i][j] === dp[i + 1][j + 1] + k) {
      marks[i] = k === 2 ? M_OK : M_NEAR
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  return { marks, score: Math.floor((dp[0][0] * 50) / Math.max(a.length, b.length)) }
}

/** Chấm mọi phương án nhận dạng, lấy phương án khớp nhất. */
export function bestMatch(target: string, heard: string[]) {
  return heard.map((text) => ({ text, ...matchScore(target, text, true) })).sort((x, y) => y.score - x.score)[0] ?? null
}
