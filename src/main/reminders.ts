import { powerMonitor } from 'electron'
import type { EngineStatus, Reminder, ReminderFire, ReminderId } from '@shared/types'
import { seasonalMessage } from '@shared/season'
import { getSettings, listReminders, logEvent, readRuntime, updateSettings, writeRuntime } from './db'
import { currentSeason } from './festivals'
import { shiftService } from './shift'

type EngineEvent =
  | { type: 'fire'; payload: ReminderFire }
  | { type: 'celebrate'; animation: 'happy' }
  | { type: 'status'; payload: EngineStatus }

const TICK_MS = 10_000
/** Breathing room between two different reminders. */
const GLOBAL_GAP_MS = 5 * 60_000
/** Floor for reminders set to repeat faster than the gap; a bubble stays up to 75 s. */
const MIN_GAP_MS = 90_000
/** If the user is away this long, hold reminders until they are back. */
const IDLE_HOLD_SECONDS = 240
/** Held longer than this (about ten minutes away, counting the idle hold), reminders count as missed. */
const MISSED_AFTER_MS = 6 * 60_000

/** Unanswered reminders leave after 75 s; a timed break can take longer. */
const LONGEST_SHOWN_MS = 180_000
/** Time for the avatar to say goodbye and walk off. */
const LEAVING_MS = 6000

const RUNTIME_KEY = 'reminders.schedule'

interface Schedule {
  /** Start of the shift these times belong to. */
  shiftStart: number | null
  /** When each reminder's current interval began. */
  base: Record<string, number>
  /** "Remind me later" times; these win over the interval. */
  snoozeAt: Record<string, number>
}

export class ReminderEngine {
  private timer: NodeJS.Timeout | null = null
  // Loaded in start() so constructing the engine never touches the database.
  private schedule: Schedule = { shiftStart: null, base: {}, snoozeAt: {} }
  private lastGlobalFire = 0
  /** Last tick on which a reminder could have been shown. Zero after launch, so nothing overdue survives a restart. */
  private lastAvailableAt = 0
  private shown: { id: ReminderId; preview: boolean; canSnooze: boolean } | null = null
  private emit: (event: EngineEvent) => void = () => {}

