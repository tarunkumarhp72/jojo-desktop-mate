import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import { bridge } from '../lib/bridge'
import { faceFor } from '../lib/face'
import { lookOf } from '../lib/look'
import { useCalendar } from '../lib/useCalendar'
import { useWeather } from '../lib/useWeather'
import { BarScene } from './Scene'
import { useTopBar, type BarPhase } from './useTopBar'

interface Box {
  width: number
  height: number
  radius: number
}

/** The window is the open size plus room for the shadow; the bar morphs inside it. */
const SIDE = 20
const BELOW = 30
const WINDOW = { width: 420 + SIDE * 2, height: 120 + BELOW }
/** Clicks land on the bar and the soft edge of its shadow. */
const EDGE = 12

const BOX: Record<BarPhase, Box> = {
  closed: { width: 112, height: 30, radius: 15 },
  small: { width: 112, height: 30, radius: 15 },
  open: { width: 420, height: 120, radius: 30 },
  counting: { width: 420, height: 88, radius: 30 },
  note: { width: 360, height: 60, radius: 30 }
}

/** Springs tuned to feel like Apple's Dynamic Island: quick, with only a hint of overshoot. */
const MORPH: Transition = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 }
const CONTENT_IN: Transition = { duration: 0.24, ease: [0.2, 0.8, 0.2, 1], delay: 0.16 }
const CONTENT_OUT: Transition = { duration: 0.12, ease: 'easeIn' }

const ANCHOR = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

/** The face, with a ring that drains while a timed break counts down. */
function Face({ src, size, progress }: { src: string; size: number; progress: number | null }) {
  const r = size / 2 + 3
  const length = 2 * Math.PI * r
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <img src={src} alt="" className="tb-face h-full w-full rounded-full object-cover" draggable={false} />
      {progress !== null && (
        <svg className="absolute -inset-[5px] -rotate-90" viewBox={`0 0 ${size + 10} ${size + 10}`} aria-hidden>
          <circle cx={size / 2 + 5} cy={size / 2 + 5} r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="3" />
          <circle
            cx={size / 2 + 5}
            cy={size / 2 + 5}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={length * (1 - progress)}
            style={{ transition: 'stroke-dashoffset 1s linear' }}
          />
        </svg>
      )}
    </span>
  )
}

type Backdrop = { url: string; light: boolean } | null

/** Blur the picture once, so the bar only has to move it while it morphs. */
function frost(url: string): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = WINDOW.width
      canvas.height = WINDOW.height
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve(url)
      ctx.filter = 'blur(22px) saturate(1.7)'
      // Draw past the edges so the blur does not fade out at them.
      ctx.drawImage(image, -40, -40, WINDOW.width + 80, WINDOW.height + 80)
      resolve(canvas.toDataURL('image/jpeg', 0.9))
    }
    image.onerror = () => resolve(url)
    image.src = url
  })
}

function useBackdrop(): Backdrop {
  const [backdrop, setBackdrop] = useState<Backdrop>(null)
  useEffect(
    () =>
      bridge.topBar.onBackdrop((next) => {
        if (!next) return setBackdrop(null)
        void frost(next.url).then((url) => setBackdrop({ url, light: next.light }))
      }),
    []
  )
  return backdrop
}

/** Content fades and un-blurs in once the bar has room, and fades out before it shrinks. */
function Layer({ id, children, className }: { id: string; children: React.ReactNode; className: string }) {
  return (
    <motion.div
      key={id}
      className={className}
      initial={{ opacity: 0, filter: 'blur(6px)', scale: 0.97 }}
      animate={{ opacity: 1, filter: 'blur(0px)', scale: 1, transition: CONTENT_IN }}
      exit={{ opacity: 0, filter: 'blur(4px)', scale: 0.98, transition: CONTENT_OUT }}
    >
      {children}
    </motion.div>
  )
}

