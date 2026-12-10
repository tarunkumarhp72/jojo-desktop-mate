import { useEffect, useState } from 'react'
import type { AppSettings, AvatarState, ReminderId } from '@shared/types'
import { Button, Card, Icon, PanelHeader, StatTile } from '../ui'
import type { DeskData } from '../useDeskData'

const ANIMATIONS: { state: AvatarState; label: string; icon: import('../ui').IconName }[] = [
  { state: 'idle', label: 'Idle', icon: 'person' },
  { state: 'walking', label: 'Walking', icon: 'play' },
  { state: 'drinking', label: 'Drinking', icon: 'drop' },
  { state: 'stretching', label: 'Stretching', icon: 'sliders' },
  { state: 'standing', label: 'Standing', icon: 'person' },
  { state: 'talking', label: 'Talking', icon: 'bell' },
  { state: 'happy', label: 'Happy', icon: 'check' },
  { state: 'thinking', label: 'Thinking', icon: 'pause' },
  { state: 'sitting', label: 'Sitting', icon: 'home' },
  { state: 'waving', label: 'Waving', icon: 'play' }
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

function CompletionDonut({
  completed,
  snoozed,
  dismissed
}: {
  completed: number
  snoozed: number
  dismissed: number
}) {
  const total = completed + snoozed + dismissed
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0
  const r = 46
  const c = 2 * Math.PI * r

  const seg = (val: number) => (total > 0 ? (val / total) * c : 0)
  const completedLen = seg(completed)
  const snoozedLen = seg(snoozed)
  const dismissedLen = seg(dismissed)

  return (
    <div className="flex items-center gap-5">
      <div className="relative grid h-28 w-28 shrink-0 place-items-center">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="12" />
          {total > 0 && (
            <>
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="#3b82f6"
                strokeWidth="12"
                strokeDasharray={`${completedLen} ${c}`}
                strokeDashoffset={0}
              />
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="12"
                strokeDasharray={`${snoozedLen} ${c}`}
                strokeDashoffset={-completedLen}
              />
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="12"
                strokeDasharray={`${dismissedLen} ${c}`}
                strokeDashoffset={-(completedLen + snoozedLen)}
              />
            </>
          )}
        </svg>
        <div className="absolute text-center">
          <p className="font-display text-[20px] font-semibold leading-none tabular-nums text-sand-100">
            {total > 0 ? `${rate}%` : '—'}
          </p>
          <p className="mt-1 text-[9.5px] uppercase tracking-wider text-sand-500">Done</p>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-2 text-sand-300">
            <span className="h-2 w-2 rounded-sm bg-[#3b82f6]" />
            Completed
          </span>
          <span className="font-semibold tabular-nums text-sand-100">{completed}</span>
        </div>
        <div className="flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-2 text-sand-300">
            <span className="h-2 w-2 rounded-sm bg-[#f59e0b]" />
            Snoozed
          </span>
          <span className="font-semibold tabular-nums text-sand-100">{snoozed}</span>
        </div>
        <div className="flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-2 text-sand-300">
            <span className="h-2 w-2 rounded-sm bg-[#f43f5e]" />
            Dismissed
          </span>
          <span className="font-semibold tabular-nums text-sand-100">{dismissed}</span>
        </div>
      </div>
    </div>
  )
}

function HabitColumnChart({
  items
}: {
  items: { id: string; label: string; count: number; accent: string }[]
}) {
  const peak = Math.max(1, ...items.map((i) => i.count))
  const chartH = 120

  return (
    <div className="mt-3">
      <div className="relative h-[168px] w-full rounded-md border border-white/[0.06] bg-carbon-950/60 px-4 pb-3 pt-4">
        <div className="pointer-events-none absolute inset-x-4 bottom-8 top-4 flex flex-col justify-between">
          <div className="border-t border-dashed border-white/[0.06]" />
          <div className="border-t border-dashed border-white/[0.06]" />
          <div className="border-t border-white/[0.08]" />
        </div>
        <div className="relative grid h-full grid-cols-6 items-end gap-3">
          {items.map((item) => {
            const barH = item.count === 0 ? 4 : Math.max(10, Math.round((item.count / peak) * 100))
            return (
              <div key={item.id} className="group flex h-full flex-col items-center justify-end">
                <span className="mb-1 text-[10.5px] font-medium tabular-nums text-sand-300">
                  {item.count}
                </span>
                <div
                  className="w-full max-w-[34px] rounded-t-sm transition-all duration-300 group-hover:opacity-90"
                  style={{
                    height: `${barH}px`,
                    backgroundColor: item.count === 0 ? 'rgba(255,255,255,0.08)' : item.accent
                  }}
                />
                <span className="mt-2 truncate text-[10px] text-sand-500">
                  {item.label.split(' ')[0]}
                </span>
              </div>
            )
          })}
        </div>
      </div>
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

  const habitItems = data.reminders.map((r) => ({
    id: r.id,
    label: r.label,
    count: perReminder[r.id] ?? 0,
    accent: r.accent
  }))

  const upcomingQueue = data.reminders
    .filter((r) => r.enabled)
    .map((r) => ({
      ...r,
      nextAt: data.status?.nextFireAt?.[r.id] ?? null
    }))
    .sort((a, b) => (a.nextAt ?? Infinity) - (b.nextAt ?? Infinity))

  return (
    <>
      <PanelHeader
        eyebrow="Overview"
        title={`${settings.companionName} analytics`}
        description="Live wellness telemetry, habit completion breakdown, upcoming break schedule, and animation controls."
        actions={
          <Button variant={paused ? 'solid' : 'ghost'} onClick={() => void data.pause(paused ? null : 60)}>
            <Icon name={paused ? 'play' : 'pause'} className="h-3.5 w-3.5" />
            {paused ? 'Resume reminders' : 'Pause 1 hour'}
          </Button>
        }
      />

      <Card className="px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-md border border-mint-400/30 bg-mint-400/10 text-mint-300">
              <Icon name="person" className="h-5 w-5" />
              <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-carbon-900 ${paused ? 'bg-amber-400' : 'bg-mint-400'}`} />
            </div>
            <div>
              <p className="text-[13.5px] font-semibold text-sand-100">{nextReminderText(data, now)}</p>
              <p className="mt-0.5 text-[11.5px] text-sand-500">
                {paused
                  ? 'Reminders are on hold.'
                  : `Active since ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${data.reminders.filter((r) => r.enabled).length} habits enabled`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => data.play('waving', 'Hello again. How is your posture right now?')}>
              Say hello
            </Button>
            <Button variant="solid" size="sm" onClick={() => void data.pause(paused ? null : 180)}>
              {paused ? 'Resume now' : 'Pause 3 hours'}
            </Button>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Water" value={perReminder.water ?? 0} unit="today" hint="Sips logged" accent="#38bdf8" icon="drop" />
        <StatTile label="Breaks taken" value={(perReminder.movement ?? 0) + (perReminder.stretch ?? 0) + (perReminder.walk ?? 0)} hint="Stand, stretch, walk" accent="#f97316" icon="play" />
        <StatTile label="Eye breaks" value={perReminder.eyes ?? 0} hint="20-20 rule" accent="#ec4899" icon="bell" />
        <StatTile label="Streak" value={data.stats?.streakDays ?? 0} unit="days" hint="Keep it going" accent="#f59e0b" icon="check" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col justify-between p-5">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-[13px] font-semibold text-sand-100">Completion rate</h2>
              <span className="text-[11px] text-sand-500">{data.stats?.total.completed ?? 0} all time</span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-sand-500">Today&apos;s reminder response split</p>
          </div>

          <div className="my-4">
            <CompletionDonut
              completed={today.completed}
              snoozed={today.snoozed}
              dismissed={today.dismissed}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3 text-center">
            <div>
              <p className="text-[15px] font-semibold tabular-nums text-sand-100">{today.completed}</p>
              <p className="text-[10px] uppercase tracking-wider text-sand-500">Done</p>
            </div>
            <div>
              <p className="text-[15px] font-semibold tabular-nums text-sand-100">{today.snoozed}</p>
              <p className="text-[10px] uppercase tracking-wider text-sand-500">Snoozed</p>
            </div>
            <div>
              <p className="text-[15px] font-semibold tabular-nums text-sand-100">{today.dismissed}</p>
              <p className="text-[10px] uppercase tracking-wider text-sand-500">Dismissed</p>
            </div>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-[13px] font-semibold text-sand-100">Habit activity chart</h2>
              <p className="mt-0.5 text-[11.5px] text-sand-500">Completed breaks across each habit today</p>
            </div>
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium tabular-nums text-sand-300">
              {today.completed} total
            </span>
          </div>

          <HabitColumnChart items={habitItems} />

          <div className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {habitItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-[11.5px]">
                <span className="flex items-center gap-2 text-sand-300">
                  <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: item.accent }} />
                  {item.label}
                </span>
                <span className="font-medium tabular-nums text-sand-500">{item.count}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold text-sand-100">Upcoming schedule</h2>
            <span className="text-[11px] text-sand-500">{upcomingQueue.length} active</span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-sand-500">Next reminder triggers</p>

          <div className="mt-3 space-y-2">
            {upcomingQueue.slice(0, 5).map((item) => {
              const mins = item.nextAt ? Math.max(0, Math.round((item.nextAt - now) / 60_000)) : null
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-white/[0.05] bg-carbon-950/50 px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: item.accent }} />
                    <span className="truncate text-[12px] font-medium text-sand-200">{item.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[11px] tabular-nums text-sand-500">
                      {paused ? 'Paused' : mins !== null ? `in ${mins}m` : `q${item.intervalMinutes}m`}
                    </span>
                    <button
                      type="button"
                      onClick={() => data.play(item.animation)}
                      className="pm-focus rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-sand-300 transition hover:bg-mint-400/20 hover:text-mint-200"
                    >
                      Test
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5 lg:col-span-2">
          <div>
            <h2 className="text-[13px] font-semibold text-sand-100">Animation lab</h2>
            <p className="mt-0.5 text-[11.5px] text-sand-500">Preview any of the ten desktop companion states.</p>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {ANIMATIONS.map((animation) => (
                <button
                  key={animation.state}
                  type="button"
                  onClick={() => data.play(animation.state)}
                  className="pm-focus group flex items-center gap-2 rounded-md border border-white/[0.06] bg-carbon-950/50 px-2.5 py-2 text-left transition hover:border-mint-400/40 hover:bg-white/[0.04]"
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded bg-white/[0.05] text-sand-400 transition group-hover:bg-mint-400/20 group-hover:text-mint-300">
                    <Icon name={animation.icon} className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate text-[11.5px] font-medium text-sand-300 group-hover:text-sand-100">
                    {animation.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] leading-relaxed text-sand-500">
            Defaults such as 45 minutes and 20 feet for 20 seconds are common working-wellness suggestions, not medical advice.
          </p>
        </Card>
      </div>
    </>
  )
}
