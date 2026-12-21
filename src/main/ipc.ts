import { BrowserWindow, app, clipboard, ipcMain, nativeTheme } from 'electron'
import { IPC } from '@shared/ipc'
import type {
  AppSettings,
  Corner,
  DayType,
  ModelInfo,
  NewReminderInput,
  PixelmateApi,
  Reminder,
  ReminderAction,
  ReminderFire,
  ReminderId,
  SizePreset,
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
import { engine } from './reminders'
import { shiftService } from './shift'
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
import { loadModelBytes, modelInfo, pickModelFile, useBundled, useProcedural } from './model'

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
    engine.acknowledge(action.reminderId, action.action)
    broadcast(IPC.statsChanged, getStats())
  })

  // Fired manually from the settings window so the user can preview a reminder.
  ipcMain.handle(IPC.remindersFireNow, (_event, id: ReminderId) => {
    const reminder = engine.preview(id)
    if (!reminder) return
    engine.fireReminder(reminder, true)
  })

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
  ipcMain.on(IPC.windowAlwaysOnTop, (_event, value: boolean) => setAlwaysOnTop(value))
  ipcMain.on(IPC.windowDragStart, (_event, point: { x: number; y: number }) => startDrag(point))
  ipcMain.on(IPC.windowDragEnd, () => endPointerSession())
  ipcMain.on(IPC.windowResizeStart, (_event, point: { x: number; y: number }) => startResize(point))
  ipcMain.on(IPC.windowResizeEnd, () => endPointerSession())
  ipcMain.on(IPC.windowSizePreset, (_event, preset: SizePreset) => applySizePreset(preset))
  ipcMain.on(IPC.windowCorner, (_event, corner: Corner) => moveToCorner(corner))
  ipcMain.on(IPC.windowSnap, () => snapToCorner())
  ipcMain.on(IPC.windowShow, () => showAvatar())
  ipcMain.on(IPC.windowHide, () => hideAvatar())
  ipcMain.on(IPC.windowLeave, () => {
    void leaveAvatarAtEdge((payload) => avatarSend(IPC.avatarMotion, payload))
  })

  /* ------------------------------------------------------------------ app */
  ipcMain.handle(IPC.appVersion, () => app.getVersion())
  ipcMain.on(IPC.appOpenSettings, () => createSettingsWindow())
  ipcMain.on(IPC.appQuit, () => {
    app.quit()
  })
  ipcMain.on(IPC.appReload, () => {
    for (const win of BrowserWindow.getAllWindows()) win.webContents.reload()
  })

  /* ---------------------------------------------------------------- model */
  ipcMain.handle(IPC.modelInfo, () => modelInfo())
  ipcMain.handle(IPC.modelPick, () => pickModelFile())
  ipcMain.handle(IPC.modelBundled, () => useBundled())
  ipcMain.handle(IPC.modelProcedural, () => useProcedural())
  ipcMain.handle(IPC.modelLoadBytes, () => loadModelBytes())

  /* ----------------------------------------------------------------- data */
  ipcMain.handle(IPC.dataLocation, () => dbPath())
  ipcMain.on('data:copy-path', () => clipboard.writeText(dbPath()))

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
  ipcMain.on(IPC.topBarClosed, () => hideTopBar())
  ipcMain.on(IPC.topBarShape, (_event, rect: Electron.Rectangle) => shapeTopBar(rect))
  if (getSettings().reminderStyle === 'topbar') prepareTopBar()

  /* -------------------------------------------------------------- events */
  engine.start((event) => {
    if (event.type === 'fire') {
      const payload = event.payload
      if (getSettings().reminderStyle === 'topbar') {
        void openTopBar(IPC.remindersFired, payload).then(() =>
          broadcast(IPC.remindersStatusChanged, engine.status())
        )
        return
      }
      void (async (): Promise<void> => {
        const entered = await showReminderAtEdge((motion) => avatarSend(IPC.avatarMotion, motion))
        if (!entered) return
        avatarSend(IPC.remindersFired, payload)
        broadcast(IPC.remindersStatusChanged, engine.status())
      })()
    } else if (event.type === 'celebrate') {
      avatarSend(IPC.avatarPlay, { state: event.animation })
      broadcast(IPC.statsChanged, getStats())
    } else {
      broadcast(IPC.remindersStatusChanged, event.payload)
    }
  })

  shiftService.on('change', (status) => {
    broadcast(IPC.shiftChanged, status)
    broadcast(IPC.remindersStatusChanged, engine.status())
  })
  shiftService.start()
}

export function sendToAvatar(channel: string, payload: unknown): void {
  avatarSend(channel, payload)
}

export function notifyModel(info: ModelInfo): void {
  broadcast(IPC.modelChanged, info)
}
