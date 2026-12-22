import { settings } from './settings'

/** Âm báo đúng / sai (tạo bằng Web Audio, không cần file) và rung nhẹ trên máy hỗ trợ. */

let ctx: AudioContext | null = null

function tone(freq: number, at: number, length: number, volume: number, type: OscillatorType = 'sine') {
  if (!ctx) return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume, t + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length)
}

function play(notes: () => void, vibration: number | number[]) {
  if (!settings.value.soundFx) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    notes()
  } catch { /* máy không hỗ trợ Web Audio */ }
  try { navigator.vibrate?.(vibration) } catch { /* bỏ qua */ }
}

export const answerFeedback = (ok: boolean) => (ok
  ? play(() => { tone(660, 0, 0.16, 0.12); tone(990, 0.09, 0.22, 0.12) }, 15)
  : play(() => { tone(196, 0, 0.26, 0.12, 'triangle') }, [30, 50, 30]))

export const finishFeedback = () =>
  play(() => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.3, 0.1)) }, [20, 40, 20])
