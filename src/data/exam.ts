/**
 * Đề thi thử theo cấu trúc TOPIK do NIIED công bố: số câu, thời gian, điểm tối đa và mốc điểm từng cấp.
 * Câu hỏi lấy từ ngân hàng tự soạn (tools/curated/exam.txt), không phải đề đã thi. File này chỉ có logic, không vẽ giao diện.
 */
export type Paper = 1 | 2
export type Mode = 'PBT' | 'IBT' | 'SHORT'
export type Skill = 'L' | 'R' | 'W'
type Shuffle = <T>(a: T[]) => T[]

/** Dữ liệu một mục. `o[0]` luôn là đáp án đúng; app xáo thứ tự khi ra đề. */
export interface UnitBody { lines: [string, string][]; qs: { q: string; o: string[] }[]; note: string; answer?: string; ins?: string }
export interface Unit extends UnitBody { id: number; type: string }

/** Kế hoạch ra đề: [dạng, số mục, số câu hỏi mỗi mục (mặc định 1)]. */
type Plan = [type: string, units: number, questions?: number][]
export interface SectionSpec { skill: Skill; minutes: number; max: number; plan: Plan; /** Điểm tối đa từng câu viết. */ points?: number[] }
export interface Format { title: string; sections: SectionSpec[]; total: number; /** [cấp, điểm tối thiểu], từ thấp đến cao. */ cuts: [number, number][] }

const CUTS: Record<Paper, Record<'PBT' | 'IBT', [number, number][]>> = {
  1: { PBT: [[1, 80], [2, 140]], IBT: [[1, 121], [2, 236]] },
  2: { PBT: [[3, 120], [4, 150], [5, 190], [6, 230]], IBT: [[3, 191], [4, 291], [5, 361], [6, 431]] },
}

export const FORMATS: Record<Paper, Record<Mode, Format>> = {
  1: {
    PBT: {
      title: 'TOPIK I · thi giấy (PBT)', total: 200, cuts: CUTS[1].PBT,
      sections: [
        { skill: 'L', minutes: 40, max: 100, plan: [['answer', 4], ['reply', 3], ['place', 4], ['topic', 4], ['match', 6], ['main', 3], ['set', 3, 2]] },
        { skill: 'R', minutes: 60, max: 100, plan: [['about', 3], ['blank', 6], ['notice', 3], ['match', 3], ['main', 3], ['order', 2], ['set', 10, 2]] },
      ],
    },
    IBT: {
      title: 'TOPIK I · thi máy (IBT)', total: 400, cuts: CUTS[1].IBT,
      sections: [
        { skill: 'L', minutes: 30, max: 200, plan: [['answer', 4], ['reply', 2], ['place', 3], ['topic', 3], ['match', 5], ['main', 3], ['set', 3, 2]] },
        { skill: 'R', minutes: 40, max: 200, plan: [['about', 2], ['blank', 5], ['notice', 2], ['match', 3], ['main', 2], ['order', 2], ['set', 5, 2]] },
      ],
    },
    SHORT: {
      title: 'TOPIK I · đề ngắn', total: 200, cuts: CUTS[1].PBT,
      sections: [
        { skill: 'L', minutes: 12, max: 100, plan: [['answer', 2], ['reply', 1], ['place', 1], ['topic', 1], ['match', 2], ['main', 1], ['set', 1, 2]] },
        { skill: 'R', minutes: 15, max: 100, plan: [['about', 1], ['blank', 3], ['notice', 1], ['match', 1], ['main', 1], ['order', 1], ['set', 2, 2]] },
      ],
    },
  },
  2: {
    PBT: {
      title: 'TOPIK II · thi giấy (PBT)', total: 300, cuts: CUTS[2].PBT,
      sections: [
        { skill: 'L', minutes: 60, max: 100, plan: [['reply', 7], ['action', 5], ['match', 4], ['main', 4], ['set', 15, 2]] },
        { skill: 'W', minutes: 50, max: 100, plan: [['write51', 1], ['write52', 1], ['write53', 1], ['write54', 1]], points: [10, 10, 30, 50] },
        { skill: 'R', minutes: 70, max: 100, plan: [['grammar', 2], ['same', 2], ['ad', 4], ['match', 7], ['order', 3], ['blank', 7], ['headline', 3], ['theme', 4], ['insert', 3], ['set', 6, 2], ['set', 1, 3]] },
      ],
    },
    IBT: {
      title: 'TOPIK II · thi máy (IBT)', total: 600, cuts: CUTS[2].IBT,
      sections: [
        { skill: 'L', minutes: 35, max: 200, plan: [['reply', 4], ['action', 3], ['match', 3], ['main', 4], ['set', 8, 2]] },
        // Đề máy có 3 câu viết; điểm từng câu là quy đổi của app vì NIIED chỉ công bố tổng 200.
        { skill: 'W', minutes: 50, max: 200, plan: [['write51', 1], ['write53', 1], ['write54', 1]], points: [20, 60, 120] },
        { skill: 'R', minutes: 40, max: 200, plan: [['grammar', 2], ['same', 2], ['ad', 2], ['match', 4], ['order', 2], ['blank', 4], ['headline', 2], ['theme', 3], ['insert', 3], ['set', 3, 2]] },
      ],
    },
    SHORT: {
      title: 'TOPIK II · đề ngắn', total: 300, cuts: CUTS[2].PBT,
      sections: [
        { skill: 'L', minutes: 15, max: 100, plan: [['reply', 2], ['action', 1], ['match', 2], ['main', 1], ['set', 3, 2]] },
        { skill: 'R', minutes: 20, max: 100, plan: [['grammar', 1], ['same', 1], ['ad', 1], ['match', 2], ['order', 1], ['blank', 2], ['headline', 1], ['theme', 1], ['insert', 1], ['set', 1, 3]] },
      ],
    },
  },
}

