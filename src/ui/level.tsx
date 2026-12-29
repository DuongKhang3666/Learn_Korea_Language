import { useState } from 'preact/hooks'
import * as R from '../data/repo'
import { Chip } from './components'

/** Chọn cấp TOPIK, dùng chung cho mọi mục luyện. */

const KEY = 'hoctienghan-pick-level'

/** Cấp gần nhất có trong danh sách. */
const nearest = (want: number, levels: number[]) => levels.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), levels[0])

/** Nhớ một lựa chọn nhỏ trên máy; trình duyệt chặn lưu trữ thì chỉ giữ trong lần mở này. */
const memory = new Map<string, string>()
export const picked = (key: string) => { try { return memory.get(key) ?? localStorage.getItem(key) ?? '' } catch { return memory.get(key) ?? '' } }
export const pick = (key: string, value: string) => { memory.set(key, value); try { localStorage.setItem(key, value) } catch { /* bỏ qua */ } }

/** Cấp đang chọn: chọn ở một mục thì mục khác cũng mở đúng cấp đó. Chưa chọn lần nào thì theo cấp đang học. */
export function useLevel(levels = R.LEVELS): [number, (l: number) => void] {
  const [level, set] = useState(() => nearest(Number(picked(KEY)) || R.nextItem()?.level || 1, levels))
  return [level, (l) => { pick(KEY, String(l)); set(l) }]
}

export function LevelChips({ value, levels = R.LEVELS, onChange }: { value: number; levels?: number[]; onChange: (l: number) => void }) {
  return (
    <div class="chips scroll-row" role="group" aria-label="Cấp TOPIK">
      {levels.map((l) => <Chip key={l} selected={value === l} onClick={() => onChange(l)}>{R.levelName(l)}</Chip>)}
    </div>
  )
}
