import { native, sino } from './numbers'

/** Bài luyện số đếm: sinh câu hỏi cho hai hệ số Hàn, giờ, ngày, tiền và số điện thoại. Thuần logic, có test. */

export type NumKind = 'COUNT' | 'TIME' | 'DATE' | 'MONEY' | 'UNIT' | 'PHONE'
export const NUM_KINDS: { id: NumKind; title: string; note: string }[] = [
  { id: 'COUNT', title: 'Đếm đồ vật, tuổi', note: 'Số thuần Hàn: 한, 두, 세… đứng trước 개, 명, 마리, 살.' },
  { id: 'TIME', title: 'Giờ', note: 'Giờ dùng số thuần Hàn, phút dùng số Hán Hàn: 세 시 이십 분.' },
  { id: 'DATE', title: 'Ngày tháng', note: 'Số Hán Hàn. Tháng 6 là 유월, tháng 10 là 시월.' },
  { id: 'MONEY', title: 'Tiền', note: 'Số Hán Hàn, tách theo hàng vạn: 12.500 원 là 만 이천오백 원.' },
  { id: 'UNIT', title: 'Tầng, xe buýt, phút', note: 'Số Hán Hàn đi với 층, 번, 호, 분, 개월, 년.' },
  { id: 'PHONE', title: 'Số điện thoại', note: 'Đọc từng chữ số, số 0 là 공.' },
]

export interface NumItem {
  kind: NumKind
  /** Cách viết bằng chữ số: "사과 3개", "3:20". */
  shown: string
  /** Cách đọc bằng chữ Hàn: "사과 세 개". */
  say: string
  vi: string
}
export interface NumQuestion extends NumItem { options: string[]; answer: number; listen: boolean }

const COUNTERS: [string, string, string, number][] = [
  ['사과', '개', 'quả táo', 30], ['학생', '명', 'học sinh', 40], ['고양이', '마리', 'con mèo', 20], ['책', '권', 'quyển sách', 30], ['표', '장', 'tấm vé', 20],
  ['커피', '잔', 'tách cà phê', 12], ['맥주', '병', 'chai bia', 12], ['자동차', '대', 'chiếc ô tô', 20], ['신발', '켤레', 'đôi giày', 12], ['장미', '송이', 'bông hồng', 30], ['', '살', 'tuổi', 79],
]
const UNITS: [string, string, (n: number) => string, number][] = [
  ['', '층', (n) => `tầng ${n}`, 40], ['', '번 버스', (n) => `xe buýt số ${n}`, 900], ['', '호', (n) => `phòng số ${n}`, 1200], ['', '분', (n) => `${n} phút`, 59],
  ['', '개월', (n) => `${n} tháng`, 24], ['', '년', (n) => `năm ${n}`, 2030],
]

/** Số tiền viết theo nhóm vạn: 12500 → 만 이천오백. */
export function money(n: number): string {
  const man = Math.floor(n / 10000)
  return [man ? sino(man * 10000) : '', n % 10000 ? sino(n % 10000) : ''].filter(Boolean).join(' ')
}
const DIGITS = [...'공일이삼사오육칠팔구']
const digits = (s: string) => [...s].map((c) => (c === '-' ? ' ' : DIGITS[Number(c)])).join('')
export const month = (m: number) => (m === 6 ? '유월' : m === 10 ? '시월' : `${sino(m)}월`)
const two = (n: number) => String(n).padStart(2, '0')
const dots = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',')

type Rand = () => number
const int = (r: Rand, a: number, b: number) => a + Math.floor(r() * (b - a + 1))
const pick = <T>(r: Rand, list: T[]) => list[Math.floor(r() * list.length)]

/** Các giá trị của một câu hỏi; giữ khung cố định để sinh đáp án nhiễu cùng dạng. */
interface Make { item: (...v: number[]) => NumItem; values: number[]; near: (r: Rand) => number[]; mistakes: string[] }

