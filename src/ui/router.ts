import { signal } from '@preact/signals'
import { useState } from 'preact/hooks'

/** Định tuyến bằng hash (#/lesson/1/2) — chạy được trên GitHub Pages và khi offline. */

const current = () => decodeURI(location.hash.replace(/^#/, '')) || '/'

export const route = signal(current())

/** Số màn hình có thể lùi. Lưu kèm từng mục lịch sử để vẫn đúng khi người dùng vuốt lùi hoặc tải lại trang. */
const savedDepth = () => (history.state as { depth?: number } | null)?.depth
let depth = savedDepth() ?? 0

/** Hướng đi của lần chuyển màn sắp tới, CSS dựa vào đó để trượt đúng chiều. */
let tabbing = false

window.addEventListener('hashchange', () => {
  const to = savedDepth()
  document.documentElement.dataset.nav = tabbing ? 'tab' : to !== undefined && to < depth ? 'back' : 'forward'
  tabbing = false
  depth = to ?? depth
  history.replaceState({ depth }, '')
  route.value = current()
  window.scrollTo(0, 0)
})

export const TABS = ['/', '/course', '/review', '/practice', '/dict']

export const nav = {
  go(path: string) {
    depth++
    location.hash = encodeURI(path)
  },
  /** Chuyển tab: không chồng thêm lịch sử. */
  tab(path: string) {
    if (path === route.value) return void window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth' })
    depth = 0
    tabbing = true
    location.replace('#' + encodeURI(path))
  },
  back() {
    if (depth > 0) history.back()
    else {
      tabbing = true
      location.replace('#/')
    }
  },
  /** Thay màn hình hiện tại (ví dụ "Tiếp theo" sau khi xong bài). */
  replace(path: string) {
    location.replace('#' + encodeURI(path))
  },
}

/** So khớp mẫu "/lesson/:level/:lesson" và trả về tham số. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/')
  const b = path.split('?')[0].split('/')
  if (a.length !== b.length) return null
  const out: Record<string, string> = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) out[a[i].slice(1)] = b[i]
    else if (a[i] !== b[i]) return null
  }
  return out
}

/** Giữ trạng thái màn hình (bài đang học, hàng đợi ôn…) khi đi sang màn khác rồi quay lại. */
const kept = new Map<string, unknown>()
export function keep<T>(key: string, init: () => T): T {
  if (!kept.has(key)) kept.set(key, init())
  return kept.get(key) as T
}
export const forget = (key: string) => kept.delete(key)

/** Trạng thái giữ được qua các lần rời màn hình; `set` gộp thay đổi rồi vẽ lại. */
export function useKept<T extends object>(key: string, init: () => T): [T, (patch: Partial<T>) => void] {
  const obj = keep(key, init)
  const [, tick] = useState(0)
  return [obj, (patch) => { Object.assign(obj, patch); tick((t) => t + 1) }]
}

/** App Android: phím Back lùi một màn hình, từ tab khác về Trang chủ, ở Trang chủ thì ẩn app. */
export async function handleHardwareBack() {
  const { App } = await import('@capacitor/app')
  await App.addListener('backButton', () => {
    const dialog = document.querySelector<HTMLElement>('.scrim')
    if (dialog) dialog.click()
    else if (route.value === '/') void App.minimizeApp()
    else if (TABS.includes(route.value)) nav.tab('/')
    else nav.back()
  })
}
