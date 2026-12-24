import { useEffect, useState } from 'react'
import { getAvatarDefinition } from '@shared/avatars'
import type { AppSettings, AvatarState, DailyPoint, ReminderId, Season, WeatherState } from '@shared/types'
import { bridge } from '../../lib/bridge'
import { Button, Card, Icon, type IconName } from '../ui'
import type { DeskData } from '../useDeskData'
import { DAY_LENGTH, DayTypeSelect } from '../DayType'
import { FestivalCard } from '../Festival'
import { WeatherBlock } from '../Weather'
import { SnowmanCard } from '../SnowmanCard'

const ANIMATIONS: { state: AvatarState; label: string; icon: IconName }[] = [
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

const SHORT_LABELS: Record<string, string> = {
  water: 'Drink',
  movement: 'Stand',
  walk: 'Walking',
  stretch: 'Stretch',
  eyes: 'Eye',
  posture: 'Posture'
}

const TIME_BUCKETS = ['12a', '3a', '6a', '9a', '12p', '3p', '6p', '9p']

function useNow(interval = 20_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), interval)
    return () => window.clearInterval(id)
  }, [interval])
  return now
}

function ProfilePhoto({
  src,
  alt,
  loading
}: {
  src: string | null
  alt: string
  loading: boolean
}) {
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>(src ? 'loading' : 'error')

  useEffect(() => {
    setImgState(src ? 'loading' : 'error')
  }, [src])

  const showShimmer = loading || (Boolean(src) && imgState === 'loading')
  const showImage = Boolean(src) && imgState !== 'error'

  return (
    <div className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.04] text-sand-300 ring-1 ring-inset ring-white/10">
      {showShimmer ? (
        <div
          data-shimmer="profile"
          className="pm-shimmer absolute inset-0 z-10 rounded-xl"
          aria-hidden="true"
        />
      ) : null}
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          onLoad={() => setImgState('loaded')}
          onError={() => {
            setImgState('error')
            // The 3T photo link expires; jojo fetches a fresh one and the photo comes back.
            bridge.shift.photoFailed()
          }}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : !loading ? (
        <Icon name="person" className="h-7 w-7 text-sand-400" />
      ) : null}
    </div>
  )
}

function formatHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  return [hours, mins, secs].map((v) => String(v).padStart(2, '0')).join(':')
}

function formatShiftTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function ShiftCountdownCard({
  data,
  onOpenGeneral,
  onOpenLink3t
}: {
  data: DeskData
  onOpenGeneral: () => void
  onOpenLink3t: () => void
}) {
  const now = useNow(1000)
  const [syncing, setSyncing] = useState(false)
  const shift = data.shift

  const handleSync = async () => {
    setSyncing(true)
    try {
      await data.refreshShift()
    } finally {
      setSyncing(false)
    }
  }

  const manual = shift?.mode === 'manual'
  const punchInAt = (manual ? shift.manualShift?.startAt : shift?.punchInAt) ?? null
  const shiftEndAt = (manual ? shift.manualShift?.endAt : shift?.shiftEndAt) ?? null
  const shiftTotalMs = punchInAt && shiftEndAt ? Math.max(1, shiftEndAt - punchInAt) : 1
  const remainingMs = shiftEndAt ? Math.max(0, shiftEndAt - now) : 0
  const elapsedPct =
    punchInAt && shiftEndAt
      ? Math.min(100, Math.max(0, Math.round(((now - punchInAt) / shiftTotalMs) * 100)))
      : 0

  if (shift === null) {
    return (
      <Card className="flex flex-col justify-between px-5 py-4 lg:col-span-5">
        <div>
          <p className="text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">Shift countdown</p>
          <p className="mt-1 font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">Loading schedule…</p>
        </div>
        <p className="mt-2 text-[length:var(--fs-hint)] text-sand-500">
          Checking 3T attendance connection.
        </p>
      </Card>
    )
  }

  if (shift.mode === 'biometric' && !shift.connected) {
    return (
      <Card className="flex flex-col justify-between px-5 py-4 lg:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">Shift countdown</p>
            <p className="mt-1 font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">Daily 9h 30m timer</p>
          </div>
          <Button variant="solid" size="sm" onClick={onOpenLink3t}>
            Link with 3T
          </Button>
        </div>
        <p className="mt-2 text-[length:var(--fs-hint)] text-sand-500">
          Track your 9h 30m shift automatically from daily 3T punch-ins.
        </p>
      </Card>
    )
  }

  const action = !shift.connected ? (
    <Button variant="solid" size="sm" className="shrink-0 whitespace-nowrap" onClick={onOpenLink3t}>
      Link with 3T
    </Button>
  ) : manual ? (
    <Button variant="ghost" size="sm" onClick={onOpenGeneral}>
      Manage
    </Button>
  ) : (
    <Button variant="ghost" size="sm" onClick={() => void handleSync()} disabled={syncing}>
      {syncing ? 'Syncing…' : 'Sync'}
    </Button>
  )

  const shiftLength = DAY_LENGTH[shift.dayType ?? 'full']
  const controls = (
    <div className="flex shrink-0 items-center gap-2">
      <DayTypeSelect data={data} />
      {action}
    </div>
  )

  if (!punchInAt || !shiftEndAt) {
    return (
      <Card className="flex flex-col justify-between px-5 py-4 lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div>
            <p className="text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">Shift countdown</p>
            <p className="mt-1 font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">
              {manual ? 'Waiting for first login' : shift.error ? 'Sync unavailable' : 'Waiting for punch-in'}
            </p>
          </div>
          {controls}
        </div>
        <p className="mt-2 text-[length:var(--fs-hint)] text-sand-500">
          {manual
            ? `Your ${shiftLength} shift starts at your first login today.`
            : shift.error
              ? shift.error
              : `No punch-in yet for ${shift.date}. Starts the ${shiftLength} window on first punch.`}
        </p>
      </Card>
    )
  }

  const ended = now >= shiftEndAt

  return (
    <Card className="flex flex-col justify-between px-5 py-4 lg:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2">
          <p className="whitespace-nowrap text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">
            Shift remaining
          </p>
          <span
            className="whitespace-nowrap rounded-full px-2 py-0.5 text-[length:var(--fs-micro)] font-semibold"
            style={
              ended
                ? { backgroundColor: '#f59e0b22', color: '#d97706' }
                : { backgroundColor: '#34d39922', color: '#10b981' }
            }
          >
            {ended ? 'Shift ended' : now < punchInAt ? 'Not started' : 'Active'}
          </span>
        </div>
        {controls}
      </div>
      <div className="mt-2">
        <p className="font-display text-[24px] font-semibold tabular-nums leading-none text-sand-100">
          {formatHms(remainingMs)}
        </p>
      </div>

      <div className="mt-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${elapsedPct}%`,
              backgroundColor: ended ? '#f59e0b' : '#38bdf8'
            }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[length:var(--fs-micro)] tabular-nums text-sand-500">
          <span>In {formatShiftTime(punchInAt)}</span>
          <span>{elapsedPct}%</span>
          <span>Out {formatShiftTime(shiftEndAt)}</span>
        </div>
      </div>
    </Card>
  )
}

function shortHabitLabel(id: string, label: string): string {
  if (SHORT_LABELS[id]) return SHORT_LABELS[id]
  return label.trim().split(/\s+/)[0] || label
}

