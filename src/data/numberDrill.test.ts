import { describe, expect, it } from 'vitest'
import { money, month, NUM_KINDS, numberQuestion } from './numberDrill'

describe('luyện số đếm', () => {
  it('đọc tiền theo hàng vạn', () => {
    expect(money(12500)).toBe('만 이천오백')
    expect(money(500)).toBe('오백')
    expect(money(350000)).toBe('삼십오만')
    expect(money(27900)).toBe('이만 칠천구백')
  })
  it('tháng 6 và tháng 10 đọc khác', () => expect([1, 6, 10, 12].map(month)).toEqual(['일월', '유월', '시월', '십이월']))
  it('mỗi câu có 4 đáp án khác nhau và đúng một đáp án đúng', () => {
    for (const k of NUM_KINDS) {
      for (const listen of [false, true]) {
        for (let i = 0; i < 300; i++) {
          const q = numberQuestion(k.id, listen)
          expect(new Set(q.options).size, `${k.id} ${q.shown}`).toBe(4)
          expect(q.options[q.answer]).toBe(listen ? q.shown : q.say)
          expect(q.say).toMatch(/^[가-힣 ]+$/)
          expect(q.say).not.toMatch(/ {2}|undefined/)
        }
      }
    }
  })
})
