import { isNative } from './platform'
import { updateSettings } from './settings'

const ID = 1

/** App Android: nhắc học mỗi ngày vào giờ đã chọn ("HH:MM"); rỗng để tắt. Trả về câu thông báo kết quả. */
export async function setReminder(time: string): Promise<string> {
  if (!isNative) return 'Chỉ có trên app Android.'
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.cancel({ notifications: [{ id: ID }] }).catch(() => {})
  if (!time) {
    updateSettings({ reminder: '' })
    return 'Đã tắt nhắc học.'
  }
  const perm = await LocalNotifications.requestPermissions()
  if (perm.display !== 'granted') return 'Chưa cấp quyền thông báo cho app.'
  const [hour, minute] = time.split(':').map(Number)
  await LocalNotifications.schedule({
    notifications: [{
      id: ID,
      title: 'Học Tiếng Hàn',
      body: 'Đến giờ học tiếng Hàn rồi! 화이팅!',
      schedule: { on: { hour, minute }, allowWhileIdle: true },
      // Lệch vài phút không sao, đổi lại không phải xin quyền "Báo thức chính xác".
      isExactNotification: false,
    }],
  })
  updateSettings({ reminder: time })
  return `Sẽ nhắc lúc ${time} mỗi ngày.`
}
