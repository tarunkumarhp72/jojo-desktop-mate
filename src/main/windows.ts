import { BrowserWindow, app, nativeTheme, screen, shell } from 'electron'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { SIZE_PRESETS } from '@shared/defaults'
import { IPC } from '@shared/ipc'
import type { Corner, SizePreset } from '@shared/types'
import { getSettings, updateSettings } from './db'

const MARGIN = 24

let avatarWindow: BrowserWindow | null = null
let settingsWindow: BrowserWindow | null = null

const preload = (): string => join(__dirname, '../preload/index.js')

function loadPage(win: BrowserWindow, page: 'avatar' | 'settings'): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(`${devUrl}/${page}.html`)
  } else {
    void win.loadFile(join(__dirname, `../renderer/${page}.html`))
  }
}

export function getAvatarWindow(): BrowserWindow | null {
  return avatarWindow && !avatarWindow.isDestroyed() ? avatarWindow : null
}

export function getSettingsWindow(): BrowserWindow | null {
  return settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : null
}

function baseWindowOptions(): Electron.BrowserWindowConstructorOptions {
  return {
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: preload(),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      // The avatar is a local, trusted bundle; a drag surface needs pointer capture.
      spellcheck: false
    }
  }
}

function fitAvatarSize(preset: SizePreset, area: Electron.Rectangle): { width: number; height: number } {
  const base = SIZE_PRESETS[preset]
  const maxW = Math.max(200, area.width - MARGIN * 2)
  const maxH = Math.max(300, area.height - MARGIN * 2)
  const ratio = Math.min(1, maxW / base.width, maxH / base.height)
  return {
    width: Math.round(base.width * ratio),
    height: Math.round(base.height * ratio)
  }
}

function cornerPosition(corner: Corner, size: { width: number; height: number }): { x: number; y: number } {
  const area = screen.getPrimaryDisplay().workArea
  const right = area.x + area.width - size.width - MARGIN
  const bottom = area.y + area.height - size.height - MARGIN
  const left = area.x + MARGIN
  const top = area.y + MARGIN

  switch (corner) {
    case 'top-left':
      return { x: left, y: top }
    case 'top-right':
      return { x: right, y: top }
    case 'bottom-left':
      return { x: left, y: bottom }
    default:
      return { x: right, y: bottom }
  }
}

function clampToDisplays(x: number, y: number, size: { width: number; height: number }): { x: number; y: number } {
  const display = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) })
  const area = display.workArea
  return {
    x: Math.round(Math.min(Math.max(x, area.x - 8), area.x + area.width - size.width + 8)),
    y: Math.round(Math.min(Math.max(y, area.y - 8), area.y + area.height - size.height + 8))
  }
}

function applyAlwaysOnTop(win: BrowserWindow, enabled: boolean): void {
  if (enabled) {
    win.setAlwaysOnTop(true, 'screen-saver')
    win.moveTop()
  } else {
    win.setAlwaysOnTop(false)
  }
}

export function createAvatarWindow(): BrowserWindow {
  if (getAvatarWindow()) return avatarWindow as BrowserWindow

  const settings = getSettings()
  const size = fitAvatarSize(settings.sizePreset, screen.getPrimaryDisplay().workArea)
  const saved = settings.position
  const position = saved ? clampToDisplays(saved.x, saved.y, size) : cornerPosition(settings.corner, size)

  avatarWindow = new BrowserWindow({
    ...baseWindowOptions(),
    width: size.width,
    height: size.height,
    x: position.x,
    y: position.y,
    minWidth: 200,
    minHeight: 300,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: true,
    movable: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: settings.alwaysOnTop,
    title: 'jojo',
    // Keep the window out of Alt+Tab on Windows while still allowing focus.
    type: process.platform === 'win32' ? 'toolbar' : undefined
  })

  applyAlwaysOnTop(avatarWindow, settings.alwaysOnTop)
  avatarWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  if (process.platform === 'darwin') avatarWindow.setWindowButtonVisibility(false)

  avatarWindow.on('show', () => {
    if (avatarWindow && getSettings().alwaysOnTop) {
      applyAlwaysOnTop(avatarWindow, true)
    }
    if (process.platform === 'linux' && ignoringMouse) {
      startCursorProbe()
    }
  })

  avatarWindow.on('hide', () => {
    stopCursorProbe()
  })

  avatarWindow.on('blur', () => {
    if (avatarWindow && avatarWindow.isVisible() && getSettings().alwaysOnTop) {
      avatarWindow.setAlwaysOnTop(true, 'screen-saver')
    }
  })

  // jojo is a temporary reminder companion: stay hidden until a reminder
  // (or an explicit user preview / tray action) asks it to appear.
  avatarWindow.once('ready-to-show', () => {
    setIgnoreMouse(true)
  })

  avatarWindow.on('closed', () => {
    stopCursorProbe()
    ignoringMouse = false
    avatarWindow = null
  })

  // Links inside the bubble must never navigate the avatar window.
  avatarWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  loadPage(avatarWindow, 'avatar')
  return avatarWindow
}

