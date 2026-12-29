// Small scroll-animation helpers. No animation library: an IntersectionObserver
// for reveals, and a CSS variable driven by scroll position for everything else.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

import { cn } from "@/lib/utils"

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** True once the element has scrolled into view. */
export function useInView<T extends Element>(threshold = 0.2) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { threshold }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [threshold])
  return [ref, seen] as const
}

/**
 * Writes how far the reader has scrolled through a tall element (0 to 1) into
 * its `--p` custom property, without re-rendering React on every frame.
 * "pin" measures while the element fills the screen; "pass" from the moment it
 * enters at the bottom until it has left at the top.
 */
export function useScrollProgress<T extends HTMLElement>(mode: "pin" | "pass" = "pin", onChange?: (p: number) => void) {
  const ref = useRef<T>(null)
  const callback = useRef(onChange)
  useEffect(() => {
    callback.current = onChange
  })
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const element = ref.current
      if (!element) return
      const box = element.getBoundingClientRect()
      const view = window.innerHeight
      const raw = mode === "pin" ? -box.top / Math.max(1, box.height - view) : (view - box.top) / (view + box.height)
      const p = Math.min(1, Math.max(0, raw))
      element.style.setProperty("--p", p.toFixed(4))
      callback.current?.(p)
    }
    const schedule = () => {
      frame ||= requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [mode])
  return ref
}

/** Fades and slides its children in when they reach the screen. */
export function Reveal({
  from = "up",
  delay = 0,
  className,
  children,
}: {
  from?: "up" | "left" | "right" | "zoom"
  delay?: number
  className?: string
  children: ReactNode
}) {
  const [ref, seen] = useInView<HTMLDivElement>(0.15)
  return (
    <div
      ref={ref}
      className={cn("reveal", className)}
      data-from={from}
      data-seen={seen}
      style={{ "--delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  )
}

/** Counts up to `to` the first time it is seen. */
export function CountUp({ to, duration = 1400 }: { to: number; duration?: number }) {
  const [ref, seen] = useInView<HTMLSpanElement>(0.6)
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!seen) return
    let frame = 0
    const start = performance.now()
    const still = reducedMotion()
    const step = (now: number) => {
      const t = still ? 1 : Math.min(1, (now - start) / duration)
      setValue(Math.round(to * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [seen, to, duration])
  return <span ref={ref}>{value}</span>
}

/**
 * The "antigravity" field: small capsules from the Hujii mark drift upwards and
 * move away from the pointer.
 */
export function AntiGravity({ className, count = 70 }: { className?: string; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return

    const pointer = { x: -999, y: -999 }
    const still = reducedMotion()
    let width = 0
    let height = 0
    let frame = 0
    let colours: string[] = []

    const bits = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: 2 + Math.random() * 4,
      speed: 0.15 + Math.random() * 0.55,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.01,
      colour: Math.floor(Math.random() * 3),
      pushX: 0,
      pushY: 0,
    }))

    const readColours = () => {
      const style = getComputedStyle(document.documentElement)
      colours = ["--primary", "--ring", "--brand"].map((name) => style.getPropertyValue(name).trim())
    }
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      if (still) draw()
    }
    const draw = () => {
      context.clearRect(0, 0, width, height)
      context.lineCap = "round"
      for (const bit of bits) {
        if (!still) {
          bit.y -= bit.speed / Math.max(height, 1)
          bit.angle += bit.spin
          if (bit.y < -0.05) {
            bit.y = 1.05
            bit.x = Math.random()
          }
        }
        const x = bit.x * width
        const y = bit.y * height
        const dx = x + bit.pushX - pointer.x
        const dy = y + bit.pushY - pointer.y
        const distance = Math.hypot(dx, dy)
        if (distance < 120 && distance > 0) {
          bit.pushX += (dx / distance) * (120 - distance) * 0.06
          bit.pushY += (dy / distance) * (120 - distance) * 0.06
        }
        bit.pushX *= 0.94
        bit.pushY *= 0.94

        const half = bit.size
        const cos = Math.cos(bit.angle) * half
        const sin = Math.sin(bit.angle) * half
        context.strokeStyle = colours[bit.colour]
        context.globalAlpha = 0.45
        context.lineWidth = bit.size
        context.beginPath()
        context.moveTo(x + bit.pushX - cos, y + bit.pushY - sin)
        context.lineTo(x + bit.pushX + cos, y + bit.pushY + sin)
        context.stroke()
      }
    }
    const loop = () => {
      draw()
      frame = requestAnimationFrame(loop)
    }
    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      pointer.x = event.clientX - box.left
      pointer.y = event.clientY - box.top
    }

    readColours()
    resize()
    // Follow theme changes.
    const themes = new MutationObserver(() => {
      readColours()
      if (still) draw()
    })
    themes.observe(document.documentElement, { attributes: true })
    const sizes = new ResizeObserver(resize)
    sizes.observe(canvas)
    // Only animate while on screen.
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      if (entry.isIntersecting && !still) loop()
    })
    visibility.observe(canvas)
    window.addEventListener("pointermove", move)

    return () => {
      cancelAnimationFrame(frame)
      themes.disconnect()
      sizes.disconnect()
      visibility.disconnect()
      window.removeEventListener("pointermove", move)
    }
  }, [count])

  return <canvas ref={ref} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 size-full", className)} />
}
