import { useLayoutEffect, useRef } from 'react'

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Scroll-in animation that never leaves content invisible. The element
// renders in its finished state; only if it starts BELOW the fold do we add
// .gx-armed (the start state) before first paint, and remove it once the
// element scrolls into view — CSS transitions do the rest (see index.css,
// "Homepage motion"). Already on screen, no IntersectionObserver, or reduced
// motion → it just shows the finished state.
export function useArmedInView<T extends HTMLElement>(threshold = 0.25) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || reduced() || !('IntersectionObserver' in window)) return
    const r = el.getBoundingClientRect()
    if (r.top < window.innerHeight && r.bottom > 0) return
    el.classList.add('gx-armed')
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { el.classList.remove('gx-armed'); io.disconnect() }
    }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return ref
}

// Counts a number up from zero when it scrolls into view. Renders the real
// value by default, so the figure is correct with no JS or reduced motion.
export function useCountUp(value: number, duration = 1200) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || reduced() || !('IntersectionObserver' in window) || !Number.isFinite(value)) return
    const decimals = Number(el.dataset.decimals || 0)
    const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    const r = el.getBoundingClientRect()
    if (r.top < window.innerHeight && r.bottom > 0) return
    el.textContent = fmt(0)
    let raf = 0
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      io.disconnect()
      const start = performance.now()
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / duration)
        const eased = 1 - Math.pow(1 - p, 3)
        el.textContent = fmt(value * eased)
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [value, duration])
  return ref
}
