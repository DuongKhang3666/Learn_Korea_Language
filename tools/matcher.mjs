import { compose, decompose } from '../src/data/hangul.ts'

/**
 * Nhận diện từ gốc (lemma) của một cụm viết liền (어절): 학교에서 → 학교, 추웠어요 → 춥다.
 * Dựa trên 4 dạng chia có sẵn trong từ điển (가는 / 가 / 가니 / 갑니다) nên đúng cả bất quy tắc.
 */

const PARTICLE = new RegExp('^(?:들)?(?:께서|에서|에게서|한테서|에게|한테|으로|로|까지|부터|보다|처럼|만큼|마다|밖에|조차|마저|이나|나|이랑|랑|하고|과|와|의|에|도|만|을|를|은|는|이|가|께|뿐|대로|같이|라도|이라도|쯤|씩|이든|든)?(?:는|은|도|만|의|요|이)?$')
const COPULA = /^(?:이|들이)?(?:에요|예요|야|라|라고|라는|라서|라도|란|면|고|지만|지|지요|죠|네요|군요|니|니까|다|던|거나|며|든|었\S*|였\S*|겠\S*|세요|십니다|시\S*|자)$|^(?:입|이십)니[다까]$|^(?:인|인데|인데요|인지|일|일까|일까요|임|이신)$/
const REST_A = /^(?:고|지|기|게|는|던|거나|자|네|습|다|겠|도록|잖|구나|군|거든|느라|든|더|죠|나|곤|질|길|긴|진|건)/
const REST_B = /^(?:$|요|서|도|야|라|지|진|질|졌|버|줘|주|준|줄|드|보|봐|봤|놓|두|있|왔|가)/
const REST_E = /^(?:면|니|러|려|세|셔|셨|시|신|실|십|며|므로|마$|자마자|므|나$|나요)/

const jongTails = new Set(['ㅆ', 'ㄹ', 'ㄴ', 'ㅂ', 'ㅁ'])
/** Bỏ patchim của âm tiết cuối: 갔 → [가, ㅆ]. */
function stripTail(s) {
  const last = s[s.length - 1]
  const d = decompose(last)
  if (!d || !jongTails.has(d.t)) return null
  return [s.slice(0, -1) + compose(d.l, d.v), d.t]
}
const restAfterTail = {
  ㅆ: (r) => /^(?:어|습|는|던|다|고|지|을|으|네|기|더|잖|거|었|죠|나|구|군|게|든|도)/.test(r),
  ㄴ: (r) => r === '' || /^(?:데|지|가|다|대|걸|들)/.test(r),
  ㄹ: (r) => r === '' || /^(?:까|게|래|수록|지|걸|텐|거|것|때|만|뿐)/.test(r),
  ㅂ: (r) => /^(?:니다|니까|시다)/.test(r),
  ㅁ: (r) => r === '' || /^(?:이|을|은|에|으로)$/.test(r),
}

/** Dạng đặc biệt của đại từ, danh từ phụ thuộc hay gặp. */
const FIXED = {
  내: '나', 내가: '나', 나는: '나', 난: '나', 날: '나', 저는: '저', 제: '저', 제가: '저', 전: '저', 네가: '너', 니가: '너', 넌: '너',
  뭐: '무엇', 뭐가: '무엇', 뭘: '무엇', 뭐예요: '무엇', 게: '것', 거: '것', 건: '것', 걸: '것', 거예요: '것', 거야: '것', 겁니다: '것',
  이건: '이것', 이게: '이것', 이걸: '이것', 그건: '그것', 그게: '그것', 그걸: '그것', 저건: '저것', 저게: '저것',
  누가: '누구', 어딘: '어디', 여긴: '여기', 거긴: '거기', 저희: '우리', 우린: '우리', 어떻게: '어떻게', 늦게: '늦게',
  어디서: '어디', 여기서: '여기', 거기서: '거기', 저기서: '저기', 놀러: '놀다',
  할: '하다', 한: '하다', 합니다: '하다', 해: '하다', 하는: '하다', 있는: '있다', 없는: '없다', 있을: '있다', 있어요: '있다', 없어요: '없다',
  이: '이', 그: '그', 저: '저', 두: '두', 세: '세', 네: '네', 안: '안', 못: '못', 잘: '잘', 더: '더', 다: '다', 수: '수', 때: '때', 위해: '위하다',
  돼요: '되다', 돼: '되다', 인: '이다', 사는: '살다', 아는: '알다', 파는: '팔다', 노는: '놀다', 만드는: '만들다', 우는: '울다',
}

/** Dạng rút gọn của gốc + 아/어: 보아 → 봐, 마시어 → 마셔, 되어 → 돼, 하여 → 해. */
function contract(b) {
  if (b.length < 2) return null
  const last = decompose(b[b.length - 1])
  const prev = decompose(b[b.length - 2])
  if (!last || !prev || prev.t || last.l !== 'ㅇ') return null
  const head = b.slice(0, -2)
  if (prev.l === 'ㅎ' && prev.v === 'ㅏ' && last.v === 'ㅕ') return head + '해'
  const v = { ㅣㅓ: 'ㅕ', ㅗㅏ: 'ㅘ', ㅜㅓ: 'ㅝ', ㅚㅓ: 'ㅙ', ㅐㅓ: 'ㅐ', ㅔㅓ: 'ㅔ', ㅏㅏ: 'ㅏ', ㅓㅓ: 'ㅓ', ㅕㅓ: 'ㅕ' }[prev.v + last.v]
  return v ? head + compose(prev.l, v, last.t) : null
}

