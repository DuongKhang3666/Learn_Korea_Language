// @ts-expect-error: node:sqlite chỉ có khi chạy test bằng Node
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { blankOf, chunkOptions } from './blank'
import type { Extra } from './content'
import { confuseData, dictations, fillQuestions, mistakeData } from './extras'
import { evenRanges, groupInOrder, topicFamily, unitFamily } from './folds'
import { GUIDE } from './guide'
import { groupRefs, mainWord, MAX_WORD_SETS, nextSet, orderRefs, PASS, sentenceRef, setFlagKey, splitSets, wordRef, type WordInfo } from './sets'
import { dropAt, flow } from './tiles'
import { TOPICS } from './topics'

const db = new DatabaseSync('data/content.db', { readOnly: true })
const all = <T,>(sql: string) => db.prepare(sql).all() as T[]
const same = <T,>(a: T[]) => a

describe('ô chữ kéo thả', () => {
  it('xuống hàng khi hết chỗ và căn giữa', () => {
    expect(flow([40, 40, 40], 100, 10, 50, false)).toEqual({ at: [[0, 0], [50, 0], [0, 50]], rows: 2 })
    expect(flow([40], 100, 10, 50, true).at).toEqual([[30, 0]])
    // Ô rộng hơn cả hàng vẫn có chỗ riêng.
    expect(flow([300, 40], 100, 10, 50, false).rows).toBe(2)
    expect(flow([], 100, 10, 50, false).rows).toBe(0)
  })
  it('chèn theo nửa trái, nửa phải của ô', () => {
    const w = [40, 40, 40]
    expect(dropAt(w, 100, 10, 50, 5, 20)).toBe(0)
    expect(dropAt(w, 100, 10, 50, 35, 20)).toBe(1)
    expect(dropAt(w, 100, 10, 50, 99, 20)).toBe(2)
    expect(dropAt(w, 100, 10, 50, 99, 90)).toBe(3)
  })
})

describe('gom nhóm', () => {
  it('mọi chủ đề đều thuộc một nhóm lớn', () => {
    for (const t of TOPICS) expect(topicFamily(t.id), t.id).not.toBe('')
  })
  it('chia chặng và chia đều', () => {
    expect(unitFamily(3, 14)).toBe('')
    expect(unitFamily(13, 44)).toBe('Chặng 11–20')
    expect(unitFamily(44, 44)).toBe('Chặng 41–44')
    expect(evenRanges(31, 30)).toEqual([[0, 15], [15, 31]])
    expect(groupInOrder(['b1', 'a1', 'b2'], (x) => x[0])).toEqual([['b', ['b1', 'b2']], ['a', ['a1']]])
  })
})

describe('bài cố định', () => {
  const words = all<WordInfo & { id: number }>('SELECT id, word, level, lesson, topic, pos FROM words ORDER BY level, lesson, orderInLevel')
  const info = new Map(words.map((w) => [w.word, w]))
  it('từ chính là từ khó nhất có chủ đề rõ', () => {
    expect(mainWord(['그리고', '병원'], info)?.word).toBe('병원')
    expect(mainWord([], info)).toBeNull()
  })
  it('hai câu cùng từ không nằm cạnh nhau', () => {
    const ref = (id: number, word: string, lesson: number) => ({ id, word, topic: 'food', pos: 'danh từ', lesson, unit: 1 })
    expect(orderRefs([ref(1, '밥', 1), ref(2, '밥', 1), ref(3, '물', 2)]).map((r) => r.id)).toEqual([1, 3, 2])
  })
  it('chia bài đủ câu, không lặp, mỗi bài 5–15 câu', () => {
    const ids = Array.from({ length: 47 }, (_, i) => i)
    expect(splitSets(ids).flat()).toEqual(ids)
    expect(splitSets(ids).map((s) => s.length)).toEqual([9, 9, 10, 9, 10])
    expect(splitSets(Array.from({ length: 900 }, (_, i) => i)).length).toBe(30)
  })
  it('từ vựng: chia theo chủ đề và theo chặng đều gồm đủ mọi từ của cấp', () => {
    for (let level = 1; level <= 6; level++) {
      const own = words.filter((w) => w.level === level)
      const refs = orderRefs(own.map((w) => wordRef(w.id, w, 5)))
      expect(groupRefs(refs, 'U').flatMap((g) => splitSets(g.ids, MAX_WORD_SETS)).flat().length).toBe(own.length)
      expect(groupRefs(refs, 'T').flatMap((g) => splitSets(g.ids, MAX_WORD_SETS)).flat().length).toBeGreaterThan(own.length * 0.98)
    }
  })
  it('câu: nhóm nào cũng có bài để làm', () => {
    const rows = all<{ id: number; level: number; words: string }>('SELECT id, level, words FROM sentences')
    for (let level = 1; level <= 6; level++) {
      const refs = orderRefs(rows.filter((r) => r.level === level).map((r) => sentenceRef(r.id, level, r.words.split('|'), info, 5)))
      for (const by of ['T', 'U', 'C'] as const) {
        const groups = groupRefs(refs, by)
        expect(groups.length, `TOPIK ${level} ${by}`).toBeGreaterThan(3)
        for (const g of groups) for (const s of splitSets(g.ids)) expect(s.length).toBeGreaterThanOrEqual(5)
      }
    }
  })
  it('bài nên làm tiếp', () => {
    expect(nextSet([-1, -1])).toBe(1)
    expect(nextSet([PASS, 50, -1])).toBe(2)
    expect(nextSet([90, 75, 100])).toBe(2)
    expect(setFlagKey('lc', 3, 'T', 'food', 2)).toBe('lc:3-Tfood-2')
  })
})

