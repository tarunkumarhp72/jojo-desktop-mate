import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { DEFAULT_REMINDERS, DEFAULT_SETTINGS, OLD_MESSAGES, clampInterval } from '@shared/defaults'
import type { StoredEvent } from '@shared/events'
import type {
  AppSettings,
  CalendarEventInput,
  DailyPoint,
  DayStats,
  Reminder,
  ReminderId,
  Stats
} from '@shared/types'

type Row = Record<string, unknown>

let db: Database.Database | null = null

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
  id               TEXT PRIMARY KEY,
  label            TEXT NOT NULL,
  blurb            TEXT NOT NULL DEFAULT '',
  message          TEXT NOT NULL,
  interval_minutes INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 30,
  enabled          INTEGER NOT NULL DEFAULT 1,
  animation        TEXT NOT NULL,
  accent           TEXT NOT NULL DEFAULT '#38bdf8',
  glyph            TEXT NOT NULL DEFAULT '•'
);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  reminder_id TEXT NOT NULL,
  action      TEXT NOT NULL,
  at          INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS events_at_idx ON events (at);

CREATE TABLE IF NOT EXISTS calendar_events (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  title          TEXT NOT NULL,
  type           TEXT NOT NULL,
  date           TEXT NOT NULL,
  time           TEXT NOT NULL,
  remind_minutes INTEGER NOT NULL,
  repeat         TEXT NOT NULL,
  saved_at       INTEGER NOT NULL,
  handled_at     INTEGER NOT NULL,
  snooze_at      INTEGER,
  google_id      TEXT
);

CREATE TABLE IF NOT EXISTS runtime (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

export function initDb(): Database.Database {
  if (db) return db

  const dir = app.getPath('userData')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  db = new Database(join(dir, 'pixelmate.db'))
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(SCHEMA)

  const insertReminder = db.prepare(
    `INSERT OR IGNORE INTO reminders
       (id, label, blurb, message, interval_minutes, duration_seconds, enabled, animation, accent, glyph)
     VALUES (@id, @label, @blurb, @message, @intervalMinutes, @durationSeconds, @enabled, @animation, @accent, @glyph)`
  )
  for (const reminder of DEFAULT_REMINDERS) {
    insertReminder.run({ ...reminder, enabled: reminder.enabled ? 1 : 0 })
  }
  const shorten = db.prepare('UPDATE reminders SET message = ? WHERE id = ? AND message = ?')
  for (const { id, message } of DEFAULT_REMINDERS) shorten.run(message, id, OLD_MESSAGES[id])

  const columns = db.pragma('table_info(calendar_events)') as { name: string }[]
  if (!columns.some((column) => column.name === 'google_id')) db.exec('ALTER TABLE calendar_events ADD COLUMN google_id TEXT')

  // One-time switch from the old code-built figure to the bundled human model.
  const migrated = db.prepare("SELECT 1 FROM settings WHERE key = 'migration.bundledAvatar'").get()
  if (!migrated) {
    db.prepare(
      `UPDATE settings SET value = '"bundled"' WHERE key = 'modelSource' AND value = '"procedural"'`
    ).run()
    db.prepare("INSERT INTO settings (key, value) VALUES ('migration.bundledAvatar', 'true')").run()
  }

  return db
}

function database(): Database.Database {
  if (!db) throw new Error('Database used before initDb()')
  return db
}

export function dbPath(): string {
  return join(app.getPath('userData'), 'pixelmate.db')
}

/* ------------------------------------------------------------------ settings */

export function getSettings(): AppSettings {
  const rows = database().prepare('SELECT key, value FROM settings').all() as {
    key: string
    value: string
  }[]

  const stored: Row = {}
  for (const row of rows) {
    try {
      stored[row.key] = JSON.parse(row.value)
    } catch {
      // Ignore a corrupt value rather than taking the whole app down.
    }
  }

  return {
    ...DEFAULT_SETTINGS,
    ...stored
  } as AppSettings
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...getSettings(), ...patch }
  const stmt = database().prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  )
  const write = database().transaction((entries: [string, unknown][]) => {
    for (const [key, value] of entries) stmt.run(key, JSON.stringify(value))
  })
  write(Object.entries(next))
  return next
}

/* ----------------------------------------------------------------- reminders */

function toReminder(row: Row): Reminder {
  return {
    id: row.id as ReminderId,
    label: row.label as string,
    blurb: row.blurb as string,
    message: row.message as string,
    intervalMinutes: row.interval_minutes as number,
    durationSeconds: row.duration_seconds as number,
    enabled: Boolean(row.enabled),
    animation: row.animation as Reminder['animation'],
    accent: row.accent as string,
    glyph: row.glyph as string
  }
}

