import { useEffect, useRef, type CSSProperties } from 'react'
import type { AppSettings } from '@shared/types'
import { bridge } from '../lib/bridge'
import { useTopBar, type BarPhase } from './useTopBar'

const SIZE: Record<BarPhase, { width: number; height: number; radius: number }> = {
  closed: { width: 120, height: 32, radius: 16 },
  small: { width: 120, height: 32, radius: 16 },
  open: { width: 420, height: 120, radius: 30 },
  counting: { width: 420, height: 120, radius: 30 },
  note: { width: 360, height: 60, radius: 30 }
}

const ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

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

export function TopBarApp() {
  const bar = useTopBar()
  const { settings, phase, fire } = bar
  const position = settings?.topBarPosition ?? 'center'

  // Keep the window around the bar: big enough for the bigger of the old and new size while it
  // animates, then exactly the new size, so it never takes clicks meant for the app underneath.
  const previous = useRef<BarPhase>('closed')
  useEffect(() => {
    if (phase === 'closed') return
    const before = SIZE[previous.current]
    const after = SIZE[phase]
    previous.current = phase
    bridge.topBar.setSize({ width: Math.max(before.width, after.width), height: Math.max(before.height, after.height) })
    const settle = window.setTimeout(() => bridge.topBar.setSize(after), 450)
    return () => window.clearTimeout(settle)
  }, [phase])

  if (!settings) return null

  const size = SIZE[phase]
  const wide = phase === 'open' || phase === 'counting'
  const face = faceFor(settings)
  const pill: CSSProperties = {
    width: size.width,
    height: size.height,
    borderRadius: size.radius,
    opacity: phase === 'closed' ? 0 : 1,
    transform: phase === 'closed' ? 'translateY(-12px) scale(0.9)' : 'none'
  }

  return (
    <div className="flex h-full w-full items-start" style={{ justifyContent: ALIGN[position] }}>
      <div
        role={wide ? 'alertdialog' : undefined}
        aria-label={wide ? 'jojo reminder' : undefined}
        style={pill}
        className="relative overflow-hidden bg-[#0b0b0c] text-white ring-1 ring-white/10 transition-[width,height,border-radius,opacity,transform] duration-[420ms] ease-[cubic-bezier(.2,.9,.3,1.12)]"
      >
        {/* Small: just the face, as the bar grows or shrinks. */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-150"
          style={{ opacity: phase === 'small' ? 1 : 0 }}
        >
          <Face src={face} size={22} progress={null} />
        </div>

        {fire && (
          <div
            className="absolute left-0 top-0 flex w-[420px] items-center gap-3.5 px-4 py-3.5 transition-opacity duration-200"
            style={{ opacity: wide ? 1 : 0, transitionDelay: wide ? '160ms' : '0ms', pointerEvents: wide ? 'auto' : 'none' }}
          >
            <Face
              src={face}
              size={52}
              progress={phase === 'counting' ? bar.remaining / Math.max(1, fire.durationSeconds) : null}
            />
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
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-0 flex items-center gap-3 px-4 transition-opacity duration-200"
          style={{ opacity: phase === 'note' ? 1 : 0, transitionDelay: phase === 'note' ? '150ms' : '0ms' }}
          aria-live="polite"
        >
          <Face src={face} size={34} progress={null} />
          <p className="line-clamp-2 text-[12.5px] font-medium leading-snug text-white/90">{phase === 'note' ? bar.note : ''}</p>
        </div>
      </div>
    </div>
  )
}
