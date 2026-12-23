import { effect, signal } from '@preact/signals'
import type { ComponentChildren, InputHTMLAttributes, TextareaHTMLAttributes } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { ArrowLeft, Bookmark, BookmarkCheck, Check, PenLine, Volume2, X } from 'lucide-preact'
import { content, type CharInfo, type Example } from '../data/content'
import { romanize } from '../data/hangul'
import { chars as charsOf, savedCustom, toggleSaved, type StudyItem } from '../data/repo'
import { motionOn, settings } from '../data/settings'
import { audioReady } from '../data/audio'
import { soundNotice, speak, speaking, ttsStatus } from '../data/tts'
import { userVersion } from '../data/user'
import { nav } from './router'

// ---------------------------------------------------------------- chữ & cách đọc

/** Cách đọc của một từ: [학꾜] khi đọc khác chữ viết, kèm phiên âm La-tinh nếu bật trong Cài đặt. */
export function Pron({ word, pron = '', class: cls = '' }: { word: string; pron?: string; class?: string }) {
  const real = pron && pron !== word ? pron : ''
  const rom = settings.value.showRom ? romanize(word, pron) : ''
  if (!real && !rom) return null
  return (
    <span class={`pron ${cls}`}>
      {real && <span class="pron-real" lang="ko">[{real}]</span>}
      {real && rom && ' '}
      {rom}
    </span>
  )
}

/** Phiên âm La-tinh của cả câu (ẩn khi tắt trong Cài đặt). */
export function Rom({ text, class: cls = '' }: { text: string; class?: string }) {
  return settings.value.showRom ? <div class={`pron ${cls}`}>{romanize(text)}</div> : null
}

/** Bề rộng một ô (px) theo số ô, sao cho cả từ nằm gọn trên màn hình 360 px. */
const CELL = [88, 88, 88, 84, 70, 57, 47, 40]

/** Từ trong ô giấy viết văn 원고지, mỗi âm tiết một ô. Quá 7 ô thì viết thường cho dễ đọc. */
export function WordFace({ text, cell }: { text: string; cell?: number }) {
  if (text.length > 7) return <div class="word-face longer" lang="ko">{text}</div>
  return (
    <div class="cells" lang="ko" role="img" aria-label={text} style={{ '--cell': `${cell ?? CELL[text.length]}px` }}>
      {[...text].map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}
    </div>
  )
}

export function SpeakButton({ text, small = false, slow = false, label = 'Phát âm' }: { text: string; small?: boolean; slow?: boolean; label?: string }) {
  return (
    <button
      type="button"
      class={`icon-btn tonal ${small ? 'sm' : ''} ${speaking.value === text ? 'playing' : ''}`}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); speak(text, slow) }}
    >
      <Volume2 size={small ? 18 : 22} />
    </button>
  )
}

/** Nút nghe lớn của câu hỏi nghe. `sound` là câu (hoặc khoá hội thoại) đang đọc để hiện sóng âm. */
export function ListenButton({ sound, onPlay }: { sound: string; onPlay?: () => void }) {
  return (
    <button type="button" class={`icon-btn xl ${speaking.value === sound ? 'playing' : ''}`} aria-label="Nghe lại"
      onClick={(e) => { e.stopPropagation(); if (onPlay) onPlay(); else speak(sound) }}>
      <Volume2 size={44} />
    </button>
  )
}

/** Lưu một câu vào Từ của tôi (và lịch ôn); bấm lần nữa để bỏ lưu. */
export function SaveButton({ ko, vi }: { ko: string; vi: string }) {
  void userVersion.value
  const saved = !!savedCustom(ko)
  const [tapped, setTapped] = useState(false)
  return (
    <button type="button" class={`icon-btn sm ${saved ? 'accent' : 'muted'} ${saved && tapped ? 'saved-now' : ''}`} aria-label={saved ? 'Bỏ lưu câu này' : 'Lưu câu để ôn'} aria-pressed={saved}
      onClick={(e) => { e.stopPropagation(); setTapped(true); toast(toggleSaved(ko, vi) ? 'Đã lưu câu vào lịch ôn' : 'Đã bỏ lưu câu') }}>
      {saved ? <BookmarkCheck size={20} /> : <Bookmark size={20} />}
    </button>
  )
}

