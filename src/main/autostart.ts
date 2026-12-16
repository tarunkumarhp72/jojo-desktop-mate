import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { getSettings, readRuntime, updateSettings, writeRuntime } from './db'
import { shiftService } from './shift'

const HIDDEN_ARGS = ['--hidden']
const RUNTIME_DEFAULTED_KEY = 'autoStart.defaulted'

function linuxDesktopPath(): string {
  const configHome = process.env.XDG_CONFIG_HOME || join(homedir(), '.config')
  return join(configHome, 'autostart', 'jojo.desktop')
}

function linuxExecPath(): string {
  return process.env.APPIMAGE || process.execPath
}

function linuxDesktopContent(): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=jojo',
    `Exec="${linuxExecPath()}" --ozone-platform=x11 --hidden`,
    'X-GNOME-Autostart-enabled=true',
    ''
  ].join('\n')
}

export function applyLaunchAtLogin(enabled: boolean): void {
  if (!app.isPackaged) return
  if (process.platform === 'linux') {
    const entryPath = linuxDesktopPath()
    if (enabled) {
      mkdirSync(dirname(entryPath), { recursive: true })
      writeFileSync(entryPath, linuxDesktopContent(), 'utf8')
    } else if (existsSync(entryPath)) {
      unlinkSync(entryPath)
    }
    return
  }
  app.setLoginItemSettings({ openAtLogin: enabled, args: enabled ? HIDDEN_ARGS : [] })
}

/**
 * Turns "Launch at login" on once for people who linked 3T, so the morning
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
  // Each release lives in its own folder, so point the OS at the copy that is running now.
  if (settings.launchAtLogin && app.isPackaged) {
    if (process.platform === 'linux') {
      const entryPath = linuxDesktopPath()
      const expected = linuxDesktopContent()
      const current = existsSync(entryPath) ? readFileSync(entryPath, 'utf8') : ''
      if (current !== expected) {
        applyLaunchAtLogin(true)
      }
    } else if (!app.getLoginItemSettings({ args: HIDDEN_ARGS }).openAtLogin) {
      applyLaunchAtLogin(true)
    }
  }
  return false
}
