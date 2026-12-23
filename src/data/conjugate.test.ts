import { describe, expect, it } from 'vitest'
import { alsoRight, conjugate, FORMS, kindOf, ruleOf, wrongForms, type FormId, type VerbKind } from './conjugate'

/** Từ, loại, rồi các dạng: 요 · quá khứ · tương lai · trang trọng · (으)면 · (으)니까 · bổ nghĩa hiện tại. */
const TABLE: [string, VerbKind, string, string, string, string, string, string, string][] = [
  ['가다', 'verb', '가요', '갔어요', '갈 거예요', '갑니다', '가면', '가니까', '가는'],
  ['오다', 'verb', '와요', '왔어요', '올 거예요', '옵니다', '오면', '오니까', '오는'],
  ['먹다', 'verb', '먹어요', '먹었어요', '먹을 거예요', '먹습니다', '먹으면', '먹으니까', '먹는'],
  ['마시다', 'verb', '마셔요', '마셨어요', '마실 거예요', '마십니다', '마시면', '마시니까', '마시는'],
  ['배우다', 'verb', '배워요', '배웠어요', '배울 거예요', '배웁니다', '배우면', '배우니까', '배우는'],
  ['하다', 'verb', '해요', '했어요', '할 거예요', '합니다', '하면', '하니까', '하는'],
  ['되다', 'verb', '돼요', '됐어요', '될 거예요', '됩니다', '되면', '되니까', '되는'],
  ['쉬다', 'verb', '쉬어요', '쉬었어요', '쉴 거예요', '쉽니다', '쉬면', '쉬니까', '쉬는'],
  ['보내다', 'verb', '보내요', '보냈어요', '보낼 거예요', '보냅니다', '보내면', '보내니까', '보내는'],
  ['춥다', 'adj', '추워요', '추웠어요', '추울 거예요', '춥습니다', '추우면', '추우니까', '추운'],
  ['돕다', 'verb', '도와요', '도왔어요', '도울 거예요', '돕습니다', '도우면', '도우니까', '돕는'],
  ['아름답다', 'adj', '아름다워요', '아름다웠어요', '아름다울 거예요', '아름답습니다', '아름다우면', '아름다우니까', '아름다운'],
  ['입다', 'verb', '입어요', '입었어요', '입을 거예요', '입습니다', '입으면', '입으니까', '입는'],
  ['좁다', 'adj', '좁아요', '좁았어요', '좁을 거예요', '좁습니다', '좁으면', '좁으니까', '좁은'],
  ['듣다', 'verb', '들어요', '들었어요', '들을 거예요', '듣습니다', '들으면', '들으니까', '듣는'],
  ['닫다', 'verb', '닫아요', '닫았어요', '닫을 거예요', '닫습니다', '닫으면', '닫으니까', '닫는'],
  ['짓다', 'verb', '지어요', '지었어요', '지을 거예요', '짓습니다', '지으면', '지으니까', '짓는'],
  ['낫다', 'verb', '나아요', '나았어요', '나을 거예요', '낫습니다', '나으면', '나으니까', '낫는'],
  ['웃다', 'verb', '웃어요', '웃었어요', '웃을 거예요', '웃습니다', '웃으면', '웃으니까', '웃는'],
  ['빨갛다', 'adj', '빨개요', '빨갰어요', '빨갈 거예요', '빨갛습니다', '빨가면', '빨가니까', '빨간'],
  ['하얗다', 'adj', '하얘요', '하얬어요', '하얄 거예요', '하얗습니다', '하야면', '하야니까', '하얀'],
  ['어떻다', 'adj', '어때요', '어땠어요', '어떨 거예요', '어떻습니다', '어떠면', '어떠니까', '어떤'],
  ['좋다', 'adj', '좋아요', '좋았어요', '좋을 거예요', '좋습니다', '좋으면', '좋으니까', '좋은'],
  ['많다', 'adj', '많아요', '많았어요', '많을 거예요', '많습니다', '많으면', '많으니까', '많은'],
  ['모르다', 'verb', '몰라요', '몰랐어요', '모를 거예요', '모릅니다', '모르면', '모르니까', '모르는'],
  ['부르다', 'verb', '불러요', '불렀어요', '부를 거예요', '부릅니다', '부르면', '부르니까', '부르는'],
  ['푸르다', 'adj', '푸르러요', '푸르렀어요', '푸를 거예요', '푸릅니다', '푸르면', '푸르니까', '푸른'],
  ['따르다', 'verb', '따라요', '따랐어요', '따를 거예요', '따릅니다', '따르면', '따르니까', '따르는'],
  ['바쁘다', 'adj', '바빠요', '바빴어요', '바쁠 거예요', '바쁩니다', '바쁘면', '바쁘니까', '바쁜'],
  ['예쁘다', 'adj', '예뻐요', '예뻤어요', '예쁠 거예요', '예쁩니다', '예쁘면', '예쁘니까', '예쁜'],
  ['쓰다', 'verb', '써요', '썼어요', '쓸 거예요', '씁니다', '쓰면', '쓰니까', '쓰는'],
  ['만들다', 'verb', '만들어요', '만들었어요', '만들 거예요', '만듭니다', '만들면', '만드니까', '만드는'],
  ['길다', 'adj', '길어요', '길었어요', '길 거예요', '깁니다', '길면', '기니까', '긴'],
  ['있다', 'verb', '있어요', '있었어요', '있을 거예요', '있습니다', '있으면', '있으니까', '있는'],
  ['재미없다', 'adj', '재미없어요', '재미없었어요', '재미없을 거예요', '재미없습니다', '재미없으면', '재미없으니까', '재미없는'],
  ['아니다', 'adj', '아니에요', '아니었어요', '아닐 거예요', '아닙니다', '아니면', '아니니까', '아닌'],
  ['계시다', 'verb', '계세요', '계셨어요', '계실 거예요', '계십니다', '계시면', '계시니까', '계시는'],
  ['그러다', 'verb', '그래요', '그랬어요', '그럴 거예요', '그럽니다', '그러면', '그러니까', '그러는'],
]

