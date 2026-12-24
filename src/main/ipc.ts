import { BrowserWindow, app, ipcMain, nativeTheme, screen, shell } from 'electron'
import { IPC } from '@shared/ipc'
import type {
  AppSettings,
  CalendarEventInput,
  Corner,
  DayType,
  NewReminderInput,
  Reminder,
  ReminderAction,
  ReminderFire,
  ReminderId,
  AvatarState
} from '@shared/types'
import {
  clearHistory,
  createReminder,
  dbPath,
  deleteReminder,
  getSettings,
  getStats,
  listReminders,
  resetReminders,
  updateReminder,
  updateSettings
} from './db'
import { applyLaunchAtLogin, ensureAutoStart } from './autostart'
import { acknowledgeEvent, calendarState, clearMissed, googleEvents, openInGoogle, publish, removeEvent, saveEvent, startCalendar } from './calendar'
import { cancelGoogle, connectGoogle, disconnectGoogle } from './google'
import { engine } from './reminders'
import { shiftService } from './shift'
import { acknowledgeShiftEnd, startShiftEnd } from './shift-end'
import { startEffect, stopEffect } from './effect'
import { freshenWeather, refreshWeather, searchPlaces, startWeather, weatherState } from './weather'
import { refreshTray } from './tray'
import { checkForUpdate, downloadUpdate, installUpdate, startUpdater, updateState } from './updater'
import { hideTopBar, openTopBar, placeTopBar, prepareTopBar, shapeTopBar } from './topbar'
import {
  applySizePreset,
  createSettingsWindow,
  endPointerSession,
  getAvatarWindow,
  getSettingsWindow,
  hideAvatar,
  leaveAvatarAtEdge,
  moveToCorner,
  setAlwaysOnTop,
  setIgnoreMouse,
  showAvatar,
  showReminderAtEdge,
  snapToCorner,
  startDrag,
  startResize
} from './windows'
import { loadModelBytes } from './model'

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

