import type { DailyShiftRecord, DayType } from '@shared/types'
import { Select } from './ui'
import type { DeskData } from './useDeskData'

export const DAY_LENGTH: Record<DayType, string> = { full: '9h 30m', half: '4h 45m', short: '7h 30m' }

const DAY_TYPE_OPTIONS: { value: DayType; label: string; hint: string }[] = [
  { value: 'full', label: 'Full day', hint: DAY_LENGTH.full },
  { value: 'half', label: 'Half day', hint: DAY_LENGTH.half },
  { value: 'short', label: 'Short leave', hint: DAY_LENGTH.short }
]

/** Full day, half day or short leave for today. The shift end and reminders follow it. */
export function DayTypeSelect({ data }: { data: DeskData }) {
  const value = data.shift?.dayType ?? 'full'
  return (
    <Select
      label="Today's day type"
      value={value}
      options={DAY_TYPE_OPTIONS}
      onChange={(type) => void data.setDayType(type)}
    />
  )
}

export type DayKind = DayType | 'holiday'

const KIND_LABEL: Record<DayKind, string> = {
  full: 'Full day',
  half: 'Half day',
  short: 'Short leave',
  holiday: 'Holiday'
}

const KIND_STYLE: Record<DayKind, { backgroundColor: string; color: string }> = {
  full: { backgroundColor: '#34d39922', color: '#10b981' },
  half: { backgroundColor: '#f59e0b22', color: '#d97706' },
  short: { backgroundColor: '#a78bfa22', color: '#8b5cf6' },
  holiday: { backgroundColor: '#f8717122', color: '#ef4444' }
}

export function DayChip({ kind }: { kind: DayKind }) {
  return (
    <span
      className="whitespace-nowrap rounded-full px-1.5 py-0.5 text-[length:var(--fs-micro)] font-semibold"
      style={KIND_STYLE[kind]}
    >
      {KIND_LABEL[kind]}
    </span>
  )
}

/** 3T gives the worked time as hours.minutes, so 7.34 is 7h 34m. */
function workedMinutes(duration: number | null): number | null {
  if (duration === null || !Number.isFinite(duration)) return null
  const [hours, minutes = '0'] = duration.toFixed(2).split('.')
  return Number(hours) * 60 + Number(minutes)
}

/**
 * What a past day was, from the time worked: no punch is a holiday, about two hours
 * short is a short leave, about half the shift is a half day, the rest a full day.
 */
export function dayKind(row: DailyShiftRecord): DayKind {
  const worked = workedMinutes(row.duration)
  if (!row.inTime && !worked) return 'holiday'
  if (worked === null) return 'full'
  if (worked >= 8 * 60 + 30) return 'full'
  if (worked >= 6 * 60) return 'short'
  return 'half'
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * This month's rows with the weekdays 3T has no record for added as holidays.
 * Saturdays and Sundays without a record are left out. Newest first.
 */
export function withHolidays(rows: DailyShiftRecord[], today: string): DailyShiftRecord[] {
  const known = new Set(rows.map((row) => row.date))
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today)
  if (!match) return rows
  const filled = [...rows]
  const day = new Date(Number(match[1]), Number(match[2]) - 1, 1)
  const end = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  for (; day < end; day.setDate(day.getDate() + 1)) {
    const key = dateKey(day)
    const weekend = day.getDay() === 0 || day.getDay() === 6
    if (!known.has(key) && !weekend) {
      filled.push({ date: key, inTime: null, outTime: null, shiftEndTime: null, duration: null, punches: [] })
    }
  }
  return filled.sort((a, b) => b.date.localeCompare(a.date))
}
