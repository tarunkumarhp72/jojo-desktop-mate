import { app, BrowserWindow, nativeTheme, powerMonitor, shell } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { ensureAutoStart } from './autostart'
import { getSettings, initDb, readRuntime, writeRuntime } from './db'
import { setScreenLocked } from './idle'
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
          // Electron does not send this on Linux; 3T, the weather and updates all wait for it.
          powerMonitor.emit('unlock-screen')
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
    startLinuxUnlockMonitor()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createSettingsWindow()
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
    stopCalendar()
    stopShiftEnd()
    stopWeather()
    cancelGoogle()
  })

  process.on('uncaughtException', (error) => {
    console.error('[jojo] uncaught exception', error)
  })
}
