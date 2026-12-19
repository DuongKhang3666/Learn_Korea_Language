import { decompose, LEADS, VOWELS } from './hangul.ts'

/**
 * Nét viết Hangul: mỗi chữ cái (jamo) là một dãy nét theo thứ tự chuẩn, mỗi nét là một đường gấp
 * khúc trong ô 100×100; âm tiết được ghép bằng cách đặt các jamo vào những ô con.
 */

export type Pt = { x: number; y: number }
export type Stroke = Pt[]
type Raw = [number, number][]
type Box = [x0: number, y0: number, x1: number, y1: number]

const ARC = (cx: number, cy: number, rx: number, ry: number): Raw =>
  Array.from({ length: 25 }, (_, i) => {
    // ㅇ viết từ đỉnh, ngược chiều kim đồng hồ.
    const a = -Math.PI / 2 - (i / 24) * Math.PI * 2
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })

const CONSONANT: Record<string, Raw[]> = {
  ㄱ: [[[10, 14], [88, 14], [82, 94]]],
  ㄴ: [[[14, 8], [14, 88], [92, 88]]],
  ㄷ: [[[12, 12], [90, 12]], [[12, 12], [12, 88], [92, 88]]],
  ㄹ: [[[12, 10], [88, 10], [88, 48]], [[12, 48], [88, 48]], [[12, 48], [12, 90], [92, 90]]],
  ㅁ: [[[14, 12], [14, 90]], [[14, 12], [88, 12], [88, 90]], [[14, 90], [88, 90]]],
  ㅂ: [[[14, 8], [14, 92]], [[86, 8], [86, 92]], [[14, 48], [86, 48]], [[14, 92], [86, 92]]],
  ㅅ: [[[50, 8], [42, 46], [8, 92]], [[46, 42], [92, 92]]],
  ㅇ: [ARC(50, 50, 42, 42)],
  ㅈ: [[[10, 14], [88, 14], [50, 48], [8, 92]], [[50, 48], [92, 92]]],
  ㅊ: [[[34, 2], [66, 2]], [[10, 26], [88, 26], [50, 56], [8, 94]], [[50, 56], [92, 94]]],
  ㅋ: [[[10, 14], [88, 14], [82, 94]], [[12, 52], [84, 52]]],
  ㅌ: [[[12, 10], [90, 10]], [[12, 48], [88, 48]], [[12, 10], [12, 90], [92, 90]]],
  ㅍ: [[[8, 12], [92, 12]], [[32, 12], [36, 88]], [[68, 12], [64, 88]], [[6, 90], [94, 90]]],
  ㅎ: [[[34, 2], [66, 2]], [[10, 24], [90, 24]], ARC(50, 68, 32, 28)],
}
/** ㄱ, ㅋ đứng bên trái nguyên âm dọc: nét hất chéo xuống trái. */
const SLANTED: Record<string, Raw[]> = {
  ㄱ: [[[12, 12], [86, 12], [74, 56], [22, 96]]],
  ㅋ: [[[12, 12], [86, 12], [74, 56], [22, 96]], [[10, 50], [76, 50]]],
}
/** Phụ âm đôi và patchim kép: hai chữ cái đứng cạnh nhau. */
const PAIR: Record<string, string> = {
  ㄲ: 'ㄱㄱ', ㄸ: 'ㄷㄷ', ㅃ: 'ㅂㅂ', ㅆ: 'ㅅㅅ', ㅉ: 'ㅈㅈ', ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ',
  ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
}

const VERTICAL: Record<string, Raw[]> = {
  ㅏ: [[[40, 0], [40, 100]], [[40, 48], [96, 48]]],
  ㅑ: [[[40, 0], [40, 100]], [[40, 34], [96, 34]], [[40, 62], [96, 62]]],
  ㅓ: [[[4, 48], [62, 48]], [[62, 0], [62, 100]]],
  ㅕ: [[[4, 34], [62, 34]], [[4, 62], [62, 62]], [[62, 0], [62, 100]]],
  ㅣ: [[[56, 0], [56, 100]]],
  ㅐ: [[[24, 4], [24, 96]], [[24, 48], [78, 48]], [[78, 0], [78, 100]]],
  ㅒ: [[[24, 4], [24, 96]], [[24, 34], [78, 34]], [[24, 62], [78, 62]], [[78, 0], [78, 100]]],
  ㅔ: [[[0, 48], [40, 48]], [[40, 4], [40, 96]], [[82, 0], [82, 100]]],
  ㅖ: [[[0, 34], [40, 34]], [[0, 62], [40, 62]], [[40, 4], [40, 96]], [[82, 0], [82, 100]]],
}
const HORIZONTAL: Record<string, Raw[]> = {
  ㅗ: [[[50, 4], [50, 74]], [[0, 74], [100, 74]]],
  ㅛ: [[[34, 4], [34, 74]], [[66, 4], [66, 74]], [[0, 74], [100, 74]]],
  ㅜ: [[[0, 24], [100, 24]], [[50, 24], [50, 100]]],
  ㅠ: [[[0, 24], [100, 24]], [[34, 24], [34, 100]], [[66, 24], [66, 100]]],
  ㅡ: [[[0, 50], [100, 50]]],
}
/** Nguyên âm ghép: phần ngang (dưới) viết trước, phần dọc (phải) viết sau. */
const MIXED: Record<string, [string, string]> = {
  ㅘ: ['ㅗ', 'ㅏ'], ㅙ: ['ㅗ', 'ㅐ'], ㅚ: ['ㅗ', 'ㅣ'], ㅝ: ['ㅜ', 'ㅓ'], ㅞ: ['ㅜ', 'ㅔ'], ㅟ: ['ㅜ', 'ㅣ'], ㅢ: ['ㅡ', 'ㅣ'],
}

