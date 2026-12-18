import { BrowserWindow, app, desktopCapturer, screen } from 'electron'
import { IPC } from '@shared/ipc'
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

/** Where the screen is bright enough for light glass, out of 1. */
const LIGHT_ABOVE = 0.58

/**
 * Windows only blurs whole rectangles behind a window, which shows around a rounded bar, so the
 * bar blurs a picture of the screen behind it instead. The picture stays in memory and is
 * replaced on the next reminder. Not taken on Wayland, where it would ask for permission.
 */
async function captureBehind(rect: Electron.Rectangle): Promise<{ url: string; light: boolean } | null> {
  if (process.platform === 'darwin' || process.env.XDG_SESSION_TYPE === 'wayland') return null
  try {
    const display = screen.getPrimaryDisplay()
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: display.size })
    const source = sources.find((item) => item.display_id === String(display.id)) ?? sources[0]
    if (!source || source.thumbnail.isEmpty()) return null
    const shot = source.thumbnail.resize({ width: display.size.width, height: display.size.height })
    const picture = shot.crop({ x: rect.x - display.bounds.x, y: rect.y - display.bounds.y, width: rect.width, height: rect.height })
    const pixels = picture.resize({ width: 48 }).toBitmap()
    let sum = 0
    for (let i = 0; i < pixels.length; i += 4) sum += 0.0722 * pixels[i] + 0.7152 * pixels[i + 1] + 0.2126 * pixels[i + 2]
    return { url: picture.toDataURL(), light: sum / (pixels.length / 4) / 255 > LIGHT_ABOVE }
  } catch {
    return null
  }
}

/** Show the bar and hand it something to display. */
export async function openTopBar(channel: string, payload: unknown): Promise<void> {
  const { win, ready } = ensureWindow()
  await ready
  if (win.isDestroyed()) return
  const place = bounds(getSettings().topBarPosition)
  // Take the picture while the bar is hidden, so it is not in it.
  if (!win.isVisible()) win.webContents.send(IPC.topBarBackdrop, await captureBehind(place))
  if (win.isDestroyed()) return
  win.setBounds(place)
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
