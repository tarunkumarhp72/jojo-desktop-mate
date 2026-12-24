import { app, BrowserWindow, nativeTheme, powerMonitor, shell } from 'electron'
import { ensureAutoStart } from './autostart'
import { getSettings, initDb, readRuntime, writeRuntime } from './db'
import { registerIpc } from './ipc'
import { createTray } from './tray'
import { createAvatarWindow, createSettingsWindow, hideAvatar } from './windows'
import { stopCalendar } from './calendar'
import { engine } from './reminders'
import { shiftService } from './shift'
import { stopShiftEnd } from './shift-end'
import { cancelGoogle } from './google'
import { stopWeather } from './weather'

const hiddenLaunch = process.argv.includes('--hidden')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Opening jojo again (Start menu, desktop icon) brings up the dashboard.
  app.on('second-instance', () => {
    createSettingsWindow()
  })

  // jojo's windows only ever show its own pages. Links open in the browser (https only);
  // nothing may turn a jojo window into a website or open new windows.
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) void shell.openExternal(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event, url) => {
      if (url !== contents.getURL()) event.preventDefault()
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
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
      // Started by the user rather than at sign-in: show the dashboard.
      if (!readRuntime('hasSeenSettings', false)) writeRuntime('hasSeenSettings', true)
      createSettingsWindow()
    }

    powerMonitor.on('resume', () => {
      // Windows resuming from sleep should not immediately bombard the user.
      engine.pause(1)
      shiftService.onSystemResume()
    })

    // Win+L then password does not restart the app, so sync 3T whenever the user comes back.
    powerMonitor.on('unlock-screen', () => shiftService.syncNow())

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createSettingsWindow()
    })
  })

  app.on('window-all-closed', () => {
    // The tray keeps the app alive; quitting is explicit.
  })

  app.on('before-quit', () => {
    shiftService.stop()
    engine.stop()
    stopCalendar()
    stopShiftEnd()
    stopWeather()
    cancelGoogle()
  })

  process.on('uncaughtException', (error) => {
    console.error('[jojo] uncaught exception', error)
  })
}