/** Tên app trong ba ô giấy viết văn; lần đầu mở, từng chữ hiện rõ theo phần dữ liệu đã tải. */
export function Logo({ ready = 1 }: { ready?: number }) {
  return (
    <div class="logo" lang="ko" role="img" aria-label="한국어">
      <div class="cells">{[...'한국어'].map((c, i) => <span key={c}><i class={ready * 3 > i + 0.5 ? '' : 'off'}>{c}</i></span>)}</div>
    </div>
  )
}

// ---------------------------------------------------------------- khung

export function TopBar({ title, onBack = () => nav.back(), right }: { title: ComponentChildren; onBack?: () => void; right?: ComponentChildren }) {
  return (
    <header class="topbar">
      <button type="button" class="icon-btn" aria-label="Quay lại" onClick={onBack}><ArrowLeft size={22} /></button>
      <h1 class="topbar-title">{title}</h1>
      {right}
    </header>
  )
}

interface PageProps {
  title?: ComponentChildren; children: ComponentChildren; right?: ComponentChildren; footer?: ComponentChildren; onBack?: () => void
  /** Đang làm bài: thanh trên chỉ còn nút thoát, tiến độ và số câu, để không có gì khác kéo mắt đi. */
  progress?: { at: number; of: number; count?: string }
}

export function Page({ title, children, right, footer, onBack, progress }: PageProps) {
  return (
    <div class="page">
      {progress ? (
        <header class="topbar study">
          <button type="button" class="icon-btn" aria-label="Thoát" onClick={onBack ?? (() => nav.back())}><X size={24} /></button>
          <h1 class="sr">{title}</h1>
          <Progress value={progress.at / Math.max(1, progress.of)} />
          <span class="study-count">{progress.count ?? `${Math.min(progress.of, Math.floor(progress.at) + 1)}/${progress.of}`}</span>
          {right}
        </header>
      ) : title !== undefined && <TopBar title={title} right={right} onBack={onBack} />}
      <main class="page-body">{children}</main>
      {footer && <div class="page-footer">{footer}</div>}
    </div>
  )
}

type CardProps = { children: ComponentChildren; class?: string; onClick?: () => void; tone?: 'primary' | 'secondary' | 'tertiary' | 'gold' | 'error' | 'muted' }

export function Card({ children, class: cls = '', onClick, tone }: CardProps) {
  const c = `card ${tone ? 'card-' + tone : ''} ${onClick ? 'clickable' : ''} ${cls}`
  if (onClick) {
    return <button type="button" class={c} onClick={onClick}>{children}</button>
  }
  return <section class={c}>{children}</section>
}

export function Progress({ value }: { value: number }) {
  return (
    <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

/** Mở/đóng êm: nội dung chỉ được vẽ khi mở và gỡ ra sau khi đóng xong. */
export function Collapse({ open, children }: { open: boolean; children: () => ComponentChildren }) {
  const [shown, setShown] = useState(open)
  const [wide, setWide] = useState(open)
  useEffect(() => {
    if (open) {
      setShown(true)
      // Vẽ ở trạng thái đóng trước rồi mới mở, nếu không sẽ bật ra ngay.
      const t = setTimeout(() => setWide(true), 20)
      return () => clearTimeout(t)
    }
    setWide(false)
    const t = setTimeout(() => setShown(false), motionOn() ? 300 : 0)
    return () => clearTimeout(t)
  }, [open])
  return <div class={`collapse ${wide ? 'open' : ''}`}><div>{(shown || open) && children()}</div></div>
}

/** Số chạy từ 0 tới giá trị thật ở màn kết quả. */
export function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(motionOn() ? 0 : to)
  useEffect(() => {
    if (!motionOn()) return setN(to)
    const t0 = performance.now()
    let f = 0
    const tick = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / 700))
      setN(Math.round(to * (1 - (1 - p) ** 3)))
      if (p < 1) f = requestAnimationFrame(tick)
    }
    f = requestAnimationFrame(tick)
    // Tab chạy nền không có khung hình: vẫn phải hiện đúng số.
    const end = setTimeout(() => setN(to), 900)
    return () => { cancelAnimationFrame(f); clearTimeout(end) }
  }, [to])
  return <>{n}</>
}

