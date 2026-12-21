import { DAY_TYPE_MINUTES, type DayType, type ManualShift } from '@shared/types'
import { readRuntime, writeRuntime } from './db'

/** 9 hours 30 minutes, the same length a 3T shift gets from its punch-in. */
export const SHIFT_DURATION_MS = (9 * 60 + 30) * 60_000
/** A login after midnight still belongs to the previous day, so it never starts a shift. */
const DAY_START_HOUR = 5
const RUNTIME_KEY = 'shift.manual'
const DAY_TYPE_KEY = 'shift.dayType'

interface StoredManualShift extends ManualShift {
  day: string
}

/** Midnight of the working day `now` falls in. */
function workdayStart(now: number): Date {
  const day = new Date(now)
  if (day.getHours() < DAY_START_HOUR) day.setDate(day.getDate() - 1)
  day.setHours(0, 0, 0, 0)
  return day
}

const dayKey = (now: number): string => workdayStart(now).toDateString()

/** Today's day type; a new day starts as a full day again. */
export function getDayType(now = Date.now()): DayType {
  const stored = readRuntime<{ day: string; type: DayType } | null>(DAY_TYPE_KEY, null)
  return stored && stored.day === dayKey(now) && stored.type in DAY_TYPE_MINUTES ? stored.type : 'full'
}

/** Shift length for today's day type, in ms. */
export function shiftDurationMs(now = Date.now()): number {
  return DAY_TYPE_MINUTES[getDayType(now)] * 60_000
}

/** Choose today's day type. A manual shift that has started gets its end moved to match. */
export function setDayType(type: DayType, now = Date.now()): void {
  if (!(type in DAY_TYPE_MINUTES)) throw new Error('Unknown day type')
  writeRuntime(DAY_TYPE_KEY, { day: dayKey(now), type })
  const current = getManualShift(now)
  if (current) writeRuntime(RUNTIME_KEY, { day: dayKey(now), startAt: current.startAt, endAt: current.startAt + shiftDurationMs(now) })
}

/** Today's shift, or null until the first login of the day. */
export function getManualShift(now = Date.now()): ManualShift | null {
  const stored = readRuntime<StoredManualShift | null>(RUNTIME_KEY, null)
  if (!stored) return null
  // A shift that runs past the start of the next day is finished before a new one begins.
  const running = now >= stored.startAt && now < stored.endAt
  if (stored.day !== dayKey(now) && !running) return null
  return { startAt: stored.startAt, endAt: stored.endAt }
}

/** Call while the user is at the PC. Returns true when this was the first login of the day. */
export function startManualShiftIfNeeded(now = Date.now()): boolean {
  if (new Date(now).getHours() < DAY_START_HOUR || getManualShift(now)) return false
  writeRuntime(RUNTIME_KEY, { day: dayKey(now), startAt: now, endAt: now + shiftDurationMs(now) })
  return true
}

/** Change today's times ("HH:MM"). A new start moves the end with it unless an end is given too. */
export function editManualShift(patch: { start?: string; end?: string }, now = Date.now()): void {
  const at = (value: string, after = 0): number => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
    if (!match) throw new Error('Enter a time as HH:MM')
    const time = workdayStart(now)
    time.setHours(Number(match[1]), Number(match[2]))
    if (time.getTime() <= after) time.setDate(time.getDate() + 1)
    return time.getTime()
  }
  const current = getManualShift(now)
  const startAt = patch.start !== undefined ? at(patch.start) : (current?.startAt ?? now)
  const endAt =
    patch.end !== undefined
      ? at(patch.end, startAt)
      : patch.start !== undefined || !current
        ? startAt + shiftDurationMs(now)
        : current.endAt
  writeRuntime(RUNTIME_KEY, { day: dayKey(now), startAt, endAt })
}