function CompletionDonut({
  completed,
  snoozed,
  dismissed,
  totalAllTime
}: {
  completed: number
  snoozed: number
  dismissed: number
  totalAllTime: number
}) {
  const [hovered, setHovered] = useState<'completed' | 'snoozed' | 'dismissed' | null>(null)
  const total = completed + snoozed + dismissed
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0

  const radius = 38
  const circumference = 2 * Math.PI * radius
  const slices = [
    { key: 'completed' as const, label: 'Completed', value: completed, color: '#3b82f6' },
    { key: 'snoozed' as const, label: 'Snoozed', value: snoozed, color: '#f59e0b' },
    { key: 'dismissed' as const, label: 'Dismissed', value: dismissed, color: '#f43f5e' }
  ]

  let offset = 0
  const arcs = slices.map((slice) => {
    const length = total > 0 ? (slice.value / total) * circumference : 0
    const arc = { ...slice, length, offset }
    offset += length
    return arc
  })

  const focused = hovered ? slices.find((s) => s.key === hovered) : null

  return (
    <Card className="flex flex-col justify-between p-5 lg:col-span-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Completion rate</h2>
          <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">Today&apos;s reminder response split</p>
        </div>
        <span className="text-[length:var(--fs-micro)] tabular-nums text-sand-500">{totalAllTime} all time</span>
      </div>

      <div className="my-5 flex items-center justify-between gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="10"
              className="text-sand-500/15"
            />
            {total > 0 &&
              arcs.map((arc) =>
                arc.length > 0 ? (
                  <circle
                    key={arc.key}
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={hovered === arc.key ? 12 : 10}
                    strokeDasharray={`${arc.length} ${circumference}`}
                    strokeDashoffset={-arc.offset}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all duration-300"
                    style={{ opacity: hovered && hovered !== arc.key ? 0.35 : 1 }}
                    onMouseEnter={() => setHovered(arc.key)}
                    onMouseLeave={() => setHovered(null)}
                  />
                ) : null
              )}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[20px] font-semibold leading-none tabular-nums text-sand-100">
              {focused ? focused.value : `${completionPct}%`}
            </span>
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-sand-500">
              {focused ? focused.label : 'Done'}
            </span>
          </div>
        </div>

        <ul className="min-w-0 flex-1 space-y-2.5">
          {slices.map((slice) => (
            <li
              key={slice.key}
              onMouseEnter={() => setHovered(slice.key)}
              onMouseLeave={() => setHovered(null)}
              className="flex cursor-default items-center justify-between gap-2 text-[length:var(--fs-body)] transition-opacity"
              style={{ opacity: hovered && hovered !== slice.key ? 0.55 : 1 }}
            >
              <span className="flex items-center gap-2 text-sand-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: slice.color }} />
                {slice.label}
              </span>
              <span className="font-semibold tabular-nums text-sand-100">{slice.value}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-3 border-t border-white/[0.07] pt-3.5 text-center">
        <div>
          <p className="text-[length:var(--fs-lead)] font-semibold tabular-nums text-sand-100">{completed}</p>
          <p className="mt-0.5 text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">Done</p>
        </div>
        <div>
          <p className="text-[length:var(--fs-lead)] font-semibold tabular-nums text-sand-100">{snoozed}</p>
          <p className="mt-0.5 text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">Snoozed</p>
        </div>
        <div>
          <p className="text-[length:var(--fs-lead)] font-semibold tabular-nums text-sand-100">{dismissed}</p>
          <p className="mt-0.5 text-[length:var(--fs-micro)] font-medium uppercase tracking-wider text-sand-500">Dismissed</p>
        </div>
      </div>
    </Card>
  )
}

function HabitBarChart({
  items
}: {
  items: { id: string; label: string; shortLabel: string; count: number; accent: string }[]
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const totalToday = items.reduce((sum, i) => sum + i.count, 0)
  const peak = Math.max(1, ...items.map((i) => i.count))

  return (
    <Card className="flex flex-col justify-between p-5 lg:col-span-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Habit activity chart</h2>
          <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">Completed breaks across each habit today</p>
        </div>
        <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[length:var(--fs-micro)] font-medium tabular-nums text-sand-300 ring-1 ring-inset ring-white/[0.07]">
          {totalToday} total
        </span>
      </div>

      <div className="relative mt-4 rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 pb-3 pt-5">
        <div className="pointer-events-none absolute inset-x-4 bottom-9 top-6 flex flex-col justify-between">
          {[0, 1, 2, 3].map((line) => (
            <div key={line} className="border-b border-dashed border-white/[0.07]" />
          ))}
        </div>

        <div className="relative flex h-32 items-end justify-around gap-2">
          {items.map((item) => {
            const pct = item.count > 0 ? Math.max(10, Math.round((item.count / peak) * 100)) : 0
            const active = hoveredId === item.id
            return (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-[length:var(--fs-micro)] font-medium tabular-nums text-sand-300">{item.count}</span>
                <div className="flex h-[84px] w-full max-w-[36px] items-end justify-center">
                  {pct > 0 ? (
                    <div
                      className="w-full rounded-t-md transition-all duration-300"
                      style={{
                        height: `${pct}%`,
                        backgroundColor: item.accent,
                        opacity: hoveredId && !active ? 0.5 : 1,
                        transform: active ? 'scaleY(1.03)' : 'scaleY(1)',
                        transformOrigin: 'bottom'
                      }}
                    />
                  ) : (
                    <div className="h-[3px] w-full rounded-full bg-white/10" />
                  )}
                </div>
                <span className="truncate text-[length:var(--fs-micro)] text-sand-500">{item.shortLabel}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            onMouseEnter={() => setHoveredId(item.id)}
            onMouseLeave={() => setHoveredId(null)}
            className="flex items-center justify-between gap-2 text-[length:var(--fs-hint)] transition-opacity"
            style={{ opacity: hoveredId && hoveredId !== item.id ? 0.55 : 1 }}
          >
            <span className="flex min-w-0 items-center gap-2 text-sand-300">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.accent }} />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="font-semibold tabular-nums text-sand-200">{item.count}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

function WeeklyAndRhythm({ weekly, hourlyToday }: { weekly: DailyPoint[]; hourlyToday: number[] }) {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null)
  const [hoveredHour, setHoveredHour] = useState<number | null>(null)

  const weekTotals = weekly.map((d) => d.completed + d.snoozed + d.dismissed)
  const maxWeekTotal = Math.max(1, ...weekTotals)
  const weekCompleted = weekly.reduce((sum, d) => sum + d.completed, 0)
  const dailyAvg = weekly.length > 0 ? (weekCompleted / weekly.length).toFixed(1) : '0.0'
  const bestDay = weekly.reduce<DailyPoint | null>(
    (best, d) => (!best || d.completed > best.completed ? d : best),
    null
  )

  const maxHour = Math.max(1, ...hourlyToday)
  const currentBucket = Math.min(7, Math.floor(new Date().getHours() / 3))
  const peakIdx = hourlyToday.reduce((best, val, idx, arr) => (val > arr[best] ? idx : best), 0)
  const hasTodayActivity = hourlyToday.some((v) => v > 0)

  const focusedDay = hoveredDay ? weekly.find((d) => d.day === hoveredDay) : null

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-5">
      <Card className="flex flex-col justify-between p-5 lg:col-span-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">7-day daily progress</h2>
            <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">
              {focusedDay
                ? `${focusedDay.label} (${focusedDay.day}): ${focusedDay.completed} done · ${focusedDay.snoozed} snoozed · ${focusedDay.dismissed} dismissed`
                : 'Completed, snoozed and dismissed reminders over the last week'}
            </p>
          </div>
          <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[length:var(--fs-micro)] font-medium tabular-nums text-sand-300 ring-1 ring-inset ring-white/[0.07]">
            {weekCompleted} done
          </span>
        </div>

        <div className="mt-4 flex h-32 items-end justify-between gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 pb-3 pt-4">
          {weekly.map((point, idx) => {
            const total = point.completed + point.snoozed + point.dismissed
            const isToday = idx === weekly.length - 1
            const barH = total > 0 ? Math.max(10, Math.round((total / maxWeekTotal) * 76)) : 0
            const compH = total > 0 ? Math.round((point.completed / total) * barH) : 0
            const snoozeH = total > 0 ? Math.round((point.snoozed / total) * barH) : 0
            const dismissH = Math.max(0, barH - compH - snoozeH)

            return (
              <div
                key={point.day}
                onMouseEnter={() => setHoveredDay(point.day)}
                onMouseLeave={() => setHoveredDay(null)}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-[length:var(--fs-micro)] tabular-nums text-sand-300">{point.completed}</span>
                <div className="flex h-[76px] w-full max-w-[30px] flex-col justify-end overflow-hidden rounded-t-md">
                  {barH > 0 ? (
                    <>
                      {dismissH > 0 && <div style={{ height: `${dismissH}px`, backgroundColor: '#f43f5e' }} />}
                      {snoozeH > 0 && <div style={{ height: `${snoozeH}px`, backgroundColor: '#f59e0b' }} />}
                      {compH > 0 && <div style={{ height: `${compH}px`, backgroundColor: '#3b82f6' }} />}
                    </>
                  ) : (
                    <div className="h-[3px] w-full rounded-full bg-white/10" />
                  )}
                </div>
                <span
                  className={`text-[length:var(--fs-micro)] ${
                    isToday ? 'font-semibold text-sand-100' : 'text-sand-500'
                  }`}
                >
                  {isToday ? 'Today' : point.label}
                </span>
              </div>
            )
          })}
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-3 text-[length:var(--fs-hint)]">
          <div>
            <span className="text-sand-500">Daily avg</span>
            <p className="mt-0.5 font-semibold tabular-nums text-sand-100">{dailyAvg} breaks</p>
          </div>
          <div>
            <span className="text-sand-500">Best day</span>
            <p className="mt-0.5 font-semibold tabular-nums text-sand-100">
              {bestDay && bestDay.completed > 0 ? `${bestDay.label} (${bestDay.completed})` : '—'}
            </p>
          </div>
          <div>
            <span className="text-sand-500">Legend</span>
            <p className="mt-0.5 flex items-center gap-2 text-[length:var(--fs-micro)] text-sand-300">
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#3b82f6]" />Done</span>
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#f59e0b]" />Later</span>
              <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#f43f5e]" />Skip</span>
            </p>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col justify-between p-5 lg:col-span-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Today&apos;s rhythm</h2>
            <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">
              {hoveredHour !== null
                ? `${TIME_BUCKETS[hoveredHour]} window: ${hourlyToday[hoveredHour]} completed`
                : 'Completed breaks by 3-hour window'}
            </p>
          </div>
          <span className="text-[length:var(--fs-micro)] tabular-nums text-sand-500">
            {hasTodayActivity ? `Peak ${TIME_BUCKETS[peakIdx]}` : 'No data yet'}
          </span>
        </div>

        <div className="mt-4 flex h-32 items-end justify-between gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 pb-3 pt-4">
          {hourlyToday.map((count, idx) => {
            const pct = count > 0 ? Math.max(12, Math.round((count / maxHour) * 76)) : 0
            const isNow = idx === currentBucket
            return (
              <div
                key={TIME_BUCKETS[idx]}
                onMouseEnter={() => setHoveredHour(idx)}
                onMouseLeave={() => setHoveredHour(null)}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-[length:var(--fs-micro)] tabular-nums text-sand-300">{count > 0 ? count : ''}</span>
                <div className="flex h-[76px] w-full items-end justify-center">
                  {pct > 0 ? (
                    <div
                      className="w-full max-w-[18px] rounded-t-md transition-all duration-300"
                      style={{
                        height: `${pct}%`,
                        backgroundColor: isNow ? '#38bdf8' : '#34d399',
                        opacity: hoveredHour !== null && hoveredHour !== idx ? 0.45 : 1
                      }}
                    />
                  ) : (
                    <div
                      className={`h-[3px] w-full max-w-[18px] rounded-full ${
                        isNow ? 'bg-[#38bdf8]/40' : 'bg-white/10'
                      }`}
                    />
                  )}
                </div>
                <span className={`text-[length:var(--fs-micro)] ${isNow ? 'font-semibold text-sand-100' : 'text-sand-500'}`}>
                  {TIME_BUCKETS[idx]}
                </span>
              </div>
            )
          })}
        </div>

        <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.07] pt-3 text-[length:var(--fs-hint)]">
          <span className="text-sand-500">Current window</span>
          <span className="font-semibold text-sand-100">{TIME_BUCKETS[currentBucket]} · {hourlyToday[currentBucket]} done</span>
        </div>
      </Card>
    </div>
  )
}

export function Overview({
  data,
  settings,
  season,
  weather,
  onOpenGeneral,
  onOpenLink3t
}: {
  data: DeskData
  settings: AppSettings
  season: Season
  weather: WeatherState
  notify: (message: string) => void
  onOpenGeneral: () => void
  onOpenLink3t: () => void
}) {
  const now = useNow()
  const paused = Boolean(data.status?.pausedUntil && data.status.pausedUntil > now)
  const today = data.stats?.today ?? { completed: 0, snoozed: 0, dismissed: 0 }
  const total = data.stats?.total ?? { completed: 0, snoozed: 0, dismissed: 0 }
  const perReminder = data.stats?.perReminder ?? ({} as Record<ReminderId, number>)
  const totalAllTime = total.completed + total.snoozed + total.dismissed
  const weekly = data.stats?.weekly ?? []
  const hourlyToday = data.stats?.hourlyToday ?? Array.from({ length: 8 }, () => 0)
  const shift = data.shift
  const avatar = getAvatarDefinition(settings.avatarChoice)
  const companionDisplayName = settings.companionName?.trim() || 'jojo'
  const roleLine =
    [shift?.designation, shift?.departmentName].filter(Boolean).join(' · ') ||
    shift?.employeeNumber ||
    '3T attendance linked'

  const habitItems = data.reminders.map((r) => ({
    id: r.id,
    label: r.label,
    shortLabel: shortHabitLabel(r.id, r.label),
    count: perReminder[r.id] ?? 0,
    accent: r.accent || '#38bdf8'
  }))

  const upcomingQueue = data.reminders
    .filter((r) => r.enabled)
    .map((r) => ({ ...r, nextAt: data.status?.nextFireAt?.[r.id] ?? null }))
    .sort((a, b) => (a.nextAt ?? Infinity) - (b.nextAt ?? Infinity))

  const kpis: {
    label: string
    value: number
    suffix?: string
    note: string
    icon: IconName
    accent: string
  }[] = [
    {
      label: 'Water',
      value: perReminder.water ?? 0,
      suffix: 'today',
      note: 'Sips logged',
      icon: 'drop',
      accent: '#38bdf8'
    },
    {
      label: 'Breaks taken',
      value: (perReminder.movement ?? 0) + (perReminder.stretch ?? 0) + (perReminder.walk ?? 0) + (perReminder.posture ?? 0),
      note: 'Stand, stretch, walk',
      icon: 'play',
      accent: '#fb923c'
    },
    {
      label: 'Eye breaks',
      value: perReminder.eyes ?? 0,
      note: '20-20-20 rule',
      icon: 'bell',
      accent: '#f472b6'
    },
    {
      label: 'Streak',
      value: data.stats?.streakDays ?? 0,
      suffix: (data.stats?.streakDays ?? 0) === 1 ? 'day' : 'days',
      note: (data.stats?.streakDays ?? 0) > 0 ? 'Keep it going' : 'Start today',
      icon: 'check',
      accent: '#fbbf24'
    }
  ]

  return (
    <>
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <Card className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 lg:col-span-7">
          {/* With the weather on, the buttons sit under the name and the sky takes the other half. */}
          <div className={weather.status === 'off' ? 'contents' : 'min-w-0 space-y-3'}>
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <ProfilePhoto
              src={shift?.connected ? shift.profileImage : null}
              alt={shift?.employeeName ?? 'User profile'}
              loading={shift === null}
            />
            <div className="min-w-0 pl-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-[length:var(--fs-lead)] font-semibold text-sand-100">
                  {shift === null
                    ? 'Loading profile…'
                    : shift.connected
                      ? (shift.employeeName ?? shift.email ?? '3T User')
                      : companionDisplayName}
                </p>
                {paused ? (
                  <span
                    className="rounded-full px-2 py-0.5 text-[length:var(--fs-micro)] font-semibold"
                    style={{ backgroundColor: '#f59e0b22', color: '#d97706' }}
                  >
                    Paused
                  </span>
                ) : null}
              </div>
              <p className="mt-1 truncate text-[length:var(--fs-body)] text-sand-500">
                {shift === null
                  ? 'Fetching your account details'
                  : shift.connected
                    ? roleLine
                    : `${avatar.label} · ${upcomingQueue.length} of ${data.reminders.length} habits active`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => data.play('waving', 'Hello! How are you?')}>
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
                <Button variant="solid" size="sm" onClick={() => void data.pause(180)}>
                  Pause 3 hours
                </Button>
              </>
            )}
          </div>
          </div>
          <WeatherBlock state={weather} />
        </Card>

        <ShiftCountdownCard data={data} onOpenGeneral={onOpenGeneral} onOpenLink3t={onOpenLink3t} />
      </div>

      {season.festival === 'christmas' || (season.winter && !season.festival) ? (
        <SnowmanCard breaks={today.completed} festive={season.festival === 'christmas'} />
      ) : (
        <FestivalCard look={season.festival ?? season.name} title={season.title} breaks={today.completed} weather={weather.weather} />
      )}

      <div className="mt-4 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="p-4">
            <div className="flex items-center gap-2.5">
              <span
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md ring-1 ring-inset"
                style={{
                  backgroundColor: `${kpi.accent}20`,
                  color: kpi.accent,
                  boxShadow: `inset 0 0 0 1px ${kpi.accent}40`
                }}
              >
                <Icon name={kpi.icon} className="h-3.5 w-3.5" />
              </span>
              <span className="text-[length:var(--fs-body)] font-medium text-sand-300">{kpi.label}</span>
            </div>
            <p className="mt-3 text-[26px] font-semibold leading-none tabular-nums text-sand-100">
              {kpi.value}
              {kpi.suffix ? (
                <span className="ml-1.5 text-[length:var(--fs-hint)] font-normal text-sand-500">{kpi.suffix}</span>
              ) : null}
            </p>
            <p className="mt-1.5 text-[length:var(--fs-micro)] text-sand-500">{kpi.note}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <CompletionDonut
          completed={today.completed}
          snoozed={today.snoozed}
          dismissed={today.dismissed}
          totalAllTime={totalAllTime}
        />
        <HabitBarChart items={habitItems} />
      </div>

      <WeeklyAndRhythm weekly={weekly} hourlyToday={hourlyToday} />

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Upcoming schedule</h2>
              <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">Next reminder triggers</p>
            </div>
            <span className="text-[length:var(--fs-micro)] text-sand-500">{upcomingQueue.length} active</span>
          </div>

          {upcomingQueue.length === 0 ? (
            <p className="mt-4 text-[length:var(--fs-body)] text-sand-500">All reminders are off.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {upcomingQueue.slice(0, 6).map((item) => {
                const mins = item.nextAt ? Math.max(0, Math.round((item.nextAt - now) / 60_000)) : null
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-[length:var(--fs-body)] font-medium text-sand-200">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.accent || '#38bdf8' }}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-[length:var(--fs-micro)] tabular-nums text-sand-500">
                      {paused ? 'paused' : mins !== null ? `in ${mins}m` : `every ${item.intervalMinutes}m`}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5 lg:col-span-3">
          <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Animation lab</h2>
          <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">
            Preview any of the ten desktop companion states.
          </p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {ANIMATIONS.map((animation) => (
              <button
                key={animation.state}
                type="button"
                onClick={() => data.play(animation.state)}
                className="pm-focus inline-flex items-center gap-1.5 rounded-lg bg-white/[0.03] px-3 py-2 text-[length:var(--fs-hint)] font-medium text-sand-300 ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.07] hover:text-sand-100"
              >
                <Icon name={animation.icon} className="h-3.5 w-3.5 shrink-0 text-sand-500" />
                <span>{animation.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-[length:var(--fs-micro)] leading-relaxed text-sand-500">
            The default intervals (45 min, 20-20-20 for eyes) are common workplace suggestions, not medical advice.
          </p>
        </Card>
      </div>
    </>
  )
}
