import { useState } from 'preact/hooks'
import { BookOpen, Bookmark, FileText, Flame, ListChecks, Shuffle, Trophy, Network, PenLine, Plus, Share, Languages, X, Speech, NotebookPen } from 'lucide-preact'
import type { ComponentChildren } from 'preact'
import { daysSinceBackup, saveBackup, shouldRemindBackup, snoozeBackupReminder } from '../data/backup'
import * as R from '../data/repo'
import { isIos, isNative, isStandalone } from '../data/platform'
import { settings, updateSettings } from '../data/settings'
import { flags, persistent, userVersion } from '../data/user'
import { Card, Progress, Slider, toast, TtsWarning } from '../ui/components'
import { nav } from '../ui/router'
import { xpInfo } from '../data/xp'

function greeting() {
  const h = new Date().getHours()
  if (h >= 4 && h <= 10) return 'Chào buổi sáng'
  if (h >= 11 && h <= 13) return 'Chào buổi trưa'
  if (h >= 14 && h <= 17) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

/** Gợi ý cài app lên màn hình chính (iPhone mở bằng Safari). */
function InstallHint() {
  if (isStandalone() || settings.value.installHintDismissed) return null
  return (
    <Card tone="secondary">
      <div class="row gap">
        <div class="grow">
          <div class="title-s">Cài app lên màn hình chính</div>
          <p class="small">
            {isIos()
              ? <>Trong Safari, bấm nút <Share size={14} style={{ verticalAlign: '-2px' }} /> <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>. App sẽ mở toàn màn hình và dùng được khi không có mạng.</>
              : <>Mở menu trình duyệt → <b>Cài đặt ứng dụng</b> / <b>Thêm vào màn hình chính</b> để mở nhanh và dùng offline.</>}
          </p>
        </div>
        <button type="button" class="icon-btn" aria-label="Ẩn gợi ý" onClick={() => updateSettings({ installHintDismissed: true })}><X size={20} /></button>
      </div>
    </Card>
  )
}

/** Nhắc sao lưu: tiến độ chỉ nằm trong trình duyệt, xoá dữ liệu Safari là mất. */
function BackupReminder() {
  if (!shouldRemindBackup()) return null
  const days = daysSinceBackup()
  return (
    <Card tone="tertiary">
      <div class="title-s">{days === null ? 'Bạn chưa sao lưu tiến độ lần nào' : `Đã ${days} ngày chưa sao lưu`}</div>
      <p class="small">
        {isNative
          ? 'Tiến độ chỉ lưu trong máy này — xoá app là mất hết. Lưu file sao lưu lên Drive hoặc gửi cho chính mình để giữ an toàn.'
          : 'Tiến độ chỉ lưu trong trình duyệt của máy này — xoá dữ liệu duyệt web hay xoá app khỏi màn hình chính là mất hết. Lưu file sao lưu vào app Tệp, iCloud Drive hoặc Google Drive để giữ an toàn.'}
      </p>
      <div class="row gap mt8">
        <button type="button" class="btn filled" onClick={async () => {
          const r = await saveBackup()
          if (r !== 'cancelled') toast(r === 'shared' ? 'Đã tạo file sao lưu' : 'Đã tải file sao lưu')
        }}>Sao lưu ngay</button>
        <button type="button" class="btn text" onClick={snoozeBackupReminder}>Để sau</button>
      </div>
    </Card>
  )
}

function QuickTile({ label, icon, onClick }: { label: string; icon: ComponentChildren; onClick: () => void }) {
  return (
    <Card onClick={onClick} class="tile">
      <span class="tile-icon">{icon}</span>
      <span class="title-s">{label}</span>
    </Card>
  )
}

export function Home() {
  userVersion.value // vẽ lại khi dữ liệu học đổi
  const s = settings.value
  const due = R.dueCount()
  const streak = R.streak()
  const reviewsToday = R.reviewsToday()
  const newToday = R.newToday()
  const next = R.nextItem()
  const hangulDone = flags.has('hangul_done')
  const goal = Math.max(1, s.newPerDay)
  const goalReached = newToday >= s.newPerDay

  return (
    <main class="page-body tab-page">
      <div class="row">
        <div class="grow">
          <h1 class="headline">{greeting()} 👋</h1>
          <div class="muted"><span lang="ko">화이팅!</span> — Cố lên!</div>
        </div>
        <div class="streak" title="Chuỗi ngày học liên tiếp"><Flame size={22} /> <b>{streak}</b> <span class="small">ngày</span></div>
      </div>

      {!persistent.value && (
        <Card tone="error">
          <div class="title-s">Trình duyệt không cho lưu dữ liệu</div>
          <p class="small">Tiến độ sẽ mất khi đóng trang (có thể do chế độ ẩn danh). Hãy mở bằng tab thường hoặc cài app lên màn hình chính.</p>
        </Card>
      )}
      <InstallHint />
      <BackupReminder />
      <TtsWarning />
      <XpCard />

      <Card tone="primary">
        <div class="title-m">Hôm nay</div>
        <div class="mt8">Từ mới: {newToday} / {goal}</div>
        <Progress value={newToday / goal} />
        <div>Đã ôn: {reviewsToday} lượt · Còn cần ôn: {due} từ</div>
        <button type="button" class="btn filled block mt12" disabled={due === 0} onClick={() => nav.tab('/review')}>
          {due > 0 ? `Ôn tập (${due})` : 'Không có từ cần ôn'}
        </button>
      </Card>

      {!hangulDone && (
        <Card onClick={() => nav.go('/hangul')}>
          <div class="row gap">
            <span class="icon-circle tertiary"><Languages size={20} /></span>
            <div class="grow">
              <div class="title-m">Bước 1: Học bảng chữ Hangul</div>
              <div class="small">Mới bắt đầu? Chỉ cần vài buổi là đọc được chữ Hàn.</div>
            </div>
          </div>
        </Card>
      )}

      {next && (() => {
        const rest = goalReached && next.kind === 'vocab'
        return (
          <Card onClick={() => nav.go(R.itemRoute(next))} tone={rest ? 'muted' : undefined}>
            <div class="row gap">
              <span class="icon-circle secondary">{next.kind === 'grammar' ? <Network size={20} /> : next.kind === 'reading' ? <FileText size={20} /> : <BookOpen size={20} />}</span>
              <div class="grow">
                <div class="label accent">
                  {rest ? `Đã đủ ${newToday} từ mới hôm nay 🎯` : !hangulDone ? 'Bước 2: Học theo lộ trình' : 'Học tiếp'}
                </div>
                {next.kind === 'vocab' ? (
                  <>
                    <div class="title-m">{R.levelName(next.level)} · Bài {next.lesson}{next.title && ` · ${next.title}`}</div>
                    <div class="small">{rest ? 'Nên ôn tập rồi để mai học tiếp — học dồn sẽ làm số từ cần ôn tăng vọt.' : `${next.wordCount} từ mới, kèm kiểm tra cuối bài`}</div>
                  </>
                ) : next.kind === 'grammar' ? (
                  <>
                    <div class="title-m">Ngữ pháp · {next.title}</div>
                    <div class="small">{R.levelName(next.level)} · giải thích, ví dụ, bài tập sắp xếp câu</div>
                  </>
                ) : (
                  <>
                    <div class="title-m">Bài đọc · {next.title}</div>
                    <div class="small">{R.levelName(next.level)} · {next.titleKo} · đọc hiểu, nghe, câu hỏi</div>
                  </>
                )}
              </div>
              <span class="btn tonal sm">{rest ? 'Vẫn học' : 'Học'}</span>
            </div>
          </Card>
        )
      })()}

      <h2 class="section-title">Luyện tập</h2>
      <div class="grid2">
        <QuickTile label="Trắc nghiệm" icon={<ListChecks />} onClick={() => nav.go('/quiz')} />
        <QuickTile label="Luyện viết" icon={<PenLine />} onClick={() => nav.go('/writing/')} />
        <QuickTile label="Luyện câu" icon={<Shuffle />} onClick={() => nav.go('/sentences')} />
        <QuickTile label="Thi thử TOPIK" icon={<Trophy />} onClick={() => nav.go('/exam')} />
        <QuickTile label="Luyện nói" icon={<Speech />} onClick={() => nav.go('/speaking')} />
        <QuickTile label="Viết câu" icon={<NotebookPen />} onClick={() => nav.go('/sentencewriting')} />
        <QuickTile label="Bảng chữ Hangul" icon={<Languages />} onClick={() => nav.go('/hangul')} />
        <QuickTile label="Thêm từ mới" icon={<Plus />} onClick={() => nav.go('/add/')} />
        <QuickTile label="Từ của tôi" icon={<Bookmark />} onClick={() => nav.go('/mywords')} />
        <QuickTile label="Bài đọc" icon={<FileText />} onClick={() => nav.go('/readings')} />
      </div>
    </main>
  )
}

export function Onboarding() {
  const [perDay, setPerDay] = useState(10)
  return (
    <main class="page-body onboarding">
      <div class="logo" lang="ko">한국어</div>
      <h1 class="headline center">Học Tiếng Hàn</h1>
      <p class="center lead">
        Lộ trình từ con số 0 theo cấp TOPIK 1 → 6 (8.600 từ, 142 bài ngữ pháp), nghĩa tiếng Việt, âm Hán Việt, cách đọc thật của từng từ và ôn tập thông minh FSRS.
      </p>
      <Card>
        <div class="title-m">Cách học</div>
        <ol class="steps">
          <li>Học bảng chữ Hangul và cách ghép chữ — nền móng để đọc đúng.</li>
          <li>Mỗi ngày học số từ mới bạn chọn bên dưới, theo thứ tự TOPIK 1 → 6.</li>
          <li>Ôn tập mỗi ngày: app xếp lịch ôn đúng lúc bạn sắp quên.</li>
          <li>Luyện viết chữ, trắc nghiệm, và tự thêm từ gặp ngoài đời.</li>
        </ol>
      </Card>
      <Card>
        <div class="title-m">Số từ mới mỗi ngày: {perDay}</div>
        <Slider label="Số từ mới mỗi ngày" value={perDay} min={5} max={30} step={5} onInput={setPerDay} />
        <div class="small">Người mới nên chọn 10 từ/ngày. Có thể đổi trong Cài đặt.</div>
      </Card>
      <TtsWarning />
      <button type="button" class="btn filled block lg" onClick={() => updateSettings({ newPerDay: perDay, onboarded: true })}>Bắt đầu học</button>
    </main>
  )
}

/** Cấp độ và XP (bấm để xem thống kê). */
function XpCard() {
  void userVersion.value
  const x = xpInfo()
  return (
    <Card onClick={() => nav.go('/stats')}>
      <div class="row between">
        <div>
          <div class="title-m">Cấp {x.level} · {x.title}</div>
          <div class="small muted">{x.total} XP · hôm nay +{x.today} XP</div>
        </div>
        <span style={{ fontSize: '1.6rem' }}>⭐</span>
      </div>
      <Progress value={x.into / x.size} />
      <div class="tiny">Còn {x.size - x.into} XP lên cấp {x.level + 1}</div>
    </Card>
  )
}
