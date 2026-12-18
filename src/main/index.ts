import { app, BrowserWindow, nativeTheme, powerMonitor } from 'electron'
import { ensureAutoStart } from './autostart'
import { getSettings, initDb, readRuntime, writeRuntime } from './db'
import { registerIpc } from './ipc'
import { createTray } from './tray'
import { createAvatarWindow, createSettingsWindow, getAvatarWindow, hideAvatar, showAvatar } from './windows'
import { engine } from './reminders'
import { shiftService } from './shift'

const hiddenLaunch = process.argv.includes('--hidden')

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
    // With the top bar, the avatar only appears when asked for from the tray.
    if (getSettings().reminderStyle === 'topbar') hideAvatar()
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

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createAvatarWindow()
    })
  })

  app.on('window-all-closed', () => {
    // The tray keeps the app alive; quitting is explicit.
  })

  app.on('before-quit', () => {
    shiftService.stop()
    engine.stop()
  })

  process.on('uncaughtException', (error) => {
    console.error('[jojo] uncaught exception', error)
  })
}
