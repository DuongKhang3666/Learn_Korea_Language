import { useEffect, useRef } from 'preact/hooks'
import { penWidth, type Pt, type Stroke } from '../data/strokes'

/** Hoạt ảnh thứ tự nét và bảng tự viết. Hệ toạ độ 1024×1024, mỗi nét là một đường gấp khúc. */

const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y)
const length = (pts: Pt[]) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0)

function resample(points: Pt[], n = 16): Pt[] {
  const total = length(points)
  if (points.length < 2 || total === 0) return Array.from({ length: n }, () => points[0] ?? { x: 0, y: 0 })
  return Array.from({ length: n }, (_, i) => partial(points, i / (n - 1)).at(-1)!)
}

/** Phần nét từ đầu đến vị trí `t` (0..1) tính theo chiều dài. */
function partial(pts: Pt[], t: number): Pt[] {
  const target = length(pts) * t
  const out = [pts[0]]
  let acc = 0
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i])
    if (acc + d >= target) {
      const k = d === 0 ? 0 : (target - acc) / d
      out.push({ x: pts[i - 1].x + k * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + k * (pts[i].y - pts[i - 1].y) })
      return out
    }
    acc += d
    out.push(pts[i])
  }
  return out
}

/** So nét người học vẽ với nét mẫu. Hangul có nhiều nét ngắn nằm sát nhau nên sai số cho phép tính theo độ dài nét. */
export function strokeMatches(user: Pt[], model: Stroke): boolean {
  if (user.length < 2) return false
  const len = length(model)
  const a = resample(user)
  // Đo trên đường đã lấy mẫu lại để tay run không làm nét dài giả.
  const drawn = length(a)
  if (drawn < len * 0.4 || drawn > Math.max(len * 2.2, 260)) return false
  const near = Math.max(90, Math.min(170, len * 0.35))
  const closed = dist(model[0], model[model.length - 1]) < 5
  const b = resample(model)
  if (closed) {
    // ㅇ: bắt đầu ở đâu, chiều nào cũng được, miễn là khép kín và đúng chỗ.
    const gap = Math.min(...a.slice(-3).map((p) => dist(a[0], p)))
    const cover = b.every((p) => Math.min(...a.map((q) => dist(p, q))) < near)
    return cover && gap < Math.max(110, len * 0.18)
  }
  const avg = a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length
  const dot = (a.at(-1)!.x - a[0].x) * (b.at(-1)!.x - b[0].x) + (a.at(-1)!.y - a[0].y) * (b.at(-1)!.y - b[0].y)
  return avg < near && dist(a[0], b[0]) < near * 1.4 && dist(a.at(-1)!, b.at(-1)!) < near * 1.4 && dot > 0
}

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#000'
const colors = () => ({
  ink: cssVar('--on-bg'), outline: cssVar('--stroke-outline'), grid: cssVar('--stroke-grid'),
  hint: cssVar('--stroke-hint'), user: cssVar('--stroke-user'),
})

/** Chuẩn bị canvas theo mật độ điểm ảnh, xoá và vẽ ô kẻ. */
function begin(canvas: HTMLCanvasElement, gridColor: string) {
  const w = canvas.clientWidth
  const dpr = window.devicePixelRatio || 1
  const px = Math.round(w * dpr)
  if (canvas.width !== px) { canvas.width = px; canvas.height = px }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const s = px / 1024
  ctx.setTransform(s, 0, 0, s, 0, 0)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = gridColor
  ctx.lineWidth = 3
  ctx.strokeRect(1, 1, 1022, 1022)
  ctx.save()
  ctx.setLineDash([24, 20])
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(512, 0); ctx.lineTo(512, 1024); ctx.moveTo(0, 512); ctx.lineTo(1024, 512)
  ctx.stroke()
  ctx.restore()
  return ctx
}

function line(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, width: number) {
  if (pts.length < 2) return
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.stroke()
}

