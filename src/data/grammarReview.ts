/**
 * Ôn ngữ pháp theo khoảng cách tăng dần (hộp Leitner): trả lời đúng thì lần sau hỏi lại sau 1, 3, 7, 16, 35, 90 ngày;
 * sai thì quay về hộp đầu. Lưu bằng hai cờ mỗi bài: `gb:<id>` = hộp, `gp:<id>` = thời điểm đến hạn.
 */
const DAY = 86_400_000
export const BOX_DAYS = [1, 3, 7, 16, 35, 90]

export const boxFlag = (id: number) => `gb:${id}`
export const dueFlag = (id: number) => `gp:${id}`

/** Hộp mới và ngày hỏi lại sau một câu trả lời. */
export function grade(box: number, ok: boolean, now: number) {
  const next = ok ? Math.min(box + 1, BOX_DAYS.length) : 0
  return { box: next, due: now + (next ? BOX_DAYS[next - 1] : 0.25) * DAY }
}

/** Bài đã học mà chưa ôn lần nào thì đến hạn sau 1 ngày. */
export const dueAt = (learnedAt: number, due: number | undefined) => due ?? learnedAt + DAY

export interface GrammarRef { id: number; level: number; title: string; pattern: string }

/** Các mẩu Hangul đặc trưng của một mẫu ngữ pháp, dài trước: "V + 고 싶어요" → ["고 싶어요", …]. */
export function fragments(pattern: string): string[] {
  const out = new Set<string>()
  for (const part of pattern.replace(/\([^)]*\)/g, '').split(/[/·+→?.…]|\s\/\s/)) {
    const text = part.replace(/[^가-힣 ]/g, ' ').trim().replace(/\s+/g, ' ')
    if (text) out.add(text)
  }
  return [...out].sort((a, b) => b.length - a.length)
}

/** Vị trí khoét chỗ trống của mẫu ngữ pháp trong câu, hoặc null nếu không chắc. */
export function cloze(ko: string, pattern: string): [number, number] | null {
  for (const f of fragments(pattern)) {
    // Mẩu một âm tiết chỉ tính khi đứng cuối một cụm (tiểu từ, đuôi nối).
    const re = [...f].length === 1 ? new RegExp(`(?<=[가-힣])${f}(?=[\\s.,!?]|$)`, 'g') : new RegExp(f, 'g')
    const hits = [...ko.matchAll(re)]
    if (hits.length === 1) return [hits[0].index, hits[0].index + f.length]
  }
  return null
}

