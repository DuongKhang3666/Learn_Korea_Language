import { describe, expect, it } from 'vitest'
import { checkTyped, compose, confusables, decompose, initials, pronounce, romanize, toJamo } from './hangul'

describe('tách và ghép', () => {
  it('tách rồi ghép lại ra đúng âm tiết', () => {
    for (const ch of '가각힣뷁닭쌍') {
      const d = decompose(ch)!
      expect(compose(d.l, d.v, d.t)).toBe(ch)
    }
  })
  it('tách thành jamo và phụ âm đầu', () => {
    expect(toJamo('닭')).toBe('ㄷㅏㄹㄱ')
    expect(initials('한국어')).toBe('ㅎㄱㅇ')
  })
})

describe('quy tắc phát âm chuẩn', () => {
  const cases: [string, string][] = [
    ['한국어', '한구거'], ['학교', '학꾜'], ['한국말', '한궁말'], ['감사합니다', '감사함니다'], ['좋아요', '조아요'],
    ['좋다', '조타'], ['많이', '마니'], ['싫어요', '시러요'], ['괜찮아요', '괜차나요'], ['없어요', '업써요'], ['읽어요', '일거요'],
    ['앉아요', '안자요'], ['앉다', '안따'], ['읽다', '익따'], ['읽고', '일꼬'], ['같이', '가치'], ['굳이', '구지'], ['닫히다', '다치다'],
    ['신라', '실라'], ['설날', '설랄'], ['음료', '음뇨'], ['독립', '동닙'], ['못하다', '모타다'], ['축하', '추카'], ['입학', '이팍'],
    ['있습니다', '읻씀니다'], ['꽃', '꼳'], ['밖에', '바께'], ['대학로', '대항노'], ['끝나다', '끈나다'], ['놓는', '논는'], ['넓다', '널따'],
    ['값이', '갑씨'], ['닭', '닥'], ['옷', '옫'], ['부엌', '부억'], ['앞문', '암문'], ['영어', '영어'], ['젊은', '절믄'],
  ]
  it.each(cases)('%s → %s', (a, b) => expect(pronounce(a)).toBe(b))
})

describe('phiên âm Revised Romanization', () => {
  const cases: [string, string][] = [
    ['한국어', 'hangugeo'], ['안녕하세요', 'annyeonghaseyo'], ['감사합니다', 'gamsahamnida'], ['학교', 'hakgyo'], ['서울', 'seoul'],
    ['신라', 'silla'], ['종로', 'jongno'], ['좋다', 'jota'], ['같이', 'gachi'], ['없어요', 'eopseoyo'], ['빨리', 'ppalli'],
    ['저는 학생이에요.', 'jeoneun haksaengieyo.'], ['꽃', 'kkot'], ['압구정', 'apgujeong'], ['있어요', 'isseoyo'],
  ]
  it.each(cases)('%s → %s', (a, b) => expect(romanize(a)).toBe(b))
  it('dùng cách đọc từ điển khi có chèn ㄴ', () => expect(romanize('꽃잎', '꼰닙')).toBe('kkonnip'))
  it('không ghi căng âm bất quy tắc', () => expect(romanize('한자', '한짜')).toBe('hanja'))
})

describe('chấm gõ và đáp án nhiễu', () => {
  it('phân biệt đúng, gần đúng, sai', () => {
    expect(checkTyped(' 학교 ', '학교')).toBe('OK')
    expect(checkTyped('학고', '학교')).toBe('NEAR')
    expect(checkTyped('학생', '학교')).toBe('WRONG')
    expect(checkTyped('', '학교')).toBe('WRONG')
    expect(checkTyped('무', '물')).toBe('WRONG')
  })
  it('đáp án nhiễu khác từ gốc và không trùng nhau', () => {
    const c = confusables('가다')
    expect(c).not.toContain('가다')
    expect(new Set(c).size).toBe(c.length)
    expect(c.length).toBeGreaterThanOrEqual(3)
  })
})
