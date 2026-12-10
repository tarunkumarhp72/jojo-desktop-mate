import { useEffect, useState } from 'react'
import type { AppSettings, AvatarState, ReminderId } from '@shared/types'
import { Button, Card, PanelHeader } from '../ui'
import type { DeskData } from '../useDeskData'

const ANIMATIONS: { state: AvatarState; label: string }[] = [
  { state: 'idle', label: 'Idle' },
  { state: 'walking', label: 'Walking' },
  { state: 'drinking', label: 'Drinking' },
  { state: 'stretching', label: 'Stretching' },
  { state: 'standing', label: 'Standing up' },
  { state: 'sitting', label: 'Posture check' },
  { state: 'thinking', label: 'Eye break' },
  { state: 'talking', label: 'Talking' },
  { state: 'happy', label: 'Happy' },
  { state: 'waving', label: 'Waving' }
]

function useNow(interval = 20_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), interval)
    return () => window.clearInterval(id)
  }, [interval])
  return now
}

function nextReminderText(data: DeskData, now: number): string {
  if (data.status?.pausedUntil && data.status.pausedUntil > now) {
    const minutes = Math.max(1, Math.round((data.status.pausedUntil - now) / 60_000))
    return `Paused for ${minutes} more min`
  }
  const entries = Object.entries(data.status?.nextFireAt ?? {}) as [ReminderId, number][]
  if (entries.length === 0) return 'No reminders enabled'
  const [, at] = entries.sort((a, b) => a[1] - b[1])[0]
  const minutes = Math.max(0, Math.round((at - now) / 60_000))
  if (minutes <= 0) return 'Any moment now'
  return `Next nudge in ${minutes} min`
}

