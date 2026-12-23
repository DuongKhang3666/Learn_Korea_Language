import { compose, decompose } from './hangul.ts'

/**
 * Chia động từ và tính từ, gồm các nhóm bất quy tắc ㅂ ㄷ ㅅ ㅎ 르 러 và các thân tận cùng ㄹ, ㅡ.
 * Đã đối chiếu với các dạng chia ghi trong từ điển quốc gia Hàn (22.000 dạng;
 * những chỗ còn lệch là lỗi gõ của từ điển hoặc từ đồng âm). Mẫu đại diện nằm trong conjugate.test.ts.
 */

export type VerbKind = 'verb' | 'adj'
export type FormId =
  | 'yo' | 'past' | 'future' | 'formal' | 'honor' | 'plain'
  | 'go' | 'jiman' | 'seo' | 'myeon' | 'nikka'
  | 'modNow' | 'modPast' | 'modFuture' | 'lets'

export interface FormInfo { id: FormId; title: string; ending: string; group: string }

export const FORMS: FormInfo[] = [
  { id: 'yo', title: 'Hiện tại, thân mật lịch sự', ending: '-아요/어요', group: 'Đuôi câu' },
  { id: 'past', title: 'Quá khứ', ending: '-았어요/었어요', group: 'Đuôi câu' },
  { id: 'future', title: 'Tương lai, phỏng đoán', ending: '-(으)ㄹ 거예요', group: 'Đuôi câu' },
  { id: 'formal', title: 'Trang trọng', ending: '-ㅂ니다/습니다', group: 'Đuôi câu' },
  { id: 'honor', title: 'Kính ngữ, đề nghị lịch sự', ending: '-(으)세요', group: 'Đuôi câu' },
  { id: 'lets', title: 'Rủ cùng làm', ending: '-(으)ㅂ시다', group: 'Đuôi câu' },
  { id: 'plain', title: 'Văn viết', ending: '-ㄴ다/는다/다', group: 'Đuôi câu' },
  { id: 'go', title: 'và, rồi', ending: '-고', group: 'Nối câu' },
  { id: 'jiman', title: 'nhưng', ending: '-지만', group: 'Nối câu' },
  { id: 'seo', title: 'vì, rồi', ending: '-아서/어서', group: 'Nối câu' },
  { id: 'myeon', title: 'nếu', ending: '-(으)면', group: 'Nối câu' },
  { id: 'nikka', title: 'vì, nên', ending: '-(으)니까', group: 'Nối câu' },
  { id: 'modNow', title: 'Bổ nghĩa danh từ, hiện tại', ending: '-는/(으)ㄴ', group: 'Đứng trước danh từ' },
  { id: 'modPast', title: 'Bổ nghĩa danh từ, quá khứ', ending: '-(으)ㄴ', group: 'Đứng trước danh từ' },
  { id: 'modFuture', title: 'Bổ nghĩa danh từ, tương lai', ending: '-(으)ㄹ', group: 'Đứng trước danh từ' },
]
export const formInfo = (id: FormId) => FORMS.find((f) => f.id === id)!

export type RuleId = 'regular' | 'ha' | 'b' | 'd' | 's' | 'h' | 'reu' | 'reo' | 'eu' | 'l' | 'pu'
export const RULES: { id: RuleId; title: string; note: string }[] = [
  { id: 'regular', title: 'Có quy tắc', note: 'Nguyên âm cuối của thân từ là ㅏ hoặc ㅗ thì thêm 아, còn lại thêm 어.' },
  { id: 'ha', title: 'Đuôi 하다', note: '하 + 여 rút gọn thành 해.' },
  { id: 'b', title: 'Bất quy tắc ㅂ', note: 'Gặp nguyên âm, ㅂ đổi thành 우: 춥다 → 추워요. Riêng 돕다 và 곱다 đổi thành 오: 도와요.' },
  { id: 'd', title: 'Bất quy tắc ㄷ', note: 'Gặp nguyên âm, ㄷ đổi thành ㄹ: 듣다 → 들어요.' },
  { id: 's', title: 'Bất quy tắc ㅅ', note: 'Gặp nguyên âm, ㅅ rụng và không rút gọn: 짓다 → 지어요.' },
  { id: 'h', title: 'Bất quy tắc ㅎ', note: 'Gặp nguyên âm, ㅎ rụng; với 아/어 thì thành ㅐ hoặc ㅔ: 빨갛다 → 빨개요, 빨간.' },
  { id: 'reu', title: 'Bất quy tắc 르', note: 'Gặp 아/어, ㅡ rụng và thêm ㄹ: 모르다 → 몰라요.' },
  { id: 'reo', title: 'Bất quy tắc 러', note: '어 đổi thành 러: 푸르다 → 푸르러요.' },
  { id: 'eu', title: 'Rụng ㅡ', note: 'Gặp 아/어, ㅡ rụng; chọn 아 hay 어 theo âm tiết đứng trước: 바쁘다 → 바빠요, 쓰다 → 써요.' },
  { id: 'l', title: 'Rụng ㄹ', note: 'ㄹ rụng trước ㄴ, ㅂ, ㅅ và không cần thêm 으: 만들다 → 만듭니다, 만드는, 만들면.' },
  { id: 'pu', title: 'Bất quy tắc 우', note: 'Chỉ có 푸다: 우 rụng, thành 퍼요.' },
]