/** Số câu hỏi của một phần thi. */
export const questionCount = (s: SectionSpec) => s.plan.reduce((n, [, units, q = 1]) => n + units * q, 0)
export const minutesOf = (f: Format) => f.sections.reduce((n, s) => n + s.minutes, 0)

/** Mục này thuộc phần nào: hai chữ số đầu của id (xem đầu file exam.txt). */
export function placeOf(id: number): { paper: Paper; skill: Skill } | null {
  const k = Math.floor(id / 100)
  if (k === 11 || k === 12) return { paper: 1, skill: k === 11 ? 'L' : 'R' }
  if (k >= 21 && k <= 24) return { paper: 2, skill: k === 21 ? 'L' : k === 24 ? 'W' : 'R' }
  return null
}

/** Câu hỏi đã xáo đáp án, sẵn sàng hiển thị. */
export interface Item { id: number; type: string; lines: [string, string][]; note: string; ins?: string; model?: string; qs: { q: string; o: string[]; a: number }[] }

const LABELS = ['(가)', '(나)', '(다)', '(라)']
export const SPOTS = ['㉠', '㉡', '㉢', '㉣']

/** Câu sắp xếp: xáo 4 câu rồi tạo 4 thứ tự, luôn có thứ tự đúng. */
function orderItem(u: Unit, shuffle: Shuffle): Item {
  let mix = shuffle([0, 1, 2, 3])
  if (mix.every((x, i) => x === i)) mix = [1, 0, 3, 2]
  const text = (seq: number[]) => seq.map((i) => LABELS[mix.indexOf(i)]).join(' - ')
  // Như đề thật: đáp án nhiễu mở đầu bằng câu đúng hoặc một câu khác, không quá dễ loại.
  const wrong = shuffle([[0, 2, 1, 3], [0, 1, 3, 2], [0, 3, 1, 2], [0, 2, 3, 1]]).slice(0, 1)
    .concat(shuffle([[1, 0, 2, 3], [1, 2, 0, 3], [2, 0, 1, 3], [2, 1, 0, 3]]).slice(0, 2))
  const right = text([0, 1, 2, 3])
  const o = shuffle([right, ...wrong.map(text)])
  return { id: u.id, type: u.type, note: u.note, lines: mix.map((i, k) => [LABELS[k], u.lines[i][1]]), qs: [{ q: '', o, a: o.indexOf(right) }] }
}

/** Câu chèn: đặt ㉠–㉣ ở bốn chỗ nối câu, một chỗ là vị trí đúng. */
function insertItem(u: Unit, shuffle: Shuffle): Item {
  const parts = u.lines[0][1].split('[ ]').map((x) => x.trim())
  const split = (s: string) => s.split(/(?<=[.?!])\s+/).filter(Boolean)
  const before = split(parts[0])
  const all = [...before, ...split(parts[1])]
  const right = before.length
  const spots = [right, ...shuffle(all.map((_, i) => i + 1).filter((i) => i !== right)).slice(0, 3)].sort((a, b) => a - b)
  const text = all.map((s, i) => { const k = spots.indexOf(i + 1); return k < 0 ? s : `${s} ( ${SPOTS[k]} )` }).join(' ')
  return { id: u.id, type: u.type, note: u.note, ins: u.ins, lines: [['', text]], qs: [{ q: '', o: SPOTS.slice(0, spots.length), a: spots.indexOf(right) }] }
}

