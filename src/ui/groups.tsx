import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Check, ChevronDown } from 'lucide-preact'
import { groupInOrder } from '../data/folds'
import { Card, Collapse } from './components'
import { pick, picked } from './level'
import { useKept } from './router'

/** Danh sách chia nhóm, mở từng nhóm để trang không dài lê thê. */

interface FoldHead { title: ComponentChildren; sub?: ComponentChildren; mark?: ComponentChildren; done?: boolean; on: boolean; onToggle: () => void; children: () => ComponentChildren }

/** Dòng tiêu đề bấm để xổ nội dung ngay bên dưới. */
export function FoldRow({ title, sub, mark, done, on, onToggle, children }: FoldHead) {
  return (
    <div class="fold-row">
      <button type="button" class="list-row" aria-expanded={on} onClick={onToggle}>
        {mark}
        <span class="grow"><span class="title-m block">{title}</span>{sub && <span class="small muted clamp2">{sub}</span>}</span>
        {done && <Check size={20} class="accent" aria-label="Đã xong hết" />}
        <ChevronDown size={20} class="muted turn" aria-hidden="true" />
      </button>
      <Collapse open={on}>{children}</Collapse>
    </div>
  )
}

/** Một phần của trang gập thành một thẻ. pad: nội dung là chữ, nút… nên cần lề. */
export function FoldCard({ pad, children, ...head }: FoldHead & { pad?: boolean }) {
  return <Card class="hub fold-card"><FoldRow {...head}>{() => <div class={pad ? 'fold-pad' : 'fold-list'}>{children()}</div>}</FoldRow></Card>
}

/**
 * Các phần đang mở của một trang: mở và đóng riêng từng phần, sang màn khác quay lại vẫn còn.
 * init: phần mở sẵn. saved: nhớ cả khi tắt app.
 */
export function useFolds(store: string, init: () => string[] = () => [], saved = false) {
  const key = `hoctienghan-fold-${store}`
  const [st, set] = useKept(key, () => {
    try { const old = saved && picked(key); if (old) return { open: JSON.parse(old) as string[] } } catch { /* lưu hỏng: dùng mặc định */ }
    return { open: init() }
  })
  return {
    has: (k: string) => st.open.includes(k),
    toggle: (k: string) => {
      const open = st.open.includes(k) ? st.open.filter((x) => x !== k) : [...st.open, k]
      if (saved) pick(key, JSON.stringify(open))
      set({ open })
    },
  }
}

export interface FoldGroup {
  key: string; title: string; /** Viết trước phần đã xong ở dòng phụ. */ note?: string; mark?: ComponentChildren; total: number; done: number; body: () => ComponentChildren
  /** Nhóm lớn chứa nhóm này ("Chặng 11–20"). */
  family?: string
}

const progress = (done: number, total: number, unit: string) => (done > 0 ? `Đã xong ${done}/${total} ${unit}` : `${total} ${unit}`)

/** open: nhóm mở sẵn khi mới vào (nhóm chứa bài nên học tiếp). */
export function FoldGroups({ store, groups, open, unit = 'bài' }: { store: string; groups: FoldGroup[]; open?: string; unit?: string }) {
  const folds = useFolds(store, () => { const g = groups.find((x) => x.key === open); return g ? [g.key, `f:${g.family}`] : [] })
  const row = (g: FoldGroup) => (
    <FoldRow key={g.key} title={g.title} mark={g.mark} sub={[g.note, progress(g.done, g.total, unit)].filter(Boolean).join('. ')} done={g.done === g.total} on={folds.has(g.key)} onToggle={() => folds.toggle(g.key)}>
      {() => <div class="fold-list">{g.body()}</div>}
    </FoldRow>
  )
  return (
    <>
      {groupInOrder(groups, (g) => g.family ?? g.key).map(([key, gs]) => {
        if (!gs[0].family) return <Card class="hub fold-card" key={key}>{row(gs[0])}</Card>
        const total = gs.reduce((n, g) => n + g.total, 0)
        const done = gs.reduce((n, g) => n + g.done, 0)
        return <FoldCard key={key} title={key} sub={progress(done, total, unit)} done={done === total} on={folds.has(`f:${key}`)} onToggle={() => folds.toggle(`f:${key}`)}>{() => gs.map(row)}</FoldCard>
      })}
    </>
  )
}

/** Những mục đã từng thấy là chưa xong. */
const undone = new Set<string>()
/** true khi mục vừa xong kể từ lần thấy trước (kể cả đã sang màn khác làm bài rồi quay lại): để dấu xong nảy lên đúng một lần. */
export function useJust(id: string, done: boolean): boolean {
  const r = useRef<{ id: string; done: boolean; just: boolean } | null>(null)
  if (r.current?.id !== id || r.current.done !== done) r.current = { id, done, just: done && undone.delete(id) }
  useEffect(() => { if (!done) undone.add(id) }, [id, done])
  return r.current.just
}

/** Dấu đã xong ở cuối dòng danh sách. id: khoá tiến độ của mục. */
export function Tick({ id, done, label }: { id: string; done: boolean; label: string }) {
  const just = useJust(id, done)
  return done ? <Check size={20} class={`accent ${just ? 'just' : ''}`} aria-label={label} /> : null
}

/** Con số của lần xem trước: quay lại màn thì hiện số cũ một nhịp rồi mới sang số mới, để thấy mình vừa tiến thêm. */
const before = new Map<string, number>()
export function useSeen(id: string, value: number): number {
  const [v, set] = useState(() => before.get(id) ?? value)
  useEffect(() => {
    before.set(id, value)
    if (v === value) return
    const t = setTimeout(() => set(value), 260)
    return () => clearTimeout(t)
  }, [value])
  return v
}
