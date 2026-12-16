import type { BubbleModel } from './bubble'

const TONE = {
  celebrate: { accent: 'text-emerald-700', dot: 'bg-emerald-500', ring: 'ring-emerald-500/40' },
  snooze: { accent: 'text-sky-700', dot: 'bg-sky-500', ring: 'ring-sky-500/40' },
  greeting: { accent: 'text-rose-700', dot: 'bg-rose-500', ring: 'ring-rose-500/40' }
} as const

interface SpeechBubbleProps {
  bubble: BubbleModel
  name: string
  canCountDown: boolean
  onPrimary: () => void
  onDefer: () => void
  onDismiss: () => void
}

export function SpeechBubble({ bubble, name, canCountDown, onPrimary, onDefer, onDismiss }: SpeechBubbleProps) {
  const isReminder = bubble.kind === 'reminder'
  const tone = bubble.kind === 'note' ? TONE[bubble.tone] : TONE.celebrate
  const progress =
    isReminder && bubble.phase === 'counting'
      ? Math.max(0, Math.min(1, bubble.remaining / Math.max(1, bubble.total)))
      : null

  return (
    <div
      data-interactive="true"
      className="pointer-events-auto absolute bottom-[57%] left-1/2 z-20 w-[min(93%,330px)] -translate-x-1/2"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="pm-glass animate-bubble-in relative rounded-2xl px-3 pb-2.5 pt-2.5">
        <div className="flex items-center gap-2">
          <span className={`relative flex h-2 w-2 items-center justify-center`}>
            <span className={`absolute inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
            <span
              className={`absolute inline-flex h-2 w-2 rounded-full ${tone.dot} opacity-60`}
              style={{ animation: 'pm-pulse-ring 2.6s ease-out infinite' }}
            />
          </span>
          <span className="text-[11px] font-semibold tracking-wide text-zinc-900">{name}</span>
          <span className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${tone.accent}`}>
            {isReminder ? (bubble.phase === 'counting' ? 'In progress' : 'Reminder') : bubble.title}
          </span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="pm-focus ml-auto -mr-1 -mt-1 grid h-6 w-6 place-items-center rounded-full text-zinc-400 transition hover:bg-zinc-900/8 hover:text-zinc-900"
          >
            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {isReminder ? (
          <p className="mt-1.5 text-[13px] font-semibold leading-[1.35] text-zinc-950">{bubble.message}</p>
        ) : (
          <p className="mt-1.5 text-[12.5px] leading-[1.45] text-zinc-800">{bubble.message}</p>
        )}

        {isReminder && (
          <p className="mt-1 text-[10px] font-medium tracking-wide text-zinc-500">{bubble.meta}</p>
        )}

        {isReminder && bubble.phase === 'counting' ? (
          <div className="mt-2.5 flex items-center gap-2.5">
            <div
              className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full"
              style={{
                background: `conic-gradient(#111113 ${(progress ?? 0) * 360}deg, rgba(17,17,19,0.12) 0deg)`
              }}
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#fafaf9] text-[11px] font-semibold text-zinc-950 tabular-nums">
                {bubble.remaining}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-zinc-950">
                {bubble.remaining > 0 ? 'Hold it right there…' : 'Done.'}
              </p>
              <p className="text-[10.5px] text-zinc-500">
                {bubble.remaining > 0 ? 'Breathe slowly. I will count.' : 'Nicely done.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="pm-focus shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-900/8 hover:text-zinc-950"
            >
              Skip
            </button>
          </div>
        ) : isReminder ? (
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrimary}
              className="pm-focus rounded-[10px] bg-zinc-950 px-3 py-[6px] text-[11.5px] font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98]"
            >
              {canCountDown ? `Start ${bubble.total}s` : 'Done!'}
            </button>
            {bubble.canSnooze && (
              <button
                type="button"
                onClick={onDefer}
                className="pm-focus rounded-[10px] px-2.5 py-[6px] text-[11.5px] font-medium text-zinc-600 transition hover:bg-zinc-900/8 hover:text-zinc-950"
              >
                Remind me later
              </button>
            )}
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrimary}
              className="pm-focus rounded-[10px] bg-zinc-950 px-3 py-[6px] text-[11.5px] font-semibold text-white transition hover:bg-zinc-800"
            >
              {bubble.tone === 'celebrate' ? 'Back to it' : 'Got it'}
            </button>
            <span className="ml-auto text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              {bubble.tone === 'celebrate' ? 'Logged' : bubble.tone === 'snooze' ? 'Snoozed' : 'Hello'}
            </span>
          </div>
        )}

        {progress !== null && (
          <div className="absolute inset-x-3 bottom-1 h-[2px] overflow-hidden rounded-full bg-zinc-900/10">
            <div
              className="h-full rounded-full bg-zinc-900 transition-[width] duration-1000 ease-linear"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
      </div>

      {/* tail */}
      <div className="mx-auto -mt-[6px] h-3 w-3 rotate-45 border-b border-r border-zinc-900/15 bg-[#fafaf9]" />
    </div>
  )
}