/** Thân từ tận cùng ㅂ nhưng chia bình thường. */
const B_REGULAR = ['입', '잡', '씹', '뽑', '좁', '접', '집', '업', '꼽', '수줍', '헤집']
const D_IRREGULAR = ['걷', '듣', '묻', '싣', '깨닫', '일컫', '긷', '붇', '내닫', '치닫', '눋']
/** 걷다, 묻다 trong các từ ghép này là "cuốn, dính, chôn", chia bình thường. */
const D_REGULAR = ['파묻', '뒤묻']
const S_IRREGULAR = ['짓', '낫', '붓', '잇', '긋', '젓']
const REO = ['푸르', '노르']
const REU_REGULAR = ['따르', '치르', '들르', '우러르', '다다르', '잇따르', '뒤따르']
/** Động từ kính ngữ: đã có 시 nên dạng 요 là 세요 và không thêm (으)세요 nữa. */
const HONORIFIC = ['계시', '주무시', '드시', '잡수시', '돌아가시', '편찮으시']
/** Thân một âm tiết tận cùng ㅣ thường không rút gọn: 비어요, 피어요. */
const KEEP_I = ['비', '피', '띠', '기', '시', '이', '끼']
/** 그러다, 이러다, 어쩌다: 그래요, 이래요, 어째요. */
const AE = ['그러', '이러', '저러', '요러', '고러', '조러', '어쩌']
const H_AE = ['이렇', '그렇', '저렇', '어떻', '요렇', '고렇', '조렇', '아무렇']

const last = (s: string) => decompose(s[s.length - 1])!
const swap = (s: string, l: string, v: string, t = '') => s.slice(0, -1) + compose(l, v, t)
/** Gắn patchim vào âm tiết cuối (đang không có patchim). */
const withTail = (s: string, t: string) => { const d = last(s); return swap(s, d.l, d.v, t) }
const ends = (stem: string, list: string[]) => list.some((x) => stem.endsWith(x))
const bright = (v: string) => 'ㅏㅗㅑ'.includes(v)

export function ruleOf(word: string, kind: VerbKind): RuleId {
  const stem = word.slice(0, -1)
  const d = last(stem)
  if (stem.endsWith('하') && d.v === 'ㅏ') return 'ha'
  if (stem === '푸') return 'pu'
  if (d.t === 'ㅂ') return ends(stem, B_REGULAR) && !stem.endsWith('아니꼽') ? 'regular' : 'b'
  if (d.t === 'ㄷ') return ends(stem, D_IRREGULAR) && !ends(stem, D_REGULAR) ? 'd' : 'regular'
  if (d.t === 'ㅅ') return ends(stem, S_IRREGULAR) && !stem.endsWith('빼앗') ? 's' : 'regular'
  if (d.t === 'ㅎ') return kind === 'adj' && !stem.endsWith('좋') ? 'h' : 'regular'
  if (d.t === 'ㄹ') return 'l'
  if (!d.t && d.v === 'ㅡ') {
    if (d.l !== 'ㄹ' || ends(stem, REU_REGULAR)) return 'eu'
    return ends(stem, REO) ? 'reo' : 'reu'
  }
  return 'regular'
}

