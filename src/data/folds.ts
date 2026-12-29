/** Gom danh sách dài thành nhóm mở / đóng. Thuần logic, có test. */

/** Nhóm lớn của 20 chủ đề từ vựng (`topics.ts`): tên và các chủ đề trong nhóm. */
const TOPIC_FAMILIES: [name: string, ids: string[]][] = [
  ['Con người, cảm xúc', ['people', 'mind', 'health']],
  ['Đời sống hằng ngày', ['daily', 'food', 'clothes', 'home', 'travel']],
  ['Xã hội, công việc', ['talk', 'society', 'work', 'money', 'study', 'state']],
  ['Văn hoá, thiên nhiên', ['culture', 'nature', 'living_things']],
  ['Số lượng, miêu tả', ['number', 'describe', 'function']],
]
export const topicFamily = (id: string) => TOPIC_FAMILIES.find(([, ids]) => ids.includes(id))?.[0] ?? ''

/** Cấp có tới mấy chục chặng thì gom 10 chặng một nhóm: chặng 13 → "Chặng 11–20". */
export const UNIT_BLOCK = 10
export function unitFamily(no: number, total: number): string {
  if (total <= UNIT_BLOCK + 5) return ''
  const from = Math.floor((no - 1) / UNIT_BLOCK) * UNIT_BLOCK + 1
  return `Chặng ${from}–${Math.min(total, from + UNIT_BLOCK - 1)}`
}

/** Danh sách từ chừng này dòng trở xuống thì để nguyên, không chia. */
export const FOLD_FROM = 16

/** Chia đều n dòng thành các đoạn không quá `size`, để đoạn cuối không bị lẻ vài dòng: [đầu, cuối) tính từ 0. */
export function evenRanges(n: number, size: number): [from: number, to: number][] {
  const k = Math.max(1, Math.ceil(n / size))
  return Array.from({ length: k }, (_, i) => [Math.floor((i * n) / k), Math.floor(((i + 1) * n) / k)])
}

/** Gom theo khoá, giữ thứ tự gặp lần đầu. */
export function groupInOrder<T, K>(list: T[], key: (t: T) => K): [K, T[]][] {
  const m = new Map<K, T[]>()
  for (const x of list) {
    const k = key(x)
    const arr = m.get(k)
    if (arr) arr.push(x)
    else m.set(k, [x])
  }
  return [...m]
}
