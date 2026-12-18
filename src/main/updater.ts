import { app } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '@shared/types'

const FIRST_CHECK_MS = 20_000
const CHECK_EVERY_MS = 6 * 60 * 60_000

let state: UpdateState = { status: 'unsupported' }
let notify: (state: UpdateState) => void = () => {}

function set(next: UpdateState): void {
  state = next
  notify(state)
}

/** Updates come from GitHub Releases (see `publish` in electron-builder.yml). */
export function startUpdater(onChange: (state: UpdateState) => void): void {
  notify = onChange
  // For testing against a local server: JOJO_UPDATE_URL=http://localhost:8765
  const testFeed = process.env.JOJO_UPDATE_URL
  if (!app.isPackaged && !testFeed) return
  if (testFeed) {
    const config = join(app.getPath('userData'), 'test-app-update.yml')
    writeFileSync(config, `provider: generic\nurl: ${testFeed}\nupdaterCacheDirName: jojo-updater-test\n`)
    autoUpdater.forceDevUpdateConfig = true
    autoUpdater.updateConfigPath = config
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null

  autoUpdater.on('checking-for-update', () => set({ ...state, status: 'checking' }))
  autoUpdater.on('update-not-available', () => set({ status: 'none' }))
  autoUpdater.on('update-available', (info) => set({ status: 'available', version: info.version }))
  autoUpdater.on('download-progress', (progress) =>
    set({ status: 'downloading', version: state.version, percent: Math.round(progress.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => set({ status: 'ready', version: info.version }))
  autoUpdater.on('error', (error) =>
    set({ status: 'error', version: state.version, error: error?.message?.split('\n')[0] ?? 'Update failed' })
  )

  state = { status: 'idle' }
  setTimeout(() => void checkForUpdate(), FIRST_CHECK_MS).unref?.()
  setInterval(() => void checkForUpdate(), CHECK_EVERY_MS).unref?.()
}

export function updateState(): UpdateState {
  return state
}

export async function checkForUpdate(): Promise<UpdateState> {
  // Never interrupt a download, or check again once one is waiting to install.
  if (state.status === 'unsupported' || state.status === 'downloading' || state.status === 'ready') return state
  try {
    await autoUpdater.checkForUpdates()
  } catch {
    // The 'error' event has already recorded what went wrong.
  }
  return state
}

export function downloadUpdate(): void {
  if (state.status !== 'available' && state.status !== 'error') return
  set({ status: 'downloading', version: state.version, percent: 0 })
  autoUpdater.downloadUpdate().catch(() => undefined)
}

export function installUpdate(): void {
  if (state.status !== 'ready') return
  // Runs the installer silently and starts the new version afterwards.
  setImmediate(() => autoUpdater.quitAndInstall(true, true))
}