/**
 * Đầu màn kết quả: vòng điểm chạy đầy rồi đóng dấu như thầy cô chấm vở.
 * Không có điểm (xong bài ngữ pháp, xem hết hội thoại) thì chỉ đóng dấu.
 */
export function ResultHero({ right, total, unit, title }: { right?: number; total?: number; unit?: string; title: ComponentChildren }) {
  const scored = right !== undefined && !!total
  const rate = scored ? right / total : 1
  const [ko, vi] = rate >= 0.9 ? [['참 잘', '했어요'], 'Làm rất tốt!'] : rate >= 0.6 ? [['잘', '했어요'], 'Làm tốt lắm!'] : [['힘', '내요'], 'Cố lên, làm lại sẽ khá hơn!']
  return (
    <>
      <div class={`score ${scored ? 'has-ring' : ''}`}>
        {scored && (
          <>
            <svg class="ring" viewBox="0 0 168 168" aria-hidden="true">
              <circle cx="84" cy="84" r="76" />
              {right > 0 && <circle class="fill" cx="84" cy="84" r="76" pathLength={100} style={{ '--v': rate * 100 }} />}
            </svg>
            <div class={`score-num ${unit || total >= 100 ? 'tall' : ''}`}><CountUp to={right} /><small>{unit ?? `/${total}`}</small></div>
          </>
        )}
        <div class={`stamp ${rate < 0.6 ? 'soft' : ''}`} lang="ko"><span>{ko[0]}</span><span>{ko[1]}</span></div>
      </div>
      <div>
        <h2 class="headline">{title}</h2>
        <p class="muted">{vi}</p>
      </div>
    </>
  )
}

/** Thanh dưới sau khi trả lời: đúng/sai bằng màu, dấu và chữ, kèm nút đi tiếp ngay tầm ngón cái. */
export function AnswerBar({ ok, children, label, onNext }: { ok: boolean; children?: ComponentChildren; label: string; onNext: () => void }) {
  // Màn hình thấp: kéo đáp án đúng lên khỏi thanh này.
  useEffect(() => { document.querySelector('.option.correct')?.scrollIntoView({ block: 'nearest', behavior: motionOn() ? 'smooth' : 'auto' }) }, [])
  return (
    <div class={`answer-bar ${ok ? 'ok' : 'bad'}`}>
      <div class="verdict" role="status">
        <span class="verdict-icon">{ok ? <Check size={24} strokeWidth={3} /> : <X size={24} strokeWidth={3} />}</span>
        <div class="grow"><div class="title-m">{ok ? 'Chính xác!' : 'Chưa đúng'}</div>{children && <div class="small">{children}</div>}</div>
      </div>
      <button type="button" class="btn filled block lg" onClick={onNext}>{label}</button>
    </div>
  )
}

export function LevelBadge({ level }: { level: number | null | undefined }) {
  if (!level || level <= 0) return null
  return <span class="badge">TOPIK {level}</span>
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div class="empty">
      <div class="title-m">{title}</div>
      <p class="muted">{body}</p>
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label class="toggle-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" class="switch" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
    </label>
  )
}

