import { signal } from '@preact/signals'
import { isNative } from './platform'
import { settings } from './settings'

/**
 * Phát âm bằng giọng đọc có sẵn của máy.
 * Web / iPhone: Web Speech API (giọng "Yuna" có sẵn, chạy offline).
 * App Android: plugin TextToSpeech, vì WebView Android không có speechSynthesis.
 */

export type TtsStatus = 'loading' | 'ready' | 'missing' | 'unavailable'
export const ttsStatus = signal<TtsStatus>('loading')
/** Máy đọc được tiếng Hàn (đang tìm giọng thì cứ coi là được). */
export const canSpeak = () => ttsStatus.value === 'ready' || ttsStatus.value === 'loading'
export const ttsVoiceName = signal('')
/** Các giọng tiếng Hàn có trên máy (để chọn trong Cài đặt, chỉ bản web). */
export const voiceList = signal<{ name: string; label: string }[]>([])

const LANG = 'ko-KR'
const synth: SpeechSynthesis | undefined = !isNative && typeof window !== 'undefined' ? window.speechSynthesis : undefined
let voice: SpeechSynthesisVoice | null = null

const isKorean = (v: SpeechSynthesisVoice) => /^ko([-_]|$)/i.test(v.lang)
function score(v: SpeechSynthesisVoice): number {
  let s = 1
  if (v.localService) s += 3 // ưu tiên giọng chạy offline
  if (/yuna|sunhi|google|premium|enhanced|natural/i.test(v.name)) s += 1
  return s
}
const label = (v: SpeechSynthesisVoice) => `${v.name}${v.localService ? '' : ' (cần mạng)'}`
const koreanVoices = () => (synth?.getVoices() ?? []).filter(isKorean).sort((a, b) => score(b) - score(a))

/** Chọn giọng (gọi lại sau khi đổi cài đặt). */
export function refreshVoice() {
  if (!synth || synth.getVoices().length === 0) return
  const list = koreanVoices()
  voiceList.value = list.map((v) => ({ name: v.name, label: label(v) }))
  voice = list.find((v) => v.name === settings.value.ttsVoice) ?? list[0] ?? null
  ttsVoiceName.value = voice ? label(voice) : ''
  ttsStatus.value = voice ? 'ready' : 'missing'
}

// Plugin của Capacitor là một Proxy: trả thẳng từ hàm async sẽ bị hiểu nhầm là Promise, nên bọc trong đối tượng.
const plugin = () => import('@capacitor-community/text-to-speech')

async function initNative() {
  try {
    const { TextToSpeech } = await plugin()
    const { languages } = await TextToSpeech.getSupportedLanguages()
    const ok = languages.some((l) => l.toLowerCase().startsWith('ko'))
    ttsStatus.value = ok ? 'ready' : 'missing'
    ttsVoiceName.value = ok ? 'giọng đọc của máy' : ''
  } catch {
    ttsStatus.value = 'unavailable'
  }
}

export function initTts() {
  if (isNative) { void initNative(); return }
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
    ttsStatus.value = 'unavailable'
    return
  }
  refreshVoice()
  synth.addEventListener?.('voiceschanged', refreshVoice)
  // Một số trình duyệt nạp danh sách giọng chậm và không báo sự kiện.
  setTimeout(() => { if (ttsStatus.value === 'loading') { refreshVoice(); if (ttsStatus.value === 'loading') ttsStatus.value = 'missing' } }, 2500)
}

// ---------------------------------------------------------------- đọc một loạt câu

interface Line { text: string; rate: number; pitch?: number; voice?: SpeechSynthesisVoice | null }

/** Mỗi lần đọc mới tăng số này; lượt đọc cũ thấy số đổi thì dừng. */
let turn = 0

async function playNative(lines: Line[]) {
  const mine = ++turn
  const { TextToSpeech } = await plugin()
  await TextToSpeech.stop().catch(() => {})
  for (const l of lines) {
    if (mine !== turn) return
    await TextToSpeech.speak({ text: l.text, lang: LANG, rate: l.rate, pitch: l.pitch ?? 1, category: 'playback' }).catch(() => {})
  }
}

function playWeb(lines: Line[]) {
  if (!synth) return
  if (ttsStatus.value === 'loading') refreshVoice()
  if (synth.speaking || synth.pending) synth.cancel()
  synth.resume() // Safari đôi khi kẹt ở trạng thái tạm dừng sau khi chuyển app
  lines.forEach((l, i) => {
    const u = new SpeechSynthesisUtterance(l.text)
    const v = l.voice ?? voice
    u.lang = v?.lang ?? LANG
    if (v) u.voice = v
    u.rate = l.rate
    u.pitch = l.pitch ?? 1
    // Đọc được rồi thì không cần mở khoá nữa (tránh đọc lại khi chạm lần đầu).
    if (i === 0) u.onstart = () => { unlocked = true; pending = null }
    synth.speak(u)
  })
}

/**
 * Safari (iPhone/iPad) chỉ cho đọc sau khi người dùng chạm vào trang. Lần tự phát âm
 * trước đó bị bỏ qua im lặng, nên giữ lại câu đó và đọc ngay ở lần chạm đầu tiên.
 */
let unlocked = isNative
let pending: { lines: Line[]; at: number } | null = null
const UNLOCK_EVENTS = ['touchend', 'click', 'keydown'] as const

function unlock() {
  if (unlocked || !synth) return
  unlocked = true
  for (const ev of UNLOCK_EVENTS) window.removeEventListener(ev, unlock, true)
  const p = pending
  pending = null
  if (p && Date.now() - p.at < 15_000) return playWeb(p.lines)
  // Câu rỗng, tắt tiếng: chỉ để Safari mở khoá giọng đọc.
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  synth.speak(u)
}
if (synth) for (const ev of UNLOCK_EVENTS) window.addEventListener(ev, unlock, { capture: true, passive: true })

function play(lines: Line[]) {
  if (!lines.length) return
  if (isNative) { void playNative(lines); return }
  if (!unlocked) pending = { lines, at: Date.now() }
  playWeb(lines)
}

export function stopSpeaking() {
  turn++
  pending = null
  if (isNative) void plugin().then(({ TextToSpeech }) => TextToSpeech.stop()).catch(() => {})
  else if (synth && (synth.speaking || synth.pending)) synth.cancel()
}

export function speak(text: string, slow = false) {
  if (!text.trim()) return
  const rate = settings.value.ttsRate
  if (!slow) return play([{ text, rate }])
  // Đọc chậm: tách theo dấu câu, mỗi vế một lượt để có quãng nghỉ giữa các cụm.
  const parts = text.split(/(?<=[,.!?;:…])\s+/).map((p) => p.trim()).filter(Boolean)
  play(parts.map((p) => ({ text: p, rate: rate * 0.65 })))
}

/** Đọc hội thoại: mỗi người nói một giọng (nếu máy có nhiều giọng tiếng Hàn), không thì đổi cao độ. */
export function speakDialogue(lines: [string, string][]) {
  const voices = koreanVoices()
  const speakers = [...new Set(lines.map(([s]) => s))]
  const pitches = [1, 0.75, 1.25, 0.9]
  play(lines.filter(([, t]) => t.trim()).map(([s, text]) => {
    const i = Math.max(0, speakers.indexOf(s))
    const own = voices.length > 1 && i < voices.length
    return { text, rate: settings.value.ttsRate, pitch: own ? 1 : pitches[i % pitches.length], voice: own ? voices[i] : null }
  }))
}
