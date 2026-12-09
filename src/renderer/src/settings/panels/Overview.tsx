import { useEffect, useState } from 'react'
import type { AppSettings, AvatarState, ReminderId } from '@shared/types'
import { Button, Card, Icon, PanelHeader, StatTile } from '../ui'
import type { DeskData } from '../useDeskData'

const ANIMATIONS: { state: AvatarState; label: string; glyph: string }[] = [
  { state: 'idle', label: 'Idle', glyph: '🌿' },
  { state: 'walking', label: 'Walking', glyph: '🚶' },
  { state: 'drinking', label: 'Drinking', glyph: '💧' },
  { state: 'stretching', label: 'Stretching', glyph: '🤸' },
  { state: 'standing', label: 'Standing', glyph: '🧍' },
  { state: 'talking', label: 'Talking', glyph: '💬' },
  { state: 'happy', label: 'Happy', glyph: '😄' },
  { state: 'thinking', label: 'Thinking', glyph: '🤔' },
  { state: 'sitting', label: 'Sitting', glyph: '🪑' },
  { state: 'waving', label: 'Waving', glyph: '👋' }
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
  const peak = Math.max(1, ...Object.values(perReminder))

  return (
    <>
      <PanelHeader
        eyebrow="Overview"
        title={`${settings.companionName} is keeping watch`}
        description="A calm companion on your desktop that nudges you to drink, move, stretch and rest your eyes — without turning your day into a notification feed."
        actions={
          <Button variant={paused ? 'solid' : 'ghost'} onClick={() => void data.pause(paused ? null : 60)}>
            <Icon name={paused ? 'play' : 'pause'} className="h-3.5 w-3.5" />
            {paused ? 'Resume reminders' : 'Pause 1 hour'}
          </Button>
        }
      />

      <Card className="relative overflow-hidden px-5 py-5">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-mint-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-mint-400/12 ring-1 ring-inset ring-mint-400/25">
              <span className="text-[20px]">🧑‍💻</span>
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-carbon-900 bg-mint-400" />
            </div>
            <div>
              <p className="text-[13.5px] font-semibold text-sand-100">{nextReminderText(data, now)}</p>
              <p className="mt-1 text-[12px] text-sand-500">
                {paused
                  ? 'Reminders are on hold. Enjoy the quiet.'
                  : `Looking after you since ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}.`}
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
        <StatTile label="Water" value={perReminder.water ?? 0} unit="today" hint="Sips logged" accent="#38bdf8" />
        <StatTile label="Breaks taken" value={(perReminder.movement ?? 0) + (perReminder.stretch ?? 0) + (perReminder.walk ?? 0)} hint="Stand, stretch, walk" accent="#a78bfa" />
        <StatTile label="Eye breaks" value={perReminder.eyes ?? 0} hint="20–20 rule" accent="#f472b6" />
        <StatTile label="Streak" value={data.stats?.streakDays ?? 0} unit="days" hint="Keep it going" accent="#fbbf24" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold text-sand-100">Today by habit</h2>
            <span className="text-[11px] text-sand-500">{today.completed} completed</span>
          </div>

          <div className="mt-4 space-y-3">
            {data.reminders.map((reminder) => {
              const count = perReminder[reminder.id] ?? 0
              return (
                <div key={reminder.id} className="flex items-center gap-3">
                  <span className="w-[92px] shrink-0 text-[11.5px] text-sand-300">{reminder.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${Math.max(count === 0 ? 0 : 8, (count / peak) * 100)}%`,
                        background: `linear-gradient(90deg, ${reminder.accent}66, ${reminder.accent})`
                      }}
                    />
                  </div>
                  <span className="w-5 text-right text-[11.5px] tabular-nums text-sand-500">{count}</span>
                </div>
              )
            })}
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/5 pt-4 text-center">
            <div>
              <p className="text-[16px] font-semibold text-sand-100">{today.snoozed}</p>
              <p className="text-[10.5px] uppercase tracking-wider text-sand-500">Snoozed</p>
            </div>
            <div>
              <p className="text-[16px] font-semibold text-sand-100">{today.dismissed}</p>
              <p className="text-[10.5px] uppercase tracking-wider text-sand-500">Dismissed</p>
            </div>
            <div>
              <p className="text-[16px] font-semibold text-sand-100">{data.stats?.total.completed ?? 0}</p>
              <p className="text-[10.5px] uppercase tracking-wider text-sand-500">All time</p>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-[13px] font-semibold text-sand-100">Animation lab</h2>
          <p className="mt-1 text-[11.5px] text-sand-500">All ten states, straight on your desktop.</p>

          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {ANIMATIONS.map((animation) => (
              <button
                key={animation.state}
                type="button"
                onClick={() => data.play(animation.state)}
                className="pm-focus group flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/[0.06]"
              >
                <span className="grid h-6 w-6 place-items-center rounded-md bg-white/[0.05] text-[11px] transition group-hover:bg-mint-400/15">
                  {animation.glyph}
                </span>
                <span className="text-[11.5px] font-medium text-sand-300 group-hover:text-sand-100">
                  {animation.label}
                </span>
              </button>
            ))}
          </div>

          <p className="mt-3 border-t border-white/5 pt-3 text-[11px] leading-relaxed text-sand-500">
            The avatar window pops up briefly so you can see the motion. The real model is a swappable
            GLB — see the Avatar tab.
          </p>
        </Card>
      </div>

      <p className="mt-5 text-[11px] leading-relaxed text-sand-500">
        Defaults such as “45 minutes” and “20 feet for 20 seconds” are common working-wellness
        suggestions, not medical advice. Adjust everything to suit your body and your day.
      </p>
    </>
  )
}