export function TopBarApp() {
  const bar = useTopBar()
  const { settings, phase, fire } = bar
  const { season } = useCalendar()
  const { weather } = useWeather()
  const look = lookOf(season, weather?.kind)
  const position = settings?.topBarPosition ?? 'center'
  const box = BOX[phase]
  const backdrop = useBackdrop()
  const pill = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLDivElement>(null)

  // Keep the picture lined up with the screen while the bar moves and resizes.
  useEffect(() => {
    if (!backdrop) return
    let frame = 0
    const follow = (): void => {
      const rect = pill.current?.getBoundingClientRect()
      if (rect && picture.current) picture.current.style.transform = `translate(${-rect.left}px, ${-rect.top}px)`
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [backdrop])

  /** The bar's rectangle in the window, with room for its shadow. */
  const region = (width: number, height: number): { x: number; y: number; width: number; height: number } => {
    const x = position === 'left' ? SIDE : position === 'right' ? WINDOW.width - SIDE - width : (WINDOW.width - width) / 2
    return { x: x - EDGE, y: 0, width: width + EDGE * 2, height: height + EDGE * 2 }
  }

  // Only the bar takes clicks. While it morphs, cover the bigger of the old and new size.
  const shown = useRef<Box>(BOX.closed)
  useEffect(() => {
    const before = shown.current
    shown.current = box
    const width = Math.max(before.width, box.width)
    bridge.topBar.setShape(region(width, Math.max(before.height, box.height)))
  }, [box, position])

  const settle = (): void => {
    if (phase === 'closed') {
      bridge.topBar.closed()
      return
    }
    bridge.topBar.setShape(region(box.width, box.height))
  }

  if (!settings) return null

  const face = faceFor(settings, season)
  const closed = phase === 'closed'

  return (
    <div className="flex h-full w-full items-start" style={{ justifyContent: ANCHOR[position], paddingInline: SIDE }}>
      <motion.div
        ref={pill}
        data-season={look}
        data-night={weather && !weather.day && !season.festival ? '' : undefined}
        role={phase === 'open' || phase === 'counting' ? 'alertdialog' : undefined}
        aria-label="jojo reminder"
        initial={{ ...BOX.closed, borderRadius: BOX.closed.radius, opacity: 0, scale: 0.6, y: -8 }}
        animate={{
          width: box.width,
          height: box.height,
          borderRadius: box.radius,
          opacity: closed ? 0 : 1,
          scale: closed ? 0.6 : 1,
          y: closed ? -8 : 0
        }}
        transition={{
          ...MORPH,
          opacity: { duration: closed ? 0.18 : 0.14, ease: 'easeOut' }
        }}
        onAnimationComplete={settle}
        style={{ transformOrigin: 'top center' }}
        className={`tb-glass relative overflow-hidden ${backdrop ? (backdrop.light ? 'tb-light' : 'tb-dark') : 'tb-solid'}`}
      >
        {backdrop && (
          <>
            <div
              ref={picture}
              aria-hidden
              className="pointer-events-none absolute left-0 top-0"
              style={{ width: '100vw', height: WINDOW.height, backgroundImage: `url(${backdrop.url})`, backgroundSize: '100% 100%' }}
            />
            <div aria-hidden className="tb-tint pointer-events-none absolute inset-0" />
          </>
        )}
        <div aria-hidden className="tb-festive pointer-events-none absolute inset-0" />
        <AnimatePresence initial={false}>
          {phase === 'small' && (
            <Layer id="small" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Face src={face} size={20} progress={null} />
            </Layer>
          )}

          {(phase === 'open' || phase === 'counting') && fire && (
            <Layer id="open" className="absolute inset-y-0 left-0 flex w-[420px] items-center gap-3.5 px-4">
              <BarScene look={look} storm={weather?.kind === 'storm'} />
              <Face src={face} size={52} progress={phase === 'counting' ? bar.remaining / Math.max(1, fire.durationSeconds) : null} />
              <div className="relative min-w-0 flex-1 pr-[118px]">
                {phase === 'open' && (
                  <p className="truncate text-[11.5px] font-medium text-[color:var(--tb-muted)]">
                    {[bar.label, fire.event ? fire.event.when : `every ${fire.intervalMinutes} min`].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="mt-0.5 line-clamp-2 text-[13.5px] font-semibold tabular-nums leading-snug">
                  {phase === 'counting' ? `Hold it there · ${bar.remaining}s left` : fire.message}
                </p>
                <div className="mt-2 flex gap-1.5">
                  {phase === 'counting' ? (
                    <button
                      type="button"
                      onClick={bar.skip}
                      className="tb-chip rounded-full px-3.5 py-1 text-[12px] font-medium transition"
                    >
                      Skip
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={bar.primary}
                        className="tb-primary rounded-full px-3.5 py-1 text-[12px] font-semibold transition"
                      >
                        {bar.timed ? `Start ${fire.durationSeconds}s` : fire.shiftEnd ? 'Bye!' : fire.event ? 'Got it' : 'Done'}
                      </button>
                      {fire.canSnooze && (
                        <button
                          type="button"
                          onClick={bar.later}
                          className="tb-chip rounded-full px-3.5 py-1 text-[12px] font-medium transition"
                        >
                          {fire.shiftEnd ? '30 min more' : 'Later'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={bar.skip}
                className="absolute right-4 top-3.5 rounded-full p-1 text-[color:var(--tb-muted)] transition hover:bg-[color:var(--tb-chip)] hover:text-[color:var(--tb-fg)]"
              >
                <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                  <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
                </svg>
              </button>
            </Layer>
          )}

          {phase === 'note' && (
            <Layer id="note" className="pointer-events-none absolute left-0 top-0 flex h-[60px] w-[360px] items-center gap-3 px-4">
              <Face src={face} size={34} progress={null} />
              <p className="line-clamp-2 text-[12.5px] font-medium leading-snug" aria-live="polite">
                {bar.note}
              </p>
            </Layer>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
