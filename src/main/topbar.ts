import { BrowserWindow, app, screen } from 'electron'
import { join } from 'node:path'
import type { TopBarPosition } from '@shared/types'
import { getSettings } from './db'

/** Room for the open bar; the window is see-through and lets clicks pass outside the bar. */
const WIDTH = 460
const HEIGHT = 160
const EDGE = 12

let topBarWindow: BrowserWindow | null = null
let loaded: Promise<void> | null = null

function bounds(position: TopBarPosition): Electron.Rectangle {
  // The primary display's work area starts below a top panel, such as Ubuntu's.
  const area = screen.getPrimaryDisplay().workArea
  const x =
    position === 'left'
      ? area.x + EDGE
      : position === 'right'
        ? area.x + area.width - WIDTH - EDGE
        : area.x + Math.round((area.width - WIDTH) / 2)
  return { x, y: area.y, width: WIDTH, height: HEIGHT }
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
  win.setIgnoreMouseEvents(true, { forward: true })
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
  win.showInactive()
  win.setAlwaysOnTop(true, 'screen-saver')
  win.webContents.send(channel, payload)
}

export function placeTopBar(): void {
  if (topBarWindow && !topBarWindow.isDestroyed()) topBarWindow.setBounds(bounds(getSettings().topBarPosition))
}

export function hideTopBar(): void {
  if (!topBarWindow || topBarWindow.isDestroyed()) return
  topBarWindow.setIgnoreMouseEvents(true, { forward: true })
  topBarWindow.hide()
}

export function setTopBarIgnoreMouse(ignore: boolean): void {
  topBarWindow?.setIgnoreMouseEvents(ignore, { forward: true })
}
