import { useState, type FormEvent } from 'react'
import type { AppSettings, ShiftScheduleMode, ThemeMode, UpdateState } from '@shared/types'
import { bridge } from '../../lib/bridge'
import { Button, Card, NumberField, PanelHeader, Row, Slider, TextField, TimeField, Toggle, cleanIpcError } from '../ui'
import type { DeskData } from '../useDeskData'
import { DayChip, DayTypeSelect, dayKind, withHolidays } from '../DayType'
import { useUpdate } from '../useUpdate'

function formatShiftClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatTimeString(hms: string | null): string {
  if (!hms) return '—'
  const m = /^(\d{1,2}):(\d{2})/.exec(hms.trim())
  if (!m) return hms
  const d = new Date()
  d.setHours(Number(m[1]), Number(m[2]), 0, 0)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatShiftDate(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr)
  if (!m) return dateStr
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short' })
}

function formatDurationHm(duration: number | null): string {
  if (duration === null || !Number.isFinite(duration)) return '—'
  const [hStr, mStr] = duration.toFixed(2).split('.')
  return `${Number(hStr)}h ${mStr}m`
}

function toTimeInput(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function ManualShiftRow({ data }: { data: DeskData }) {
  const manual = data.shift?.manualShift ?? null
  return (
    <>
      <Row
        title="Today's working hours"
        hint="Starts at your first login of the day. Reminders run only during these hours. Changes apply to today only."
      />
      {manual ? (
        <div className="flex items-center gap-2 px-4 pb-4">
          <TimeField
            label="Shift start"
            value={toTimeInput(manual.startAt)}
            onCommit={(start) => void data.setManualShift({ start })}
          />
          <span className="text-[length:var(--fs-hint)] text-sand-500">to</span>
          <TimeField
            label="Shift end"
            value={toTimeInput(manual.endAt)}
            onCommit={(end) => void data.setManualShift({ end })}
          />
          <span className="ml-2 text-[length:var(--fs-micro)] text-sand-500">
            {formatShiftClock(manual.startAt)} until {formatShiftClock(manual.endAt)}
          </span>
        </div>
      ) : (
        <p className="px-4 pb-4 text-[length:var(--fs-hint)] text-sand-500">Waiting for your first login today.</p>
      )}
    </>
  )
}

function updateLine(update: UpdateState): string {
  switch (update.status) {
    case 'none':
      return 'You have the latest version.'
    case 'available':
      return `Version ${update.version} is available.`
    case 'downloading':
      return `Downloading version ${update.version}…`
    case 'ready':
      return `Version ${update.version} is ready. It installs when you close jojo or restart the PC.`
    case 'error':
      return `Couldn't check for updates. ${update.error ?? ''}`.trim()
    default:
      return ''
  }
}

export function General({
  data,
  settings
}: {
  data: DeskData
  settings: AppSettings
}) {
  const [confirmClear, setConfirmClear] = useState(false)
  const update = useUpdate()
  const [emailInput, setEmailInput] = useState(data.shift?.email || settings.biometricEmail || '')
  const [passwordInput, setPasswordInput] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const shift = data.shift
  const shiftMode: ShiftScheduleMode = settings.shiftMode ?? 'manual'
  const history = shift ? withHolidays(shift.monthlyShifts, shift.date) : []

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault()
    setAuthError(null)
    setAuthBusy(true)
    try {
      await data.loginShift(emailInput, passwordInput)
      setPasswordInput('')
    } catch (err) {
      setAuthError(cleanIpcError(err))
    } finally {
      setAuthBusy(false)
    }
  }

  const handleRefresh = async () => {
    setSyncBusy(true)
    try {
      await data.refreshShift()
    } finally {
      setSyncBusy(false)
    }
  }

  return (
    <>
      <PanelHeader
        title="General"
        description="Theme, startup, working hours, sound and stored data. The app keeps running in the system tray."
      />

      <Card className="mb-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">jojo</h2>
            <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">
              Version {data.version}
              {updateLine(update) ? ` · ${updateLine(update)}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            {update.status !== 'unsupported' && (
              <Button
                variant="ghost"
                size="sm"
                disabled={update.status === 'checking' || update.status === 'downloading'}
                onClick={() => void bridge.updates.check()}
              >
                {update.status === 'checking' ? 'Checking…' : 'Check for updates'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="mb-4">
        <Row title="Theme" hint="Follow your Windows appearance or choose White or Dark.">
          <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-inset ring-white/10">
            {(
              [
                { value: 'system', label: 'System' },
                { value: 'light', label: 'White' },
                { value: 'dark', label: 'Dark' }
              ] as { value: ThemeMode; label: string }[]
            ).map((opt) => {
              const active = (settings.theme ?? 'system') === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void data.updateSettings({ theme: opt.value })}
                  className={`pm-focus rounded-md px-3 py-1 text-[length:var(--fs-hint)] font-medium transition ${
                    active ? 'bg-mint-400 text-carbon-950 shadow-sm' : 'text-sand-300 hover:text-sand-100'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </Row>
      </Card>

      <Card className="mb-4">
        <Row
          title="Shift schedule"
          hint="Auto-start reminders on today's first 3T biometric punch-in, or from your first login (Manual). A full day runs 9h 30m."
        >
          <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-inset ring-white/10">
            {(
              [
                { value: 'biometric', label: '3T Biometric' },
                { value: 'manual', label: 'Manual' }
              ] as { value: ShiftScheduleMode; label: string }[]
            ).map((opt) => {
              const active = shiftMode === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void data.updateSettings({ shiftMode: opt.value })}
                  className={`pm-focus rounded-md px-3 py-1 text-[length:var(--fs-body)] font-medium transition ${
                    active ? 'bg-mint-400 text-carbon-950 shadow-sm' : 'text-sand-300 hover:text-sand-100'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </Row>

        <div className="h-px bg-white/5" />

        <Row
          title="Today"
          hint="Half day ends the shift after 4h 45m, short leave 2 hours early. Tomorrow starts as a full day again."
        >
          <DayTypeSelect data={data} />
        </Row>

        <div className="h-px bg-white/5" />

        {shiftMode === 'biometric' ? (
          <div className="px-4 py-4">
            {shift?.connected ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[length:var(--fs-body)] font-medium text-sand-100">
                      {shift.employeeName ?? shift.email}
                      {shift.employeeNumber ? (
                        <span className="ml-2 text-[length:var(--fs-hint)] font-normal text-sand-500">
                          · {shift.employeeNumber}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[length:var(--fs-micro)] text-sand-500">
                      {shift.lastSyncedAt
                        ? `Last synced at ${formatShiftClock(shift.lastSyncedAt)}`
                        : 'Connected to 3T attendance'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => void handleRefresh()} disabled={syncBusy}>
                      {syncBusy ? 'Syncing…' : 'Sync now'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void data.logoutShift()}>
                      Sign out
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.03] px-3.5 py-3 ring-1 ring-inset ring-white/10">
                  {shift.punchInAt && shift.shiftEndAt ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[length:var(--fs-body)]">
                      <div className="flex items-center gap-3">
                        <span className="text-sand-500">
                          First punch-in:{' '}
                          <strong className="font-semibold text-sand-100">
                            {formatShiftClock(shift.punchInAt)}
                          </strong>
                        </span>
                        <span className="text-sand-500">→</span>
                        <span className="text-sand-500">
                          Shift end (+{{ full: '9h 30m', half: '4h 45m', short: '7h 30m' }[shift.dayType ?? 'full']}):{' '}
                          <strong className="font-semibold text-sand-100">
                            {formatShiftClock(shift.shiftEndAt)}
                          </strong>
                        </span>
                      </div>
                      <span
                        className="rounded-full px-2 py-0.5 text-[length:var(--fs-micro)] font-semibold"
                        style={
                          shift.phase === 'active'
                            ? { backgroundColor: '#34d39922', color: '#10b981' }
                            : { backgroundColor: '#f59e0b22', color: '#d97706' }
                        }
                      >
                        {shift.phase === 'active' ? 'Shift active' : 'Shift ended'}
                      </span>
                    </div>
                  ) : (
                    <p className="text-[length:var(--fs-hint)] text-sand-300">
                      No biometric punch-in recorded yet for today ({shift.date}). Reminders stay paused until your first punch-in.
                    </p>
                  )}
                  {shift.error ? (
                    <p className="mt-2 text-[length:var(--fs-micro)] text-red-500">Sync error: {shift.error}</p>
                  ) : null}
                </div>

                {shift.todayPunches.length > 0 ? (
                  <div className="rounded-xl bg-white/[0.02] px-3.5 py-3 border border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[length:var(--fs-hint)] font-medium text-sand-200">Today&apos;s punches</p>
                      <span className="text-[length:var(--fs-micro)] tabular-nums text-sand-500">
                        {shift.todayPunches.length} {shift.todayPunches.length === 1 ? 'punch' : 'punches'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {shift.todayPunches.map((punch, idx) => {
                        const isIn = punch.direction === 'in'
                        return (
                          <span
                            key={`${punch.direction}-${punch.authTime}-${idx}`}
                            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[length:var(--fs-micro)] font-medium tabular-nums border border-white/10"
                          >
                            <span
                              className="rounded px-1 py-0.2 text-[length:var(--fs-micro)] font-semibold uppercase"
                              style={
                                isIn
                                  ? { backgroundColor: '#34d39922', color: '#10b981' }
                                  : { backgroundColor: '#f59e0b22', color: '#d97706' }
                              }
                            >
                              {isIn ? 'IN' : 'OUT'}
                            </span>
                            <span className="text-sand-200">{formatTimeString(punch.authTime)}</span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                ) : null}

                {history.length > 0 ? (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
                    <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2.5">
                      <p className="text-[length:var(--fs-hint)] font-medium text-sand-200">All shifts this month</p>
                      <span className="text-[length:var(--fs-micro)] tabular-nums text-sand-500">
                        {history.length} {history.length === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <div className="hidden grid-cols-[1.2fr_0.9fr_0.9fr_1fr_0.75fr] items-center gap-x-3 border-b border-white/[0.07] bg-white/[0.03] px-3.5 py-2 text-[length:var(--fs-micro)] font-semibold uppercase tracking-wider text-sand-500 sm:grid">
                      <span>Date</span>
                      <span>In</span>
                      <span>Out</span>
                      <span>Shift end</span>
                      <span className="text-right">Duration</span>
                    </div>
                    <div className="max-h-[240px] divide-y divide-white/[0.06] overflow-y-auto">
                      {history.map((row) => {
                        const isToday = row.date === shift.date
                        return (
                          <div
                            key={row.date}
                            className="grid grid-cols-2 gap-x-3 gap-y-1 px-3.5 py-2.5 text-[length:var(--fs-hint)] sm:grid-cols-[1.2fr_0.9fr_0.9fr_1fr_0.75fr] sm:items-center"
                          >
                            <div className="flex items-center gap-2 font-medium text-sand-100">
                              <span>{formatShiftDate(row.date)}</span>
                              {isToday ? (
                                <span
                                  className="rounded-full px-1.5 py-0.5 text-[length:var(--fs-micro)] font-semibold"
                                  style={{ backgroundColor: '#38bdf822', color: '#0284c7' }}
                                >
                                  Today
                                </span>
                              ) : (
                                <DayChip kind={dayKind(row)} />
                              )}
                            </div>
                            <span className="tabular-nums text-sand-300">
                              <span className="text-sand-500 sm:hidden">In: </span>
                              {formatTimeString(row.inTime)}
                            </span>
                            <span className="tabular-nums text-sand-300">
                              <span className="text-sand-500 sm:hidden">Out: </span>
                              {row.outTime ? formatTimeString(row.outTime) : isToday ? 'Active' : '—'}
                            </span>
                            <span className="tabular-nums text-sand-500">
                              <span className="sm:hidden">Shift end: </span>
                              {row.shiftEndTime ? formatTimeString(row.shiftEndTime) : '—'}
                            </span>
                            <span className="text-right font-medium tabular-nums text-sand-200">
                              {formatDurationHm(row.duration)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-3">
                <p className="text-[length:var(--fs-hint)] text-sand-500">
                  Sign in with your 3T account to sync today&apos;s first biometric punch-in automatically.
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <TextField
                    type="email"
                    value={emailInput}
                    onChange={setEmailInput}
                    placeholder="Work email (3T)"
                  />
                  <TextField
                    type="password"
                    value={passwordInput}
                    onChange={setPasswordInput}
                    placeholder="Password"
                  />
                </div>
                {authError ? <p className="text-[length:var(--fs-hint)] text-red-500">{authError}</p> : null}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[length:var(--fs-micro)] text-sand-500">
                    Shift window: first punch-in + 9h 30m
                  </span>
                  <Button
                    type="submit"
                    variant="solid"
                    size="sm"
                    disabled={authBusy || !emailInput.trim() || !passwordInput}
                  >
                    {authBusy ? 'Connecting…' : 'Connect 3T account'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <ManualShiftRow data={data} />
        )}
      </Card>

      <Card>
        <Row title="Launch at Windows start" hint="Starts minimised to the tray when you sign in.">
          <Toggle
            checked={settings.launchAtLogin}
            label="Launch at login"
            onChange={(launchAtLogin) => void data.updateSettings({ launchAtLogin })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row title="Start minimised" hint="Keep the avatar hidden until the first reminder or a tray click.">
          <Toggle
            checked={settings.startMinimised}
            label="Start minimised"
            onChange={(startMinimised) => void data.updateSettings({ startMinimised })}
          />
        </Row>
      </Card>

      <Card className="mt-4">
        <Row title="Notification sound" hint="A soft two-tone chime when a reminder arrives.">
          <Toggle
            checked={settings.soundEnabled}
            label="Sound"
            onChange={(soundEnabled) => void data.updateSettings({ soundEnabled })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row title="Spoken reminders" hint="Read the message aloud with a Windows system voice.">
          <Toggle
            checked={settings.voiceEnabled}
            label="Voice"
            onChange={(voiceEnabled) => void data.updateSettings({ voiceEnabled })}
          />
        </Row>
      </Card>

      <Card className="mt-4">
        <div className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-6">
            <div>
              <p className="text-[length:var(--fs-title)] font-medium text-sand-100">“Remind me later” delay</p>
              <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">
                How long to wait before the same reminder comes back.
              </p>
            </div>
            <NumberField
              value={settings.snoozeMinutes}
              min={1}
              max={120}
              suffix="min"
              onChange={(snoozeMinutes) => void data.updateSettings({ snoozeMinutes })}
            />
          </div>
          <Slider
            min={1}
            max={60}
            value={settings.snoozeMinutes}
            onChange={(snoozeMinutes) => void data.updateSettings({ snoozeMinutes })}
          />
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Your data</h2>
        <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">
          Everything stays on this machine in a single SQLite database.
        </p>
        <div className="mt-3 select-all break-all rounded-lg bg-white/[0.04] px-3 py-2 font-mono text-[length:var(--fs-micro)] text-sand-300 ring-1 ring-inset ring-white/10">
          {data.dbPath || '—'}
        </div>
        <div className="mt-3 flex items-center gap-2">
          {confirmClear ? (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  void data.clearHistory()
                  setConfirmClear(false)
                }}
              >
                Yes, clear history
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
              Clear reminder history
            </Button>
          )}
        </div>
      </Card>
    </>
  )
}
