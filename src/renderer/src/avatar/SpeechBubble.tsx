import type { BubbleModel } from './bubble'

const TONE = {
  celebrate: { accent: 'text-mint-300', dot: 'bg-mint-400', ring: 'ring-mint-400/40' },
  snooze: { accent: 'text-sky-300', dot: 'bg-sky-400', ring: 'ring-sky-400/40' },
  greeting: { accent: 'text-blush-400', dot: 'bg-blush-400', ring: 'ring-blush-400/40' }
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
      className="pointer-events-auto absolute left-1/2 top-3 z-20 w-[min(93%,330px)] -translate-x-1/2"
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
          <span className="text-[11px] font-semibold tracking-wide text-sand-200">{name}</span>
          <span className={`text-[10px] font-medium uppercase tracking-[0.14em] ${tone.accent}`}>
            {isReminder ? (bubble.phase === 'counting' ? 'In progress' : 'Reminder') : bubble.title}
          </span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="pm-focus ml-auto -mr-1 -mt-1 grid h-6 w-6 place-items-center rounded-full text-sand-500 transition hover:bg-white/5 hover:text-sand-100"
          >
            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {isReminder ? (
          <p className="mt-1.5 text-[13px] font-medium leading-[1.35] text-sand-100">{bubble.message}</p>
        ) : (
          <p className="mt-1.5 text-[12.5px] leading-[1.45] text-sand-200">{bubble.message}</p>
        )}

        {isReminder && (
          <p className="mt-1 text-[10px] font-medium tracking-wide text-sand-500">{bubble.meta}</p>
        )}

        {isReminder && bubble.phase === 'counting' ? (
          <div className="mt-2.5 flex items-center gap-2.5">
            <div
              className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full"
              style={{
                background: `conic-gradient(#f4f4f5 ${(progress ?? 0) * 360}deg, rgba(255,255,255,0.08) 0deg)`
              }}
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-carbon-900 text-[11px] font-semibold text-mint-200 tabular-nums">
                {bubble.remaining}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-medium text-sand-100">
                {bubble.remaining > 0 ? 'Hold it right there…' : 'Done.'}
              </p>
              <p className="text-[10.5px] text-sand-500">
                {bubble.remaining > 0 ? 'Breathe slowly. I will count.' : 'Nicely done.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onPrimary}
              className="pm-focus shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-sand-300 transition hover:bg-white/5 hover:text-sand-100"
            >
              Skip
            </button>
          </div>
        ) : isReminder ? (
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrimary}
              className="pm-focus rounded-[10px] bg-mint-400 px-3 py-[6px] text-[11.5px] font-semibold text-carbon-950 shadow-[0_4px_14px_-6px_rgba(69,211,164,0.9)] transition hover:bg-mint-300 active:scale-[0.98]"
            >
              {canCountDown ? `Start ${bubble.total}s` : 'Done!'}
            </button>
            <button
              type="button"
              onClick={onDefer}
              className="pm-focus rounded-[10px] px-2.5 py-[6px] text-[11.5px] font-medium text-sand-300 transition hover:bg-white/5 hover:text-sand-100"
            >
              Remind me later
            </button>
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrimary}
              className="pm-focus rounded-[10px] bg-white/8 px-3 py-[6px] text-[11.5px] font-semibold text-sand-100 ring-1 ring-inset ring-white/10 transition hover:bg-white/12"
            >
              {bubble.tone === 'celebrate' ? 'Back to it' : 'Got it'}
            </button>
            <span className="ml-auto text-[10px] uppercase tracking-[0.14em] text-sand-500">
              {bubble.tone === 'celebrate' ? 'Logged' : bubble.tone === 'snooze' ? 'Snoozed' : 'Hello'}
            </span>
          </div>
        )}

        {progress !== null && (
          <div className="absolute inset-x-3 bottom-1 h-[2px] overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full bg-mint-400/80 transition-[width] duration-1000 ease-linear"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
      </div>

      {/* tail */}
      <div className="mx-auto -mt-[1px] h-3 w-3 rotate-45 border-b border-r border-white/10 bg-[#0b1410]" />
    </div>
  )
}
