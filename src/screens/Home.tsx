import { useEffect, useState } from 'preact/hooks'
import { BookOpenText, Check, FileText, Flame, MessagesSquare, Repeat2, Settings as SettingsIcon, Share, Shuffle, Speech, X } from 'lucide-preact'
import type { ComponentChildren } from 'preact'
import { daysSinceBackup, saveBackup, shouldRemindBackup, snoozeBackupReminder } from '../data/backup'
import { content } from '../data/content'
import * as R from '../data/repo'
import { isIos, isNative, isStandalone } from '../data/platform'
import { settings, updateSettings } from '../data/settings'
import { flags, persistent, userVersion } from '../data/user'
import { Card, Logo, Progress, Slider, toast, TtsWarning, WordFace } from '../ui/components'
import { useSeen } from '../ui/groups'
import { nav } from '../ui/router'
import { xpInfo } from '../data/xp'
import { applyStartLevel, Placement } from './Placement'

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
    <Card tone="muted">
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
    <Card tone="gold">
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

function QuickTile({ label, note, tone = '', icon, onClick }: { label: string; note: string; tone?: string; icon: ComponentChildren; onClick: () => void }) {
  return (
    <Card onClick={onClick} class="tile">
      <span class={`icon-circle ${tone}`}>{icon}</span>
      <span class="grow"><span class="title-s block">{label}</span><span class="tiny muted block">{note}</span></span>
    </Card>
  )
}

const WEEK = [['월', 'Thứ Hai'], ['화', 'Thứ Ba'], ['수', 'Thứ Tư'], ['목', 'Thứ Năm'], ['금', 'Thứ Sáu'], ['토', 'Thứ Bảy'], ['일', 'Chủ nhật']]
/** Ngày gần nhất đã hiện dấu trên Trang chủ: dấu hôm nay chỉ đóng xuống một lần, ngay sau bài đầu tiên. */
let stamped: string | null = null

/** Phiếu điểm danh trong tuần: mỗi ngày có học được đóng một dấu, tên thứ viết bằng tiếng Hàn. */
function WeekStrip() {
  void userVersion.value
  const days = R.learnedDays()
  const streak = R.streak(days)
  const today = R.dayString()
  const monday = new Date()
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const fresh = stamped !== null && stamped !== today && days.has(today)
  useEffect(() => { stamped = days.has(today) ? today : '' })
  return (
    <button type="button" class="week" aria-label={`Chuỗi ${streak} ngày học, xem thống kê`} onClick={() => nav.go('/stats')}>
      <span class="week-head">
        <Flame size={20} />
        <b class="grow">{streak > 0 ? `${streak} ngày liên tiếp` : 'Học một bài để bắt đầu chuỗi ngày'}</b>
        {!days.has(today) && streak > 0 && <span class="tiny muted">Hôm nay chưa học</span>}
      </span>
      <span class="days">
        {WEEK.map(([ko, vi], i) => {
          const d = new Date(monday)
          d.setDate(d.getDate() + i)
          const day = R.dayString(d)
          const done = days.has(day)
          return <span key={ko} lang="ko" title={vi} class={`day ${done ? 'done' : day === today ? 'today' : ''} ${day === today && fresh ? 'fresh' : ''}`}><span>{ko}</span></span>
        })}
      </span>
    </button>
  )
}

