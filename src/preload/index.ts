import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import type {
  AppSettings,
  AvatarState,
  Corner,
  EngineStatus,
  NewReminderInput,
  PixelmateApi,
  Reminder,
  ReminderAction,
  ReminderFire,
  ReminderId,
  ShiftStatus,
  Stats
} from '@shared/types'

function subscribe<T>(channel: string) {
  return (callback: (payload: T) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: T): void => callback(payload)
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.removeListener(channel, listener)
    }
  }
}

const api: PixelmateApi = {
  app: {
    version: () => ipcRenderer.invoke(IPC.appVersion),
    platform: process.platform,
    openSettings: () => ipcRenderer.send(IPC.appOpenSettings),
    hideAvatar: () => ipcRenderer.send(IPC.windowHide)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    update: (patch: Partial<AppSettings>) => ipcRenderer.invoke(IPC.settingsUpdate, patch),
    onChange: subscribe<AppSettings>(IPC.settingsChanged)
  },
  reminders: {
    list: () => ipcRenderer.invoke(IPC.remindersList),
    create: (input: NewReminderInput) => ipcRenderer.invoke(IPC.remindersCreate, input),
    update: (id: ReminderId, patch: Partial<Reminder>) =>
      ipcRenderer.invoke(IPC.remindersUpdate, id, patch),
    remove: (id: ReminderId) => ipcRenderer.invoke(IPC.remindersDelete, id),
    reset: () => ipcRenderer.invoke(IPC.remindersReset),
    fireNow: (id: ReminderId) => ipcRenderer.invoke(IPC.remindersFireNow, id),
    acknowledge: (action: ReminderAction) => ipcRenderer.invoke(IPC.remindersAck, action),
    pause: (minutes: number | null) => ipcRenderer.invoke(IPC.remindersPause, minutes),
    status: () => ipcRenderer.invoke(IPC.remindersStatus),
    onFire: subscribe<ReminderFire>(IPC.remindersFired),
    onStatus: subscribe<EngineStatus>(IPC.remindersStatusChanged)
  },
  calendar: {
    get: () => ipcRenderer.invoke(IPC.calendarGet),
    save: (input) => ipcRenderer.invoke(IPC.calendarSave, input),
    remove: (id) => ipcRenderer.invoke(IPC.calendarRemove, id),
    clearMissed: () => ipcRenderer.invoke(IPC.calendarClearMissed),
    connectGoogle: () => ipcRenderer.invoke(IPC.calendarConnectGoogle),
    cancelGoogle: () => ipcRenderer.invoke(IPC.calendarCancelGoogle),
    disconnectGoogle: () => ipcRenderer.invoke(IPC.calendarDisconnectGoogle),
    openInGoogle: (id) => ipcRenderer.invoke(IPC.calendarOpenInGoogle, id),
    googleEvents: (from, to) => ipcRenderer.invoke(IPC.calendarGoogleEvents, from, to),
    onChange: subscribe<import('@shared/types').CalendarState>(IPC.calendarChanged)
  },
  weather: {
    get: () => ipcRenderer.invoke(IPC.weatherGet),
    search: (name) => ipcRenderer.invoke(IPC.weatherSearch, name),
    openSettings: () => ipcRenderer.send(IPC.weatherOpenSettings),
    onChange: subscribe<import('@shared/types').WeatherState>(IPC.weatherChanged)
  },
  stats: {
    get: () => ipcRenderer.invoke(IPC.statsGet),
    onChange: subscribe<Stats>(IPC.statsChanged)
  },
  shift: {
    status: () => ipcRenderer.invoke(IPC.shiftStatus),
    login: (email, password) => ipcRenderer.invoke(IPC.shiftLogin, { email, password }),
    logout: () => ipcRenderer.invoke(IPC.shiftLogout),
    refresh: () => ipcRenderer.invoke(IPC.shiftRefresh),
    photoFailed: () => ipcRenderer.send(IPC.shiftPhotoFailed),
    setManual: (patch) => ipcRenderer.invoke(IPC.shiftManual, patch),
    setDayType: (type) => ipcRenderer.invoke(IPC.shiftDayType, type),
    onChange: subscribe<ShiftStatus>(IPC.shiftChanged)
  },
  window: {
    setIgnoreMouse: (ignore: boolean) => ipcRenderer.send(IPC.windowIgnoreMouse, ignore),
    dragStart: (point) => ipcRenderer.send(IPC.windowDragStart, point),
    dragEnd: () => ipcRenderer.send(IPC.windowDragEnd),
    resizeStart: (point) => ipcRenderer.send(IPC.windowResizeStart, point),
    resizeEnd: () => ipcRenderer.send(IPC.windowResizeEnd),
    moveToCorner: (corner: Corner) => ipcRenderer.send(IPC.windowCorner, corner),
    snapToCorner: () => ipcRenderer.send(IPC.windowSnap),
    onCursorProbe: subscribe<{ x: number; y: number } | null>(IPC.windowCursorProbe)
  },
  model: {
    loadBytes: () => ipcRenderer.invoke(IPC.modelLoadBytes)
  },
  data: {
    location: () => ipcRenderer.invoke(IPC.dataLocation),
    clearHistory: () => ipcRenderer.invoke(IPC.statsClear)
  },
  avatar: {
    play: (state: AvatarState, message?: string) => ipcRenderer.send(IPC.avatarPlay, { state, message }),
    onPlay: subscribe<{ state: AvatarState; message?: string; autoHide?: boolean }>(IPC.avatarPlay),
    leave: () => ipcRenderer.send(IPC.windowLeave),
    onMotion: subscribe<import('@shared/types').AvatarMotion>(IPC.avatarMotion)
  },
  updates: {
    state: () => ipcRenderer.invoke(IPC.updateState),
    check: () => ipcRenderer.invoke(IPC.updateCheck),
    download: () => ipcRenderer.send(IPC.updateDownload),
    install: () => ipcRenderer.send(IPC.updateInstall),
    onChange: subscribe<import('@shared/types').UpdateState>(IPC.updateChanged)
  },
  topBar: {
    preview: () => ipcRenderer.send(IPC.topBarPreview),
    onPreview: subscribe<ReminderFire>(IPC.topBarPreview),
    closed: () => ipcRenderer.send(IPC.topBarClosed),
    setShape: (rect) => ipcRenderer.send(IPC.topBarShape, rect),
    onBackdrop: subscribe<{ url: string; light: boolean } | null>(IPC.topBarBackdrop)
  }
}

contextBridge.exposeInMainWorld('pixelmate', api)
