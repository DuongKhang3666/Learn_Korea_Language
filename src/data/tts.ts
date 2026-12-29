import { signal } from '@preact/signals'
import { audioReady, clipsOf, hasAudio, initAudio } from './audio'
import { isNative } from './platform'
import { settings } from './settings'

/**
 * Phát âm. Ưu tiên kho âm thanh thu sẵn của app (audio.ts); câu nào kho không có thì dùng giọng đọc của máy:
 * Web / iPhone qua Web Speech API (giọng "Yuna"), app Android qua plugin TextToSpeech
 * vì WebView Android không có speechSynthesis.
 */

export type TtsStatus = 'loading' | 'ready' | 'missing' | 'unavailable'
export const ttsStatus = signal<TtsStatus>('loading')
/** Máy có giọng tiếng Hàn (đang tìm giọng thì cứ coi là có). */
const deviceVoice = () => ttsStatus.value === 'ready' || ttsStatus.value === 'loading'
/** Nghe được mọi câu này ngay bây giờ. Không đưa câu nào: chỉ hỏi app có phát được tiếng không. */
export const canSpeak = (...texts: string[]) => deviceVoice() || (audioReady() && texts.every(hasAudio))
/** Người học chọn giọng của máy trong Cài đặt thì không dùng kho âm thanh. */
const useClips = () => !settings.value.ttsVoice || !deviceVoice()
/** Lời báo khi không phát được tiếng, để màn hình hiện lên cho người học. */
export const soundNotice = signal('')
export const ttsVoiceName = signal('')
/** Các giọng tiếng Hàn có trên máy (để chọn trong Cài đặt, chỉ bản web). */
export const voiceList = signal<{ name: string; label: string }[]>([])

/** Câu đang được đọc (rỗng = im lặng), để nút loa hiện sóng âm. */
export const speaking = signal('')
/** Đang đọc tới câu thứ mấy của lượt đọc (-1 = im lặng), để tô sáng câu đó. */
export const spokenLine = signal(-1)
let guard = 0
function setSpeaking(key: string, lines: Line[] = []) {
  speaking.value = key
  spokenLine.value = key ? 0 : -1
  clearTimeout(guard)
  // Phòng khi máy không báo đọc xong: tự tắt sau thời gian đọc ước tính.
  const chars = lines.reduce((n, l) => n + l.text.length / l.rate, 0)
  if (key) guard = window.setTimeout(() => { speaking.value = ''; spokenLine.value = -1 }, 3000 + chars * 350)
}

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
  void initAudio()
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

/** Âm thanh thu sẵn đã đọc ở tốc độ này (SPEED trong tools/audio/make.py). */
const CLIP_RATE = 0.9
/** Dùng mãi một thẻ audio: iPhone chỉ cho phát tự động trên thẻ đã từng phát trong lúc chạm. */
const player = typeof Audio === 'undefined' ? null : new Audio()
/** Kết thúc lượt phát đang chờ (khi bị câu khác chen ngang). */
let endClip: () => void = () => {}

function playClip(blob: Blob, rate: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (!player) { resolve(false); return }
    const url = URL.createObjectURL(blob)
    const finish = (ok: boolean) => {
      player.onended = player.onerror = null
      URL.revokeObjectURL(url)
      endClip = () => {}
      resolve(ok)
    }
    endClip = () => finish(true)
    player.onended = () => finish(true)
    player.onerror = () => finish(false)
    player.src = url
    player.defaultPlaybackRate = player.playbackRate = Math.min(2, Math.max(0.5, rate / CLIP_RATE))
    // Phát được rồi thì không cần giữ lại để đọc ở lần chạm đầu tiên.
    player.play().then(() => { pending = null }, () => finish(false))
  })
}

/** Đọc một câu bằng giọng của máy, xong mới trả về. */
async function speakDevice(l: Line): Promise<void> {
  if (isNative) {
    const { TextToSpeech } = await plugin()
    await TextToSpeech.speak({ text: l.text, lang: LANG, rate: l.rate, pitch: l.pitch ?? 1, category: 'playback' }).catch(() => {})
    return
  }
  if (!synth) return
  if (ttsStatus.value === 'loading') refreshVoice()
  synth.resume() // Safari đôi khi kẹt ở trạng thái tạm dừng sau khi chuyển app
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(l.text)
    const v = l.voice ?? voice
    u.lang = v?.lang ?? LANG
    if (v) u.voice = v
    u.rate = l.rate
    u.pitch = l.pitch ?? 1
    u.onstart = () => { pending = null }
    u.onend = u.onerror = () => resolve()
    synth.speak(u)
  })
}

function hush() {
  endClip()
  player?.pause()
  if (isNative) void plugin().then(({ TextToSpeech }) => TextToSpeech.stop()).catch(() => {})
  else if (synth && (synth.speaking || synth.pending)) synth.cancel()
}