describe('chia động từ, tính từ', () => {
  const ids: FormId[] = ['yo', 'past', 'future', 'formal', 'myeon', 'nikka', 'modNow']
  it.each(TABLE)('%s', (word, kind, ...forms) => {
    expect(ids.map((f) => conjugate(word, kind, f))).toEqual(forms)
  })
  it('các đuôi khác', () => {
    expect(conjugate('만들다', 'verb', 'honor')).toBe('만드세요')
    expect(conjugate('듣다', 'verb', 'honor')).toBe('들으세요')
    expect(conjugate('만들다', 'verb', 'lets')).toBe('만듭시다')
    expect(conjugate('먹다', 'verb', 'lets')).toBe('먹읍시다')
    expect(conjugate('먹다', 'verb', 'plain')).toBe('먹는다')
    expect(conjugate('살다', 'verb', 'plain')).toBe('산다')
    expect(conjugate('춥다', 'adj', 'plain')).toBe('춥다')
    expect(conjugate('굽다', 'verb', 'modPast')).toBe('구운')
    expect(conjugate('못쓰다', 'verb', 'yo')).toBe('못써요')
    expect(conjugate('둥그렇다', 'adj', 'yo')).toBe('둥그레요')
  })
  it('không chia dạng không tồn tại', () => {
    expect(conjugate('춥다', 'adj', 'lets')).toBeNull()
    expect(conjugate('춥다', 'adj', 'modPast')).toBeNull()
    expect(conjugate('학교', 'verb', 'yo')).toBeNull()
    expect(kindOf('바다', 'danh từ')).toBeNull()
  })
  it('nhận ra nhóm bất quy tắc', () => {
    expect(['춥다', '듣다', '짓다', '모르다', '만들다', '먹다'].map((w) => ruleOf(w, 'verb'))).toEqual(['b', 'd', 's', 'reu', 'l', 'regular'])
    expect(ruleOf('빨갛다', 'adj')).toBe('h')
    expect(ruleOf('넣다', 'verb')).toBe('regular')
  })
})

describe('đáp án nhiễu', () => {
  it('đủ 3 dạng khác nhau, không trùng dạng đúng', () => {
    for (const [word, kind] of TABLE) {
      for (const f of FORMS) {
        const right = conjugate(word, kind, f.id)
        if (!right) continue
        const wrong = wrongForms(word, kind, f.id)
        expect(wrong.length, `${word} ${f.id}`).toBeGreaterThanOrEqual(3)
        for (const w of wrong) {
          expect(w).not.toBe(right)
          expect(alsoRight(word, kind, f.id)).not.toContain(w)
          expect(w, `${word} ${f.id}`).toMatch(/^[가-힣 ]+$/)
        }
      }
    }
  })
  it('lỗi quên bất quy tắc', () => {
    expect(wrongForms('춥다', 'adj', 'yo')).toContain('춥어요')
    expect(wrongForms('듣다', 'verb', 'yo')).toContain('듣어요')
    expect(wrongForms('바쁘다', 'adj', 'yo')).toContain('바쁘어요')
  })
  it('dạng chưa rút gọn cũng tính là đúng', () => {
    expect(alsoRight('보다', 'verb', 'yo')).toContain('보아요')
    expect(alsoRight('하다', 'verb', 'past')).toContain('하였어요')
  })
})