const place = (raw: Raw[], [x0, y0, x1, y1]: Box): Stroke[] =>
  raw.map((s) => s.map(([x, y]) => ({ x: x0 + (x / 100) * (x1 - x0), y: y0 + (y / 100) * (y1 - y0) })))

function consonant(j: string, box: Box, slanted = false): Stroke[] {
  const pair = PAIR[j]
  if (pair) {
    const [x0, y0, x1, y1] = box
    const w = (x1 - x0) * 0.47
    return [...consonant(pair[0], [x0, y0, x0 + w, y1], slanted), ...consonant(pair[1], [x1 - w, y0, x1, y1], slanted)]
  }
  return place((slanted && SLANTED[j]) || CONSONANT[j], box)
}

const MARGIN = 4
/** Toạ độ ô con tính theo phần trăm, đổi sang hệ 1024. */
const scale = (list: Stroke[]): Stroke[] => list.map((s) => s.map((p) => ({ x: (MARGIN + p.x * (1 - (2 * MARGIN) / 100)) * 10.24, y: (MARGIN + p.y * (1 - (2 * MARGIN) / 100)) * 10.24 })))

function syllable(l: string, v: string, t: string): Stroke[] {
  const mixed = MIXED[v]
  const out: Stroke[] = []
  if (mixed) {
    out.push(...consonant(l, t ? [12, 4, 54, 34] : [10, 8, 54, 46]))
    out.push(...place(HORIZONTAL[mixed[0]], t ? [6, 37, 60, 60] : [4, 54, 62, 90]))
    out.push(...place(VERTICAL[mixed[1]], t ? [62, 2, 98, 62] : [64, 2, 98, 98]))
  } else if (VERTICAL[v]) {
    out.push(...consonant(l, t ? [8, 6, 52, 50] : [6, 16, 52, 78], true))
    out.push(...place(VERTICAL[v], t ? [58, 2, 96, 58] : [58, 2, 96, 98]))
  } else {
    out.push(...consonant(l, t ? [24, 2, 76, 32] : [20, 6, 80, 48]))
    out.push(...place(HORIZONTAL[v], t ? [4, 34, 96, 60] : [4, 54, 96, 92]))
  }
  if (t) out.push(...consonant(t, [18, 67, 84, 97]))
  return out
}

/** Các nét (hệ toạ độ 1024, trục y hướng xuống) của một âm tiết hoặc một chữ cái; null nếu không phải Hangul. */
export function strokesOf(ch: string): Stroke[] | null {
  const d = decompose(ch)
  if (d) return scale(syllable(d.l, d.v, d.t))
  if (MIXED[ch]) return scale([...place(HORIZONTAL[MIXED[ch][0]], [6, 40, 62, 80]), ...place(VERTICAL[MIXED[ch][1]], [62, 8, 96, 92])])
  if (VERTICAL[ch]) return scale(place(VERTICAL[ch], [24, 8, 80, 92]))
  if (HORIZONTAL[ch]) return scale(place(HORIZONTAL[ch], [10, 26, 90, 76]))
  if (CONSONANT[ch] || PAIR[ch]) return scale(consonant(ch, PAIR[ch] ? [6, 24, 94, 76] : [18, 18, 82, 82]))
  return null
}

/** Số nét ít hơn thì nét đậm hơn, để chữ có patchim kép không bị dính. */
export const penWidth = (strokes: Stroke[]) => (strokes.length > 8 ? 50 : strokes.length > 5 ? 60 : 72)

/** Các nhóm chữ cái trong mục lục luyện viết. */
export const JAMO_GROUPS: { title: string; list: string[] }[] = [
  { title: 'Nguyên âm cơ bản', list: [...'ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ'] },
  { title: 'Phụ âm cơ bản', list: [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ'] },
  { title: 'Phụ âm đôi', list: LEADS.filter((l) => PAIR[l]) },
  { title: 'Nguyên âm ghép', list: VOWELS.filter((v) => MIXED[v] || 'ㅐㅒㅔㅖ'.includes(v)) },
]