export function toItem(u: Unit, shuffle: Shuffle): Item {
  if (u.type === 'order') return orderItem(u, shuffle)
  if (u.type === 'insert') return insertItem(u, shuffle)
  return {
    id: u.id, type: u.type, lines: u.lines, note: u.note, model: u.answer,
    qs: u.qs.map(({ q, o }) => { const mixed = shuffle(o); return { q, o: mixed, a: mixed.indexOf(o[0]) } }),
  }
}

/** Ra đề: mỗi dạng lấy đủ số mục, ưu tiên mục lâu chưa gặp; trong một dạng xếp theo độ khó (thứ tự trong ngân hàng). */
export function buildExam(paper: Paper, mode: Mode, bank: Unit[], seen: Record<number, number>, shuffle: Shuffle): Item[][] {
  return FORMATS[paper][mode].sections.map((s) => s.plan.flatMap(([type, n, q]) => {
    const pool = bank.filter((u) => {
      const p = placeOf(u.id)
      return p?.paper === paper && p.skill === s.skill && u.type === type && (!q || u.qs.length === q)
    })
    return shuffle(pool).sort((a, b) => (seen[a.id] ?? 0) - (seen[b.id] ?? 0)).slice(0, n).sort((a, b) => a.id - b.id).map((u) => toItem(u, shuffle))
  }))
}

/** Câu trả lời của một phần: answers[mục][câu] = số thứ tự đáp án, -1 hoặc thiếu = bỏ trống. */
export function sectionScore(items: Item[], answers: number[][], max: number) {
  let right = 0
  let total = 0
  items.forEach((it, i) => it.qs.forEach((q, j) => { total++; if (answers[i]?.[j] === q.a) right++ }))
  return { right, total, score: total ? Math.round((right * max) / total) : 0 }
}

/** Cấp đạt được (0 = chưa đạt). `got` và `max` là tổng các phần đã chấm; đề ngắn quy đổi lên thang điểm đầy đủ. */
export function achieved(f: Format, got: number, max: number) {
  const total = Math.round((got * f.total) / max)
  let level = 0
  for (const [l, cut] of f.cuts) if (total >= cut) level = l
  return { total, level }
}

/** Điểm lưu cho huy hiệu "đậu cấp" (≥ 60 là đậu), giữ đúng cách tính của bài kiểm tra theo cấp. */
export const passMark = (total: number, f: Format) => Math.max(60, Math.min(100, Math.round((total * 100) / f.total)))

// ================================================================ TOPIK Nói

export const SPEAKING = {
  total: 200,
  cuts: [[1, 20], [2, 50], [3, 90], [4, 110], [5, 130], [6, 160]] as [number, number][],
  /** Giây chuẩn bị và giây nói của từng câu. */
  times: [[20, 30], [30, 40], [40, 60], [40, 60], [70, 80], [70, 80]] as [number, number][],
  names: ['Trả lời câu hỏi', 'Đóng vai theo tranh', 'Kể chuyện theo tranh', 'Tiếp lời hội thoại', 'Giải thích số liệu', 'Nêu ý kiến'],
}
export const speakingSets = (bank: Unit[]) => [...new Set(bank.filter((u) => u.type.startsWith('speak')).map((u) => Math.floor(u.id / 100)))]
/** Tự chấm mỗi câu 0–5; câu khó hơn có trọng số lớn hơn (ước lượng của app). */
export function speakingScore(marks: number[]) {
  const weight = [1, 1, 1.5, 1.5, 2, 2]
  const sum = weight.reduce((n, w, i) => n + w * (marks[i] ?? 0), 0)
  const total = Math.round((sum * SPEAKING.total) / (weight.reduce((a, b) => a + b, 0) * 5))
  let level = 0
  for (const [l, cut] of SPEAKING.cuts) if (total >= cut) level = l
  return { total, level }
}

/** Số ký tự kể cả dấu cách, như ô giấy viết bài của TOPIK. */
export const charCount = (s: string) => [...s.replace(/\s*\n\s*/g, ' ').trim()].length
/** Độ dài yêu cầu của câu viết. */
export const WRITE_LENGTH: Record<string, [number, number] | undefined> = { write53: [200, 300], write54: [600, 700] }
