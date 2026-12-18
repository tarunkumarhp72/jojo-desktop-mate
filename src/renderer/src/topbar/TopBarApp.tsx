import { useEffect, useRef } from 'react'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import type { AppSettings } from '@shared/types'
import { bridge } from '../lib/bridge'
import { useTopBar, type BarPhase } from './useTopBar'

interface Box {
  width: number
  height: number
  radius: number
}

/** The window is the open size; the bar morphs inside it. */
const WINDOW = { width: 420, height: 120 }

const BOX: Record<BarPhase, Box> = {
  closed: { width: 112, height: 30, radius: 15 },
  small: { width: 112, height: 30, radius: 15 },
  open: { width: 420, height: 120, radius: 30 },
  counting: { width: 420, height: 120, radius: 30 },
  note: { width: 360, height: 60, radius: 30 }
}

/** Springs tuned to feel like Apple's Dynamic Island: quick, with only a hint of overshoot. */
const MORPH: Transition = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 }
const CONTENT_IN: Transition = { duration: 0.24, ease: [0.2, 0.8, 0.2, 1], delay: 0.16 }
const CONTENT_OUT: Transition = { duration: 0.12, ease: 'easeIn' }

const ANCHOR = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

function faceFor(settings: AppSettings): string {
  return settings.modelSource === 'bundled' ? `./faces/${settings.avatarChoice}.webp` : './faces/custom.png'
}

/** The face, with a ring that drains while a timed break counts down. */
function Face({ src, size, progress }: { src: string; size: number; progress: number | null }) {
  const r = size / 2 + 3
  const length = 2 * Math.PI * r
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <img src={src} alt="" className="h-full w-full rounded-full bg-white/10 object-cover" draggable={false} />
      {progress !== null && (
        <svg className="absolute -inset-[5px] -rotate-90" viewBox={`0 0 ${size + 10} ${size + 10}`} aria-hidden>
          <circle cx={size / 2 + 5} cy={size / 2 + 5} r={r} fill="none" stroke="rgb(255 255 255 / 0.15)" strokeWidth="3" />
          <circle
            cx={size / 2 + 5}
            cy={size / 2 + 5}
            r={r}
            fill="none"
            stroke="#ffffff"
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
  const position = settings?.topBarPosition ?? 'center'
  const box = BOX[phase]

  // Only the bar takes clicks. While it morphs, cover the bigger of the old and new size.
  const shown = useRef<Box>(BOX.closed)
  useEffect(() => {
    const before = shown.current
    shown.current = box
    const left = (width: number): number =>
      position === 'left' ? 0 : position === 'right' ? WINDOW.width - width : (WINDOW.width - width) / 2
    const width = Math.max(before.width, box.width)
    bridge.topBar.setShape({ x: left(width), y: 0, width, height: Math.max(before.height, box.height) })
  }, [box, position])

  const settle = (): void => {
    if (phase === 'closed') {
      bridge.topBar.closed()
      return
    }
    const left = position === 'left' ? 0 : position === 'right' ? WINDOW.width - box.width : (WINDOW.width - box.width) / 2
    bridge.topBar.setShape({ x: left, y: 0, width: box.width, height: box.height })
  }

  if (!settings) return null

  const face = faceFor(settings)
  const closed = phase === 'closed'

  return (
    <div className="flex h-full w-full items-start" style={{ justifyContent: ANCHOR[position] }}>
      <motion.div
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
        className="relative overflow-hidden bg-[#0b0b0c] text-white ring-1 ring-white/10"
      >
        <AnimatePresence initial={false}>
          {phase === 'small' && (
            <Layer id="small" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Face src={face} size={20} progress={null} />
            </Layer>
          )}

          {(phase === 'open' || phase === 'counting') && fire && (
            <Layer id="open" className="absolute left-0 top-0 flex w-[420px] items-center gap-3.5 px-4 py-3.5">
              <Face src={face} size={52} progress={phase === 'counting' ? bar.remaining / Math.max(1, fire.durationSeconds) : null} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-medium text-white/55">
                  {phase === 'counting'
                    ? `${bar.remaining}s left`
                    : [bar.label, `every ${fire.intervalMinutes} min`].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[13.5px] font-semibold leading-snug">
                  {phase === 'counting' ? 'Hold it there. I will count.' : fire.message}
                </p>
                <div className="mt-2 flex gap-1.5">
                  {phase === 'counting' ? (
                    <button
                      type="button"
                      onClick={bar.skip}
                      className="rounded-lg bg-white/10 px-3 py-1 text-[12px] font-medium text-white/85 transition hover:bg-white/20"
                    >
                      Skip
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={bar.primary}
                        className="rounded-lg bg-white px-3 py-1 text-[12px] font-semibold text-[#0b0b0c] transition hover:bg-white/85"
                      >
                        {bar.timed ? `Start ${fire.durationSeconds}s` : 'Done!'}
                      </button>
                      {fire.canSnooze && (
                        <button
                          type="button"
                          onClick={bar.later}
                          className="rounded-lg bg-white/10 px-3 py-1 text-[12px] font-medium text-white/85 transition hover:bg-white/20"
                        >
                          Later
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
                className="self-start rounded-full p-1 text-white/40 transition hover:bg-white/10 hover:text-white"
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
              <p className="line-clamp-2 text-[12.5px] font-medium leading-snug text-white/90" aria-live="polite">
                {bar.note}
              </p>
            </Layer>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