/** Các nhóm có nghĩa gần nhau: không dùng làm đáp án nhiễu của nhau vì có thể cùng đúng. */
const SAME: number[][] = [
  [130, 210, 301, 302, 303, 304, 318, 326, 341, 416, 428, 438, 507, 513, 519, 522, 527, 535, 605, 141],
  [129, 221, 141, 243, 344, 345, 402, 413, 426, 431, 506, 529, 628, 324, 601, 613, 614, 615, 622, 634],
  [209, 239, 331, 414, 440, 505, 625, 236, 317, 514, 627, 415],
  [128, 131, 217, 218, 219, 310, 336, 419, 528, 607, 415, 630, 629, 442],
  [232, 320, 329, 340, 337, 437, 332, 610, 620, 408, 214, 316, 338, 339],
  [323, 432, 525, 532, 622], [122, 123, 515, 524, 525], [406, 510, 533, 411],
  [118, 212, 213, 214, 238, 307, 328, 335, 421, 132, 229, 119],
  [205, 220, 234, 309, 333, 433, 439, 508, 518, 442, 128, 409, 520, 618],
  [211, 305, 306, 430, 434, 512, 520], [418, 502, 503, 521, 523, 604, 423, 626, 441, 509], [403, 404, 405, 427, 517, 609, 612],
  [343, 407, 412, 519, 530, 608, 621, 334], [245, 346, 504, 623, 631], [101, 108, 109, 120, 133, 228, 139, 117],
  [230, 231, 243, 316, 326, 327, 342, 348, 435, 240], [313, 314, 435, 403, 440], [334, 422, 501, 602, 632, 610], [417, 225, 226, 244, 511, 531, 224],
  [206, 335, 347, 418], [207, 233, 208], [103, 102, 110], [107, 111, 112, 113], [126, 241, 237], [401, 526, 606], [201, 202, 203, 204, 315], [114, 115, 116, 121],
  [311, 312, 330], [134, 308, 216, 215], [135, 427, 334], [424, 408, 422], [516, 534, 125], [142, 135], [227, 226],
  // Các bài thêm theo danh mục 2020.
  [122, 350, 359, 444, 446, 537, 222, 148, 128, 442], [366, 373, 463, 548, 642, 360, 130, 210, 301, 303, 318, 326, 341, 416, 535, 605, 507, 513, 519, 522, 527], [129, 221, 361, 539, 635, 556, 376, 344, 345, 426, 529],
  [209, 239, 331, 358, 363, 364, 440, 554, 639, 644, 645, 646, 505, 236, 372, 551], [313, 314, 353, 356, 360, 451, 464, 547, 548, 640, 659, 661, 403, 348, 435],
  [230, 231, 243, 316, 326, 327, 367, 368, 452, 545, 546, 647, 648, 652, 653, 375, 543, 455, 413, 365], [218, 219, 371, 370, 450, 457, 419, 310, 362, 131, 336, 309],
  [247, 352, 241, 124, 112], [126, 248, 353, 247], [349, 334, 343, 351, 448, 458, 610, 340], [354, 123, 406, 443, 524, 510, 533, 660, 461, 515], [447, 638, 445, 102, 637, 603],
  [540, 432, 525, 323, 532, 622], [232, 320, 340, 329, 337, 437, 460, 552, 610, 620, 251, 654, 332, 649, 549, 544], [212, 328, 421, 541, 456, 376, 657, 551, 213, 118, 214, 238, 307, 454],
  [120, 147, 369, 453, 542, 229, 132, 121, 374, 133, 224], [116, 149, 134, 114, 115, 449, 657, 308, 418, 536, 636], [206, 335, 347, 364, 455, 363, 418, 207], [234, 459, 309, 220, 439, 518, 333, 345], [215, 216, 357, 117, 315],
  [462, 555, 658, 311, 509, 417, 441, 456], [517, 550, 617, 403, 351], [405, 553, 125, 516, 404], [343, 643, 608, 407, 142, 636], [324, 601, 641, 657, 614, 615, 634, 613, 626, 656, 662], [119, 143, 236], [415, 144, 346],
  [650, 651, 653, 655, 649, 656, 420, 109], [223, 249, 250], [538, 447, 123], ]
/** Bài tổng hợp nhiều dạng: mẫu quá rộng để làm đáp án nhiễu hay khoét câu. */
const BROAD = new Set([105, 108, 109, 117, 127, 136, 137, 138, 140, 141, 142, 201, 202, 203, 204, 223, 237, 242, 246, 314, 321, 322, 420, 143, 145, 146, 355, 369, 464, 650, 651])

/** Mẫu [g] có thể cũng nằm trong câu này không (đáp án nhiễu phải chắc chắn sai). */
function mayFit(g: GrammarRef, ko: string) {
  const f = fragments(g.pattern).filter((x) => !['요', '이다', '하다'].includes(x))
  return f.length === 0 || f.some((x) => ko.includes(x))
}

export function distractors(g: GrammarRef, ko: string, all: GrammarRef[], shuffle: <T>(a: T[]) => T[]): GrammarRef[] {
  const near = new Set(SAME.filter((s) => s.includes(g.id)).flat())
  const fits = shuffle(all.filter((x) => x.id !== g.id && !near.has(x.id) && !BROAD.has(x.id) && x.pattern !== g.pattern && !mayFit(x, ko)))
  return fits.sort((a, b) => Math.abs(a.level - g.level) - Math.abs(b.level - g.level)).slice(0, 3)
}

export const canCloze = (g: GrammarRef) => !BROAD.has(g.id)
/** Phần nghĩa tiếng Việt của tên bài: "Nếu: -(으)면" → "Nếu"; rỗng nếu tên có chữ Hàn ở trước dấu hai chấm. */
export const meaningOf = (title: string) => {
  const m = /^([^:]+):/.exec(title)
  return m && !/[가-힣]/.test(m[1]) ? m[1].trim() : ''
}
