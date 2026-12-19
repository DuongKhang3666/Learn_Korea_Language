/**
 * Xử lý chữ Hangul: tách/ghép âm tiết, quy tắc phát âm chuẩn (nối âm, biến âm, căng âm…)
 * và phiên âm La-tinh theo chuẩn Revised Romanization. Không phụ thuộc trình duyệt để dùng
 * được cả trong tools/build-content.mjs và trong kiểm thử.
 */

export const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
export const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
export const TAILS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']

export interface Syllable { l: string; v: string; t: string }

const BASE = 0xac00
const LAST = 0xd7a3

export const isSyllable = (ch: string) => { const c = ch.charCodeAt(0); return c >= BASE && c <= LAST }
export const hasHangul = (s: string) => /[\uac00-\ud7a3\u3131-\u318e]/.test(s)
/** Các âm tiết Hangul trong chuỗi (bỏ dấu câu, số, khoảng trắng). */
export const syllables = (s: string) => [...s].filter(isSyllable)

export function decompose(ch: string): Syllable | null {
  if (!isSyllable(ch)) return null
  const c = ch.charCodeAt(0) - BASE
  return { l: LEADS[Math.floor(c / 588)], v: VOWELS[Math.floor((c % 588) / 28)], t: TAILS[c % 28] }
}

export function compose(l: string, v: string, t = ''): string {
  return String.fromCharCode(BASE + LEADS.indexOf(l) * 588 + VOWELS.indexOf(v) * 28 + TAILS.indexOf(t))
}

/** Phụ âm kép đứng cuối / nguyên âm ghép → các phím gõ rời, dùng để so lỗi gõ. */
const SPLIT: Record<string, string> = {
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
}

export function toJamo(s: string): string {
  let out = ''
  for (const ch of s) {
    const d = decompose(ch)
    if (d) for (const j of [d.l, d.v, d.t]) out += SPLIT[j] ?? j
    else out += SPLIT[ch] ?? ch
  }
  return out
}

const INITIALS_OF = (s: string) => [...s].map((c) => decompose(c)?.l ?? c).join('')
/** 학교 → ㅎㄱ (tra bằng phụ âm đầu). */
export const initials = INITIALS_OF

// ---------------------------------------------------------------- quy tắc phát âm

const TENSE: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' }
const UNTENSE: Record<string, string> = Object.fromEntries(Object.entries(TENSE).map(([a, b]) => [b, a]))
const ASPIRATE: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' }

/** Patchim kép khi nối sang nguyên âm: [phần ở lại, phần chuyển sang]. */
const LINK: Record<string, [string, string]> = {
  ㄳ: ['ㄱ', 'ㅅ'], ㄵ: ['ㄴ', 'ㅈ'], ㄺ: ['ㄹ', 'ㄱ'], ㄻ: ['ㄹ', 'ㅁ'], ㄼ: ['ㄹ', 'ㅂ'],
  ㄽ: ['ㄹ', 'ㅅ'], ㄾ: ['ㄹ', 'ㅌ'], ㄿ: ['ㄹ', 'ㅍ'], ㅄ: ['ㅂ', 'ㅅ'],
}
/** Âm thật của patchim khi đứng cuối hoặc trước phụ âm (7 âm: ㄱㄴㄷㄹㅁㅂㅇ). */
export const FINAL_SOUND: Record<string, string> = {
  ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ', ㄻ: 'ㅁ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ',
}
const IOTIZED = 'ㅣ'

