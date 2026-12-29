import { signal } from '@preact/signals'
import { downloadPack, packState } from './audio'
import { isNative } from './platform'
import { nextItem } from './repo'
import { settings } from './settings'

/**
 * Dùng khi không có mạng. Service worker giữ vỏ app và chỉ cài xong khi file dữ liệu cũng đã nằm trong máy
 * (xem swContent trong vite.config.ts), nên bản cập nhật không bao giờ thay bản cũ lúc dữ liệu mới chưa tải.
 */

/** Đã đủ để mở app khi mất mạng. App Android có sẵn mọi thứ trong APK. */
export const offlineReady = signal(isNative)

/** Gọi khi dữ liệu đã mở xong: đăng ký sau để lần đầu không tải file dữ liệu hai lần. */
export function startOffline() {
  if (!isNative && import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).catch(() => {})
    void navigator.serviceWorker.ready.then(() => { offlineReady.value = true })
  }
  if (!import.meta.env.PROD) return
  // Âm thanh của cấp đang học: tải sẵn, không đợi tới lúc bấm nghe.
  setTimeout(() => { void saveLevelAudio().catch(() => { /* mất mạng giữa chừng: lần mở sau tải tiếp */ }) }, 8000)
}

async function saveLevelAudio() {
  const saver = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  if (navigator.onLine === false || saver || !settings.value.onboarded) return
  const level = nextItem()?.level ?? 1
  for (const id of [level <= 2 ? 'base' : 'words', `s${level}`]) {
    const pack = packState.value.find((p) => p.id === id)
    if (!pack?.bytes || pack.ready) continue
    await downloadPack(id)
    // Người dùng bấm dừng thì thôi luôn gói sau.
    if (!packState.value.find((p) => p.id === id)!.ready) return
  }
}
