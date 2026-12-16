import { app, BrowserWindow, nativeTheme, powerMonitor } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { ensureAutoStart } from './autostart'
import { getSettings, initDb, readRuntime, writeRuntime } from './db'
import { setScreenLocked } from './idle'
import { registerIpc } from './ipc'
import { createTray } from './tray'
import { createAvatarWindow, createSettingsWindow, getAvatarWindow, showAvatar } from './windows'
import { engine } from './reminders'
import { shiftService } from './shift'

const hiddenLaunch = process.argv.includes('--hidden')
let screenSaverMonitor: ChildProcess | null = null

function startLinuxUnlockMonitor(): void {
  if (process.platform !== 'linux' || screenSaverMonitor) return
  try {
    const child = spawn(
      'gdbus',
      ['monitor', '--session', '--dest', 'org.gnome.ScreenSaver', '--object-path', '/org/gnome/ScreenSaver'],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    )
    screenSaverMonitor = child
    let buffer = ''
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line.includes('ActiveChanged (true,)')) {
          setScreenLocked(true)
        } else if (line.includes('ActiveChanged (false,)')) {
          setScreenLocked(false)
          shiftService.syncNow()
        }
      }
    })
    child.on('error', () => {
      if (screenSaverMonitor === child) screenSaverMonitor = null
    })
    child.on('exit', () => {
      if (screenSaverMonitor === child) screenSaverMonitor = null
    })
  } catch {
    // Carry on without unlock monitoring if gdbus is unavailable.
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = getAvatarWindow()
    if (win) showAvatar()
    else createAvatarWindow()
  })

  app.setName('jojo')
  app.setAppUserModelId('com.jojo.app')

  app.whenReady().then(() => {
    initDb()
    nativeTheme.themeSource = getSettings().theme ?? 'system'
    registerIpc()
    ensureAutoStart()
    createTray()

    createAvatarWindow()
    if (!hiddenLaunch) {
      // First run (or first launch before 3T linking is decided) opens Settings automatically.
      const settings = getSettings()
      const seen = readRuntime('hasSeenSettings', false)
      const needs3tPrompt = !settings.biometricPromptDismissed && !shiftService.status(settings).connected
      if (!seen || needs3tPrompt) {
        if (!seen) writeRuntime('hasSeenSettings', true)
        createSettingsWindow()
      }
    }

    powerMonitor.on('resume', () => {
      // Windows resuming from sleep should not immediately bombard the user.
      engine.pause(1)
      shiftService.onSystemResume()
    })

    // Win+L then password does not restart the app, so sync 3T whenever the user comes back.
    powerMonitor.on('unlock-screen', () => shiftService.syncNow())
    startLinuxUnlockMonitor()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createAvatarWindow()
    })
  })

  app.on('window-all-closed', () => {
    // The tray keeps the app alive; quitting is explicit.
  })

  app.on('before-quit', () => {
    if (screenSaverMonitor) {
      screenSaverMonitor.kill()
      screenSaverMonitor = null
    }
    shiftService.stop()
    engine.stop()
  })

  process.on('uncaughtException', (error) => {
    console.error('[jojo] uncaught exception', error)
  })
}