/** Áp quy tắc cho một cụm âm tiết liền nhau (một "eojeol"). `tense`: có thể hiện căng âm hay không. */
function applyRules(s: Syllable[], tense: boolean): Syllable[] {
  const out = s.map((x) => ({ ...x }))
  for (let i = 0; i < out.length; i++) {
    const a = out[i]
    const b = out[i + 1]
    if (!b) { a.t = FINAL_SOUND[a.t] ?? a.t; break }

    // ㅎ ở patchim
    if (a.t === 'ㅎ' || a.t === 'ㄶ' || a.t === 'ㅀ') {
      const rest = a.t === 'ㄶ' ? 'ㄴ' : a.t === 'ㅀ' ? 'ㄹ' : ''
      if (ASPIRATE[b.l] && b.l !== 'ㅂ') { a.t = rest; b.l = ASPIRATE[b.l] }
      else if (b.l === 'ㅅ') { a.t = rest; if (tense) b.l = 'ㅆ' }
      else if (b.l === 'ㅇ') { a.t = rest }
      else if (b.l === 'ㄴ' && !rest) { a.t = 'ㄴ' }
      else a.t = rest || 'ㄷ'
    }
    // Ngạc hoá: ㄷ/ㅌ + 이/히 → 지/치
    if (b.v === IOTIZED && (b.l === 'ㅇ' || b.l === 'ㅎ') && (a.t === 'ㄷ' || a.t === 'ㅌ' || a.t === 'ㄾ')) {
      b.l = a.t === 'ㄷ' && b.l === 'ㅇ' ? 'ㅈ' : 'ㅊ'
      a.t = a.t === 'ㄾ' ? 'ㄹ' : ''
      continue
    }
    // Nối âm
    if (b.l === 'ㅇ' && a.t && a.t !== 'ㅇ') {
      if (LINK[a.t]) {
        const [stay, move] = LINK[a.t]
        a.t = stay
        b.l = move === 'ㅅ' && tense ? 'ㅆ' : move
      } else { b.l = a.t; a.t = '' }
      continue
    }
    // Bật hơi do ㅎ đứng sau
    if (b.l === 'ㅎ' && a.t) {
      const map: Record<string, [string, string]> = {
        ㄱ: ['', 'ㅋ'], ㄲ: ['', 'ㅋ'], ㅋ: ['', 'ㅋ'], ㄺ: ['ㄹ', 'ㅋ'], ㄷ: ['', 'ㅌ'], ㅅ: ['', 'ㅌ'], ㅆ: ['', 'ㅌ'], ㅊ: ['', 'ㅌ'],
        ㅌ: ['', 'ㅌ'], ㅂ: ['', 'ㅍ'], ㅍ: ['', 'ㅍ'], ㄼ: ['ㄹ', 'ㅍ'], ㅄ: ['', 'ㅍ'], ㅈ: ['', 'ㅊ'], ㄵ: ['ㄴ', 'ㅊ'],
      }
      const m = map[a.t]
      if (m) { [a.t, b.l] = m; continue }
    }
    // Căng âm: sau âm tắc, và sau ㄵ ㄻ ㄼ ㄾ của thân động/tính từ
    const raw = a.t
    a.t = raw === 'ㄺ' && b.l === 'ㄱ' ? 'ㄹ' : FINAL_SOUND[raw] ?? raw
    if (tense && TENSE[b.l] && ('ㄱㄷㅂ'.includes(a.t) && a.t || ['ㄵ', 'ㄼ', 'ㄾ', 'ㄺ'].includes(raw))) b.l = TENSE[b.l]
    // Mũi hoá và lưu âm hoá
    if (b.l === 'ㄹ' && a.t && a.t !== 'ㄹ') {
      if (a.t === 'ㄴ') a.t = 'ㄹ'
      else b.l = 'ㄴ'
    }
    if (b.l === 'ㄴ' && a.t === 'ㄹ') b.l = 'ㄹ'
    if (b.l === 'ㄴ' || b.l === 'ㅁ') a.t = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' }[a.t] ?? a.t
  }
  return out
}

/** Biến đổi từng cụm Hangul liền nhau trong chuỗi, giữ nguyên phần còn lại. */
function mapRuns(text: string, f: (run: Syllable[]) => string): string {
  return text.replace(/[\uac00-\ud7a3]+/g, (run) => f([...run].map((c) => decompose(c)!)))
}

/** Cách đọc thật viết bằng Hangul: 학교 → 학꾜, 한국말 → 한궁말. */
export const pronounce = (text: string) =>
  mapRuns(text, (run) => applyRules(run, true).map((s) => compose(s.l, s.v, s.t)).join(''))

