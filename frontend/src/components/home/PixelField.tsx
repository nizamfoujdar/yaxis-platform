import { useEffect, useRef } from 'react'

// Ambient "data pixel" field behind the featured band: green squares that
// drift and fade along the left and right edges, keeping the centre clear for
// the headline. Canvas rather than hundreds of DOM nodes; pauses when the
// band is off-screen, and draws a single still frame under reduced motion.
type Px = { x: number; y: number; size: number; base: number; phase: number; speed: number; color: string }

const COLORS = ['#00a055', '#3ccf85', '#1f7a4f', '#bfe8d2']

export default function PixelField() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let px: Px[] = []
    let raf = 0
    let running = false
    let w = 0, h = 0

    // Deterministic layout so the composition is the same on every visit.
    let seed = 7
    const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }

    const layout = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = canvas.clientWidth; h = canvas.clientHeight
      canvas.width = w * dpr; canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      seed = 7
      const grid = 14
      const edge = Math.max(90, w * 0.2)
      px = []
      const count = Math.round((w * h) / 9000)
      for (let k = 0; k < count; k++) {
        const left = rand() < 0.5
        // denser toward the outer edge
        const t = Math.pow(rand(), 1.8)
        const x = left ? t * edge : w - t * edge
        px.push({
          x: Math.round(x / grid) * grid,
          y: Math.round((rand() * h) / grid) * grid,
          size: [6, 10, 12, 18, 26][Math.floor(rand() * 5)],
          base: 0.15 + rand() * 0.6,
          phase: rand() * Math.PI * 2,
          speed: 0.15 + rand() * 0.35,
          color: COLORS[Math.floor(rand() * COLORS.length)],
        })
      }
    }

    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h)
      for (const p of px) {
        const tw = reduce ? 1 : 0.55 + 0.45 * Math.sin(time / 1400 * p.speed * 3 + p.phase)
        const y = reduce ? p.y : (p.y - (time / 1000) * p.speed * 8) % (h + 30)
        ctx.globalAlpha = p.base * tw
        ctx.fillStyle = p.color
        ctx.fillRect(p.x, y < -30 ? y + h + 30 : y, p.size, p.size)
      }
      ctx.globalAlpha = 1
    }

    const loop = (t: number) => { draw(t); if (running) raf = requestAnimationFrame(loop) }
    const start = () => { if (!running && !reduce) { running = true; raf = requestAnimationFrame(loop) } }
    const stop = () => { running = false; cancelAnimationFrame(raf) }

    layout(); draw(0)
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()))
    io.observe(canvas)
    const ro = new ResizeObserver(() => { layout(); draw(performance.now()) })
    ro.observe(canvas)
    return () => { stop(); io.disconnect(); ro.disconnect() }
  }, [])

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" aria-hidden="true" />
}