/** Gom các dạng chia theo hình thức; từ điển thiếu dạng nào thì tự sinh theo quy tắc thường. */
export function verbForms(word, forms) {
  const stem = word.slice(0, -1)
  const d = decompose(stem[stem.length - 1])
  const out = { b: new Set(), e: new Set(), c: new Set() }
  for (const x of forms) {
    if (/니다$/.test(x)) continue
    if (/니$/.test(x)) out.e.add(x.slice(0, -1))
    else if (/는$/.test(x) || decompose(x[x.length - 1])?.t === 'ㄴ') out.c.add(x)
    else out.b.add(x)
  }
  if (!out.e.size) out.e.add(d?.t && d.t !== 'ㄹ' ? stem + '으' : d?.t === 'ㄹ' ? stem.slice(0, -1) + compose(d.l, d.v) : stem)
  if (!out.b.size && d) {
    if (stem.endsWith('하')) out.b.add(stem + '여')
    else out.b.add(stem + ('ㅏㅗ'.includes(d.v) ? '아' : '어'))
  }
  for (const x of [...out.b]) { const c = contract(x); if (c) out.b.add(c) }
  return out
}

const NOMINAL = new Set(['명사', '의존 명사', '대명사', '수사', '관형사', '부사', '감탄사', '품사 없음', undefined])
const LEVEL_BONUS = { 초급: 6, 중급: 3, 고급: 0 }

export class Matcher {
  /** entries: [{ word, pos, level, forms }] — mỗi (word, pos) một mục. */
  constructor(entries, preferred = new Set()) {
    this.nominal = new Map()
    this.A = new Map(); this.B = new Map(); this.E = new Map(); this.C = new Map()
    this.cache = new Map()
    const add = (m, k, v) => { if (!k) return; const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }
    for (const e of entries) {
      const bonus = (LEVEL_BONUS[e.level] ?? -4) + (preferred.has(e.word) ? 5 : 0)
      const v = { word: e.word, bonus }
      if (e.pos === '동사' || e.pos === '형용사' || e.word.endsWith('다') && e.forms?.length >= 3) {
        const stem = e.word.slice(0, -1)
        add(this.A, stem, v)
        const f = verbForms(e.word, e.forms ?? [])
        for (const x of f.b) add(this.B, x, v)
        for (const x of f.e) add(this.E, x, v)
        for (const x of f.c) add(this.C, x, v)
      } else if (NOMINAL.has(e.pos)) {
        const old = this.nominal.get(e.word)
        if (!old || old.bonus < bonus) this.nominal.set(e.word, { ...v, pos: e.pos })
      }
    }
  }

  /** → { word, stem } hoặc null. `noun` = true khi phần đầu cụm đúng bằng từ gốc (dùng cho bài điền từ). */
  match(raw) {
    const w = raw.replace(/[^\uac00-\ud7a3]/g, '')
    if (!w) return null
    if (this.cache.has(w)) return this.cache.get(w)
    const r = this.#match(w)
    this.cache.set(w, r)
    return r
  }

  #match(w) {
    const fixed = FIXED[w]
    if (fixed && (this.nominal.has(fixed) || this.A.has(fixed.slice(0, -1)) || fixed === '이다')) {
      return { word: fixed, noun: w.startsWith(fixed) && this.nominal.has(fixed) }
    }
    let best = null
    const put = (v, len, noun, penalty = 0) => {
      const score = len * 10 + v.bonus - penalty
      if (!best || score > best.score) best = { word: v.word, noun, score }
    }
    for (let p = w.length; p >= 1; p--) {
      const head = w.slice(0, p)
      const rest = w.slice(p)
      const n = this.nominal.get(head)
      if (n && (rest === '' || PARTICLE.test(rest) || COPULA.test(rest))) {
        // Phó từ / định từ thường không gắn tiểu từ.
        const pen = rest && (n.pos === '관형사' || n.pos === '부사' || n.pos === '감탄사') ? 8 : 0
        put(n, p, true, pen + (p === 1 && rest ? 5 : 0) + (rest && COPULA.test(rest) && !PARTICLE.test(rest) ? 1 : 0))
      }
      for (const v of this.C.get(head) ?? []) if (rest === '' || /^(?:데|지|가|다|것|걸|대로)/.test(rest)) put(v, p, false, 2)
      for (const v of this.A.get(head) ?? []) if (REST_A.test(rest)) put(v, p, false)
      for (const v of this.B.get(head) ?? []) if (REST_B.test(rest)) put(v, p, false, 1)
      for (const v of this.E.get(head) ?? []) if (REST_E.test(rest)) put(v, p, false, 1)
      const s = stripTail(head)
      if (s && restAfterTail[s[1]](rest)) {
        const m = s[1] === 'ㅆ' ? this.B : this.E
        for (const v of m.get(s[0]) ?? []) put(v, p, false, 1)
      }
    }
    return best
  }
}
