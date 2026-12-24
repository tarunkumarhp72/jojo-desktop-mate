import { randomUUID } from 'node:crypto'
import { checkEvent, clock, dueEvent, eventMessage, timeProblem, type StoredEvent } from '@shared/events'
import { dateKey } from '@shared/festivals'
import type { CalendarEventInput, CalendarState, GoogleEvent, MissedEvent, ReminderFire } from '@shared/types'
import {
  deleteCalendarEvent,
  getSettings,
  listCalendarEvents,
  markCalendarEvent,
  readRuntime,
  saveCalendarEvent,
  snoozeCalendarEvent,
  writeRuntime
} from './db'
import { currentSeason, festivals, refreshFestivals } from './festivals'
import { googleConnected, googleState, openGoogleEvent, putGoogleEvent, readGoogleEvents, removeGoogleEvent } from './google'
import { engine } from './reminders'
import { toast } from './toast'

const TICK_MS = 5000
const MISSED_KEY = 'calendar.missed'
/** Missed reminders leave the bell after a day. */
const MISSED_FOR_MS = 24 * 60 * 60_000
const ID = /^event:(\d+)$/

let changed: (state: CalendarState) => void = () => {}
let timer: NodeJS.Timeout | null = null
/** Due events waiting for the avatar or the top bar to be free. */
let waiting: { event: StoredEvent; start: number }[] = []
let shownDay = ''

export function startCalendar(onChange: (state: CalendarState) => void): void {
  changed = onChange
  shownDay = dayOf()
  timer = setInterval(tick, TICK_MS)
  tick()
}

export function stopCalendar(): void {
  if (timer) clearInterval(timer)
  timer = null
}

/** The page redraws when any of these change, midnight included. */
function dayOf(): string {
  return dateKey(new Date()) + JSON.stringify(currentSeason())
}

function missedEvents(): MissedEvent[] {
  return readRuntime<MissedEvent[]>(MISSED_KEY, []).filter((item) => Date.now() - item.start < MISSED_FOR_MS)
}

export function calendarState(): CalendarState {
  return {
    events: listCalendarEvents().map(({ id, title, type, date, time, remindMinutes, repeat, google }) => ({
      id,
      title,
      type,
      date,
      time,
      remindMinutes,
      repeat,
      google
    })),
    festivals: festivals(),
    missed: missedEvents(),
    season: currentSeason(),
    google: googleState()
  }
}

export function publish(): CalendarState {
  const state = calendarState()
  changed(state)
  return state
}

/** Google first: when that fails nothing changes here, so both sides always agree. */
async function inGoogle<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    // The sign-in may have ended just now.
    publish()
    throw error
  }
}

export async function saveEvent(input: CalendarEventInput): Promise<CalendarState> {
  const event = checkEvent(input)
  const before = listCalendarEvents().find((item) => item.id === event.id) ?? null
  const problem = timeProblem(event, before, Date.now())
  if (problem) throw new Error(problem)
  let googleId = before?.googleId ?? null
  if (googleConnected()) {
    if (event.google) {
      const id = googleId ?? (/^[0-9a-f-]{36}$/.test(input.key ?? '') ? input.key! : randomUUID()).replaceAll('-', '')
      await inGoogle(() => putGoogleEvent(id, event, googleId !== null))
      googleId = id
    } else if (googleId) {
      const id = googleId
      await inGoogle(() => removeGoogleEvent(id))
      googleId = null
    }
  }
  saveCalendarEvent(event, googleId)
  return publish()
}

export async function removeEvent(id: number): Promise<CalendarState> {
  const googleId = listCalendarEvents().find((event) => event.id === id)?.googleId
  if (googleId && googleConnected()) await inGoogle(() => removeGoogleEvent(googleId))
  deleteCalendarEvent(id)
  waiting = waiting.filter((item) => item.event.id !== id)
  return publish()
}

export async function googleEvents(from: string, to: string): Promise<GoogleEvent[]> {
  if (!googleConnected()) return []
  const found = await inGoogle(() => readGoogleEvents(from, to))
  // The ones made here are in the calendar already.
  const own = new Set(listCalendarEvents().map((event) => event.googleId))
  return found.filter((event) => !own.has(event.series))
}

export async function openInGoogle(id: number): Promise<void> {
  const googleId = listCalendarEvents().find((event) => event.id === id)?.googleId
  if (googleId) await inGoogle(() => openGoogleEvent(googleId))
}

export function clearMissed(): CalendarState {
  writeRuntime(MISSED_KEY, [])
  return publish()
}

const label = (event: StoredEvent): string => event.type[0].toUpperCase() + event.type.slice(1)

/** The pop-up stands alone, so it always has the time. */
function toastText(event: StoredEvent, start: number, now: number): string {
  const message = eventMessage(event, start, now)
  return message.includes(clock(start)) ? message : `${message} (${clock(start)})`
}

/** Unlike breaks, these come on time whether or not a shift is running or reminders are paused. */
function tick(): void {
  const now = Date.now()
  const missed: MissedEvent[] = []
  for (const event of listCalendarEvents()) {
    const due = dueEvent(event, now)
    if (!due) continue
    markCalendarEvent(event.id, due.start)
    if (due.kind === 'missed') {
      missed.push({ id: event.id, title: event.title, start: due.start })
      continue
    }
    toast(event.type === 'other' ? 'Reminder' : label(event), toastText(event, due.start, now))
    waiting = [...waiting.filter((item) => item.event.id !== event.id), { event, start: due.start }]
  }

  const recent = missed.filter((item) => now - item.start < MISSED_FOR_MS)
  if (recent.length > 0) {
    writeRuntime(MISSED_KEY, [...missedEvents(), ...recent])
    const names = recent.map((item) => `${item.title} (${clock(item.start)})`).join(', ')
    toast(recent.length === 1 ? 'You missed a reminder' : `You missed ${recent.length} reminders`, names)
  }

  if (waiting.length > 0 && !engine.busy(now)) {
    const { event, start } = waiting.shift()!
    engine.showEvent(fireFor(event, start, now))
  }

  void refreshFestivals().then((updated) => {
    const day = dayOf()
    if (!updated && day === shownDay && recent.length === 0) return
    shownDay = day
    publish()
  })
}

function fireFor(event: StoredEvent, start: number, now: number): ReminderFire {
  return {
    reminderId: `event:${event.id}`,
    message: eventMessage(event, start, now),
    animation: 'waving',
    durationSeconds: 60,
    intervalMinutes: 0,
    firedAt: now,
    canSnooze: true,
    event: { label: event.type === 'other' ? 'Reminder' : label(event), when: clock(start) }
  }
}

/** Handles the answer to an event's reminder. False when the reminder is an ordinary break. */
export function acknowledgeEvent(reminderId: string, action: 'completed' | 'snoozed' | 'dismissed'): boolean {
  const id = ID.exec(reminderId)?.[1]
  if (!id) return false
  engine.eventAnswered()
  if (action === 'snoozed') snoozeCalendarEvent(Number(id), Date.now() + getSettings().snoozeMinutes * 60_000)
  return true
}