export function Home() {
  userVersion.value // vẽ lại khi dữ liệu học đổi
  const hangulDone = flags.has('hangul_done')
  return (
    <main class="page-body tab-page">
      <div class="row gap">
        <div class="grow">
          <h1 class="headline">{greeting()}</h1>
          <div class="muted"><span lang="ko">화이팅!</span> Cố lên!</div>
        </div>
        <button type="button" class="icon-btn" aria-label="Cài đặt" onClick={() => nav.go('/settings')}><SettingsIcon size={22} /></button>
      </div>

      {!persistent.value && (
        <Card tone="error">
          <div class="title-s">Trình duyệt không cho lưu dữ liệu</div>
          <p class="small">Tiến độ sẽ mất khi đóng trang (có thể do chế độ ẩn danh). Hãy mở bằng tab thường hoặc cài app lên màn hình chính.</p>
        </Card>
      )}

      <TodayPlan hangulDone={hangulDone} />
      <WeekStrip />
      <XpCard />

      <div class="row between">
        <h2 class="section-title">Luyện thêm</h2>
        <button type="button" class="btn text sm" onClick={() => nav.tab('/practice')}>Tất cả</button>
      </div>
      <div class="grid2">
        <QuickTile label="Giao tiếp" note={`${R.situations().length} tình huống`} tone="secondary" icon={<MessagesSquare size={20} />} onClick={() => nav.go('/phrases')} />
        <QuickTile label="Luyện nói" note="Chấm phát âm" tone="secondary" icon={<Speech size={20} />} onClick={() => nav.go('/speaking')} />
        <QuickTile label="Ngữ pháp" note="Tra và ôn" tone="tertiary" icon={<BookOpenText size={20} />} onClick={() => nav.go('/grammar')} />
        <QuickTile label="Động từ" note="Chia đuôi câu" tone="tertiary" icon={<Repeat2 size={20} />} onClick={() => nav.go('/conjugation')} />
        <QuickTile label="Bài đọc" note="Kèm câu hỏi" icon={<FileText size={20} />} onClick={() => nav.go('/readings')} />
        <QuickTile label="Luyện câu" note="Xếp, điền từ" icon={<Shuffle size={20} />} onClick={() => nav.go('/sentences')} />
      </div>

      <BackupReminder />
      <InstallHint />
      <TtsWarning />
    </main>
  )
}

interface PlanStep { title: string; note: ComponentChildren; done: boolean; cta: string; run: () => void }

