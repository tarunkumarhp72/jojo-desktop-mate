import { powerMonitor } from 'electron'
import type { EngineStatus, Reminder, ReminderFire, ReminderId } from '@shared/types'
import { getSettings, listReminders, logEvent, readRuntime, updateSettings, writeRuntime } from './db'
import { shiftService } from './shift'

type EngineEvent =
  | { type: 'fire'; payload: ReminderFire }
  | { type: 'celebrate'; animation: 'happy' }
  | { type: 'status'; payload: EngineStatus }

const TICK_MS = 10_000
/** Never stack reminders on top of each other. */
const GLOBAL_GAP_MS = 90_000
/** If the user is away this long, hold reminders until they are back. */
const IDLE_HOLD_SECONDS = 240

export class ReminderEngine {
  private timer: NodeJS.Timeout | null = null
  // Loaded in start() so constructing the engine never touches the database.
  private lastFired: Record<string, number> = {}
  private lastGlobalFire = 0
  private emit: (event: EngineEvent) => void = () => {}

  start(onEvent: (event: EngineEvent) => void): void {
    this.emit = onEvent
    this.lastFired = readRuntime<Record<string, number>>('lastFired', {})
    const now = Date.now()
    for (const reminder of listReminders()) {
      if (!this.lastFired[reminder.id]) this.lastFired[reminder.id] = now
    }
    writeRuntime('lastFired', this.lastFired)

    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.timer.unref?.()
    this.emit({ type: 'status', payload: this.status() })
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private tick(): void {
    const now = Date.now()
    const settings = getSettings()
    const reminders = listReminders()

    if (settings.pausedUntil && settings.pausedUntil > now) return
    if (settings.pausedUntil && settings.pausedUntil <= now) updateSettings({ pausedUntil: null })

    const idleSeconds = powerMonitor.getSystemIdleTime()
    if (idleSeconds > IDLE_HOLD_SECONDS) {
      // The user stepped away. Shift the schedule so nothing piles up while away,
      // and let the first reminder land shortly after they are back.
      for (const reminder of reminders) {
        const interval = reminder.intervalMinutes * 60_000
        const overdue = now - this.lastFired[reminder.id]
        if (overdue >= interval) this.lastFired[reminder.id] = now - interval + 45_000
      }
      this.persist()
      return
    }

    if (now - this.lastGlobalFire < GLOBAL_GAP_MS) return
    if (settings.shiftMode === 'biometric') {
      if (shiftService.isBlockingReminders(settings)) return
    } else if (isQuietHours(settings.quietHours)) {
      return
    }

    const due = reminders
      .filter((reminder) => reminder.enabled)
      .map((reminder) => ({
        reminder,
        overdue: now - this.lastFired[reminder.id] - reminder.intervalMinutes * 60_000
      }))
      .filter((entry) => entry.overdue >= 0)
      .sort((a, b) => b.overdue - a.overdue)

    const next = due[0]
    if (!next) return
    this.fireReminder(next.reminder)
  }

  fireReminder(reminder: Reminder): void {
    const now = Date.now()
    this.lastFired[reminder.id] = now
    this.lastGlobalFire = now
    this.persist()

    this.emit({
      type: 'fire',
      payload: {
        reminderId: reminder.id,
        message: reminder.message,
        animation: reminder.animation,
        durationSeconds: reminder.durationSeconds,
        intervalMinutes: reminder.intervalMinutes,
        firedAt: now
      }
    })
    this.emit({ type: 'status', payload: this.status() })
  }

  /** Manual preview from the settings window. Does not disturb the schedule. */
  preview(reminderId: ReminderId): Reminder | undefined {
    return listReminders().find((r) => r.id === reminderId)
  }

  acknowledge(reminderId: ReminderId, action: 'completed' | 'snoozed' | 'dismissed'): void {
    logEvent(reminderId, action)

    const reminder = listReminders().find((r) => r.id === reminderId)
    if (action === 'snoozed' && reminder) {
      const settings = getSettings()
      const interval = reminder.intervalMinutes * 60_000
      this.lastFired[reminderId] = Date.now() - interval + settings.snoozeMinutes * 60_000
      this.persist()
    }

    if (action === 'completed') {
      this.lastGlobalFire = Date.now()
    }

    if (action === 'dismissed') {
      // Dismissing still resets the clock; otherwise it would fire every tick.
      this.lastFired[reminderId] = Date.now()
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
    const reminders = listReminders()
    const nextFireAt: Partial<Record<ReminderId, number>> = {}
    for (const reminder of reminders) {
      if (!reminder.enabled) continue
      nextFireAt[reminder.id] =
        (this.lastFired[reminder.id] ?? Date.now()) + reminder.intervalMinutes * 60_000
    }

    return {
      pausedUntil: getSettings().pausedUntil,
      nextFireAt,
      idleMinutes: Math.round(powerMonitor.getSystemIdleTime() / 60)
    }
  }

  private persist(): void {
    writeRuntime('lastFired', this.lastFired)
  }
}

export function isQuietHours(quiet: { enabled: boolean; start: string; end: string }, now = new Date()): boolean {
  if (!quiet.enabled) return false

  const parse = (value: string): number => {
    const [h, m] = value.split(':').map(Number)
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
    return h * 60 + m
  }

  const start = parse(quiet.start)
  const end = parse(quiet.end)
  if (start === end) return false

  const minutes = now.getHours() * 60 + now.getMinutes()
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end
}

export const engine = new ReminderEngine()
