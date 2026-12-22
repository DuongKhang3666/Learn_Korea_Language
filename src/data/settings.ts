import { effect, signal } from '@preact/signals'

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

effect(() => {
  const s = settings.value
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* bỏ qua */ }
  const root = document.documentElement
  if (s.theme === 1) root.dataset.theme = 'light'
  else if (s.theme === 2) root.dataset.theme = 'dark'
  else delete root.dataset.theme
})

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