export function listReminders(): Reminder[] {
  const rows = database()
    .prepare('SELECT * FROM reminders')
    .all() as Row[]
  const order = DEFAULT_REMINDERS.map((r) => r.id)
  return rows
    .map(toReminder)
    .sort((a, b) => {
      const ai = order.indexOf(a.id)
      const bi = order.indexOf(b.id)
      return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi)
    })
}

export function createReminder(input: import('@shared/types').NewReminderInput): Reminder[] {
  const id = `custom-${Date.now()}`
  const label = input.label.trim() || 'Custom break'
  const blurb = input.blurb.trim() || 'Time for a quick break.'
  const message = input.message.trim() || blurb
  const intervalMinutes = clampInterval(input.intervalMinutes)
  const durationSeconds = Math.min(3600, Math.max(5, Math.round(input.durationSeconds)))

  database()
    .prepare(
      `INSERT INTO reminders
         (id, label, blurb, message, interval_minutes, duration_seconds, enabled, animation, accent, glyph)
       VALUES (@id, @label, @blurb, @message, @intervalMinutes, @durationSeconds, 1, @animation, @accent, @glyph)`
    )
    .run({
      id,
      label,
      blurb,
      message,
      intervalMinutes,
      durationSeconds,
      animation: input.animation,
      accent: input.accent || '#a1a1aa',
      glyph: '•'
    })

  return listReminders()
}

export function deleteReminder(id: ReminderId): Reminder[] {
  const builtIn = DEFAULT_REMINDERS.some((r) => r.id === id)
  if (!builtIn) {
    database().prepare('DELETE FROM reminders WHERE id = ?').run(id)
  }
  return listReminders()
}

export function updateReminder(id: ReminderId, patch: Partial<Reminder>): Reminder[] {
  const current = listReminders().find((r) => r.id === id)
  if (!current) return listReminders()

  const next: Reminder = {
    ...current,
    ...patch,
    id,
    intervalMinutes: clampInterval(patch.intervalMinutes ?? current.intervalMinutes),
    durationSeconds: Math.min(3600, Math.max(5, Math.round(patch.durationSeconds ?? current.durationSeconds)))
  }

  database()
    .prepare(
      `UPDATE reminders SET
         label = @label, blurb = @blurb, message = @message,
         interval_minutes = @intervalMinutes, duration_seconds = @durationSeconds,
         enabled = @enabled, animation = @animation, accent = @accent, glyph = @glyph
       WHERE id = @id`
    )
    .run({
      ...next,
      enabled: next.enabled ? 1 : 0
    })

  return listReminders()
}

export function resetReminders(): Reminder[] {
  const stmt = database().prepare(
    `UPDATE reminders SET
       label = @label, blurb = @blurb, message = @message,
       interval_minutes = @intervalMinutes, duration_seconds = @durationSeconds,
       enabled = @enabled, animation = @animation, accent = @accent, glyph = @glyph
     WHERE id = @id`
  )
  database().transaction(() => {
    for (const reminder of DEFAULT_REMINDERS) {
      stmt.run({ ...reminder, enabled: reminder.enabled ? 1 : 0 })
    }
  })()
  return listReminders()
}

/* -------------------------------------------------------------------- events */

export function logEvent(reminderId: ReminderId, action: 'completed' | 'snoozed' | 'dismissed'): void {
  database()
    .prepare('INSERT INTO events (reminder_id, action, at) VALUES (?, ?, ?)')
    .run(reminderId, action, Date.now())
}

function emptyDay(): DayStats {
  return { completed: 0, snoozed: 0, dismissed: 0 }
}

function tally(where: string, params: unknown[] = []): DayStats {
  const rows = database()
    .prepare(`SELECT action, COUNT(*) AS n FROM events ${where} GROUP BY action`)
    .all(...params) as { action: string; n: number }[]
  const day = emptyDay()
  for (const row of rows) {
    if (row.action in day) day[row.action as keyof DayStats] = row.n
  }
  return day
}