describe('khoét chỗ trống', () => {
  it('ưu tiên danh từ của giáo trình, không có thì cả cụm', () => {
    expect(blankOf('저는 학교에 가요.', ['학교', '가다'])).toEqual({ at: 3, text: '학교', word: '학교' })
    expect(blankOf('빨리 뛰어가요!', ['뛰어가다'])?.text).toBe('뛰어가요')
  })
  it('cụm nhiễu cùng đuôi, không có trong câu', () => {
    const o = chunkOptions('먹어요', '밥을 먹어요.', ['먹어요', '마셔요', '읽어요', '학교', '밥을', '갑니다'])
    expect(o.slice(0, 2).sort()).toEqual(['마셔요', '읽어요'].sort())
    expect(o).not.toContain('밥을')
  })
})

describe('từ dễ nhầm và câu sai', () => {
  const extras = all<Extra>('SELECT * FROM extras ORDER BY kind, id')
  const cf = extras.filter((e) => e.kind === 'cf')
  const er = extras.filter((e) => e.kind === 'er')
  it('cấp nào cũng có, id khớp cấp', () => {
    for (const list of [cf, er]) for (let l = 1; l <= 6; l++) expect(list.filter((e) => e.level === l).length).toBeGreaterThanOrEqual(10)
    for (const e of extras) expect(Math.floor(e.id / 100)).toBe(e.level)
  })
  it('câu điền từ có đáp án đúng nằm trong các lựa chọn', () => {
    for (const e of cf) for (const q of fillQuestions(e, same)) {
      expect(q.options[q.answer], q.ko).toBeTruthy()
      expect(q.ko).not.toContain('___')
      expect(confuseData(e).w.length).toBeGreaterThan(1)
    }
  })
  it('câu sai ghép lại khác câu đúng, chỗ sai nằm trong câu', () => {
    for (const e of er) {
      const d = mistakeData(e)
      expect(d.w.join(' ')).not.toBe(d.ko)
      for (const b of d.b) expect(d.w[b]).toBeTruthy()
      expect(d.w.length - d.b.length, d.ko).toBeGreaterThan(0)
    }
  })
  it('nghe chép: đủ cụm của câu, cụm thừa không trùng', () => {
    const [d] = dictations([{ ko: '저는 밥을 먹어요.', vi: '' }, { ko: '친구가 물을 마셔요.', vi: '' }], same)
    expect(d.tiles).toEqual(['저는', '밥을', '먹어요.', '친구가', '물을'])
  })
})

it('hướng dẫn: đường dẫn nào cũng có màn hình', async () => {
  // @ts-expect-error: mã nguồn đọc dạng chữ
  const { readFileSync } = await import('node:fs')
  const app = readFileSync('src/app.tsx', 'utf8') as string
  const hub = readFileSync('src/screens/Hub.tsx', 'utf8') as string
  const paths = [...GUIDE.flatMap((s) => s.blocks.flatMap((b) => b.go ?? [])).map(([, to]) => to), ...[...hub.matchAll(/to: '([^']+)'/g)].map((m) => m[1])]
  for (const p of paths) expect(app.includes(`['${p}'`) || p === '/writing/', p).toBe(true)
})