export function createSettingsWindow(): BrowserWindow {
  const existing = getSettingsWindow()
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return existing
  }

  const area = screen.getPrimaryDisplay().workArea
  const minWidth = Math.min(640, Math.max(480, area.width - 24))
  const minHeight = Math.min(520, Math.max(400, area.height - 24))
  const width = Math.min(1080, Math.max(minWidth, area.width - 48))
  const height = Math.min(760, Math.max(minHeight, area.height - 48))

  settingsWindow = new BrowserWindow({
    ...baseWindowOptions(),
    width,
    height,
    minWidth,
    minHeight,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#09090b' : '#f5f5f7',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: nativeTheme.shouldUseDarkColors ? '#a1a1aa' : '#52525b',
      height: 36
    },
    autoHideMenuBar: true,
    title: 'jojo',
    icon: iconPath(),
    show: false
  })

  settingsWindow.once('ready-to-show', () => settingsWindow?.show())
  settingsWindow.on('closed', () => {
    settingsWindow = null
  })
  loadPage(settingsWindow, 'settings')
  return settingsWindow
}

export function iconPath(): string | undefined {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'icon.png')]
    : [join(app.getAppPath(), 'resources/icon.png'), join(__dirname, '../../resources/icon.png')]
  return candidates.find((p) => existsSync(p))
}

export function trayIconPath(): string | undefined {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'tray.png')]
    : [join(app.getAppPath(), 'resources/tray.png'), join(__dirname, '../../resources/tray.png')]
  return candidates.find((p) => existsSync(p))
}

let ignoringMouse = false
let cursorProbeTimer: NodeJS.Timeout | null = null
let lastProbePoint: { x: number; y: number } | null = null

function stopCursorProbe(): void {
  if (cursorProbeTimer) clearInterval(cursorProbeTimer)
  cursorProbeTimer = null
  lastProbePoint = null
}

function startCursorProbe(): void {
  if (process.platform !== 'linux' || cursorProbeTimer) return
  cursorProbeTimer = setInterval(() => {
    const win = getAvatarWindow()
    if (!win || !win.isVisible() || !ignoringMouse) {
      stopCursorProbe()
      return
    }
    const pt = screen.getCursorScreenPoint()
    const bounds = win.getBounds()
    const x = Math.round(pt.x - bounds.x)
    const y = Math.round(pt.y - bounds.y)
    const inside = x >= 0 && y >= 0 && x < bounds.width && y < bounds.height
    if (inside) {
      if (!lastProbePoint || lastProbePoint.x !== x || lastProbePoint.y !== y) {
        lastProbePoint = { x, y }
        win.webContents.send(IPC.windowCursorProbe, lastProbePoint)
      }
    } else if (lastProbePoint !== null) {
      lastProbePoint = null
      win.webContents.send(IPC.windowCursorProbe, null)
    }
  }, 50)
}

export function setIgnoreMouse(ignore: boolean): void {
  const win = getAvatarWindow()
  if (!win) return
  if (process.platform === 'linux') {
    ignoringMouse = ignore
    win.setIgnoreMouseEvents(ignore)
    if (ignore && win.isVisible()) startCursorProbe()
    else stopCursorProbe()
    return
  }
  // `forward` keeps mousemove flowing so the renderer can notice when the cursor
  // is back over the avatar and hand control back to the window.
  win.setIgnoreMouseEvents(ignore, { forward: true })
}

