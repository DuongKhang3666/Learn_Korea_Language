import { Capacitor } from '@capacitor/core'

/** Đang chạy trong app Android (Capacitor), không phải trình duyệt. */
export const isNative = Capacitor.isNativePlatform()
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
export const isStandalone = () =>
  isNative || (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
