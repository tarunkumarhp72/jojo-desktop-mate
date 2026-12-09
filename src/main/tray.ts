import { Menu, Tray, app, nativeImage } from 'electron'
import { IPC } from '@shared/ipc'
import type { AppSettings, AvatarState } from '@shared/types'
import { getSettings, updateSettings } from './db'
import { engine } from './reminders'
import {
  createSettingsWindow,
  getAvatarWindow,
  showAvatar,
  toggleAvatar,
  trayIconPath,
  createAvatarWindow
} from './windows'

let tray: Tray | null = null

const PREVIEW_ANIMATIONS: { state: AvatarState; label: string }[] = [
  { state: 'waving', label: 'Wave hello' },
  { state: 'drinking', label: 'Drink water' },
  { state: 'stretching', label: 'Stretch' },
  { state: 'walking', label: 'Walk' },
  { state: 'sitting', label: 'Sit down' },
  { state: 'thinking', label: 'Think' },
  { state: 'happy', label: 'Celebrate' }
]

function pauseLabel(settings: AppSettings): string {
  if (!settings.pausedUntil) return 'Pause reminders'
  const minutes = Math.max(1, Math.round((settings.pausedUntil - Date.now()) / 60_000))
  return `Paused (${minutes} min left)`
}

export function refreshTray(): void {
  if (!tray) return
  const settings = getSettings()
  const avatar = getAvatarWindow()

  const menu = Menu.buildFromTemplate([
    {
      label: avatar?.isVisible() ? 'Hide jojo-desktop-mate' : 'Show jojo-desktop-mate',
      click: () => {
        if (!getAvatarWindow()) createAvatarWindow()
        else toggleAvatar()
        refreshTray()
      }
    },
    { type: 'separator' },
    {
      label: pauseLabel(settings),
      submenu: [
        { label: 'Pause for 30 minutes', click: () => engine.pause(30) },
        { label: 'Pause for 1 hour', click: () => engine.pause(60) },
        { label: 'Pause for 3 hours', click: () => engine.pause(180) },
        { type: 'separator' },
        {
          label: 'Resume now',
          enabled: Boolean(settings.pausedUntil),
          click: () => engine.pause(null)
        }
      ]
    },
    {
      label: 'Click-through mode',
      type: 'checkbox',
      checked: settings.clickThrough,
      click: (item) => {
        updateSettings({ clickThrough: item.checked })
        getAvatarWindow()?.webContents.send(IPC.settingsChanged, getSettings())
        refreshTray()
      }
    },
    {
      label: 'Always on top',
      type: 'checkbox',
      checked: settings.alwaysOnTop,
      click: (item) => {
        updateSettings({ alwaysOnTop: item.checked })
        const win = getAvatarWindow()
        win?.setAlwaysOnTop(item.checked, 'screen-saver')
        win?.webContents.send(IPC.settingsChanged, getSettings())
        refreshTray()
      }
    },
    { type: 'separator' },
    {
      label: 'Play an animation',
      submenu: PREVIEW_ANIMATIONS.map((entry) => ({
        label: entry.label,
        click: () => {
          showAvatar()
          getAvatarWindow()?.webContents.send(IPC.avatarPlay, { state: entry.state })
        }
      }))
    },
    {
      label: 'Launch at Windows start',
      type: 'checkbox',
      checked: settings.launchAtLogin,
      click: (item) => {
        updateSettings({ launchAtLogin: item.checked })
        if (app.isPackaged) {
          app.setLoginItemSettings({ openAtLogin: item.checked, args: item.checked ? ['--hidden'] : [] })
        }
        getAvatarWindow()?.webContents.send(IPC.settingsChanged, getSettings())
        refreshTray()
      }
    },
    { type: 'separator' },
    { label: 'Settings…', click: () => createSettingsWindow() },
    { label: 'Quit jojo-desktop-mate', click: () => app.quit() }
  ])

  tray.setContextMenu(menu)
  tray.setToolTip(
    settings.pausedUntil ? 'jojo-desktop-mate (paused)' : `jojo-desktop-mate — ${settings.companionName}`
  )
}

export function createTray(): Tray {
  const iconPath = trayIconPath()
  const image = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty()
  tray = new Tray(image.isEmpty() ? nativeImage.createFromPath(process.execPath) : image)
  tray.on('click', () => {
    if (!getAvatarWindow()) createAvatarWindow()
    else toggleAvatar()
    refreshTray()
  })
  refreshTray()
  return tray
}
