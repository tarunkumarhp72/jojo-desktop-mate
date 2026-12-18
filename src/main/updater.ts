import { app, powerMonitor } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '@shared/types'
import { readRuntime, writeRuntime } from './db'

const FIRST_CHECK_MS = 20_000
/** Look for a new version once a day; GitHub is asked at most this often. */
const CHECK_EVERY_MS = 24 * 60 * 60_000
const TICK_MS = 60_000
/** A downloaded update installs itself once nobody has touched the PC for this long. */
const IDLE_INSTALL_SECONDS = 10 * 60
const LAST_CHECK_KEY = 'updates.lastCheckAt'
/** A version that finished downloading but is not installed yet. */
const PENDING_KEY = 'updates.pendingVersion'
/** After a failed check or download (say, no internet), try again in an hour. */
const RETRY_MS = 60 * 60_000

function remember(checkedAt: number): void {
  writeRuntime(LAST_CHECK_KEY, checkedAt)
}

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

  // Found updates download in the background, with nothing for the user to click.
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null

  autoUpdater.on('checking-for-update', () => set({ ...state, status: 'checking' }))
  autoUpdater.on('update-not-available', () => {
    remember(Date.now())
    set({ status: 'none' })
  })
  autoUpdater.on('update-available', (info) => set({ status: 'available', version: info.version }))
  autoUpdater.on('download-progress', (progress) =>
    set({ status: 'downloading', version: state.version, percent: Math.round(progress.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => {
    remember(Date.now())
    writeRuntime(PENDING_KEY, info.version)
    set({ status: 'ready', version: info.version })
  })
  autoUpdater.on('error', (error) => {
    remember(Date.now() - CHECK_EVERY_MS + RETRY_MS)
    set({ status: 'error', version: state.version, error: error?.message?.split('\n')[0] ?? 'Update failed' })
  })

  state = { status: 'idle' }
  setTimeout(() => {
    void dailyCheck()
    setInterval(() => {
      void dailyCheck()
      if (powerMonitor.getSystemIdleTime() >= IDLE_INSTALL_SECONDS) installUpdate()
    }, TICK_MS).unref?.()
  }, FIRST_CHECK_MS).unref?.()
  // Locking the PC (Win+L) means the user has stepped away: a good moment to update.
  powerMonitor.on('lock-screen', () => installUpdate())
}

/** Checks when a day has passed since the last check, so restarting jojo does not ask GitHub again. */
async function dailyCheck(): Promise<void> {
  const last = readRuntime<number>(LAST_CHECK_KEY, 0)
  const pending = readRuntime<string | null>(PENDING_KEY, null)
  // A download from before a restart is picked up again at once (from the cache, no new download).
  const waiting = pending !== null && pending !== app.getVersion() && state.status === 'idle'
  if (!waiting && Date.now() - last < CHECK_EVERY_MS) return
  await checkForUpdate()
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