export function Chip({ selected, onClick, children }: { selected?: boolean; onClick: () => void; children: ComponentChildren }) {
  return <button type="button" class={`chip ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={onClick}>{children}</button>
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="segmented" role="radiogroup" style={{ '--n': options.length, '--i': Math.max(0, options.findIndex((o) => o.id === value)) }}>
      {options.map((o) => (
        <button type="button" role="radio" aria-checked={o.id === value} class={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  )
}

export function Slider(props: { value: number; min: number; max: number; step: number; onInput: (v: number) => void; label: string }) {
  return (
    <input
      type="range" class="slider" aria-label={props.label}
      min={props.min} max={props.max} step={props.step} value={props.value}
      onInput={(e) => props.onInput(Number((e.target as HTMLInputElement).value))}
    />
  )
}

export function TextField(props: InputHTMLAttributes<HTMLInputElement> & { label?: string; multiline?: boolean }) {
  const { label, multiline, ...rest } = props
  return (
    <label class="field">
      {label && <span class="field-label">{label}</span>}
      {multiline ? <textarea {...(rest as unknown as TextareaHTMLAttributes<HTMLTextAreaElement>)} rows={2} /> : <input {...rest} />}
    </label>
  )
}

// ---------------------------------------------------------------- thông báo

const toastMsg = signal<{ text: string; id: number; closing?: boolean } | null>(null)
let toastTimer = 0
export function toast(text: string) {
  toastMsg.value = { text, id: Date.now() }
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastMsg.value = { ...toastMsg.value!, closing: true }
    toastTimer = window.setTimeout(() => { toastMsg.value = null }, 150)
  }, 3000)
}
/** Hiện lời báo khi app không phát được tiếng. */
effect(() => { if (soundNotice.value) { toast(soundNotice.value); soundNotice.value = '' } })
export function ToastHost() {
  const t = toastMsg.value
  return t ? <div key={t.id} class={`toast ${t.closing ? 'closing' : ''}`} role="status">{t.text}</div> : null
}

/** Nền tối + khung hộp thoại: đóng êm, đóng được bằng phím Esc, bấm ra ngoài hoặc nút Back. */
export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: (close: (then?: () => void) => void) => ComponentChildren }) {
  const [closing, setClosing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const close = (then = onClose) => {
    if (closing) return
    setClosing(true)
    timer.current = window.setTimeout(then, motionOn() ? 150 : 0)
  }
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => { clearTimeout(timer.current); window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }) }
  }, [])
  return (
    <div class={`scrim ${closing ? 'closing' : ''}`} onClick={() => close()}>
      <div ref={box} class="dialog" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} style={{ outline: 'none' }} onClick={(e) => e.stopPropagation()}>{children(close)}</div>
    </div>
  )
}

export function Dialog({ title, body, confirm, onConfirm, onCancel }: { title: string; body: string; confirm: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal label={title} onClose={onCancel}>
      {(close) => (
        <>
          <div class="title-l">{title}</div>
          <p>{body}</p>
          <div class="row end gap">
            <button type="button" class="btn text" onClick={() => close()}>Huỷ</button>
            <button type="button" class="btn outlined danger" onClick={() => close(onConfirm)}>{confirm}</button>
          </div>
        </>
      )}
    </Modal>
  )
}

/** Cảnh báo khi máy chưa có giọng đọc tiếng Hàn. */
export function TtsWarning() {
  const s = ttsStatus.value
  if (audioReady() || (s !== 'missing' && s !== 'unavailable')) return null
  return (
    <details class="card card-muted tts-warning">
      <summary class="title-s">Máy chưa có giọng đọc tiếng Hàn</summary>
      {s === 'unavailable'
        ? <p class="small">Trình duyệt này không hỗ trợ đọc văn bản. Hãy mở bằng Safari (iPhone) hoặc Chrome (Android).</p>
        : (
          <ul class="small">
            <li>iPhone: Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → Tiếng Hàn, tải giọng "Yuna".</li>
            <li>Android: cài giọng Tiếng Hàn cho "Dịch vụ lời nói của Google".</li>
            <li>Windows: cài gói giọng nói tiếng Hàn, hoặc mở bằng Edge / Chrome.</li>
          </ul>
        )}
    </details>
  )
}

// ---------------------------------------------------------------- thông tin từ

/** Âm Hán Việt kèm chữ Hán gốc: 學校 · HỌC HIỆU. */
export function HanViet({ hanja, hanViet, left = false }: { hanja: string; hanViet: string; left?: boolean }) {
  if (!settings.value.showHanViet || !hanja) return null
  return <div class={`hanviet ${left ? 'left' : ''}`}><span lang="ko-Hani">{hanja}</span>{hanViet && <> · {hanViet.toUpperCase()}</>}</div>
}

/** Toàn bộ thông tin của một từ: cách đọc, gốc Hán, nghĩa, dạng khác, ví dụ. */
export function WordDetails({ item, write = true }: { item: StudyItem; write?: boolean }) {
  const [examples, setExamples] = useState<Example[]>([])
  const [chars, setChars] = useState<CharInfo[]>([])
  useEffect(() => {
    setExamples(item.wordId ? content.examples(item.wordId) : [])
    setChars(item.hanja ? charsOf(item.hanja) : [])
  }, [item.key])
  return (
    <div class="word-details">
      <WordFace text={item.word} />
      <div class="row center gap">
        <Pron word={item.word} pron={item.pron} class="pron-l" />
        <SpeakButton text={item.word} />
      </div>
      <HanViet hanja={item.hanja} hanViet={item.hanViet} />
      <div class="meaning">{item.meaning}</div>
      {item.pos && <div class="tiny muted">{item.pos}</div>}
      {settings.value.showHanViet && chars.length > 0 && <HanjaBreakdown chars={chars} />}
      {item.related && <div class="small related">Dạng khác: {item.related.split(', ').map((x, i) => <span key={x}>{i > 0 && ', '}<span lang="ko">{x}</span></span>)}</div>}
      {write && (
        <button type="button" class="chip" onClick={(e) => { e.stopPropagation(); nav.go(`/writing/${item.word}`) }}><PenLine size={16} /> Luyện viết</button>
      )}
      {examples.length > 0 && (
        <div class="examples">
          {examples.map((ex) => <ExampleRow key={ex.id} ko={ex.ko} vi={ex.vi} word={ex.pos >= 0 ? item.word : ''} pos={ex.pos} />)}
        </div>
      )}
    </div>
  )
}

/** Từng chữ Hán trong từ: 學 HỌC (học) + 校 HIỆU (trường); bấm để xem các từ cùng gốc. */
export function HanjaBreakdown({ chars }: { chars: CharInfo[] }) {
  return (
    <div class="char-break">
      {chars.map((c) => (
        <button type="button" class="cb" key={c.ch} aria-label={`Từ cùng gốc ${c.ch}`} onClick={(e) => { e.stopPropagation(); nav.go(`/hanja/${c.ch}`) }}>
          <span class="cb-ch" lang="ko-Hani">{c.ch}</span>
          <span class="cb-hv">{c.hanViet.toUpperCase()}</span>
          {c.meaningVi && <span class="cb-m">{c.meaningVi.split(/[;,]/)[0].trim()}</span>}
        </button>
      ))}
    </div>
  )
}

/** Câu ví dụ; nếu biết vị trí từ trong câu thì tô đậm từ đó. */
export function ExampleRow({ ko, vi, word = '', pos = -1, save = false }: { ko: string; vi: string; word?: string; pos?: number; save?: boolean }) {
  const mark = pos >= 0 && word && ko.startsWith(word, pos)
  return (
    <div class="example">
      <div class="grow">
        <div class="ex-ko" lang="ko">{mark ? <>{ko.slice(0, pos)}<b>{word}</b>{ko.slice(pos + word.length)}</> : ko}</div>
        <Rom text={ko} class="ex-rom" />
        {vi && <div class="ex-vi">{vi}</div>}
      </div>
      {save && <SaveButton ko={ko} vi={vi} />}
      <SpeakButton text={ko} small />
    </div>
  )
}

/** Rút gọn nghĩa để làm đáp án: lấy 1–2 nghĩa đầu. */
export function shortMeaning(m: string): string {
  const s = m.split(';').map((x) => x.trim()).filter(Boolean).slice(0, 2).join('; ')
  return s.length > 60 ? s.slice(0, 57) + '…' : s
}
