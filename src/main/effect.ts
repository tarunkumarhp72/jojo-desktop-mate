import { BrowserWindow, app, systemPreferences } from 'electron'
import { join } from 'node:path'
import { effectFor } from '@shared/season'
import type { ScreenEffect } from '@shared/types'
import { getSettings } from './db'
import { currentSeason } from './festivals'
import { currentWeather } from './weather'

const FADE_MS = 900
/** An effect never outlives its reminder by much, even if the avatar is left on screen. */
const LONGEST_MS = 3 * 60_000

let effectWindow: BrowserWindow | null = null
/** The effects in the open window, in order, joined by commas. */
let playing = ''
let fadeTimer: NodeJS.Timeout | null = null
let limitTimer: NodeJS.Timeout | null = null

function clearTimers(): void {
  if (fadeTimer) clearInterval(fadeTimer)
  if (limitTimer) clearTimeout(limitTimer)
  fadeTimer = null
  limitTimer = null
}

/** Snow, or a festival's own effect, over one screen. Every click goes to the app underneath. */
export function startEffect(area: Electron.Rectangle, effects?: ScreenEffect[]): void {
  const today = effectFor(currentSeason(), currentWeather()?.kind)
  const effect = (effects ?? (today ? [today] : [])).join()
  if (!effect || !getSettings().screenEffects) return
  // Respect "Animation effects: off" in Windows.
  if (systemPreferences.getAnimationSettings().prefersReducedMotion) return
  clearTimers()
  limitTimer = setTimeout(stopEffect, LONGEST_MS)

  if (effectWindow && !effectWindow.isDestroyed()) {
    if (playing === effect) {
      effectWindow.setBounds(area)
      effectWindow.setOpacity(1)
      return
    }
    effectWindow.destroy()
  }

  const win = new BrowserWindow({
    ...area,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: 'jojo',
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  })
  effectWindow = win
  playing = effect
  win.setIgnoreMouseEvents(true)
  // One level below the avatar and the top bar, so it stays behind them.
  win.setAlwaysOnTop(true, 'pop-up-menu')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.on('closed', () => {
    if (effectWindow === win) effectWindow = null
  })
  win.once('ready-to-show', () => win.showInactive())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  void (!app.isPackaged && devUrl
    ? win.loadURL(`${devUrl}/effect.html?show=${effect}`)
    : win.loadFile(join(__dirname, '../renderer/effect.html'), { query: { show: effect } })
  ).catch((error: unknown) => console.error('[jojo] screen effect failed to load', error))
}

/** Fade out, then close the window so nothing keeps drawing between reminders. */
export function stopEffect(): void {
  clearTimers()
  const win = effectWindow
  if (!win || win.isDestroyed()) return
  const started = Date.now()
  fadeTimer = setInterval(() => {
    const left = 1 - (Date.now() - started) / FADE_MS
    if (win.isDestroyed()) return clearTimers()
    if (left > 0) return win.setOpacity(left)
    clearTimers()
    win.destroy()
  }, 40)
}
