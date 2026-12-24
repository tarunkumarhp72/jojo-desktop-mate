import { powerMonitor } from 'electron'
import { execFile } from 'node:child_process'

const MUTTER_REFRESH_MS = 5_000

let screenLocked = false
let dbusIdleSeconds = 0
let lastDbusQueryAt = 0
let dbusQueryInFlight = false

export const isScreenLocked = (): boolean => screenLocked

export function setScreenLocked(locked: boolean): void {
  screenLocked = locked
}

function refreshMutterIdle(): void {
  if (process.platform !== 'linux' || dbusQueryInFlight) return
  const now = Date.now()
  if (now - lastDbusQueryAt < MUTTER_REFRESH_MS) return

  dbusQueryInFlight = true
  lastDbusQueryAt = now
  execFile(
    'gdbus',
    [
      'call',
      '--session',
      '--dest',
      'org.gnome.Mutter.IdleMonitor',
      '--object-path',
      '/org/gnome/Mutter/IdleMonitor/Core',
      '--method',
      'org.gnome.Mutter.IdleMonitor.GetIdletime'
    ],
    { timeout: 1500 },
    (error, stdout) => {
      dbusQueryInFlight = false
      if (error || !stdout) return
      const match = /\(uint64\s+(\d+),?\)/.exec(stdout)
      if (match) {
        dbusIdleSeconds = Math.floor(Number(match[1]) / 1000)
      }
    }
  )
}

export function getSystemIdleSeconds(): number {
  const pmIdle = powerMonitor.getSystemIdleTime()
  if (process.platform !== 'linux') return pmIdle

  if (pmIdle > 0) return pmIdle
  refreshMutterIdle()
  return dbusIdleSeconds
}

export function isUserActive(thresholdSeconds: number): boolean {
  if (process.platform !== 'linux') {
    return powerMonitor.getSystemIdleState(thresholdSeconds) === 'active'
  }
  if (screenLocked) return false
  const state = powerMonitor.getSystemIdleState(thresholdSeconds)
  if (state === 'idle' || state === 'locked') return false
  return getSystemIdleSeconds() < thresholdSeconds
}