function startOfToday(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function localDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getStats(): Stats {
  const start = startOfToday()

  const perReminder: Record<ReminderId, number> = {}
  for (const reminder of DEFAULT_REMINDERS) perReminder[reminder.id] = 0
  const perRows = database()
    .prepare(
      `SELECT reminder_id, COUNT(*) AS n FROM events
       WHERE action = 'completed' AND at >= ?
       GROUP BY reminder_id`
    )
    .all(start) as { reminder_id: ReminderId; n: number }[]
  for (const row of perRows) {
    perReminder[row.reminder_id] = row.n
  }

  const weekStartDate = new Date(start)
  weekStartDate.setDate(weekStartDate.getDate() - 6)
  const weekStart = weekStartDate.getTime()
  const weeklyMap = new Map<string, DailyPoint>()
  const weekly: DailyPoint[] = []
  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(weekStartDate)
    dayDate.setDate(weekStartDate.getDate() + i)
    const day = localDayKey(dayDate)
    const label = dayDate.toLocaleDateString('en-US', { weekday: 'short' })
    const point: DailyPoint = { day, label, ...emptyDay() }
    weeklyMap.set(day, point)
    weekly.push(point)
  }

  const weekRows = database()
    .prepare(
      `SELECT date(at / 1000, 'unixepoch', 'localtime') AS day, action, COUNT(*) AS n
       FROM events
       WHERE at >= ?
       GROUP BY day, action`
    )
    .all(weekStart) as { day: string; action: string; n: number }[]
  for (const row of weekRows) {
    const point = weeklyMap.get(row.day)
    if (!point) continue
    if (row.action === 'completed' || row.action === 'snoozed' || row.action === 'dismissed') {
      point[row.action] = row.n
    }
  }

  const hourlyToday = Array.from({ length: 8 }, () => 0)
  const todayTimes = database()
    .prepare(`SELECT at FROM events WHERE action = 'completed' AND at >= ?`)
    .all(start) as { at: number }[]
  for (const row of todayTimes) {
    const bucket = Math.min(7, Math.floor(new Date(row.at).getHours() / 3))
    hourlyToday[bucket] += 1
  }

  return {
    today: tally('WHERE at >= ?', [start]),
    total: tally(''),
    streakDays: computeStreak(),
    perReminder,
    weekly,
    hourlyToday
  }
}

function computeStreak(): number {
  const rows = database()
    .prepare(
      `SELECT DISTINCT date(at / 1000, 'unixepoch', 'localtime') AS day
       FROM events
       WHERE action = 'completed'
       ORDER BY day DESC
       LIMIT 400`
    )
    .all() as { day: string }[]

  if (rows.length === 0) return 0

  const days = new Set(rows.map((r) => r.day))
  const key = (d: Date): string => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const cursor = new Date()
  // A streak stays alive until the current day ends, so allow it to start yesterday.
  if (!days.has(key(cursor))) cursor.setDate(cursor.getDate() - 1)

  let streak = 0
  while (days.has(key(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function clearHistory(): Stats {
  database().prepare('DELETE FROM events').run()
  return getStats()
}

/* ------------------------------------------------------------------ calendar */

export function listCalendarEvents(): StoredEvent[] {
  const rows = database()
    .prepare(
      `SELECT id, title, type, date, time, remind_minutes AS remindMinutes, repeat,
              saved_at AS savedAt, handled_at AS handledAt, snooze_at AS snoozeAt, google_id AS googleId
       FROM calendar_events ORDER BY date, time, id`
    )
    .all() as Omit<StoredEvent, 'google'>[]
  return rows.map((row) => ({ ...row, google: row.googleId !== null }))
}

export function saveCalendarEvent({ google: _google, key: _key, ...input }: CalendarEventInput, googleId: string | null): void {
  const now = Date.now()
  const current = input.id === undefined ? undefined : listCalendarEvents().find((event) => event.id === input.id)
  if (!current) {
    database()
      .prepare(
        `INSERT INTO calendar_events (title, type, date, time, remind_minutes, repeat, saved_at, handled_at, google_id)
         VALUES (@title, @type, @date, @time, @remindMinutes, @repeat, @now, @now, @googleId)`
      )
      .run({ ...input, now, googleId })
    return
  }
  // A new title does not bring back a reminder that was already shown; a new time does.
  const moved =
    current.date !== input.date ||
    current.time !== input.time ||
    current.repeat !== input.repeat ||
    current.remindMinutes !== input.remindMinutes
  database()
    .prepare(
      `UPDATE calendar_events SET title = @title, type = @type, date = @date, time = @time,
         remind_minutes = @remindMinutes, repeat = @repeat,
         saved_at = @savedAt, handled_at = @handledAt, snooze_at = @snoozeAt, google_id = @googleId
       WHERE id = @id`
    )
    .run({
      ...input,
      googleId,
      savedAt: moved ? now : current.savedAt,
      handledAt: moved ? now : current.handledAt,
      snoozeAt: moved ? null : current.snoozeAt
    })
}

export function deleteCalendarEvent(id: number): void {
  database().prepare('DELETE FROM calendar_events WHERE id = ?').run(id)
}

/** An occurrence was shown or missed; any "Remind me later" for it is used up. */
export function markCalendarEvent(id: number, start: number): void {
  database().prepare('UPDATE calendar_events SET handled_at = ?, snooze_at = NULL WHERE id = ?').run(start, id)
}

export function snoozeCalendarEvent(id: number, until: number): void {
  database().prepare('UPDATE calendar_events SET snooze_at = ? WHERE id = ?').run(until, id)
}

/* ------------------------------------------------------------------- runtime */

export function readRuntime<T>(key: string, fallback: T): T {
  const row = database().prepare('SELECT value FROM runtime WHERE key = ?').get(key) as
    | { value: string }
    | undefined
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

export function writeRuntime(key: string, value: unknown): void {
  database()
    .prepare('INSERT INTO runtime (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, JSON.stringify(value))
}