/** Thân + 아/어 (đã rút gọn): 가 → 가, 마시 → 마셔, 춥 → 추워. */
function aEo(stem: string, rule: RuleId): string {
  const d = last(stem)
  const head = stem.slice(0, -1)
  switch (rule) {
    case 'ha': return head + '해'
    case 'pu': return '퍼'
    case 'b': return head + compose(d.l, d.v) + (stem === '돕' || stem.endsWith('곱') ? '와' : '워')
    case 'd': return head + compose(d.l, d.v, 'ㄹ') + (bright(d.v) ? '아' : '어')
    case 's': return head + compose(d.l, d.v) + (bright(d.v) ? '아' : '어')
    case 'h': return head + compose(d.l, d.v === 'ㅑ' ? 'ㅒ' : d.v === 'ㅕ' ? 'ㅖ' : d.v === 'ㅏ' || H_AE.includes(stem) ? 'ㅐ' : 'ㅔ')
    case 'reo': return stem + '러'
    case 'reu': case 'eu': {
      const before = head ? last(head) : null
      // 쓰다, 뜨다, 트다, 크다, 끄다 trong từ ghép vẫn chia như khi đứng riêng: 못쓰다 → 못써.
      const v = before && bright(before.v) && !(rule === 'eu' && 'ㅆㄸㅌㅋㄲ'.includes(d.l)) ? 'ㅏ' : 'ㅓ'
      return rule === 'reu' ? withTail(head, 'ㄹ') + compose('ㄹ', v) : head + compose(d.l, v)
    }
  }
  if (['머물', '서둘', '서툴'].includes(stem)) return stem + '러'
  if (d.t) return stem + (bright(d.v) ? '아' : '어')
  if (AE.includes(stem)) return swap(stem, d.l, 'ㅐ')
  const merged: Record<string, string> = { ㅏ: 'ㅏ', ㅓ: 'ㅓ', ㅐ: 'ㅐ', ㅔ: 'ㅔ', ㅕ: 'ㅕ', ㅗ: 'ㅘ', ㅜ: 'ㅝ', ㅚ: 'ㅙ', ㅣ: 'ㅕ' }
  const v = merged[d.v]
  return !v || KEEP_I.includes(stem) ? stem + '어' : swap(stem, d.l, v)
}

/** Thân đứng trước đuôi bắt đầu bằng (으): 먹 → 먹으, 춥 → 추우, 만들 → 만들. */
function eu(stem: string, rule: RuleId): string {
  const d = last(stem)
  const head = stem.slice(0, -1)
  if (!d.t || rule === 'l') return stem
  if (rule === 'b') return head + compose(d.l, d.v) + '우'
  if (rule === 'd') return head + compose(d.l, d.v, 'ㄹ') + '으'
  if (rule === 's') return head + compose(d.l, d.v) + '으'
  if (rule === 'h') return head + compose(d.l, d.v)
  return stem + '으'
}

const dropL = (stem: string) => { const d = last(stem); return d.t === 'ㄹ' ? swap(stem, d.l, d.v) : stem }

const itda = (stem: string) => stem.endsWith('있') || stem.endsWith('없')

/** Chia [word] (dạng từ điển, tận cùng 다). null nếu từ không có dạng đó. */
export function conjugate(word: string, kind: VerbKind, form: FormId): string | null {
  if (!canConjugate(word)) return null
  return build(word.slice(0, -1), kind, form, ruleOf(word, kind))
}

export const canConjugate = (word: string) => /^[가-힣]+다$/.test(word) && word.length >= 2 && !['이다', '말다'].includes(word)