  start(onEvent: (event: EngineEvent) => void): void {
    this.emit = onEvent
    this.schedule = readRuntime<Schedule>(RUNTIME_KEY, this.schedule)
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.timer.unref?.()
    this.tick()
    this.emit({ type: 'status', payload: this.status() })
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private tick(): void {
    const now = Date.now()
    const settings = getSettings()

    if (powerMonitor.getSystemIdleState(60) === 'active') shiftService.noteUserPresent()

    if (settings.pausedUntil && settings.pausedUntil > now) return
    if (settings.pausedUntil) {
      updateSettings({ pausedUntil: null })
      this.emit({ type: 'status', payload: this.status() })
    }
    if (powerMonitor.getSystemIdleTime() > IDLE_HOLD_SECONDS) return

    const shift = shiftService.activeShift(settings)
    if (!shift) return

    const reminders = listReminders()
    this.realign(reminders, shift.startAt, now)

    const next = reminders
      .filter((reminder) => reminder.enabled)
      .map((reminder) => ({ reminder, dueAt: this.dueAt(reminder) }))
      .filter((entry) => entry.dueAt <= now)
      .sort((a, b) => a.dueAt - b.dueAt)[0]?.reminder
    if (!next) return

    const gap = Math.max(MIN_GAP_MS, Math.min(GLOBAL_GAP_MS, next.intervalMinutes * 60_000))
    if (now - this.lastGlobalFire < gap) return
    this.fireReminder(next)
  }

  /** Count from the shift start, and drop whatever came due while nobody could see it. */
  private realign(reminders: Reminder[], shiftStart: number, now: number): void {
    const newShift = this.schedule.shiftStart !== shiftStart
    if (newShift) this.schedule = { shiftStart, base: {}, snoozeAt: {} }

    const missed = newShift || now - this.lastAvailableAt > MISSED_AFTER_MS
    this.lastAvailableAt = now

    let changed = newShift
    for (const reminder of reminders) {
      if (this.schedule.base[reminder.id] === undefined) {
        // At the shift start everything counts from it; a reminder added later counts from now.
        this.schedule.base[reminder.id] = newShift ? shiftStart : now
        changed = true
      }
      if (!reminder.enabled) {
        // Keeps a reminder that is switched on mid-shift from firing at once.
        this.restart(reminder.id, now)
      } else if (missed && this.dueAt(reminder) <= now) {
        this.restart(reminder.id, now)
        changed = true
      }
    }
    if (!changed) return
    this.persist()
    this.emit({ type: 'status', payload: this.status() })
  }

  private dueAt(reminder: Reminder): number {
    return (
      this.schedule.snoozeAt[reminder.id] ??
      (this.schedule.base[reminder.id] ?? Date.now()) + reminder.intervalMinutes * 60_000
    )
  }

  /** Begin a full interval from `now`. */
  private restart(id: ReminderId, now: number): void {
    this.schedule.base[id] = now
    delete this.schedule.snoozeAt[id]
  }

  /** `preview` shows the reminder from the settings window without disturbing the schedule. */
  fireReminder(reminder: Reminder, preview = false): void {
    const now = Date.now()
    // "Remind me later" works once; the repeat goes back to the normal interval.
    const canSnooze = this.schedule.snoozeAt[reminder.id] === undefined
    this.shown = { id: reminder.id, preview, canSnooze }
    this.lastGlobalFire = now
    if (!preview) {
      this.restart(reminder.id, now)
      this.persist()
    }

    this.emit({
      type: 'fire',
      payload: {
        reminderId: reminder.id,
        message: seasonalMessage(reminder, currentSeason()),
        animation: reminder.animation,
        durationSeconds: reminder.durationSeconds,
        intervalMinutes: reminder.intervalMinutes,
        firedAt: now,
        canSnooze
      }
    })
    this.emit({ type: 'status', payload: this.status() })
  }

  /** Something is on screen, or has only just left it. */
  busy(now: number): boolean {
    return (this.shown !== null && now - this.lastGlobalFire < LONGEST_SHOWN_MS) || now - this.lastGlobalFire < LEAVING_MS
  }

  /** A calendar event takes the screen like a break, but is not part of the schedule or the history. */
  showEvent(payload: ReminderFire): void {
    this.shown = { id: payload.reminderId, preview: true, canSnooze: true }
    this.lastGlobalFire = Date.now()
    this.emit({ type: 'fire', payload })
  }

  eventAnswered(): void {
    this.shown = null
    this.lastGlobalFire = Date.now()
  }

  preview(reminderId: ReminderId): Reminder | undefined {
    return listReminders().find((r) => r.id === reminderId)
  }

  acknowledge(reminderId: ReminderId, action: 'completed' | 'snoozed' | 'dismissed'): void {
    logEvent(reminderId, action)

    const now = Date.now()
    const shown = this.shown?.id === reminderId ? this.shown : null
    this.shown = null
    this.lastGlobalFire = now

    if (!shown?.preview) {
      this.restart(reminderId, now)
      if (action === 'snoozed' && shown?.canSnooze) {
        this.schedule.snoozeAt[reminderId] = now + getSettings().snoozeMinutes * 60_000
      }
      this.persist()
    }

    this.emit({ type: 'status', payload: this.status() })
  }

  pause(minutes: number | null): EngineStatus {
    const pausedUntil = minutes === null ? null : Date.now() + minutes * 60_000
    updateSettings({ pausedUntil })
    const status = this.status()
    this.emit({ type: 'status', payload: status })
    return status
  }

  status(): EngineStatus {
    const settings = getSettings()
    const shift = shiftService.activeShift(settings)
    const nextFireAt: Partial<Record<ReminderId, number>> = {}
    if (shift && this.schedule.shiftStart === shift.startAt) {
      for (const reminder of listReminders()) {
        const dueAt = this.dueAt(reminder)
        if (reminder.enabled && dueAt < shift.endAt) nextFireAt[reminder.id] = dueAt
      }
    }

    return {
      pausedUntil: settings.pausedUntil,
      nextFireAt,
      idleMinutes: Math.round(powerMonitor.getSystemIdleTime() / 60)
    }
  }

  private persist(): void {
    writeRuntime(RUNTIME_KEY, this.schedule)
  }
}

export const engine = new ReminderEngine()
