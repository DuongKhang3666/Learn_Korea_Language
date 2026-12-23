import { isNative } from './platform'
import { dayString } from './repo'
import { settings, updateSettings } from './settings'
import { migrateCourse } from './migrate'
import * as U from './user'

/** Sao lưu / khôi phục tiến độ bằng file JSON, dùng chung cho bản web, iPhone và Android. */

export function exportJson(): string {
  return JSON.stringify({
    app: 'hoctienghan',
    version: 1,
    exportedAt: Date.now(),
    cards: [...U.cards.values()],
    logs: U.logs.map(({ id: _id, ...l }) => l),
    custom: [...U.customs.values()],
    lessons: [...U.lessons.values()],
    flags: [...U.flags.entries()].map(([key, value]) => ({ key, value })),
  })
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)

/** Ghi đè toàn bộ tiến độ hiện tại. Trả về số thẻ đã khôi phục. */
export async function importJson(text: string): Promise<number> {
  const root = JSON.parse(text)
  if (root?.app !== 'hoctienghan') throw new Error('File không phải bản sao lưu của app này')
  const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
  const cards = arr(root.cards).map((c) => ({
    key: str(c.key), due: num(c.due), stability: num(c.stability), difficulty: num(c.difficulty),
    reps: num(c.reps), lapses: num(c.lapses), state: num(c.state), step: num(c.step),
    lastReview: num(c.lastReview), addedAt: num(c.addedAt), suspended: c.suspended === true,
  })).filter((c) => c.key)
  const logs = arr(root.logs).map((l) => ({
    cardKey: str(l.cardKey), rating: num(l.rating), reviewedAt: num(l.reviewedAt), day: str(l.day),
    stateBefore: num(l.stateBefore), scheduledDays: num(l.scheduledDays),
  }))
  const custom = arr(root.custom).map((w) => ({
    id: num(w.id), word: str(w.word), pron: str(w.pron), meaning: str(w.meaning),
    note: str(w.note), createdAt: num(w.createdAt),
  }))
  const lessons = arr(root.lessons).map((p) => ({
    level: num(p.level), lesson: num(p.lesson), completedAt: num(p.completedAt), bestScore: num(p.bestScore),
  }))
  const flags = arr(root.flags).map((f) => ({ key: str(f.key), value: num(f.value) })).filter((f) => f.key)
  await U.replaceAll({ cards, logs, custom, lessons, flags })
  migrateCourse()
  return cards.length
}

/** App Android: ghi file tạm rồi mở bảng Chia sẻ để lưu vào Drive, Tệp, Zalo… */
async function shareNative(name: string): Promise<'shared' | 'cancelled'> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const { uri } = await Filesystem.writeFile({ path: name, data: exportJson(), directory: Directory.Cache, encoding: Encoding.UTF8 })
  try {
    await Share.share({ title: name, files: [uri], dialogTitle: 'Lưu file sao lưu' })
  } catch {
    return 'cancelled'
  }
  markBackedUp()
  return 'shared'
}

/** Lưu file sao lưu: trên iPhone mở bảng Chia sẻ (lưu vào Tệp, gửi đi…), nơi khác tải về. */
export async function saveBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const name = `hoctienghan-${dayString()}.json`
  if (isNative) return shareNative(name)
  const file = new File([exportJson()], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const touch = matchMedia('(pointer: coarse)').matches
  if (touch && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name })
      markBackedUp()
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  markBackedUp()
  return 'downloaded'
}

// ---------------------------------------------------------------- nhắc sao lưu

const DAY = 86_400_000
/** Chưa sao lưu lần nào: nhắc sau ngày học đầu tiên. Đã sao lưu: nhắc lại sau 7 ngày. */
const FIRST_AFTER = 1 * DAY
const AGAIN_AFTER = 7 * DAY
const SNOOZE = 3 * DAY

function markBackedUp() {
  updateSettings({ lastBackupAt: Date.now(), backupSnoozeUntil: 0 })
}

export const snoozeBackupReminder = () => updateSettings({ backupSnoozeUntil: Date.now() + SNOOZE })

/** Số ngày kể từ lần sao lưu gần nhất (null = chưa sao lưu lần nào). */
export function daysSinceBackup(): number | null {
  const last = settings.value.lastBackupAt
  return last ? Math.floor((Date.now() - last) / DAY) : null
}

/** Có nên hiện lời nhắc sao lưu không: đã có tiến độ và lâu chưa sao lưu. */
export function shouldRemindBackup(now = Date.now()): boolean {
  const s = settings.value
  if (now < s.backupSnoozeUntil) return false
  if (U.cards.size === 0 && U.customs.size === 0) return false
  if (s.lastBackupAt) return now - s.lastBackupAt >= AGAIN_AFTER
  const first = U.logs.reduce((m, l) => Math.min(m, l.reviewedAt), Infinity)
  return Number.isFinite(first) && now - first >= FIRST_AFTER
}
