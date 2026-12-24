import { useEffect, useMemo, useRef, useState } from 'react'
import { clock as eventClock } from '@shared/events'
import type { MissedEvent } from '@shared/types'
import { bridge } from '../lib/bridge'
import { Button, Icon } from './ui'
import type { DeskData } from './useDeskData'
import { useUpdate } from './useUpdate'

interface Notice {
  id: string
  title: string
  detail: string
  /** "What's new" lines from the release. */
  points?: string[]
  /** When it happened, shown next to the title. */
  at?: number
  action?: { label: string; run: () => void }
}

const SEEN_KEY = 'jojo.seenNotices'

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/**
 * Things that need the user: a new version, a 3T problem, paused reminders.
 * Update notices are kept by the main process for a day; the rest are worked out live.
 */
function useNotices(data: DeskData, missed: MissedEvent[], openGeneral: () => void): Notice[] {
  const update = useUpdate()
  const shift = data.shift
  const pausedUntil = data.status?.pausedUntil ?? null

  return useMemo(() => {
    const list: Notice[] = []
    if (update.status === 'available' && update.found) {
      list.push({
        id: `update:found:${update.found.version}`,
        title: `Version ${update.found.version} is available`,
        detail: update.found.notes.length > 0 ? "What's new:" : 'Download it when you are ready.',
        points: update.found.notes,
        at: update.found.at,
        action: { label: 'Download', run: () => bridge.updates.download() }
      })
    } else if (update.status === 'downloading') {
      list.push({
        id: `update:downloading:${update.version}`,
        title: `Downloading version ${update.version}`,
        detail: `${update.percent ?? 0}% done. You can keep working.`
      })
    } else if (update.status === 'ready' && update.ready) {
      list.push({
        id: `update:ready:${update.ready.version}`,
        title: `Version ${update.ready.version} is ready`,
        detail: 'It installs when you close jojo or restart the PC.',
        points: update.ready.notes,
        at: update.ready.at,
        action: { label: 'Restart now', run: () => bridge.updates.install() }
      })
    } else if (update.status === 'error' && update.version) {
      list.push({
        id: `update:error:${update.version}`,
        title: `Couldn't download version ${update.version}`,
        detail: update.error ?? 'Check your internet connection and try again.',
        action: { label: 'Try again', run: () => bridge.updates.download() }
      })
    }

    if (update.updated) {
      list.push({
        id: `update:updated:${update.updated.version}`,
        title: `jojo is updated to ${update.updated.version}`,
        detail: update.updated.notes.length > 0 ? "What's new:" : 'Your reminders and history are as they were.',
        points: update.updated.notes,
        at: update.updated.at
      })
    }

    if (shift?.mode === 'biometric' && shift.phase === 'unconfigured') {
      list.push({
        id: 'shift:signin',
        title: 'Sign in to 3T',
        detail: 'Reminders wait for your first punch-in, which needs your 3T account.',
        action: { label: 'Open General', run: openGeneral }
      })
    } else if (shift?.mode === 'biometric' && shift.error) {
      list.push({
        id: `shift:error:${shift.error}`,
        title: "Couldn't sync with 3T",
        detail: shift.error,
        action: { label: 'Sync now', run: () => void bridge.shift.refresh() }
      })
    }

    if (pausedUntil && pausedUntil > Date.now()) {
      list.push({
        id: `paused:${pausedUntil}`,
        title: 'Reminders are paused',
        detail: `They start again at ${clock(pausedUntil)}.`,
        action: { label: 'Resume now', run: () => void bridge.reminders.pause(null) }
      })
    }
    if (missed.length > 0) {
      list.push({
        id: `missed:${missed.map((item) => `${item.id}-${item.start}`).join()}`,
        title: missed.length === 1 ? 'You missed a reminder' : `You missed ${missed.length} reminders`,
        detail: 'They came due while the PC was off or asleep:',
        points: missed.map((item) => `${item.title}, ${eventClock(item.start)}`),
        action: { label: 'Clear', run: () => void bridge.calendar.clearMissed() }
      })
    }
    return list
  }, [update, missed, shift, pausedUntil, openGeneral])
}

export function NotificationBell({
  data,
  missed,
  openGeneral
}: {
  data: DeskData
  missed: MissedEvent[]
  openGeneral: () => void
}) {
  const notices = useNotices(data, missed, openGeneral)
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(readSeen)
  const box = useRef<HTMLDivElement>(null)
  const unseen = notices.some((notice) => !seen.has(notice.id))

  // Opening the list counts as seeing everything in it.
  useEffect(() => {
    if (!open) return
    const next = new Set(notices.map((notice) => notice.id))
    localStorage.setItem(SEEN_KEY, JSON.stringify([...next]))
    setSeen(next)
  }, [open, notices])

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent | KeyboardEvent): void => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !box.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={box} className="pm-window-no-drag relative">
      <button
        type="button"
        aria-label={unseen ? 'Notifications, new' : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`pm-focus relative grid h-7 w-7 place-items-center rounded-md text-sand-300 transition hover:bg-white/[0.06] hover:text-sand-100 ${
          open ? 'bg-white/[0.06] text-sand-100' : ''
        }`}
      >
        <Icon name="bell" className="h-[16px] w-[16px]" />
        {unseen && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-carbon-950" />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-9 z-50 w-[340px] overflow-hidden rounded-xl bg-carbon-900 shadow-xl ring-1 ring-white/10"
        >
          <p className="border-b border-white/[0.07] px-4 py-2.5 text-[length:var(--fs-body)] font-semibold text-sand-100">
            Notifications
          </p>
          {notices.length === 0 ? (
            <p className="px-4 py-6 text-center text-[length:var(--fs-hint)] text-sand-500">You're all caught up.</p>
          ) : (
            <ul className="max-h-[360px] divide-y divide-white/[0.06] overflow-y-auto">
              {notices.map((notice) => (
                <li key={notice.id} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[length:var(--fs-body)] font-medium text-sand-100">{notice.title}</p>
                    {notice.at && (
                      <span className="shrink-0 text-[length:var(--fs-micro)] text-sand-500">{clock(notice.at)}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[length:var(--fs-hint)] leading-snug text-sand-500">{notice.detail}</p>
                  {notice.points && notice.points.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[length:var(--fs-hint)] leading-snug text-sand-300">
                      {notice.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  )}
                  {notice.action && (
                    <div className="mt-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          notice.action?.run()
                          setOpen(false)
                        }}
                      >
                        {notice.action.label}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
