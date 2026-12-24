import { useEffect, useRef } from 'react'

/**
 * Aircraft in formation, flying straight on in one direction. Their smoke is left behind: every
 * puff stays where it came out, spreads, drifts a little and fades, as it does in the air.
 */

/** Seen from the side and a little below, nose to the right, about 30 long. */
const BODY = 'M16 0C12-2 7-2.6 2-2.6L-9-2.2-14-8H-17L-14.5-1.2-16 0-14.5 1.2-9 2.2 2 2.6C7 2.6 12 2 16 0Z'
const WING = 'M5 .6-5 10.5H-8.5L-4.5.6Z'
const FAR_WING = 'M4-1.6-2-7.5H-4.5L-3-1.6Z'
const CANOPY = 'M9-2.2Q5.5-4.2 2-2.5Z'

/** Smoke, and the place in the formation: along the way and across it. */
const JETS = [
  { smoke: [255, 122, 24], along: -30, across: -30 },
  { smoke: [255, 255, 255], along: 0, across: 0 },
  { smoke: [24, 150, 62], along: -30, across: 30 }
] as const

const FRAME_MS = 1000 / 40

interface Puff {
  x: number
  y: number
  born: number
  turn: number
  grow: number
  driftX: number
  driftY: number
  kind: number
}

function smoke([r, g, b]: readonly number[]): HTMLCanvasElement {
  const image = document.createElement('canvas')
  image.width = image.height = 64
  const paint = image.getContext('2d')!
  // A few soft lumps rather than one round dot, so that the trail billows.
  for (const [x, y, radius, alpha] of [[32, 32, 26, 0.5], [23, 26, 17, 0.45], [42, 27, 16, 0.4], [30, 42, 17, 0.42], [40, 40, 14, 0.35]]) {
    const glow = paint.createRadialGradient(x, y, 0, x, y, radius)
    glow.addColorStop(0, `rgba(${r},${g},${b},${alpha})`)
    glow.addColorStop(1, `rgba(${r},${g},${b},0)`)
    paint.fillStyle = glow
    paint.fillRect(0, 0, 64, 64)
  }
  // White smoke needs a little shade to show on a light page.
  if (r + g + b > 700) {
    paint.globalCompositeOperation = 'source-atop'
    const shade = paint.createLinearGradient(0, 12, 0, 56)
    shade.addColorStop(0, 'rgba(255,255,255,0)')
    shade.addColorStop(1, 'rgba(120,138,165,0.55)')
    paint.fillStyle = shade
    paint.fillRect(0, 0, 64, 64)
  }
  return image
}

export interface FlightPlan {
  /** Where the leader comes in and goes out, as shares of the width and height. */
  from: [number, number]
  to: [number, number]
  /** Size of the aircraft. */
  scale: number
  /** Pixels a second. */
  speed: number
  /** How long the smoke hangs in the air, and the wait before they come again, in seconds. */
  hang: number
  pause: number
}

export function FlyPast({ plan, className }: { plan: FlightPlan; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const { from, to, scale, speed, hang, pause } = plan
    const gap = 3.7 * scale
    const clouds = JETS.map(({ smoke: color }) => smoke(color))
    const [body, wing, farWing, canopy] = [BODY, WING, FAR_WING, CANOPY].map((shape) => new Path2D(shape))
    let [width, height] = [0, 0]
    const measure = (): void => {
      const ratio = Math.min(1.5, window.devicePixelRatio || 1)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(canvas)

    let puffs: Puff[] = []
    /** Runs only while the page is in use, so nothing jumps after a rest. */
    let time = 0
    /** Seconds into this pass. */
    let flown = 0
    let last = performance.now()
    let frame = 0
    const draw = (now: number): void => {
      frame = requestAnimationFrame(draw)
      if (now - last < FRAME_MS - 2) return
      const step = Math.min(0.06, (now - last) / 1000)
      last = now
      if (document.documentElement.hasAttribute('data-resting') || width === 0) return
      time += step

      const [startX, startY, endX, endY] = [from[0] * width, from[1] * height, to[0] * width, to[1] * height]
      const way = Math.hypot(endX - startX, endY - startY)
      const [aheadX, aheadY] = [(endX - startX) / way, (endY - startY) / way]
      const before = flown * speed
      flown += step
      const gone = flown * speed
      if (gone > way + 60 * scale && flown > way / speed + pause) flown = 0

      const place = (distance: number, index: number): [number, number] => {
        const { along, across } = JETS[index]
        const d = distance + along * scale
        const a = across * scale
        return [startX + aheadX * d - aheadY * a, startY + aheadY * d + aheadX * a]
      }

      context.clearRect(0, 0, width, height)
      if (before < way) {
        JETS.forEach((_, index) => {
          // One puff for every few pixels flown, however long the frame took.
          for (let d = Math.ceil(before / gap) * gap; d < gone; d += gap) {
            const [x, y] = place(d - 17 * scale, index)
            puffs.push({
              x,
              y,
              born: time - (gone - d) / speed,
              turn: Math.random() * Math.PI * 2,
              grow: 0.8 + Math.random() * 0.5,
              driftX: (Math.random() - 0.5) * 5 - 2,
              driftY: (Math.random() - 0.5) * 5 - 1,
              kind: index
            })
          }
        })
      }
      puffs = puffs.filter((puff) => time - puff.born < hang)
      for (const puff of puffs) {
        const age = (time - puff.born) / hang
        // Out of the tail thin and dense, then wide and faint.
        const size = scale * puff.grow * (7 + 27 * (1 - (1 - age) ** 2))
        context.globalAlpha = Math.min(1, age * 30) * (1 - age) ** 1.4 * 0.62
        context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
        context.translate(puff.x + puff.driftX * age * hang * scale, puff.y + puff.driftY * age * hang * scale)
        context.rotate(puff.turn + age * 0.6)
        context.drawImage(clouds[puff.kind], -size / 2, -size / 2, size, size)
      }
      context.globalAlpha = 1
      if (before < way) {
        JETS.forEach((_, index) => {
          const [x, y] = place(gone, index)
          context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
          context.translate(x, y)
          context.rotate(Math.atan2(aheadY, aheadX))
          context.scale(scale, scale)
          context.fillStyle = '#3c4a63'
          context.fill(farWing)
          context.fillStyle = '#5c6d8c'
          context.fill(body)
          context.fillStyle = '#46556f'
          context.fill(wing)
          context.fillStyle = '#cfe2f5'
          context.fill(canopy)
        })
      }
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
    }
  }, [plan])
  return <canvas ref={ref} className={className} aria-hidden="true" />
}