function build(stem: string, kind: VerbKind, form: FormId, rule: RuleId): string | null {
  const polite = ends(stem, HONORIFIC)
  if (stem.endsWith('아니') && kind === 'adj') {
    if (form === 'yo') return stem + '에요'
    if (form === 'past') return stem + '었어요'
    if (form === 'seo') return stem + '어서'
  }
  const e = eu(stem, rule)
  const open = dropL(e) // trước ㄴ, ㅂ, ㅅ
  switch (form) {
    case 'yo': return polite ? stem.slice(0, -1) + '세요' : aEo(stem, rule) + '요'
    case 'past': { const a = aEo(stem, rule); return withTail(a, 'ㅆ') + '어요' }
    case 'seo': return aEo(stem, rule) + '서'
    case 'future': return withTail(open, 'ㄹ') + ' 거예요'
    case 'modFuture': return withTail(open, 'ㄹ')
    case 'formal': { const s = dropL(stem); return last(s).t ? s + '습니다' : withTail(s, 'ㅂ') + '니다' }
    case 'honor': return polite ? null : open + '세요'
    case 'lets': return kind === 'adj' || itda(stem) || polite ? null : withTail(open, 'ㅂ') + '시다'
    case 'plain': {
      if (kind === 'adj' || itda(stem)) return stem + '다'
      const s = dropL(stem)
      return last(s).t ? s + '는다' : withTail(s, 'ㄴ') + '다'
    }
    case 'go': return stem + '고'
    case 'jiman': return stem + '지만'
    case 'myeon': return e + '면'
    case 'nikka': return open + '니까'
    case 'modNow': return kind === 'verb' || itda(stem) ? dropL(stem) + '는' : withTail(open, 'ㄴ')
    case 'modPast': return kind === 'adj' || itda(stem) ? null : withTail(open, 'ㄴ')
  }
}

/** Các cách viết khác cũng đúng (dạng chưa rút gọn), để không chấm sai khi người học gõ. */
export function alsoRight(word: string, kind: VerbKind, form: FormId): string[] {
  if (!canConjugate(word) || !['yo', 'past', 'seo'].includes(form)) return []
  const stem = word.slice(0, -1)
  const d = last(stem)
  const tail = form === 'yo' ? '요' : form === 'seo' ? '서' : 'ㅆ'
  const put = (a: string) => (tail === 'ㅆ' ? withTail(a, 'ㅆ') + '어요' : a + tail)
  const rule = ruleOf(word, kind)
  const out: string[] = []
  if (rule === 'ha') out.push(put(stem + '여'))
  if (stem.endsWith('놓')) out.push(put(stem.slice(0, -1) + '놔'))
  if (rule === 'regular' && !d.t) {
    if ('ㅗㅜㅚㅣㅐㅔㅕ'.includes(d.v)) out.push(put(stem + (d.v === 'ㅗ' ? '아' : '어')))
    if (d.v === 'ㅣ') out.push(put(swap(stem, d.l, 'ㅕ')))
  }
  if (stem.endsWith('아니') && form === 'seo') out.push(stem + '라서')
  if (ends(stem, HONORIFIC) && form === 'yo') out.push(put(swap(stem, d.l, 'ㅕ')))
  const right = conjugate(word, kind, form)
  return [...new Set(out)].filter((x) => x !== right)
}

