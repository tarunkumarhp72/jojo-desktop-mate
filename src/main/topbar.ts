import { BrowserWindow, app, screen } from 'electron'
import { join } from 'node:path'
import type { TopBarPosition } from '@shared/types'
import { getSettings } from './db'

/** The window keeps the size of the open bar while it is up, so nothing moves mid-animation.
    Its shape follows the bar, so clicks beside the bar go to the app underneath. */
/** Room around the open bar for its shadow. */
const SIDE = 20
const BELOW = 30
const OPEN = { width: 420 + SIDE * 2, height: 120 + BELOW }
const EDGE = 12
const TOP = 8

let topBarWindow: BrowserWindow | null = null
let loaded: Promise<void> | null = null
const size = OPEN

function bounds(position: TopBarPosition): Electron.Rectangle {
  // The primary display's work area starts below a top panel, such as Ubuntu's.
  const area = screen.getPrimaryDisplay().workArea
  const x =
    position === 'left'
      ? area.x + EDGE - SIDE
      : position === 'right'
        ? area.x + area.width - size.width - EDGE + SIDE
        : area.x + Math.round((area.width - size.width) / 2)
  return { x, y: area.y + TOP, width: size.width, height: size.height }
}

function ensureWindow(): { win: BrowserWindow; ready: Promise<void> } {
  if (topBarWindow && !topBarWindow.isDestroyed() && loaded) return { win: topBarWindow, ready: loaded }

  const win = new BrowserWindow({
    ...bounds(getSettings().topBarPosition),
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: 'jojo',
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.on('closed', () => {
    topBarWindow = null
    loaded = null
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  loaded = (!app.isPackaged && devUrl
    ? win.loadURL(`${devUrl}/topbar.html`)
    : win.loadFile(join(__dirname, '../renderer/topbar.html'))
  ).catch((error: unknown) => console.error('[jojo] top bar failed to load', error))
  topBarWindow = win
  return { win, ready: loaded }
}

/** Load the bar ahead of time so the first reminder appears without a delay. */
export function prepareTopBar(): void {
  ensureWindow()
}

/** Show the bar and hand it something to display. */
export async function openTopBar(channel: string, payload: unknown): Promise<void> {
  const { win, ready } = ensureWindow()
  await ready
  if (win.isDestroyed()) return
  win.setBounds(bounds(getSettings().topBarPosition))
  shapeTopBar({ x: 0, y: 0, width: 1, height: 1 })
  win.showInactive()
  win.setAlwaysOnTop(true, 'screen-saver')
  win.webContents.send(channel, payload)
}

/** Only the bar takes the mouse. Windows and Linux support shaped windows. */
export function shapeTopBar(rect: Electron.Rectangle): void {
  if (!topBarWindow || topBarWindow.isDestroyed() || process.platform === 'darwin') return
  const round = (value: number): number => Math.max(0, Math.round(value))
  topBarWindow.setShape([{ x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) }])
}

export function placeTopBar(): void {
  if (topBarWindow && !topBarWindow.isDestroyed()) topBarWindow.setBounds(bounds(getSettings().topBarPosition))
}

export function hideTopBar(): void {
  topBarWindow?.hide()
}