async function run(lines: Line[], key: string) {
  const mine = ++turn
  hush()
  setSpeaking(key, lines)
  const clips = useClips()
  // Lấy trước âm thanh của cả lượt để các câu nối nhau không bị ngắt.
  const ready = lines.map((l) => (clips ? clipsOf(l.text).catch(() => []) : Promise.resolve([])))
  let heard = false
  for (let i = 0; i < lines.length; i++) {
    const blobs = await ready[i]
    if (mine !== turn) return
    spokenLine.value = i
    let ok = blobs.length > 0
    for (const b of blobs) {
      ok = (await playClip(b, lines[i].rate)) && ok
      if (mine !== turn) return
    }
    if (!ok && deviceVoice()) { await speakDevice(lines[i]); ok = true }
    if (mine !== turn) return
    heard ||= ok
    if (i < lines.length - 1) await new Promise((r) => setTimeout(r, 180))
    if (mine !== turn) return
  }
  setSpeaking('')
  // Trình duyệt chặn phát tự động (chưa chạm vào trang) thì không phải lỗi thiếu âm thanh.
  if (!heard && unlocked) soundNotice.value = navigator.onLine === false
    ? 'Chưa tải âm thanh của câu này. Khi có mạng, vào Cài đặt → Âm thanh offline để tải.'
    : clips && lines.some((l) => hasAudio(l.text)) ? 'Không tải được âm thanh. Kiểm tra mạng rồi bấm lại.'
      : 'Câu này chưa có âm thanh, và máy chưa có giọng đọc tiếng Hàn.'
}

/**
 * Trình duyệt (nhất là Safari trên iPhone) chỉ cho phát tiếng sau khi người dùng chạm vào trang. Lần tự
 * phát âm trước đó bị bỏ qua im lặng, nên giữ lại câu đó và đọc ngay ở lần chạm đầu tiên.
 */
let unlocked = isNative
let pending: { lines: Line[]; key: string; at: number } | null = null
const UNLOCK_EVENTS = ['touchend', 'click', 'keydown'] as const
/** 0,05 giây im lặng (wav 8 kHz, 8 bit), chỉ để mở khoá thẻ audio. */
const silence = () => `data:audio/wav;base64,${btoa(`RIFF\xb4\x01\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x40\x1f\0\0\x40\x1f\0\0\x01\0\x08\0data\x90\x01\0\0${'\x80'.repeat(400)}`)}`

function unlock() {
  if (unlocked) return
  unlocked = true
  for (const ev of UNLOCK_EVENTS) window.removeEventListener(ev, unlock, true)
  if (player) { player.src = silence(); player.play().catch(() => {}) }
  if (synth) {
    // Câu rỗng, tắt tiếng: để Safari mở khoá cả giọng đọc của máy.
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    synth.speak(u)
  }
  const p = pending
  pending = null
  if (p && Date.now() - p.at < 15_000) void run(p.lines, p.key)
}
if (!isNative && typeof window !== 'undefined') for (const ev of UNLOCK_EVENTS) window.addEventListener(ev, unlock, { capture: true, passive: true })

function play(lines: Line[], key: string) {
  if (!lines.length) return
  if (!unlocked) pending = { lines, key, at: Date.now() }
  void run(lines, key)
}

export function stopSpeaking() {
  turn++
  pending = null
  setSpeaking('')
  hush()
}

export function speak(text: string, slow = false) {
  if (!text.trim()) return
  const rate = settings.value.ttsRate
  // Kho âm thanh chỉ có cả câu nên đọc chậm thì phát chậm lại.
  if (!slow || (useClips() && hasAudio(text))) return play([{ text, rate: slow ? rate * 0.7 : rate }], text)
  // Đọc chậm: tách theo dấu câu, mỗi vế một lượt để có quãng nghỉ giữa các cụm.
  const parts = text.split(/(?<=[,.!?;:…])\s+/).map((p) => p.trim()).filter(Boolean)
  play(parts.map((p) => ({ text: p, rate: rate * 0.65 })), text)
}

/** Khoá của một đoạn hội thoại trong `speaking`. */
export const dialogueKey = (lines: [string, string][]) => lines.map(([, t]) => t).join('\n')

/** Đọc hội thoại: mỗi người nói một giọng (nếu máy có nhiều giọng tiếng Hàn), không thì đổi cao độ. */
export function speakDialogue(lines: [string, string][]) {
  const voices = koreanVoices()
  const speakers = [...new Set(lines.map(([s]) => s))]
  const pitches = [1, 0.75, 1.25, 0.9]
  play(lines.filter(([, t]) => t.trim()).map(([s, text]) => {
    const i = Math.max(0, speakers.indexOf(s))
    const own = voices.length > 1 && i < voices.length
    return { text, rate: settings.value.ttsRate, pitch: own ? 1 : pitches[i % pitches.length], voice: own ? voices[i] : null }
  }), dialogueKey(lines))
}