function make(kind: NumKind, r: Rand): Make {
  if (kind === 'COUNT') {
    const [noun, unit, vi, max] = pick(r, COUNTERS)
    const n = int(r, unit === '살' ? 5 : 1, max)
    const head = noun ? `${noun} ` : ''
    return {
      values: [n], near: () => [Math.max(1, pick(r, [n - 1, n + 1, n + 10, n - 10, n + 2]))],
      item: (x) => ({ kind, shown: `${head}${x}${unit}`, say: `${head}${native(x)} ${unit}`, vi: `${x} ${vi}` }),
      mistakes: [`${head}${sino(n)} ${unit}`],
    }
  }
  if (kind === 'TIME') {
    const h = int(r, 1, 12)
    const m = int(r, 0, 11) * 5
    return {
      values: [h, m], near: () => pick(r, [[(h % 12) + 1, m], [h, (m + 10) % 60], [((h + 9) % 12) + 1, m], [h, (m + 5) % 60]]),
      item: (a, b) => ({ kind, shown: `${a}:${two(b)}`, say: `${native(a)} 시${b ? ` ${sino(b)} 분` : ''}`, vi: `${a} giờ${b ? ` ${b} phút` : ''}` }),
      mistakes: [`${sino(h)} 시${m ? ` ${sino(m)} 분` : ''}`, ...(m ? [`${native(h)} 시 ${native(m)} 분`] : [])],
    }
  }
  if (kind === 'DATE') {
    const m = r() < 0.35 ? pick(r, [6, 10]) : int(r, 1, 12)
    const d = int(r, 1, 28)
    return {
      values: [m, d], near: () => pick(r, [[(m % 12) + 1, d], [m, (d % 28) + 1], [m, ((d + 9) % 28) + 1], [((m + 3) % 12) + 1, d]]),
      item: (a, b) => ({ kind, shown: `${a}월 ${b}일`, say: `${month(a)} ${sino(b)} 일`, vi: `ngày ${b} tháng ${a}` }),
      mistakes: [...(m === 6 || m === 10 ? [`${sino(m)}월 ${sino(d)} 일`] : []), `${month(m)} ${native(d)} 일`],
    }
  }
  if (kind === 'MONEY') {
    const n = pick(r, [int(r, 5, 99) * 100, int(r, 10, 99) * 1000, int(r, 100, 999) * 100, int(r, 10, 95) * 10000])
    return {
      values: [n], near: () => [pick(r, [n * 10, n >= 5000 ? Math.floor(n / 1000) * 100 : n + 1000, n + 100, n + 1000, n + 10000])],
      item: (x) => ({ kind, shown: `${dots(x)}원`, say: `${money(x)} 원`, vi: `${dots(x).replace(/,/g, '.')} won` }),
      // Lỗi hay gặp: đọc theo hàng nghìn như tiếng Việt (12 nghìn → 십이천).
      mistakes: n >= 10000 && n % 10000 ? [`${sino(Math.floor(n / 1000))}천 ${n % 1000 ? sino(n % 1000) + ' ' : ''}원`] : [],
    }
  }
  if (kind === 'UNIT') {
    const [, unit, vi, max] = pick(r, UNITS)
    const n = unit === '년' ? int(r, 1988, max) : int(r, 2, max)
    return {
      values: [n], near: () => [Math.max(1, pick(r, [n + 1, n - 1, n + 10, n + 2]))],
      item: (x) => ({ kind, shown: `${x}${unit}`, say: `${sino(x)} ${unit}`, vi: vi(x) }),
      mistakes: n < 100 ? [`${native(n)} ${unit}`] : [],
    }
  }
  const tail = [int(r, 1000, 9999), int(r, 1000, 9999)]
  const bump = (n: number) => { const s = [...String(n)]; const i = int(r, 0, 3); s[i] = String((Number(s[i]) + int(r, 1, 8)) % 10); return Math.max(1000, Number(s.join(''))) }
  return {
    values: tail, near: () => (r() < 0.5 ? [bump(tail[0]), tail[1]] : [tail[0], bump(tail[1])]),
    item: (a, b) => ({ kind, shown: `010-${a}-${b}`, say: digits(`010-${a}-${b}`), vi: 'số điện thoại' }),
    mistakes: [],
  }
}

/** Một câu hỏi: nhìn số chọn cách đọc, hoặc (listen) nghe rồi chọn số. */
export function numberQuestion(kind: NumKind, listen: boolean, r: Rand = Math.random): NumQuestion {
  const m = make(kind, r)
  const right = m.item(...m.values)
  const field = listen ? 'shown' : 'say'
  const options = new Set([right[field]])
  if (!listen) m.mistakes.slice(0, 2).forEach((x) => options.add(x))
  for (let i = 0; options.size < 4 && i < 200; i++) options.add(m.item(...m.near(r))[field])
  const list = [...options].slice(0, 4)
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
  return { ...right, listen, options: list, answer: list.indexOf(right[field]) }
}
