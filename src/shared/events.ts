import { addDays, dateKey } from './festivals'
import type { CalendarEvent, CalendarEventInput, EventRepeat, EventType } from './types'

export const EVENT_TYPES: EventType[] = ['meeting', 'call', 'task', 'birthday', 'other']
export const EVENT_REPEATS: EventRepeat[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly']
/** Minutes before the start. */
export const REMIND_BEFORE = [0, 5, 10, 15, 30, 60, 1440]

const MINUTE = 60_000
/** A reminder this late is still worth showing ("started 5 minutes ago"); after that it was missed. */
const LATE_MS = 10 * MINUTE

/** An event with what has been shown for it. */
export interface StoredEvent extends CalendarEvent {
  /** When the time was last set. Occurrences before it are ignored. */
  savedAt: number
  /** Start of the last occurrence that was shown or missed. */
  handledAt: number
  /** "Remind me later" for the occurrence in handledAt. */
  snoozeAt: number | null
  /** Its id in Google Calendar. */
  googleId: string | null
}

const parts = (date: string): number[] => date.split('-').map(Number)
const daysInMonth = (y: number, m: number): number => new Date(y, m, 0).getDate()

export function occursOn(event: Pick<CalendarEvent, 'date' | 'repeat'>, date: string): boolean {
  if (date < event.date) return false
  if (date === event.date) return event.repeat !== 'weekdays' || isWeekday(date)
  const [y, m, d] = parts(date)
  const [, startMonth, startDay] = parts(event.date)
  switch (event.repeat) {
    case 'daily':
      return true
    case 'weekdays':
      return isWeekday(date)
    case 'weekly':
      return weekday(date) === weekday(event.date)
    case 'monthly':
      // The 31st falls on the last day of shorter months.
      return d === Math.min(startDay, daysInMonth(y, m))
    case 'yearly':
      return m === startMonth && d === Math.min(startDay, daysInMonth(y, m))
    default:
      return false
  }
}

function weekday(date: string): number {
  const [y, m, d] = parts(date)
  return new Date(y, m - 1, d).getDay()
}
function isWeekday(date: string): boolean {
  return weekday(date) % 6 !== 0
}

export function startsAt(event: Pick<CalendarEvent, 'time'>, date: string): number {
  const [y, m, d] = parts(date)
  const [hours, minutes] = event.time.split(':').map(Number)
  return new Date(y, m - 1, d, hours, minutes).getTime()
}

/** Start of the first occurrence later than `after`, or null when there is none. */
export function nextStart(event: Pick<CalendarEvent, 'date' | 'time' | 'repeat'>, after: number): number | null {
  let date = dateKey(new Date(after))
  if (date < event.date) date = event.date
  for (let i = 0; i <= 367; i++, date = addDays(date, 1)) {
    if (event.repeat === 'none' && date > event.date) return null
    if (occursOn(event, date) && startsAt(event, date) > after) return startsAt(event, date)
  }
  return null
}

/** Why the time can't be used, or null. An event that keeps its old time may still get a new title. */
export function timeProblem(
  event: Pick<CalendarEvent, 'date' | 'time' | 'repeat'>,
  before: Pick<CalendarEvent, 'date' | 'time' | 'repeat'> | null,
  now: number
): string | null {
  if (before && event.date === before.date && event.time === before.time && event.repeat === before.repeat) return null
  if (event.date < dateKey(new Date(now)) && event.date !== before?.date) return 'That day is over. Pick today or later.'
  return nextStart(event, now) === null ? 'That time has already passed. Pick a later one.' : null
}

/** When to remind. Too late for the notice the user asked for means at the start instead. */
function remindAt(event: StoredEvent, start: number): number {
  const early = start - event.remindMinutes * MINUTE
  return early > event.savedAt ? early : start
}

export type DueEvent = { kind: 'show' | 'missed'; start: number }

/** What an event needs right now, if anything. */
export function dueEvent(event: StoredEvent, now: number): DueEvent | null {
  let start = nextStart(event, event.handledAt)
  let missed: number | null = null
  while (start !== null && start + LATE_MS < now) {
    missed = start
    start = nextStart(event, start)
  }
  // The next occurrence matters more than an older one.
  if (start !== null && now >= remindAt(event, start)) return { kind: 'show', start }
  if (missed !== null) return { kind: 'missed', start: missed }
  if (event.snoozeAt !== null && now >= event.snoozeAt) {
    return { kind: now - event.snoozeAt > LATE_MS ? 'missed' : 'show', start: event.handledAt }
  }
  return null
}

export function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** Short: the bubble shows the time beside it. */
export function eventMessage(event: Pick<CalendarEvent, 'title' | 'type'>, start: number, now: number): string {
  const minutes = Math.round((start - now) / MINUTE)
  const day = dateKey(new Date(start))
  const today = dateKey(new Date(now))
  if (event.type === 'birthday') {
    if (day === today) return `Birthday today: ${event.title}.`
    if (day === addDays(today, 1)) return `Birthday tomorrow: ${event.title}.`
  }
  if (minutes < 0) return `${event.title} started ${-minutes} min ago.`
  if (minutes === 0) return `${event.title} starts now.`
  if (minutes < 60) return `${event.title} in ${minutes} min.`
  if (day === today) return `${event.title} at ${clock(start)}.`
  return `${event.title} ${day === addDays(today, 1) ? 'tomorrow' : `on ${day}`} at ${clock(start)}.`
}

/** Google has a length for every event; jojo only knows the start. */
const GOOGLE_MINUTES = 30

function repeatRule(event: Pick<CalendarEvent, 'date' | 'repeat'>): string[] {
  const [, month, day] = parts(event.date)
  // The last of these days that a month has, the same as in occursOn.
  const shorter = (from: number): string =>
    `BYMONTHDAY=${Array.from({ length: day - from + 1 }, (_, i) => from + i).join(',')};BYSETPOS=-1`
  switch (event.repeat) {
    case 'daily':
      return ['RRULE:FREQ=DAILY']
    case 'weekdays':
      return ['RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR']
    case 'weekly':
      return ['RRULE:FREQ=WEEKLY']
    case 'monthly':
      return [`RRULE:FREQ=MONTHLY${day > 28 ? `;${shorter(28)}` : ''}`]
    case 'yearly':
      return [`RRULE:FREQ=YEARLY${month === 2 && day === 29 ? `;BYMONTH=2;${shorter(28)}` : ''}`]
    default:
      return []
  }
}

/** The event the way Google Calendar wants it. */
export function googleEvent(event: CalendarEventInput, timeZone: string): object {
  // Google counts the first date even when the repeat skips it, such as a Sunday for Monday to Friday.
  let date = event.date
  while (!occursOn(event, date)) date = addDays(date, 1)
  const at = (minutes: number): object => {
    const [hours, mins] = event.time.split(':').map(Number)
    const total = hours * 60 + mins + minutes
    const two = (n: number): string => String(n).padStart(2, '0')
    const day = total >= 1440 ? addDays(date, 1) : date
    return { dateTime: `${day}T${two(Math.floor(total / 60) % 24)}:${two(total % 60)}:00`, timeZone }
  }
  return {
    summary: event.title,
    start: at(0),
    end: at(GOOGLE_MINUTES),
    recurrence: repeatRule(event),
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: event.remindMinutes }] }
  }
}

/** The input with only values jojo understands, or an error to show. */
export function checkEvent(input: CalendarEventInput): CalendarEventInput {
  const title = String(input.title ?? '').trim().slice(0, 120)
  if (!title) throw new Error('Give it a title.')
  const date = String(input.date ?? '')
  const [y, m, d] = parts(date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateKey(new Date(y, m - 1, d)) !== date) throw new Error('Pick a date.')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(input.time ?? ''))) throw new Error('Pick a time.')
  return {
    id: input.id,
    title,
    date,
    time: input.time,
    type: EVENT_TYPES.includes(input.type) ? input.type : 'other',
    repeat: EVENT_REPEATS.includes(input.repeat) ? input.repeat : 'none',
    remindMinutes: REMIND_BEFORE.includes(input.remindMinutes) ? input.remindMinutes : 10,
    google: input.google === true
  }
}