export function setAlwaysOnTop(value: boolean): void {
  const win = getAvatarWindow()
  if (!win) return
  applyAlwaysOnTop(win, value)
}

export function showAvatar(): void {
  const win = getAvatarWindow() ?? createAvatarWindow()
  win.showInactive()
  applyAlwaysOnTop(win, getSettings().alwaysOnTop)
  setIgnoreMouse(true)
}

export function hideAvatar(): void {
  getAvatarWindow()?.hide()
}

/* --------------------------------- reminder choreography --------------------------------- */

export type AvatarWalkDirection = 'left' | 'right'
export type AvatarMotionPayload = {
  phase: 'enter' | 'stop' | 'exit' | 'hidden'
  direction?: AvatarWalkDirection
}

let motionRun = 0
let motionTimer: NodeJS.Timeout | null = null
let motionFinish: (() => void) | null = null

function stopMotionTimer(): void {
  if (motionTimer) clearInterval(motionTimer)
  motionTimer = null
}

function cancelMotion(): void {
  stopMotionTimer()
  motionFinish?.()
  motionFinish = null
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function slideWindowX(
  win: BrowserWindow,
  toX: number,
  fixedY: number,
  size: { width: number; height: number },
  durationMs: number,
  run: number
): Promise<void> {
  const fromX = win.getBounds().x
  const started = Date.now()
  stopMotionTimer()
  return new Promise((resolve) => {
    const finish = (): void => {
      stopMotionTimer()
      if (motionFinish === finish) motionFinish = null
      resolve()
    }
    motionFinish = finish
    motionTimer = setInterval(() => {
      if (run !== motionRun || win.isDestroyed()) {
        finish()
        return
      }
      const progress = Math.min(1, (Date.now() - started) / durationMs)
      win.setBounds({
        x: Math.round(fromX + (toX - fromX) * easeInOut(progress)),
        y: fixedY,
        width: size.width,
        height: size.height
      })
      if (progress >= 1) finish()
    }, 16)
  })
}

function reminderDisplay(win: BrowserWindow): Electron.Display {
  const cursor = screen.getCursorScreenPoint()
  return win.isVisible() ? screen.getDisplayMatching(win.getBounds()) : screen.getDisplayNearestPoint(cursor)
}

function edgeGeometry(win: BrowserWindow): {
  size: { width: number; height: number }
  leftX: number
  rightX: number
  bottomY: number
  startLeftX: number
  startRightX: number
} {
  const area = reminderDisplay(win).workArea
  const size = fitAvatarSize(getSettings().sizePreset, area)
  const margin = 12
  const bottomY = Math.round(area.y + area.height - size.height - margin)
  return {
    size,
    leftX: Math.round(area.x + margin),
    rightX: Math.round(area.x + area.width - size.width - margin),
    bottomY,
    startLeftX: Math.round(area.x - size.width - 4),
    startRightX: Math.round(area.x + area.width + 4)
  }
}

export async function showReminderAtEdge(
  sendMotion: (payload: AvatarMotionPayload) => void
): Promise<AvatarWalkDirection | null> {
  const win = getAvatarWindow() ?? createAvatarWindow()
  const run = ++motionRun
  cancelMotion()
  const geometry = edgeGeometry(win)
  const leftToRight = Math.random() < 0.5
  const direction: AvatarWalkDirection = leftToRight ? 'right' : 'left'
  const startX = leftToRight ? geometry.startLeftX : geometry.startRightX
  const endX = leftToRight ? geometry.rightX : geometry.leftX

  win.setBounds({ x: startX, y: geometry.bottomY, width: geometry.size.width, height: geometry.size.height })
  win.showInactive()
  applyAlwaysOnTop(win, getSettings().alwaysOnTop)
  setIgnoreMouse(true)
  sendMotion({ phase: 'enter', direction })
  await slideWindowX(win, endX, geometry.bottomY, geometry.size, 4200, run)
  if (run !== motionRun) return null
  sendMotion({ phase: 'stop', direction })
  return direction
}

export async function leaveAvatarAtEdge(sendMotion: (payload: AvatarMotionPayload) => void): Promise<void> {
  const win = getAvatarWindow()
  if (!win) return
  const run = ++motionRun
  cancelMotion()
  const geometry = edgeGeometry(win)
  const bounds = win.getBounds()
  const atLeft = bounds.x + bounds.width / 2 < (reminderDisplay(win).workArea.x + reminderDisplay(win).workArea.width / 2)
  const direction: AvatarWalkDirection = atLeft ? 'left' : 'right'
  const exitX = atLeft ? geometry.startLeftX : geometry.startRightX

  sendMotion({ phase: 'exit', direction })
  await slideWindowX(win, exitX, bounds.y, geometry.size, 1800, run)
  if (run !== motionRun) return
  win.hide()
  sendMotion({ phase: 'hidden' })
}

export function toggleAvatar(): boolean {
  const win = getAvatarWindow()
  if (!win) {
    createAvatarWindow()
    return true
  }
  if (win.isVisible()) {
    win.hide()
    return false
  }
  win.showInactive()
  return true
}

export function applySizePreset(preset: SizePreset): void {
  const win = getAvatarWindow()
  const area = win ? reminderDisplay(win).workArea : screen.getPrimaryDisplay().workArea
  const size = fitAvatarSize(preset, area)
  updateSettings({ sizePreset: preset })

  if (!win) {
    const settings = getSettings()
    updateSettings({ position: cornerPosition(settings.corner, size) })
    return
  }

  const bounds = win.getBounds()
  const position = clampToDisplays(bounds.x, bounds.y + bounds.height - size.height, size)
  win.setBounds({ ...position, ...size })
  updateSettings({ position })
}

export function moveToCorner(corner: Corner): void {
  const win = getAvatarWindow()
  updateSettings({ corner })
  if (!win) return
  const size = fitAvatarSize(getSettings().sizePreset, reminderDisplay(win).workArea)
  const position = cornerPosition(corner, size)
  win.setBounds({ x: position.x, y: position.y, width: size.width, height: size.height }, true)
  updateSettings({ position })
}

export function snapToCorner(): void {
  moveToCorner(getSettings().corner)
}

type PointerSession = { kind: 'drag' } | { kind: 'resize'; bounds: Electron.Rectangle }

let pointerSession: PointerSession | null = null
let pointerTimer: NodeJS.Timeout | null = null

function cursorPoint(): { x: number; y: number } {
  const point = screen.getCursorScreenPoint()
  return { x: Math.round(point.x), y: Math.round(point.y) }
}

export function startDrag(point: { x: number; y: number }): void {
  const win = getAvatarWindow()
  if (!win) return
  const bounds = win.getBounds()
  const offset = { x: point.x - bounds.x, y: point.y - bounds.y }
  pointerSession = { kind: 'drag' }

  stopPointerTimer()
  pointerTimer = setInterval(() => {
    const cursor = cursorPoint()
    const target = clampToDisplays(cursor.x - offset.x, cursor.y - offset.y, {
      width: bounds.width,
      height: bounds.height
    })
    win.setBounds({ x: target.x, y: target.y, width: bounds.width, height: bounds.height })
  }, 16)
}

export function startResize(point: { x: number; y: number }): void {
  const win = getAvatarWindow()
  if (!win) return
  const bounds = win.getBounds()
  const anchor = { right: bounds.x + bounds.width, top: bounds.y }
  const start = { x: point.x, y: point.y }
  pointerSession = { kind: 'resize', bounds }

  stopPointerTimer()
  pointerTimer = setInterval(() => {
    const cursor = cursorPoint()
    const width = Math.round(
      Math.min(720, Math.max(200, bounds.width - (cursor.x - start.x)))
    )
    const aspect = bounds.height / bounds.width
    const height = Math.round(Math.min(900, Math.max(300, width * aspect)))
    win.setBounds({ x: anchor.right - width, y: anchor.top, width, height })
  }, 16)
}

function stopPointerTimer(): void {
  if (pointerTimer) clearInterval(pointerTimer)
  pointerTimer = null
}

export function endPointerSession(): void {
  stopPointerTimer()
  const win = getAvatarWindow()
  if (win && pointerSession) {
    const bounds = win.getBounds()
    updateSettings({ position: { x: bounds.x, y: bounds.y } })
  }
  pointerSession = null
}