/** Số thứ tự ở đầu nét. */
function badge(ctx: CanvasRenderingContext2D, p: Pt, n: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(p.x, p.y, 30, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = cssVar('--bg')
  ctx.font = '600 40px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(n), p.x, p.y + 2)
}

/** Hoạt ảnh thứ tự nét. Đổi `playKey` để phát lại. */
export function StrokeAnimation({ strokes, playKey }: { strokes: Stroke[]; playKey: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const c = colors()
    const pen = penWidth(strokes)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let current = still ? strokes.length : 0
    let started = performance.now()
    const duration = (i: number) => Math.min(1000, 260 + length(strokes[i]) * 0.7)
    const frame = (now: number) => {
      const ctx = begin(canvas, c.grid)
      strokes.forEach((s) => line(ctx, s, c.outline, pen))
      strokes.slice(0, current).forEach((s) => line(ctx, s, c.ink, pen))
      if (current < strokes.length) {
        const t = Math.min(1, (now - started) / duration(current))
        line(ctx, partial(strokes[current], t), c.ink, pen)
        badge(ctx, strokes[current][0], current + 1, c.hint)
        if (now - started >= duration(current) + 160) { current++; started = now }
        raf = requestAnimationFrame(frame)
      } else strokes.forEach((s, i) => badge(ctx, s[0], i + 1, c.hint))
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [strokes, playKey])
  return <canvas ref={ref} class="stroke-canvas" role="img" aria-label="Hoạt ảnh thứ tự nét" />
}

/** Bảng luyện viết: vẽ từng nét theo đúng thứ tự. Sai 3 lần ở một nét thì nét đó được gợi ý. */
export function StrokeQuiz({ strokes, resetKey, showOutline, onProgress }: {
  strokes: Stroke[]; resetKey: number; showOutline: boolean; onProgress: (done: number, mistakes: number) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const s = useRef({ done: 0, mistakes: 0, misses: 0, drawing: [] as Pt[], hint: false, pointer: -1 })
  const pen = penWidth(strokes)

  const draw = () => {
    const canvas = ref.current
    if (!canvas) return
    const c = colors()
    const ctx = begin(canvas, c.grid)
    const st = s.current
    if (showOutline) strokes.forEach((x) => line(ctx, x, c.outline, pen))
    strokes.slice(0, st.done).forEach((x) => line(ctx, x, c.ink, pen))
    if (st.hint && st.done < strokes.length) {
      line(ctx, strokes[st.done], c.hint, pen)
      badge(ctx, strokes[st.done][0], st.done + 1, c.ink)
    }
    line(ctx, st.drawing, c.user, pen * 0.8)
  }

  useEffect(() => {
    s.current = { done: 0, mistakes: 0, misses: 0, drawing: [], hint: false, pointer: -1 }
    onProgress(0, 0)
    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [strokes, resetKey])
  useEffect(draw, [showOutline])

  const pos = (e: PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect()
    const k = 1024 / r.width
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }
  }
  const down = (e: PointerEvent) => {
    e.preventDefault()
    ref.current!.setPointerCapture(e.pointerId)
    s.current.pointer = e.pointerId
    s.current.drawing = [pos(e)]
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== s.current.pointer) return
    s.current.drawing.push(pos(e))
    draw()
  }
  const up = (e: PointerEvent) => {
    const st = s.current
    if (e.pointerId !== st.pointer) return
    st.pointer = -1
    if (st.done < strokes.length && st.drawing.length > 1) {
      if (strokeMatches(st.drawing, strokes[st.done])) {
        st.done++
        st.misses = 0
      } else {
        st.mistakes++
        if (++st.misses >= 3) {
          st.hint = true
          setTimeout(() => { st.hint = false; draw() }, 1100)
        }
      }
      onProgress(st.done, st.mistakes)
    }
    st.drawing = []
    draw()
  }

  return (
    <canvas ref={ref} class="stroke-canvas drawable" aria-label="Bảng viết chữ"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
  )
}
