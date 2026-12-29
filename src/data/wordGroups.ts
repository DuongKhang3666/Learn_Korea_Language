import { subTopic, topicById } from './topics.ts'

/** Chia nhóm từ theo chủ đề, loại từ và mức TOPIK cho màn Tra từ. Thuần logic, có test. */

export type PosId = 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'num' | 'det' | 'excl' | 'particle' | 'phrase' | 'other'
/** `names`: các nhãn loại từ trong dữ liệu thuộc nhóm này. */
export const POS_GROUPS: { id: PosId; label: string; ko: string; names: string[] }[] = [
  { id: 'noun', label: 'Danh từ', ko: '명사', names: ['danh từ', 'danh từ phụ thuộc'] },
  { id: 'verb', label: 'Động từ', ko: '동사', names: ['động từ', 'trợ động từ'] },
  { id: 'adj', label: 'Tính từ', ko: '형용사', names: ['tính từ', 'trợ tính từ'] },
  { id: 'adv', label: 'Trạng từ', ko: '부사', names: ['trạng từ'] },
  { id: 'pron', label: 'Đại từ', ko: '대명사', names: ['đại từ'] },
  { id: 'num', label: 'Số từ', ko: '수사', names: ['số từ'] },
  { id: 'det', label: 'Định từ', ko: '관형사', names: ['định từ'] },
  { id: 'excl', label: 'Thán từ', ko: '감탄사', names: ['thán từ'] },
  { id: 'particle', label: 'Trợ từ, đuôi câu', ko: '조사·어미', names: ['trợ từ', 'đuôi câu', 'phụ tố', 'ngữ pháp'] },
  { id: 'phrase', label: 'Cụm từ, thành ngữ', ko: '관용구·속담', names: ['cụm từ', 'quán ngữ', 'tục ngữ'] },
  { id: 'other', label: 'Chưa phân loại', ko: '', names: [''] },
]
const BY_NAME = new Map(POS_GROUPS.flatMap((g) => g.names.map((n) => [n, g.id] as const)))
export const posLabel = (id: PosId) => POS_GROUPS.find((g) => g.id === id)!.label

/** Các nhóm của một từ, nhóm chính đứng đầu. Từ thuộc hai loại ("danh từ, trạng từ") nằm ở cả hai nhóm. */
export const posGroups = (pos: string): PosId[] => [...new Set(pos.split(',').map((p) => BY_NAME.get(p.trim()) ?? 'other'))]

/** Mức: 1–6 là cấp TOPIK, 0 là từ ngoài giáo trình. */
export interface Filter { pos: PosId | null; level: number | null; topic: string | null; sub: string | null; /** Đã học / chưa học; bỏ trống là cả hai. Màn hình tự lọc vì cần tiến độ của người dùng. */ known?: boolean }
export interface Grouped { pos: string; level: number | null; topic: string }
export const ALL: Filter = { pos: null, level: null, topic: null, sub: null }

const inPos = (w: Grouped, pos: PosId | null) => !pos || posGroups(w.pos).includes(pos)
const inLevel = (w: Grouped, level: number | null) => level === null || (w.level ?? 0) === level
const topicOf = (w: Grouped) => subTopic(w.topic)?.topic.id
const inTopic = (w: Grouped, f: Filter) => (f.sub ? w.topic === f.sub : !f.topic || topicOf(w) === f.topic)

export const applyFilter = <T extends Grouped>(list: T[], f: Filter): T[] => list.filter((w) => inPos(w, f.pos) && inLevel(w, f.level) && inTopic(w, f))

/** Số từ của từng nhóm. Mỗi loại nhóm đếm theo lựa chọn đang có ở các loại khác, nên số ghi trên nút đúng bằng số từ sẽ hiện ra. */
export function countGroups(list: Grouped[], f: Filter): { pos: Map<PosId, number>; level: Map<number, number>; topic: Map<string, number>; sub: Map<string, number> } {
  const pos = new Map<PosId, number>()
  const level = new Map<number, number>()
  const topic = new Map<string, number>()
  const sub = new Map<string, number>()
  for (const w of list) {
    const p = inPos(w, f.pos), l = inLevel(w, f.level), t = inTopic(w, f)
    if (l && t) for (const g of posGroups(w.pos)) pos.set(g, (pos.get(g) ?? 0) + 1)
    if (p && t) level.set(w.level ?? 0, (level.get(w.level ?? 0) ?? 0) + 1)
    const id = topicOf(w)
    if (!p || !l || !id) continue
    topic.set(id, (topic.get(id) ?? 0) + 1)
    sub.set(w.topic, (sub.get(w.topic) ?? 0) + 1)
  }
  return { pos, level, topic, sub }
}

/** Tới ngần này từ thì hiện luôn danh sách, nhiều hơn thì mời chọn nhóm nhỏ hơn trước. */
const FEW = 40

/** Bước chia tiếp theo khi danh sách còn dài: chủ đề → nhóm nhỏ → mức. null là hiện danh sách. */
export function nextSplit(list: Grouped[], f: Filter): 'topic' | 'sub' | 'level' | null {
  if (list.length <= FEW) return null
  if (!f.topic) return 'topic'
  if (!f.sub && new Set(list.map((w) => w.topic)).size > 1) return 'sub'
  return f.level === null ? 'level' : null
}

export interface Section<T> { key: string; title: string; level?: number; items: T[] }

/** Chia danh sách thành các mục có tiêu đề theo cách chia đầu tiên còn chưa chọn: nhóm nhỏ, mức, rồi loại từ. */
export function sections<T extends Grouped>(list: T[], f: Filter): Section<T>[] {
  const by = (keys: { key: string; title: string; level?: number }[], of: (w: T) => string) =>
    keys.map((k) => ({ ...k, items: list.filter((w) => of(w) === k.key) })).filter((s) => s.items.length)
  if (f.topic && !f.sub) return by(topicById(f.topic)!.subs.map((s) => ({ key: s.id, title: s.label })), (w) => w.topic)
  if (f.level === null) return by([1, 2, 3, 4, 5, 6, 0].map((l) => ({ key: String(l), title: '', level: l })), (w) => String(w.level ?? 0))
  if (!f.pos) return by(POS_GROUPS.map((g) => ({ key: g.id, title: g.label })), (w) => posGroups(w.pos)[0])
  return list.length ? [{ key: 'all', title: '', items: list }] : []
}

/** Nhóm đang xem nằm trong địa chỉ (#/dict?t=food&s=dish&l=2&p=noun) để nút lùi đi từng bước. Giá trị lạ bị bỏ qua. */
export function filterPath(f: Filter): string {
  const q = [f.topic && `t=${f.topic}`, f.sub && `s=${f.sub}`, f.level !== null && `l=${f.level}`, f.pos && `p=${f.pos}`, f.known !== undefined && `k=${Number(f.known)}`].filter(Boolean)
  return q.length ? `/dict?${q.join('&')}` : '/dict'
}
export function parseFilter(path: string): Filter {
  const q = new URLSearchParams(path.split('?')[1] ?? '')
  const sub = subTopic(q.get('s') ?? '')
  const topic = sub?.topic ?? topicById(q.get('t') ?? '')
  return {
    topic: topic?.id ?? null, sub: sub?.sub.id ?? null,
    level: /^[0-6]$/.test(q.get('l') ?? '') ? Number(q.get('l')) : null,
    pos: POS_GROUPS.find((g) => g.id === q.get('p'))?.id ?? null,
    ...(/^[01]$/.test(q.get('k') ?? '') ? { known: q.get('k') === '1' } : {}),
  }
}
