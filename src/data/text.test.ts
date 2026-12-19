import { describe, expect, it } from 'vitest'
import { lemmaCandidates } from './lemma'
import { spellNumbers } from './numbers'
import { M_NEAR, matchScore } from './speech'
import { decompose, LEADS, TAILS, VOWELS } from './hangul'
import { strokesOf } from './strokes'

describe('lemmaCandidates', () => {
  it.each([
    ['먹었어요', '먹다'], ['추워요', '춥다'], ['몰라요', '모르다'], ['들어요', '듣다'], ['학교에서', '학교'], ['갔어요', '가다'],
    ['사는', '살다'], ['합니다', '하다'], ['예뻐요', '예쁘다'], ['마셔요', '마시다'], ['도와주세요', '도와주다'], ['빨간', '빨갛다'],
    ['그래요', '그렇다'], ['지었어요', '짓다'], ['친구들과', '친구'], ['봤습니다', '보다'], ['배워요', '배우다'], ['됐어요', '되다'],
  ])('%s → %s', (a, b) => expect(lemmaCandidates(a)).toContain(b))
})

describe('spellNumbers', () => {
  it.each([
    ['3시 20분', '세시 이십분'], ['25살', '스물다섯살'], ['20명', '스무명'], ['1000원', '천원'], ['12,500원', '만이천오백원'],
    ['2026년 1월', '이천이십육년 일월'], ['3개월', '삼개월'], ['0도', '영도'],
  ])('%s → %s', (a, b) => expect(spellNumbers(a)).toBe(b))
})

describe('matchScore', () => {
  it('đúng hoàn toàn, bỏ qua dấu câu và dấu cách', () => expect(matchScore('학교에 가요.', '학교에가요', true).score).toBe(100))
  it('so theo cách đọc: chữ khác nhưng đọc giống', () => expect(matchScore('같이 가요', '가치 가요', true).score).toBe(100))
  it('số viết bằng chữ số', () => expect(matchScore('세 시예요', '3시예요', true).score).toBe(100))
  it('lệch một phụ âm thì gần đúng', () => expect(matchScore('가다', '카다', true).marks[0]).toBe(M_NEAR))
  it('khác hẳn', () => expect(matchScore('안녕하세요', '물', true).score).toBeLessThan(30))
})

describe('strokesOf', () => {
  it('mọi tổ hợp đều có nét nằm trong khung', () => {
    for (const l of LEADS) for (const v of VOWELS) for (const t of TAILS) {
      const ch = String.fromCharCode(0xac00 + (LEADS.indexOf(l) * 21 + VOWELS.indexOf(v)) * 28 + TAILS.indexOf(t))
      expect(decompose(ch)).toEqual({ l, v, t })
      const s = strokesOf(ch)!
      expect(s.length).toBeGreaterThan(1)
      expect(s.flat().every((p) => p.x >= 0 && p.x <= 1024 && p.y >= 0 && p.y <= 1024)).toBe(true)
    }
  })
})
