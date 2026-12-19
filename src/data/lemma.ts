import { compose, decompose, isSyllable } from './hangul'

/**
 * Đoán dạng từ điển của một từ đã chia hoặc gắn tiểu từ, để tra thẳng chữ gặp trong phim, bài báo:
 * 먹었어요 → 먹다, 추워요 → 춥다, 학교에서 → 학교. Trả về các ứng viên, dài trước; nơi gọi lọc bằng từ điển.
 */
export function lemmaCandidates(input: string): string[] {
  const w = [...input.trim()].filter(isSyllable)
  const out: string[] = []
  const add = (s: string) => { if (!out.includes(s) && s !== input) out.push(s) }
  for (let n = w.length; n >= 1; n--) {
    const head = w.slice(0, n - 1).join('')
    if (n < w.length) add(head + w[n - 1])
    const d = decompose(w[n - 1])!
    const prev = n >= 2 ? decompose(w[n - 2]) : null
    if (prev) {
      const before = w.slice(0, n - 2).join('')
      // Bất quy tắc 르: 몰라요 → 모르다, 불러요 → 부르다
      if (prev.t === 'ㄹ' && d.l === 'ㄹ' && 'ㅏㅓ'.includes(d.v)) add(before + compose(prev.l, prev.v) + '르다')
      // Bất quy tắc ㅂ: 추워 → 춥다, 도와 → 돕다, 매운 → 맵다
      if (!prev.t && d.l === 'ㅇ' && 'ㅝㅘㅜ'.includes(d.v)) add(before + compose(prev.l, prev.v, 'ㅂ') + '다')
      if (d.l === 'ㅇ' && 'ㅏㅓㅡ'.includes(d.v)) {
        // Bất quy tắc ㄷ: 들어요 → 듣다, 걸어요 → 걷다
        if (prev.t === 'ㄹ') add(before + compose(prev.l, prev.v, 'ㄷ') + '다')
        // Bất quy tắc ㅅ: 나아요 → 낫다, 지은 → 짓다
        if (!prev.t) add(before + compose(prev.l, prev.v, 'ㅅ') + '다')
      }
    }
    for (const s of stems(w[n - 1])) add(head + s + '다')
  }
  return out
}

/** Nguyên âm rút gọn khi gắn 아/어 → nguyên âm của thân từ. */
const CONTRACTED: Record<string, string> = { ㅕ: 'ㅣ', ㅘ: 'ㅗ', ㅝ: 'ㅜ', ㅙ: 'ㅚ', ㅐ: 'ㅏ', ㅏ: 'ㅡ', ㅓ: 'ㅡ' }

/** Các thân từ có thể có của một âm tiết: bỏ patchim do đuôi câu thêm vào, tách nguyên âm rút gọn. */
function stems(ch: string): string[] {
  const d = decompose(ch)!
  const out = new Set([ch])
  if (!['', 'ㅆ', 'ㄴ', 'ㄹ', 'ㅂ', 'ㅁ'].includes(d.t)) return [...out]
  const put = (v: string, t = '') => out.add(compose(d.l, v, t))
  put(d.v)
  if (CONTRACTED[d.v]) put(CONTRACTED[d.v])
  if (d.t !== 'ㅆ') put(d.v, 'ㄹ') // 사는 → 살다, 만듭니다 → 만들다
  if (d.t !== 'ㅆ') put(d.v, 'ㅎ') // 빨간 → 빨갛다
  if (d.v === 'ㅐ') { put('ㅏ', 'ㅎ'); put('ㅓ', 'ㅎ') } // 빨개요 → 빨갛다, 그래요 → 그렇다
  return [...out]
}