/** Việc nên làm hôm nay theo thứ tự; nút lớn luôn dẫn tới việc đầu tiên chưa xong. */
function TodayPlan({ hangulDone }: { hangulDone: boolean }) {
  void userVersion.value // component con không tự vẽ lại theo Home
  const goal = Math.max(1, settings.value.newPerDay)
  const due = R.dueCount()
  const reviewed = R.reviewsToday() - R.newToday()
  const newToday = R.newToday()
  const seen = useSeen('new-today', newToday)
  const next = R.nextItem()
  const grammarDue = R.dueGrammar().length
  const grammarDone = R.grammarReviewedToday()
  const situation = R.situations().find((s) => !R.phrasesDone(s.id)) ?? R.situations()[0]

  const steps: PlanStep[] = []
  if (!hangulDone) steps.push({ title: 'Học bảng chữ Hangul', note: 'Vài buổi là đọc được chữ Hàn', done: false, cta: 'Học bảng chữ Hangul', run: () => nav.go('/hangul') })
  if (due > 0 || reviewed > 0) {
    steps.push({ title: 'Ôn tập', note: due > 0 ? `${due} từ đến hạn` : `Đã ôn ${reviewed} lượt`, done: due === 0, cta: `Ôn tập ${due} từ`, run: () => nav.tab('/review') })
  }
  if (next) {
    const name = next.kind === 'vocab' ? `${R.levelName(next.level)} · Bài ${next.lesson}: ${R.lessonTitle(next)}` : `${next.kind === 'grammar' ? 'Ngữ pháp' : 'Bài đọc'}: ${next.title}`
    steps.push({
      title: 'Học bài mới', note: newToday >= goal ? `Đã học ${newToday} từ. Bài sau: ${name}` : name, done: newToday >= goal, cta: next.kind === 'vocab' ? 'Học bài mới' : next.kind === 'grammar' ? 'Học ngữ pháp' : 'Đọc bài mới', run: () => nav.go(R.itemRoute(next)),
    })
  }
  if (grammarDue >= 5 || grammarDone) {
    steps.push({ title: 'Ôn ngữ pháp', note: grammarDone ? 'Đã ôn hôm nay' : `${grammarDue} mẫu đến hạn`, done: grammarDone, cta: 'Ôn ngữ pháp', run: () => nav.go('/grammar-review') })
  }
  if (hangulDone && situation) {
    steps.push({ title: 'Giao tiếp', note: situation.title, done: R.phrasesToday(), cta: 'Luyện giao tiếp', run: () => nav.go(`/phrases/${situation.id}`) })
  }
  const current = steps.find((s) => !s.done)
  const learn = steps.find((s) => s.title === 'Học bài mới')

  return (
    <Card class="plan-card">
      <div class="row between">
        <div class="title-l">Hôm nay</div>
        <span class="small">{Math.min(seen, goal)}/{goal} từ mới</span>
      </div>
      <Progress value={seen / goal} />
      <ol class="plan">
        {steps.map((s) => (
          <li key={s.title}>
            <button type="button" class={`plan-row ${s.done ? 'done' : ''} ${s === current ? 'now' : ''}`} onClick={s.run} disabled={s.done && s.title === 'Ôn tập'}>
              <span class="node">{s.done ? <Check size={16} aria-label="Đã xong" /> : null}</span>
              <span class="grow">
                <span class="title-s block">{s.title}</span>
                <span class="small ellipsis block">{s.note}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {current
        ? <button type="button" class="btn gold block lg" onClick={current.run}>{current.cta}</button>
        : (
          <>
            <div class="title-s center">Xong mục tiêu hôm nay!</div>
            {learn && <button type="button" class="btn on-primary block" onClick={learn.run}>Học thêm</button>}
          </>
        )}
    </Card>
  )
}

type Start = 'zero' | 'reads' | 'test'
const STARTS: { id: Start; title: string; note: string; icon: string }[] = [
  { id: 'zero', icon: 'ㄱ', title: 'Tôi mới bắt đầu', note: 'Học từ bảng chữ Hangul' },
  { id: 'reads', icon: '가', title: 'Tôi đã đọc được chữ Hàn', note: 'Vào thẳng từ vựng TOPIK 1' },
  { id: 'test', icon: '강', title: 'Tôi đã học một thời gian', note: 'Làm bài kiểm tra ngắn để chọn cấp' },
]

export function Onboarding() {
  const [perDay, setPerDay] = useState(10)
  const [start, setStart] = useState<Start>('zero')
  const [testing, setTesting] = useState(false)
  const finish = (level: number, reads: boolean) => {
    applyStartLevel(level, reads)
    updateSettings({ newPerDay: perDay, onboarded: true })
  }
  if (testing) return <Placement onBack={() => setTesting(false)} onDone={(level) => finish(level, true)} />
  return (
    <div class="page">
    <main class="page-body onboarding">
      <Logo />
      <h1 class="headline center">Học Tiếng Hàn</h1>
      <p class="center lead">{content.counts().words.toLocaleString('vi-VN')} từ theo cấp TOPIK 1–6, ngữ pháp, bài đọc và hội thoại, giải nghĩa bằng tiếng Việt.</p>

      <h2 class="section-title">Bạn đang ở đâu?</h2>
      <div class="choices" role="radiogroup" aria-label="Trình độ hiện tại">
        {STARTS.map((s) => (
          <button type="button" role="radio" aria-checked={start === s.id} class={`choice ${start === s.id ? 'on' : ''}`} key={s.id} onClick={() => setStart(s.id)}>
            <span aria-hidden="true"><WordFace text={s.icon} cell={44} /></span>
            <span class="grow"><span class="title-m block">{s.title}</span><span class="small muted">{s.note}</span></span>
          </button>
        ))}
      </div>

      <Card>
        <div class="row between"><span class="title-m">Từ mới mỗi ngày</span><b class="title-l accent-primary">{perDay}</b></div>
        <Slider label="Số từ mới mỗi ngày" value={perDay} min={5} max={30} step={5} onInput={setPerDay} />
        <div class="small muted">{perDay <= 10 ? 'Khoảng 10–15 phút mỗi ngày.' : perDay <= 20 ? 'Khoảng 20–30 phút mỗi ngày.' : 'Trên 30 phút mỗi ngày, cần ôn đều.'} Đổi được trong Cài đặt.</div>
        <div class="small muted">Cách học mỗi ngày, bàn phím tiếng Hàn, sao lưu: xem Hướng dẫn sử dụng trong tab Luyện tập.</div>
      </Card>
      <TtsWarning />
    </main>
    <div class="page-footer">
      <button type="button" class="btn filled block lg" onClick={() => {
        window.scrollTo(0, 0)
        if (start === 'test') setTesting(true)
        else finish(0, start === 'reads')
      }}>{start === 'test' ? 'Làm bài kiểm tra' : 'Bắt đầu học'}</button>
    </div>
    </div>
  )
}

/** Cấp độ và XP (bấm để xem thống kê). */
function XpCard() {
  void userVersion.value
  const x = xpInfo()
  const into = useSeen(`xp-${x.level}`, x.into)
  const today = useSeen('xp-today', x.today)
  return (
    <Card onClick={() => nav.go('/stats')}>
      <div class="row between">
        <div class="title-s">Cấp {x.level} · {x.title}</div>
        <div class="small muted">+{today} XP hôm nay</div>
      </div>
      <Progress value={into / x.size} />
      <div class="small muted">Còn {x.size - x.into} XP lên cấp {x.level + 1}</div>
    </Card>
  )
}
