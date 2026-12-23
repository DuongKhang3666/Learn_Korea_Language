import { effect, signal } from '@preact/signals'
import { isNative } from './platform'

export type ReviewMode = 'KO_TO_VI' | 'VI_TO_KO' | 'LISTEN' | 'MIXED'
export const REVIEW_MODES: { id: ReviewMode; label: string }[] = [
  { id: 'KO_TO_VI', label: 'Hàn → Nghĩa' },
  { id: 'VI_TO_KO', label: 'Nghĩa → Hàn' },
  { id: 'LISTEN', label: 'Nghe → Nghĩa' },
  { id: 'MIXED', label: 'Trộn cả ba chiều' },
]

export interface AppSettings {
  newPerDay: number
  ttsRate: number
  /** Tên giọng đọc đã chọn; rỗng = tự chọn. */
  ttsVoice: string
  /** 0 = theo hệ thống, 1 = sáng, 2 = tối. */
  theme: number
  /** Tắt chuyển động trong app (máy đã bật giảm chuyển động thì luôn tắt). */
  reduceMotion: boolean
  autoPlayAudio: boolean
  showHanViet: boolean
  /** Hiện phiên âm La-tinh (Revised Romanization). */
  showRom: boolean
  reviewMode: ReviewMode
  retention: number
  /** Ôn tập: gõ từ tiếng Hàn trước khi xem đáp án (chiều Nghĩa → Hàn và Nghe). */
  typeAnswer: boolean
  onboarded: boolean
  installHintDismissed: boolean
  /** Lần sao lưu gần nhất (ms), 0 = chưa sao lưu lần nào. */
  lastBackupAt: number
  /** Bấm "Để sau" ở lời nhắc sao lưu: ẩn đến thời điểm này. */
  backupSnoozeUntil: number
  /** Cấp TOPIK người học chọn để bắt đầu; 0 = đi theo bài đã học xa nhất. */
  startLevel: number
  /** Âm báo đúng / sai và rung khi trả lời. */
  soundFx: boolean
  /** App Android: giờ nhắc học mỗi ngày "HH:MM", rỗng = tắt. */
  reminder: string
}

const DEFAULTS: AppSettings = {
  newPerDay: 10,
  ttsRate: 0.9,
  ttsVoice: '',
  theme: 0,
  reduceMotion: false,
  autoPlayAudio: true,
  showHanViet: true,
  showRom: true,
  reviewMode: 'KO_TO_VI',
  retention: 0.9,
  typeAnswer: false,
  onboarded: false,
  installHintDismissed: false,
  lastBackupAt: 0,
  backupSnoozeUntil: 0,
  startLevel: 0,
  soundFx: true,
  reminder: '',
}

const KEY = 'hoctienghan-settings'

function load(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) }
  } catch { /* bộ nhớ trình duyệt bị chặn */ }
  return { ...DEFAULTS }
}

export const settings = signal<AppSettings>(load())

export function updateSettings(patch: Partial<AppSettings>) {
  settings.value = { ...settings.value, ...patch }
}

/** Theo dõi một thiết lập của máy (nền tối, giảm chuyển động). */
function media(query: string) {
  if (typeof matchMedia === 'undefined') return signal(false) // khi chạy test
  const m = matchMedia(query)
  const on = signal(m.matches)
  m.addEventListener?.('change', () => { on.value = m.matches })
  return on
}
const systemDark = media('(prefers-color-scheme: dark)')
const systemReduce = media('(prefers-reduced-motion: reduce)')

effect(() => {
  const s = settings.value
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* bỏ qua */ }
  const dark = s.theme === 2 || (s.theme === 0 && systemDark.value)
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  root.dataset.motion = s.reduceMotion || systemReduce.value ? 'off' : 'on'
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || '#f1f5f7')
  // Chữ trên thanh trạng thái Android phải ngược màu với nền app, kể cả khi app khác chế độ của máy.
  if (isNative) void import('@capacitor/core').then(({ SystemBars, SystemBarsStyle }) => SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })).catch(() => {})
})

/** App đang cho phép chuyển động. */
export const motionOn = () => document.documentElement.dataset.motion !== 'off'

/**
 * Chế độ Trộn: mỗi lượt ôn của một thẻ hỏi một chiều khác nhau. Chọn theo mã thẻ + số lần đã ôn
 * nên cố định trong suốt một lượt (vẽ lại màn hình không đổi câu hỏi).
 */
export function effectiveMode(mode: ReviewMode, key: string, reps: number): ReviewMode {
  if (mode !== 'MIXED') return mode
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0
  return (['KO_TO_VI', 'VI_TO_KO', 'LISTEN'] as const)[(Math.abs(h) + reps) % 3]
}
