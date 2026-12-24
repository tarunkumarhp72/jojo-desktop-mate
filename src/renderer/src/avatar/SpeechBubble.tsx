import type { BarLook } from '../lib/look'
import type { BubbleModel } from './bubble'

interface SpeechBubbleProps {
  bubble: BubbleModel
  name: string
  look: BarLook
  canCountDown: boolean
  onPrimary: () => void
  onDefer: () => void
  onDismiss: () => void
}

const PRIMARY =
  'pm-bubble-main pm-focus rounded-lg bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.98]'
const QUIET =
  'pm-focus rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-900/8 hover:text-zinc-950'

/** The seconds left in a ring that empties. */
function Countdown({ remaining, total }: { remaining: number; total: number }) {
  const share = Math.max(0, Math.min(1, remaining / Math.max(1, total)))
  return (
    <span
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
      style={{ background: `conic-gradient(#111113 ${share * 360}deg, rgba(17,17,19,0.12) 0deg)` }}
    >
      <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-[#fafaf9] text-[11px] font-semibold tabular-nums text-zinc-950">
        {remaining}
      </span>
    </span>
  )
}

/** A small card over the avatar: what to do, and the answer. */
export function SpeechBubble({ bubble, name, look, canCountDown, onPrimary, onDefer, onDismiss }: SpeechBubbleProps) {
  const shiftEnd = bubble.kind === 'reminder' && bubble.shiftEnd
  const counting = bubble.kind === 'reminder' && bubble.phase === 'counting'
  return (
    <div
      data-interactive="true"
      role="group"
      aria-label={name}
      data-season={look}
      className="pm-bubble pointer-events-auto absolute bottom-[58%] left-1/2 z-20 w-max max-w-[min(92%,230px)] -translate-x-1/2"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="pm-glass animate-bubble-in rounded-xl px-2.5 py-2">
        {counting ? (
          <div className="flex items-center gap-2">
            <Countdown remaining={bubble.remaining} total={bubble.total} />
            <p className="text-[12px] font-semibold text-zinc-950">Hold it there</p>
            <button type="button" onClick={onDismiss} className={QUIET}>
              Skip
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-1.5">
              <div className="min-w-0 flex-1">
                {bubble.kind === 'reminder' && bubble.event && !shiftEnd && (
                  <p className="text-[10px] font-medium text-zinc-500">{bubble.event}</p>
                )}
                <p className={`break-words font-semibold leading-[1.3] text-zinc-950 ${shiftEnd ? 'text-[15px]' : 'text-[12.5px]'}`}>
                  {bubble.message}
                </p>
                {shiftEnd && <p className="mt-0.5 text-[11.5px] font-medium text-zinc-600">{bubble.event}</p>}
              </div>
              {bubble.kind === 'reminder' && (
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={onDismiss}
                  className="pm-focus -mr-1 -mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-zinc-400 transition hover:bg-zinc-900/8 hover:text-zinc-900"
                >
                  <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>
            {bubble.kind === 'reminder' && (
              <div className="mt-1.5 flex items-center gap-1">
                <button type="button" onClick={onPrimary} className={PRIMARY}>
                  {canCountDown ? `Start ${bubble.total}s` : shiftEnd ? 'Bye!' : bubble.event ? 'Got it' : 'Done'}
                </button>
                {bubble.canSnooze && (
                  <button type="button" onClick={onDefer} className={QUIET}>
                    {shiftEnd ? '30 min more' : 'Later'}
                  </button>
                )}
              </div>
            )}
            {bubble.kind === 'note' && bubble.tone === 'greeting' && (
              <button type="button" onClick={onPrimary} className={`${PRIMARY} mt-1.5`}>
                Got it
              </button>
            )}
          </>
        )}
      </div>
      <div className="pm-bubble-tail mx-auto -mt-[5px] h-2.5 w-2.5 rotate-45 border-b border-r border-zinc-900/15 bg-[#fafaf9]" />
    </div>
  )
}