const ROM_L: Record<string, string> = {
  ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss',
  ㅇ: '', ㅈ: 'j', ㅉ: 'jj', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h',
}
const ROM_V: Record<string, string> = {
  ㅏ: 'a', ㅐ: 'ae', ㅑ: 'ya', ㅒ: 'yae', ㅓ: 'eo', ㅔ: 'e', ㅕ: 'yeo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'wae', ㅚ: 'oe',
  ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'eu', ㅢ: 'ui', ㅣ: 'i',
}
const ROM_T: Record<string, string> = { '': '', ㄱ: 'k', ㄴ: 'n', ㄷ: 't', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng' }

function toLatin(s: Syllable[]): string {
  return s.map((x, i) => {
    const lead = x.l === 'ㄹ' && s[i - 1]?.t === 'ㄹ' ? 'l' : ROM_L[x.l]
    return lead + ROM_V[x.v] + (ROM_T[x.t] ?? '')
  }).join('')
}

/**
 * Phiên âm La-tinh (Revised Romanization). `pron` là cách đọc chuẩn từ từ điển (viết bằng Hangul),
 * dùng khi từ có biến âm không đoán được từ chữ viết (꽃잎 → 꼰닙).
 */
export function romanize(text: string, pron = ''): string {
  if (pron && syllables(pron).length === syllables(text).length && pron !== pronounce(text)) {
    const orig = syllables(text).map((c) => decompose(c)!)
    const p = syllables(pron).map((c) => decompose(c)!)
    // RR không ghi căng âm: trả âm căng về âm thường nếu chữ viết không phải phụ âm đôi.
    p.forEach((s, i) => { if (UNTENSE[s.l] && s.l !== orig[i].l && orig[i - 1]?.t !== s.l) s.l = UNTENSE[s.l] })
    return toLatin(p)
  }
  return mapRuns(text, (run) => toLatin(applyRules(run, false)))
}

// ---------------------------------------------------------------- so câu trả lời gõ

export type TypedVerdict = 'OK' | 'NEAR' | 'WRONG'

const clean = (s: string) => s.normalize('NFC').replace(/[^\uac00-\ud7a3\u3131-\u318ea-zA-Z0-9]/g, '').toLowerCase()

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** Chấm từ gõ bằng Hangul: OK = đúng; NEAR = sai một nét chữ (một jamo); WRONG = sai. */
export function checkTyped(input: string, target: string): TypedVerdict {
  const a = clean(input)
  const b = clean(target)
  if (!a) return 'WRONG'
  if (a === b) return 'OK'
  const ja = toJamo(a)
  const jb = toJamo(b)
  return jb.length >= 4 && editDistance(ja, jb) <= 1 ? 'NEAR' : 'WRONG'
}

// ---------------------------------------------------------------- đáp án nhiễu

const CONFUSE_L: Record<string, string> = {
  ㄱ: 'ㅋㄲ', ㅋ: 'ㄱㄲ', ㄲ: 'ㄱㅋ', ㄷ: 'ㅌㄸ', ㅌ: 'ㄷㄸ', ㄸ: 'ㄷㅌ', ㅂ: 'ㅍㅃ', ㅍ: 'ㅂㅃ', ㅃ: 'ㅂㅍ',
  ㅈ: 'ㅊㅉ', ㅊ: 'ㅈㅉ', ㅉ: 'ㅈㅊ', ㅅ: 'ㅆㅈ', ㅆ: 'ㅅㅉ', ㄴ: 'ㄹㅁ', ㄹ: 'ㄴㄷ', ㅁ: 'ㄴㅂ', ㅎ: 'ㅇㅍ', ㅇ: 'ㅎㅁ',
}
const CONFUSE_V: Record<string, string> = {
  ㅏ: 'ㅓㅑ', ㅓ: 'ㅗㅏ', ㅗ: 'ㅓㅜ', ㅜ: 'ㅡㅗ', ㅡ: 'ㅜㅣ', ㅣ: 'ㅡㅟ', ㅐ: 'ㅏㅓ', ㅔ: 'ㅓㅕ', ㅑ: 'ㅏㅕ', ㅕ: 'ㅓㅛ', ㅛ: 'ㅕㅠ', ㅠ: 'ㅛㅜ',
  ㅒ: 'ㅑㅕ', ㅖ: 'ㅕㅛ', ㅘ: 'ㅝㅏ', ㅝ: 'ㅘㅓ', ㅙ: 'ㅘㅟ', ㅚ: 'ㅟㅗ', ㅞ: 'ㅟㅝ', ㅟ: 'ㅚㅢ', ㅢ: 'ㅟㅡ',
}

/** Các biến thể dễ nhầm của một từ (đổi một phụ âm đầu hoặc một nguyên âm), dùng làm đáp án nhiễu. */
export function confusables(word: string): string[] {
  const out = new Set<string>()
  const chars = [...word]
  chars.forEach((c, i) => {
    const d = decompose(c)
    if (!d) return
    const put = (s: string) => out.add([...chars.slice(0, i), s, ...chars.slice(i + 1)].join(''))
    for (const l of CONFUSE_L[d.l] ?? '') put(compose(l, d.v, d.t))
    for (const v of CONFUSE_V[d.v] ?? '') put(compose(d.l, v, d.t))
  })
  out.delete(word)
  return [...out]
}

// ---------------------------------------------------------------- tiểu từ

const endsWithTail = (word: string) => { const d = decompose([...word].pop() ?? ''); return d ? d.t !== '' : false }
/** Chọn tiểu từ theo patchim: josa('책', '을', '를') → '책을'. */
export const josa = (word: string, withTail: string, without: string) => word + (endsWithTail(word) ? withTail : without)
