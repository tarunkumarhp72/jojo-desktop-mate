import { useEffect, useRef, useState } from 'react'
import { fork, type Fork } from '../lib/fork'

const line = (points: [number, number][]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/**
 * Lightning striking every few seconds. `between` is the part of the width it may come down in,
 * `first` the wait before the first strike in seconds.
 */
export function Lightning({
  className,
  between,
  thick = 1,
  first = 1.5
}: {
  className: string
  between: [number, number]
  thick?: number
  first?: number
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [strike, setStrike] = useState<{ id: number; bolt: Fork; width: number; height: number } | null>(null)
  const [low, high] = between
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer = 0
    let id = 0
    const next = (seconds: number): void => {
      timer = window.setTimeout(() => {
        const box = ref.current?.getBoundingClientRect()
        // Rests with the rest of the page.
        if (box && box.width > 0 && !document.documentElement.hasAttribute('data-resting')) {
          const x = box.width * (low + Math.random() * (high - low))
          setStrike({ id: ++id, bolt: fork(x, -4, box.height * (0.62 + Math.random() * 0.3)), width: box.width, height: box.height })
        }
        next(3.5 + Math.random() * 5)
      }, seconds * 1000)
    }
    next(first)
    return () => window.clearTimeout(timer)
  }, [low, high, first])

  return (
    <svg ref={ref} className={`pm-storm-light ${className}`} viewBox={strike ? `0 0 ${strike.width} ${strike.height}` : undefined} aria-hidden="true">
      {strike && (
        <g key={strike.id} className="pm-strike" fill="none" strokeLinejoin="round" strokeLinecap="round">
          <radialGradient id="pm-strike-glow">
            <stop offset="0" stopColor="#eef4ff" stopOpacity="0.95" />
            <stop offset="0.4" stopColor="#b9cfff" stopOpacity="0.4" />
            <stop offset="1" stopColor="#8fb0ff" stopOpacity="0" />
          </radialGradient>
          {/* The cloud it comes from lights up. */}
          <ellipse
            cx={strike.bolt.trunk[0][0]}
            cy={strike.height * 0.06}
            rx={strike.height * 0.62}
            ry={strike.height * 0.4}
            fill="url(#pm-strike-glow)"
            className="pm-strike-sky"
          />
          {[
            ['#7f9dff', 13, 0.16],
            ['#a9c2ff', 6, 0.42],
            ['#ffffff', 2.3, 1]
          ].map(([color, width, opacity]) => (
            <g key={String(width)} stroke={String(color)} opacity={Number(opacity)}>
              <path d={line(strike.bolt.trunk)} strokeWidth={Number(width) * thick} />
              {strike.bolt.branches.map((branch, i) => (
                <path key={i} d={line(branch)} strokeWidth={Number(width) * thick * 0.5} />
              ))}
            </g>
          ))}
        </g>
      )}
    </svg>
  )
}