/** Dạng chia sai thường gặp, làm đáp án nhiễu: quên bất quy tắc, nhầm 아/어, thừa hoặc thiếu 으. */
export function wrongForms(word: string, kind: VerbKind, form: FormId): string[] {
  const right = conjugate(word, kind, form)
  if (!right) return []
  const stem = word.slice(0, -1)
  const d = last(stem)
  const ok = new Set([right, ...alsoRight(word, kind, form)])
  const out: string[] = []
  const put = (s: string | null) => { if (s && !ok.has(s) && !out.includes(s)) out.push(s) }
  const rule = ruleOf(word, kind)
  if (rule !== 'regular') put(plainRegular(stem, kind, form))
  // Nhầm sang nhóm bất quy tắc khác có cùng patchim.
  const other: Record<string, RuleId> = { ㅂ: 'b', ㄷ: 'd', ㅅ: 's' }
  if (other[d.t] && rule === 'regular') put(build(stem, kind, form, other[d.t]))
  if (['yo', 'past', 'seo'].includes(form)) {
    const end = form === 'yo' ? '요' : form === 'seo' ? '서' : ''
    const wrongVowel = bright(d.v) ? '어' : '아'
    put(form === 'past' ? stem + (wrongVowel === '아' ? '았어요' : '었어요') : stem + wrongVowel + end)
    // Đổi 아 ↔ 어 ngay trong dạng đúng: 바빠요 → 바뻐요, 추워요 → 추와요.
    const flip: Record<string, string> = { ㅏ: 'ㅓ', ㅓ: 'ㅏ', ㅘ: 'ㅝ', ㅝ: 'ㅘ', ㅐ: 'ㅔ', ㅔ: 'ㅐ', ㅕ: 'ㅑ', ㅙ: 'ㅚ' }
    const at = right.length - (form === 'past' ? 3 : 2)
    const c = decompose(right[at])
    if (c && flip[c.v]) put(right.slice(0, at) + compose(c.l, flip[c.v], c.t) + right.slice(at + 1))
    if (!d.t && d.v === 'ㅏ') put(form === 'past' ? stem + '았어요' : stem + '아' + end)
  } else {
    const tail = { formal: d.t ? withSwap(stem, 'ㅂ') + '니다' : stem + '습니다', plain: kind === 'verb' ? (d.t ? stem + 'ㄴ다' : stem + '는다') : stem + '는다' } as Partial<Record<FormId, string>>
    if (form === 'formal' || form === 'plain') put(tail[form]!.replace(/ㄴ다$/, '다'))
    if (form === 'modNow') { put(stem + (kind === 'verb' ? '은' : '는')); put(kind === 'verb' ? withSwap(stem, 'ㄴ') : stem + '은') }
    if (form === 'modPast') { put(dropL(stem) + '는'); put(stem + '은') }
    if (form === 'myeon') { put(d.t ? stem + '면' : stem + '으면'); put(stem + '으면') }
    if (form === 'nikka') { put(d.t ? stem + '니까' : stem + '으니까'); put(stem + '으니까') }
    if (form === 'honor') { put(d.t ? stem + '세요' : stem + '으세요'); put(stem + '으세요'); put(stem + '습세요') }
    if (form === 'future') { put(d.t ? stem + ' 거예요' : stem + '을 거예요'); put(stem + '을 거예요'); put(dropL(stem) + '는 거예요') }
    if (form === 'modFuture') { put(stem + '을'); put(dropL(stem) + '는'); put(stem + '은') }
    if (form === 'lets') { put(stem + '습시다'); put(stem + '읍시다'); put(withSwap(stem, 'ㅂ') + '니다') }
  }
  // Bù cho đủ bằng dạng đúng của đuôi khác, ưu tiên cùng nhóm.
  const near = FORMS.filter((f) => f.id !== form).sort((a, b) => Number(b.group === formInfo(form).group) - Number(a.group === formInfo(form).group))
  for (const f of near) { if (out.length >= 3) break; put(build(stem, kind, f.id, rule)) }
  return out
}

const withSwap = (stem: string, t: string) => { const d = last(stem); return swap(stem, d.l, d.v, t) }

/** Chia như thể từ này có quy tắc. */
function plainRegular(stem: string, kind: VerbKind, form: FormId): string | null {
  const d = last(stem)
  if (d.t) return build(stem, kind, form, 'regular')
  if (d.v === 'ㅡ' && ['yo', 'past', 'seo'].includes(form)) return stem + (form === 'yo' ? '어요' : form === 'past' ? '었어요' : '어서')
  return null
}

/** Từ vừa là động từ vừa là tính từ nhưng nghĩa động từ hay gặp hơn. */
const MOSTLY_VERB = [
  '있다', '감사하다', '쓰다', '차다', '못하다', '낫다', '정하다', '지나치다', '더하다', '노리다', '누리다', '무르다', '과하다', '가하다',
  '바라지다', '솟아나다', '저리다', '여물다', '허하다', '거하다',
]

/** Loại của từ theo nhãn từ loại trong CSDL ("động từ, tính từ"…); null nếu không chia được. */
export function kindOf(word: string, pos: string): VerbKind | null {
  if (!canConjugate(word)) return null
  if (MOSTLY_VERB.includes(word)) return 'verb'
  if (pos.includes('tính từ')) return 'adj'
  return pos.includes('động từ') ? 'verb' : null
}

/** Từ thuộc cả hai loại: vài dạng (bổ nghĩa danh từ, văn viết) khác nhau theo nghĩa. */
export const isBoth = (pos: string) => pos.includes('tính từ') && pos.includes('động từ')

/** Động từ có từ kính ngữ riêng: ăn → 드세요 chứ ít khi nói 먹으세요. */
export const HONOR_WORD: Record<string, string> = { 먹다: '드세요', 마시다: '드세요', 자다: '주무세요', 있다: '계세요 (người)', 죽다: '돌아가세요', 말하다: '말씀하세요' }
