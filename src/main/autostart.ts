import { app } from 'electron'
import { getSettings, readRuntime, updateSettings, writeRuntime } from './db'
import { shiftService } from './shift'

const HIDDEN_ARGS = ['--hidden']
const RUNTIME_DEFAULTED_KEY = 'autoStart.defaulted'

export function applyLaunchAtLogin(enabled: boolean): void {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: enabled, args: enabled ? HIDDEN_ARGS : [] })
}

/**
 * Turns "Launch at Windows start" on once for people who linked 3T, so the morning
 * punch is picked up after a shutdown. Switching it off later is respected.
 * Returns true when it changed the setting.
 */
export function ensureAutoStart(): boolean {
  const settings = getSettings()
  if (!readRuntime(RUNTIME_DEFAULTED_KEY, false) && shiftService.status(settings).connected) {
    writeRuntime(RUNTIME_DEFAULTED_KEY, true)
    if (!settings.launchAtLogin) {
      updateSettings({ launchAtLogin: true })
      applyLaunchAtLogin(true)
      return true
    }
  }
  // Each release lives in its own folder, so point Windows at the copy that is running now.
  if (settings.launchAtLogin && app.isPackaged && !app.getLoginItemSettings({ args: HIDDEN_ARGS }).openAtLogin) {
    applyLaunchAtLogin(true)
  }
  return false
}
