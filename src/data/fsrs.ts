/**
 * FSRS-5 — bản chuyển từ app Android (srs/Fsrs.kt), giữ nguyên tham số và hành vi
 * để tiến độ chuyển qua lại giữa hai bản bằng file sao lưu vẫn đúng lịch.
 *
 * Đánh giá: 1 = Quên, 2 = Khó, 3 = Được, 4 = Dễ.
 * Trạng thái: 0 = mới, 1 = đang học, 2 = ôn tập, 3 = học lại.
 */

export interface Card {
  key: string
  due: number
  stability: number
  difficulty: number
  reps: number
  lapses: number
  state: number
  step: number
  lastReview: number
  addedAt: number
  suspended: boolean
}

export const DECAY = -0.5
export const FACTOR = 19 / 81
export const MIN_MS = 60_000
export const DAY_MS = 86_400_000
export const STATE_NEW = 0
export const STATE_LEARNING = 1
export const STATE_REVIEW = 2
export const STATE_RELEARNING = 3

const W = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
]
const LEARNING_STEPS = [1, 10]
const RELEARNING_STEPS = [10]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function newCard(key: string, now = Date.now()): Card {
  return { key, due: now, stability: 0, difficulty: 0, reps: 0, lapses: 0, state: 0, step: 0, lastReview: 0, addedAt: now, suspended: false }
}

export class Fsrs {
  constructor(private desiredRetention = 0.9, private maximumInterval = 36500) {}

  retrievability(elapsedDays: number, stability: number) {
    return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY)
  }

  private initStability(r: number) { return Math.max(W[r - 1], 0.1) }
  private initDifficulty(r: number) { return clamp(W[4] - Math.exp(W[5] * (r - 1)) + 1, 1, 10) }

  private nextDifficulty(d: number, r: number) {
    const delta = -W[6] * (r - 3)
    const dPrime = d + (delta * (10 - d)) / 9
    return clamp(W[7] * this.initDifficulty(4) + (1 - W[7]) * dPrime, 1, 10)
  }

  private recallStability(d: number, s: number, r: number, rating: number) {
    const hard = rating === 2 ? W[15] : 1
    const easy = rating === 4 ? W[16] : 1
    return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hard * easy)
  }

  private forgetStability(d: number, s: number, r: number) {
    return Math.min(W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]), s)
  }

  private shortTermStability(s: number, rating: number) {
    return s * Math.exp(W[17] * (rating - 3 + W[18]))
  }

  intervalDays(stability: number) {
    const i = (stability / FACTOR) * (Math.pow(this.desiredRetention, 1 / DECAY) - 1)
    return clamp(Math.round(i), 1, this.maximumInterval)
  }

  /** Trạng thái mới của thẻ sau khi chọn `rating` tại thời điểm `now`. */
  review(card: Card, rating: number, now: number): { card: Card; scheduledDays: number } {
    const elapsedDays = card.lastReview > 0 ? (now - card.lastReview) / DAY_MS : 0
    let s = card.stability
    let d = card.difficulty
    let state = card.state
    let step = card.step
    let lapses = card.lapses
    let due: number

    if (state === STATE_NEW) {
      s = this.initStability(rating)
      d = this.initDifficulty(rating)
      state = STATE_LEARNING
      step = 0
    } else {
      const r = s > 0 ? this.retrievability(elapsedDays, s) : 1
      d = this.nextDifficulty(d, rating)
      if (elapsedDays < 1) s = this.shortTermStability(s, rating)
      else if (rating === 1) s = this.forgetStability(d, s, r)
      else s = this.recallStability(d, s, r, rating)
    }
    s = Math.max(s, 0.01)

    const graduate = () => {
      state = STATE_REVIEW
      step = 0
      return now + this.intervalDays(s) * DAY_MS
    }

    if (state === STATE_LEARNING || state === STATE_RELEARNING) {
      const steps = state === STATE_LEARNING ? LEARNING_STEPS : RELEARNING_STEPS
      if (rating === 1) {
        step = 0
        due = now + steps[0] * MIN_MS
      } else if (rating === 2) {
        const cur = steps[clamp(step, 0, steps.length - 1)]
        const next = steps[step + 1] ?? Math.floor((cur * 3) / 2)
        due = now + Math.floor((cur + next) / 2) * MIN_MS
      } else if (rating === 3) {
        if (step + 1 < steps.length) {
          step += 1
          due = now + steps[step] * MIN_MS
        } else due = graduate()
      } else due = graduate()
    } else if (rating === 1) {
      lapses += 1
      state = STATE_RELEARNING
      step = 0
      due = now + RELEARNING_STEPS[0] * MIN_MS
    } else {
      due = now + this.intervalDays(s) * DAY_MS
    }

    const updated: Card = { ...card, due, stability: s, difficulty: d, reps: card.reps + 1, lapses, state, step, lastReview: now }
    return { card: updated, scheduledDays: (due - now) / DAY_MS }
  }

  /** Khoảng thời gian cho cả 4 nút, để hiện trên nút bấm. */
  preview(card: Card, now: number): number[] {
    return [1, 2, 3, 4].map((r) => this.review(card, r, now).card.due - now)
  }
}

/** "1 phút", "10 phút", "3 ngày", "2 tháng", "1,5 năm". */
export function formatInterval(ms: number): string {
  const minutes = Math.floor(ms / MIN_MS)
  const days = ms / DAY_MS
  if (minutes < 60) return `${Math.max(1, minutes)} phút`
  if (days < 1) return `${Math.floor(minutes / 60)} giờ`
  if (days < 30) return `${Math.round(days)} ngày`
  if (days < 365) return `${Math.round(days / 30)} tháng`
  return `${(days / 365).toFixed(1).replace('.', ',')} năm`
}
