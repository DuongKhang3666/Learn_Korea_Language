import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { App } from './app'
import { openContent } from './data/content'
import { migrateCourse } from './data/migrate'
import { isNative } from './data/platform'
import { initTts } from './data/tts'
import { openUser } from './data/user'
import { Logo } from './ui/components'
import { handleHardwareBack } from './ui/router'
import './styles.css'

declare const __CONTENT_GZ_SIZE__: number

type Boot = { phase: 'loading'; progress: number } | { phase: 'ready' } | { phase: 'error'; message: string }

function Root() {
  const [boot, setBoot] = useState<Boot>({ phase: 'loading', progress: 0 })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setBoot({ phase: 'loading', progress: 0 })
    Promise.all([
      openContent((p) => { if (alive) setBoot({ phase: 'loading', progress: p }) }),
      openUser(),
    ])
      .then(migrateCourse)
      .then(() => { if (alive) setBoot({ phase: 'ready' }) })
      .catch((e: Error) => { if (alive) setBoot({ phase: 'error', message: e.message || String(e) }) })
    return () => { alive = false }
  }, [attempt])

  if (boot.phase === 'ready') return <App />

  const mb = Math.round(__CONTENT_GZ_SIZE__ / 1_000_000)
  return (
    <main class="splash">
      <Logo ready={boot.phase === 'loading' ? (boot.progress || 1) : 1} />
      <h1 class="headline">Học Tiếng Hàn</h1>
      {boot.phase === 'loading' ? (
        <>
          <div class="progress splash-progress"><div style={{ width: `${boot.progress * 100}%` }} /></div>
          <p class="small muted">
            {boot.progress >= 1 || boot.progress === 0
              ? 'Đang mở dữ liệu…'
              : `Đang tải dữ liệu lần đầu (~${mb} MB)… ${Math.floor(boot.progress * 100)}%`}
          </p>
          {boot.progress > 0 && boot.progress < 1 && <p class="tiny muted">Chỉ tải một lần, sau đó dùng được khi không có mạng.</p>}
        </>
      ) : (
        <>
          <p class="error-text">Không mở được dữ liệu: {boot.message}</p>
          <p class="small muted">Kiểm tra kết nối mạng rồi thử lại. Trong chế độ duyệt riêng tư, Safari có thể chặn lưu dữ liệu.</p>
          <button type="button" class="btn filled" onClick={() => setAttempt((a) => a + 1)}>Thử lại</button>
        </>
      )}
    </main>
  )
}

initTts()
if (isNative) void handleHardwareBack()
// Trong app Android mọi file đã nằm trong APK nên không cần service worker.
else if (import.meta.env.PROD) void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))
render(<Root />, document.getElementById('app')!)