function avatarSend(channel: string, payload: unknown): void {
  const win = getAvatarWindow()
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function settingsChanged(next: AppSettings, patch: Partial<AppSettings>): void {
  if ('alwaysOnTop' in patch) setAlwaysOnTop(next.alwaysOnTop)
  if ('clickThrough' in patch) setIgnoreMouse(next.clickThrough)
  if ('launchAtLogin' in patch) applyLaunchAtLogin(next.launchAtLogin)
  if ('sizePreset' in patch) applySizePreset(next.sizePreset)
  if ('theme' in patch) {
    nativeTheme.themeSource = next.theme
    const sw = getSettingsWindow()
    if (sw && !sw.isDestroyed() && process.platform === 'win32') {
      sw.setTitleBarOverlay({
        color: '#00000000',
        symbolColor: nativeTheme.shouldUseDarkColors ? '#a1a1aa' : '#52525b',
        height: 36
      })
    }
  }
  if (patch.screenEffects === false) stopEffect()
  if ('weatherEnabled' in patch || 'weatherPlace' in patch) void refreshWeather(true)
  if ('topBarPosition' in patch) placeTopBar()
  if (patch.reminderStyle === 'topbar') {
    prepareTopBar()
    hideAvatar()
  }
  if ('shiftMode' in patch) {
    broadcast(IPC.shiftChanged, shiftService.status(next))
    if (next.shiftMode === 'biometric') shiftService.syncNow()
  }
  broadcast(IPC.settingsChanged, next)
}

export function registerIpc(): void {
  /* ------------------------------------------------------------- settings */
  ipcMain.handle(IPC.settingsGet, () => getSettings())
  ipcMain.handle(IPC.settingsUpdate, (_event, patch: Partial<AppSettings>) => {
    const next = updateSettings(patch)
    settingsChanged(next, patch)
    return next
  })

  /* ------------------------------------------------------------ reminders */
  ipcMain.handle(IPC.remindersList, () => listReminders())
  ipcMain.handle(IPC.remindersCreate, (_event, input: NewReminderInput) => {
    const next = createReminder(input)
    broadcast(IPC.remindersStatusChanged, engine.status())
    return next
  })
  ipcMain.handle(IPC.remindersUpdate, (_event, id: ReminderId, patch: Partial<Reminder>) => {
    const next = updateReminder(id, patch)
    broadcast(IPC.remindersStatusChanged, engine.status())
    return next
  })
  ipcMain.handle(IPC.remindersDelete, (_event, id: ReminderId) => {
    const next = deleteReminder(id)
    broadcast(IPC.remindersStatusChanged, engine.status())
    return next
  })
  ipcMain.handle(IPC.remindersReset, () => resetReminders())
  ipcMain.handle(IPC.remindersStatus, () => engine.status())
  ipcMain.handle(IPC.remindersPause, (_event, minutes: number | null) => {
    const status = engine.pause(minutes)
    broadcast(IPC.remindersStatusChanged, status)
    return status
  })
  ipcMain.handle(IPC.remindersAck, (_event, action: ReminderAction) => {
    if (acknowledgeShiftEnd(action.reminderId, action.action)) return
    if (acknowledgeEvent(action.reminderId, action.action)) return
    engine.acknowledge(action.reminderId, action.action)
    broadcast(IPC.statsChanged, getStats())
  })

  // Fired manually from the settings window so the user can preview a reminder.
  ipcMain.handle(IPC.remindersFireNow, (_event, id: ReminderId) => {
    const reminder = engine.preview(id)
    if (!reminder) return
    engine.fireReminder(reminder, true)
  })

  /* ------------------------------------------------------------- calendar */
  ipcMain.handle(IPC.calendarGet, () => calendarState())
  ipcMain.handle(IPC.calendarSave, (_event, input: CalendarEventInput) => saveEvent(input))
  ipcMain.handle(IPC.calendarRemove, (_event, id: number) => removeEvent(id))
  ipcMain.handle(IPC.calendarClearMissed, () => clearMissed())
  ipcMain.handle(IPC.calendarConnectGoogle, async () => {
    await connectGoogle()
    // The browser is in front now.
    createSettingsWindow()
    return publish()
  })
  ipcMain.handle(IPC.calendarGoogleEvents, (_event, from: string, to: string) => googleEvents(from, to))
  ipcMain.handle(IPC.calendarOpenInGoogle, (_event, id: number) => openInGoogle(id))
  ipcMain.handle(IPC.calendarCancelGoogle, () => cancelGoogle())
  ipcMain.handle(IPC.calendarDisconnectGoogle, async () => {
    await disconnectGoogle()
    return publish()
  })

  /* -------------------------------------------------------------- weather */
  ipcMain.handle(IPC.weatherGet, () => weatherState())
  ipcMain.handle(IPC.weatherSearch, (_event, name: string) => searchPlaces(name))
  ipcMain.on(IPC.weatherOpenSettings, () => void shell.openExternal('ms-settings:privacy-location'))
  startWeather((state) => broadcast(IPC.weatherChanged, state))

  ipcMain.handle(IPC.statsGet, () => getStats())
  ipcMain.handle(IPC.statsClear, () => {
    const stats = clearHistory()
    broadcast(IPC.statsChanged, stats)
    return stats
  })

  /* ---------------------------------------------------------------- shift */
  ipcMain.handle(IPC.shiftStatus, () => shiftService.status())
  ipcMain.handle(IPC.shiftLogin, async (_event, payload: { email: string; password: string }) => {
    const status = await shiftService.login(payload.email, payload.password)
    if (ensureAutoStart()) refreshTray()
    broadcast(IPC.settingsChanged, getSettings())
    return status
  })
  ipcMain.handle(IPC.shiftLogout, () => {
    const status = shiftService.logout()
    broadcast(IPC.settingsChanged, getSettings())
    return status
  })
  ipcMain.handle(IPC.shiftRefresh, () => shiftService.refreshFromUser())
  ipcMain.on(IPC.shiftPhotoFailed, () => shiftService.refreshPhoto())
  ipcMain.handle(IPC.shiftDayType, (_event, type: DayType) => shiftService.setDayType(type))
  ipcMain.handle(IPC.shiftManual, (_event, patch: { start?: string; end?: string }) => shiftService.setManualShift(patch))

  /* --------------------------------------------------------------- window */
  ipcMain.on(IPC.windowIgnoreMouse, (_event, ignore: boolean) => setIgnoreMouse(ignore))
  ipcMain.on(IPC.windowDragStart, (_event, point: { x: number; y: number }) => startDrag(point))
  ipcMain.on(IPC.windowDragEnd, () => endPointerSession())
  ipcMain.on(IPC.windowResizeStart, (_event, point: { x: number; y: number }) => startResize(point))
  ipcMain.on(IPC.windowResizeEnd, () => endPointerSession())
  ipcMain.on(IPC.windowCorner, (_event, corner: Corner) => moveToCorner(corner))
  ipcMain.on(IPC.windowSnap, () => snapToCorner())
  ipcMain.on(IPC.windowHide, () => hideAvatar())
  ipcMain.on(IPC.windowLeave, () => {
    void leaveAvatarAtEdge((payload) => avatarSend(IPC.avatarMotion, payload))
  })

  /* ------------------------------------------------------------------ app */
  ipcMain.handle(IPC.appVersion, () => app.getVersion())
  ipcMain.on(IPC.appOpenSettings, () => createSettingsWindow())

  /* ---------------------------------------------------------------- model */
  ipcMain.handle(IPC.modelLoadBytes, () => loadModelBytes())

  /* ----------------------------------------------------------------- data */
  ipcMain.handle(IPC.dataLocation, () => dbPath())

  /* -------------------------------------------------------------- avatar */
  ipcMain.on(IPC.avatarPlay, (_event, payload: { state: AvatarState; message?: string }) => {
    // A preview from Settings puts the avatar away again if it was not on screen before.
    const autoHide = !getAvatarWindow()?.isVisible()
    showAvatar()
    avatarSend(IPC.avatarPlay, { ...payload, autoHide })
  })

  /* -------------------------------------------------------------- updates */
  ipcMain.handle(IPC.updateState, () => updateState())
  ipcMain.handle(IPC.updateCheck, () => checkForUpdate())
  ipcMain.on(IPC.updateDownload, () => downloadUpdate())
  ipcMain.on(IPC.updateInstall, () => installUpdate())
  startUpdater((state) => {
    broadcast(IPC.updateChanged, state)
    refreshTray()
  })

  /* -------------------------------------------------------------- top bar */
  ipcMain.on(IPC.topBarPreview, () => {
    const water = listReminders().find((reminder) => reminder.id === 'water') ?? listReminders()[0]
    if (!water) return
    const sample: ReminderFire = {
      reminderId: water.id,
      message: water.message,
      animation: water.animation,
      durationSeconds: water.durationSeconds,
      intervalMinutes: water.intervalMinutes,
      firedAt: Date.now(),
      canSnooze: true
    }
    void openTopBar(IPC.topBarPreview, sample)
  })
  ipcMain.on(IPC.topBarClosed, () => {
    hideTopBar()
    stopEffect()
  })
  ipcMain.on(IPC.topBarShape, (_event, rect: Electron.Rectangle) => shapeTopBar(rect))
  if (getSettings().reminderStyle === 'topbar') prepareTopBar()

  /* -------------------------------------------------------------- events */
  engine.start((event) => {
    if (event.type === 'fire') {
      freshenWeather()
      const payload = event.payload
      if (getSettings().reminderStyle === 'topbar') {
        void openTopBar(IPC.remindersFired, payload).then(() => {
          startEffect(screen.getPrimaryDisplay().workArea, payload.shiftEnd?.effects)
          broadcast(IPC.remindersStatusChanged, engine.status())
        })
        return
      }
      void (async (): Promise<void> => {
        const entered = await showReminderAtEdge((motion) => avatarSend(IPC.avatarMotion, motion), payload.shiftEnd)
        if (!entered) return
        avatarSend(IPC.remindersFired, payload)
        broadcast(IPC.remindersStatusChanged, engine.status())
      })()
    } else if (event.type === 'celebrate') {
      avatarSend(IPC.avatarPlay, { state: event.animation })
      broadcast(IPC.statsChanged, getStats())
    } else {
      broadcast(IPC.remindersStatusChanged, event.payload)
      refreshTray()
    }
  })

  startShiftEnd()
  startCalendar((state) => broadcast(IPC.calendarChanged, state))

  shiftService.on('change', (status) => {
    broadcast(IPC.shiftChanged, status)
    broadcast(IPC.remindersStatusChanged, engine.status())
  })
  shiftService.start()
}
