import { signal } from '@preact/signals'
import type { ComponentChildren, InputHTMLAttributes, TextareaHTMLAttributes } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { ArrowLeft, Volume2 } from 'lucide-preact'
import { content, type CharInfo, type Example } from '../data/content'
import { romanize } from '../data/hangul'
import { chars as charsOf, type StudyItem } from '../data/repo'
import { settings } from '../data/settings'
import { speak, ttsStatus } from '../data/tts'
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

export function WordFace({ text, size = 'xl' }: { text: string; size?: 'xl' | 'lg' }) {
  return <div class={`word-face ${size} ${text.length > 8 ? 'longer' : text.length > 4 ? 'long' : ''}`} lang="ko">{text}</div>
}

export function SpeakButton({ text, small = false, slow = false, label = 'Phát âm' }: { text: string; small?: boolean; slow?: boolean; label?: string }) {
  return (
    <button
      type="button"
      class={`icon-btn tonal ${small ? 'sm' : ''}`}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); speak(text, slow) }}
    >
      <Volume2 size={small ? 18 : 22} />
    </button>
  )
}

// ---------------------------------------------------------------- khung

export function TopBar({ title, onBack = () => nav.back(), right }: { title: string; onBack?: () => void; right?: ComponentChildren }) {
  return (
    <header class="topbar">
      <button type="button" class="icon-btn" aria-label="Quay lại" onClick={onBack}><ArrowLeft size={22} /></button>
      <h1 class="topbar-title">{title}</h1>
      {right}
    </header>
  )
}

export function Page({ title, children, right, footer, onBack }: { title?: string; children: ComponentChildren; right?: ComponentChildren; footer?: ComponentChildren; onBack?: () => void }) {
  return (
    <div class="page">
      {title !== undefined && <TopBar title={title} right={right} onBack={onBack} />}
      <main class="page-body">{children}</main>
      {footer && <div class="page-footer">{footer}</div>}
    </div>
  )
}

type CardProps = { children: ComponentChildren; class?: string; onClick?: () => void; tone?: 'primary' | 'secondary' | 'tertiary' | 'error' | 'muted' }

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
    <div class="segmented" role="radiogroup">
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

const toastMsg = signal<string | null>(null)
let toastTimer = 0
export function toast(msg: string) {
  toastMsg.value = msg
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toastMsg.value = null }, 3000)
}
export function ToastHost() {
  return toastMsg.value ? <div class="toast" role="status">{toastMsg.value}</div> : null
}

export function Dialog({ title, body, confirm, onConfirm, onCancel }: { title: string; body: string; confirm: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div class="scrim" onClick={onCancel}>
      <div class="dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div class="title-l">{title}</div>
        <p>{body}</p>
        <div class="row end gap">
          <button type="button" class="btn text" onClick={onCancel}>Huỷ</button>
          <button type="button" class="btn text danger" onClick={onConfirm}>{confirm}</button>
        </div>
      </div>
    </div>
  )
}

/** Cảnh báo khi máy chưa có giọng đọc tiếng Hàn. */
export function TtsWarning() {
  const s = ttsStatus.value
  if (s !== 'missing' && s !== 'unavailable') return null
  return (
    <details class="card card-tertiary tts-warning">
      <summary class="title-s">Máy chưa có giọng đọc tiếng Hàn · xem cách cài</summary>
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
        <button type="button" class="chip" onClick={(e) => { e.stopPropagation(); nav.go(`/writing/${item.word}`) }}>✍️ Luyện viết</button>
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
export function ExampleRow({ ko, vi, word = '', pos = -1 }: { ko: string; vi: string; word?: string; pos?: number }) {
  const mark = pos >= 0 && word && ko.startsWith(word, pos)
  return (
    <div class="example">
      <div class="grow">
        <div class="ex-ko" lang="ko">{mark ? <>{ko.slice(0, pos)}<b>{word}</b>{ko.slice(pos + word.length)}</> : ko}</div>
        <Rom text={ko} class="ex-rom" />
        {vi && <div class="ex-vi">{vi}</div>}
      </div>
      <SpeakButton text={ko} small />
    </div>
  )
}

/** Rút gọn nghĩa để làm đáp án: lấy 1–2 nghĩa đầu. */
export function shortMeaning(m: string): string {
  const s = m.split(';').map((x) => x.trim()).filter(Boolean).slice(0, 2).join('; ')
  return s.length > 60 ? s.slice(0, 57) + '…' : s
}