/** Completed / snoozed / dismissed as one proportional bar, greyscale by weight. */
function ResponseSplit({ completed, snoozed, dismissed }: { completed: number; snoozed: number; dismissed: number }) {
  const total = completed + snoozed + dismissed
  const parts = [
    { label: 'Done', value: completed, tone: 'bg-sand-100' },
    { label: 'Snoozed', value: snoozed, tone: 'bg-sand-500' },
    { label: 'Dismissed', value: dismissed, tone: 'bg-carbon-500' }
  ]
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-sm bg-white/[0.06]">
        {total > 0 &&
          parts.map((part) =>
            part.value > 0 ? (
              <div key={part.label} className={part.tone} style={{ width: `${(part.value / total) * 100}%` }} />
            ) : null
          )}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {parts.map((part) => (
          <div key={part.label}>
            <dt className="flex items-center gap-1.5 text-[11px] text-sand-500">
              <span className={`h-2 w-2 rounded-[2px] ${part.tone}`} />
              {part.label}
            </dt>
            <dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-sand-100">{part.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Overview({
  data,
  settings
}: {
  data: DeskData
  settings: AppSettings
  notify: (message: string) => void
}) {
  const now = useNow()
  const paused = Boolean(data.status?.pausedUntil && data.status.pausedUntil > now)
  const today = data.stats?.today ?? { completed: 0, snoozed: 0, dismissed: 0 }
  const perReminder = data.stats?.perReminder ?? ({} as Record<ReminderId, number>)
  const answered = today.completed + today.snoozed + today.dismissed
  const enabledCount = data.reminders.filter((r) => r.enabled).length

  const habitItems = data.reminders.map((r) => ({ id: r.id, label: r.label, count: perReminder[r.id] ?? 0 }))
  const peak = Math.max(1, ...habitItems.map((i) => i.count))

  const upcomingQueue = data.reminders
    .filter((r) => r.enabled)
    .map((r) => ({ ...r, nextAt: data.status?.nextFireAt?.[r.id] ?? null }))
    .sort((a, b) => (a.nextAt ?? Infinity) - (b.nextAt ?? Infinity))

  const stats = [
    { label: 'Water', value: perReminder.water ?? 0, note: 'glasses today' },
    {
      label: 'Movement',
      value: (perReminder.movement ?? 0) + (perReminder.stretch ?? 0) + (perReminder.walk ?? 0),
      note: 'stand, stretch, walk'
    },
    { label: 'Eye breaks', value: perReminder.eyes ?? 0, note: '20 s, 20 ft away' },
    { label: 'Streak', value: data.stats?.streakDays ?? 0, note: (data.stats?.streakDays ?? 0) === 1 ? 'day' : 'days' }
  ]

  return (
    <>
      <PanelHeader
        title="Overview"
        description={`What ${settings.companionName} has nudged you about today, and what is next.`}
      />

      <Card className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className={`h-2 w-2 shrink-0 rounded-full ${paused ? 'bg-amber-300' : 'bg-sand-100'}`} />
          <div>
            <p className="text-[14px] font-semibold text-sand-100">{nextReminderText(data, now)}</p>
            <p className="mt-0.5 text-[11.5px] text-sand-500">
              {paused ? 'Reminders are on hold.' : `${enabledCount} of ${data.reminders.length} reminders on`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => data.play('waving', 'Hello again. How is your posture right now?')}>
            Say hello
          </Button>
          {paused ? (
            <Button variant="solid" size="sm" onClick={() => void data.pause(null)}>
              Resume now
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => void data.pause(60)}>
                Pause 1 h
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void data.pause(180)}>
                Pause 3 h
              </Button>
            </>
          )}
        </div>
      </Card>

      <Card className="mt-4 grid grid-cols-2 divide-white/[0.06] lg:grid-cols-4 lg:divide-x">
        {stats.map((stat) => (
          <div key={stat.label} className="px-5 py-4">
            <p className="text-[11.5px] text-sand-500">{stat.label}</p>
            <p className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-sand-100">
              {stat.value}
              <span className="ml-1.5 text-[11.5px] font-normal text-sand-500">{stat.note}</span>
            </p>
          </div>
        ))}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold text-sand-100">Done today, by habit</h2>
            <span className="text-[11px] tabular-nums text-sand-500">{today.completed} total</span>
          </div>
          <ul className="mt-4 space-y-2.5">
            {habitItems.map((item) => (
              <li key={item.id} className="grid grid-cols-[110px_1fr_28px] items-center gap-3 text-[12px]">
                <span className="truncate text-sand-300">{item.label}</span>
                <span className="h-1.5 overflow-hidden rounded-sm bg-white/[0.06]">
                  <span
                    className="block h-full rounded-sm bg-sand-200 transition-[width] duration-300"
                    style={{ width: `${(item.count / peak) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums text-sand-500">{item.count}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold text-sand-100">How you answered</h2>
            <span className="text-[11px] tabular-nums text-sand-500">{data.stats?.total.completed ?? 0} done all time</span>
          </div>
          <div className="mt-4">
            {answered > 0 ? (
              <ResponseSplit completed={today.completed} snoozed={today.snoozed} dismissed={today.dismissed} />
            ) : (
              <p className="text-[12px] leading-relaxed text-sand-500">
                Nothing answered yet today. Each reminder you finish, snooze or dismiss shows up here.
              </p>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-[13px] font-semibold text-sand-100">Coming up</h2>
          {upcomingQueue.length === 0 ? (
            <p className="mt-3 text-[12px] text-sand-500">All reminders are off.</p>
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.05]">
              {upcomingQueue.slice(0, 6).map((item) => {
                const mins = item.nextAt ? Math.max(0, Math.round((item.nextAt - now) / 60_000)) : null
                return (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="truncate text-[12px] text-sand-200">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-[11px] tabular-nums text-sand-500">
                        {paused ? 'paused' : mins !== null ? `${mins} min` : `every ${item.intervalMinutes} min`}
                      </span>
                      <button
                        type="button"
                        onClick={() => data.play(item.animation)}
                        className="pm-focus rounded px-1.5 py-0.5 text-[11px] text-sand-500 underline-offset-2 transition hover:text-sand-100 hover:underline"
                      >
                        Preview
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5 lg:col-span-3">
          <h2 className="text-[13px] font-semibold text-sand-100">Play an animation</h2>
          <p className="mt-0.5 text-[11.5px] text-sand-500">Runs on the desktop avatar right away.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ANIMATIONS.map((animation) => (
              <button
                key={animation.state}
                type="button"
                onClick={() => data.play(animation.state)}
                className="pm-focus rounded-md px-2.5 py-1.5 text-[11.5px] font-medium text-sand-300 ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.05] hover:text-sand-100"
              >
                {animation.label}
              </button>
            ))}
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-sand-500">
            The default intervals (45 min, 20-20-20 for eyes) are common workplace suggestions, not medical advice.
          </p>
        </Card>
      </div>
    </>
  )
}
