import { powerMonitor } from 'electron'
import { daySummary, farewellEffects, goodbye, hours, shiftEndStep, type ShiftEndLog } from '@shared/shift-end'
import type { ReminderFire } from '@shared/types'
import { getStats, readRuntime, writeRuntime } from './db'
import { currentSeason } from './festivals'
import { screenTaken } from './fullscreen'
import { engine } from './reminders'
import { shiftService } from './shift'
import { toast } from './toast'

const TICK_MS = 5000
const LOG_KEY = 'shift.endShown'
export const SHIFT_END_ID = 'shift-end'
const OVERTIME_MS = 30 * 60_000
/** Nobody at the desk: the notification is enough. */
const AWAY_SECONDS = 240

let timer: NodeJS.Timeout | null = null
/** The goodbye waits while another reminder is on screen. */
let waiting: ReminderFire | null = null

export function startShiftEnd(): void {
  timer = setInterval(() => void tick(), TICK_MS)
}

export function stopShiftEnd(): void {
  if (timer) clearInterval(timer)
  timer = null
}

async function tick(): Promise<void> {
  const now = Date.now()
  if (waiting && !engine.busy(now)) {
    engine.showEvent({ ...waiting, firedAt: now })
    waiting = null
  }

  const shift = shiftService.todayShift()
  if (!shift) return
  const log = readRuntime<ShiftEndLog>(LOG_KEY, { warned: 0, ended: 0 })
  const step = shiftEndStep(shift.endAt, now, log)
  if (!step) return
  if (step === 'warn') {
    writeRuntime(LOG_KEY, { ...log, warned: shift.endAt })
    toast(`Shift ends in ${Math.max(1, Math.round((shift.endAt - now) / 60_000))} min`, 'Save your work and wrap up.')
    return
  }
  writeRuntime(LOG_KEY, { warned: shift.endAt, ended: shift.endAt })
  if (step === 'missed') return

  const worked = hours(shift.endAt - shift.startAt)
  const summary = daySummary(getStats())
  toast('Shift complete!', `${worked} · ${summary}. ${goodbye(shift.endAt)}`)
  if (powerMonitor.getSystemIdleTime() > AWAY_SECONDS || (await screenTaken())) return
  waiting = {
    reminderId: SHIFT_END_ID,
    message: 'Shift complete!',
    animation: 'waving',
    durationSeconds: 60,
    intervalMinutes: 0,
    firedAt: now,
    canSnooze: true,
    event: { label: worked, when: summary },
    shiftEnd: { goodbye: goodbye(shift.endAt), effects: farewellEffects(currentSeason(), shift.endAt) }
  }
  void tick()
}

/** The answer to the goodbye: "30 min more" keeps the breaks coming. False for anything else. */
export function acknowledgeShiftEnd(reminderId: string, action: 'completed' | 'snoozed' | 'dismissed'): boolean {
  if (reminderId !== SHIFT_END_ID) return false
  engine.eventAnswered()
  if (action === 'snoozed') shiftService.addOvertime(Date.now() + OVERTIME_MS)
  return true
}
