import { app, Notification, powerMonitor } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { autoUpdater, type UpdateInfo } from 'electron-updater'
import type { UpdateNews, UpdateState } from '@shared/types'
import { readRuntime, writeRuntime } from './db'
import { createSettingsWindow, iconPath } from './windows'

const FIRST_CHECK_MS = 20_000
/** Unlocking the PC checks too, but not more often than this. */
const MIN_GAP_MS = 30 * 60_000
/** For a PC that is never locked or restarted, still look once a day. */
const CHECK_EVERY_MS = 24 * 60 * 60_000
const TICK_MS = 60_000
/** A downloaded update installs itself once nobody has touched the PC for this long. */
const IDLE_INSTALL_SECONDS = 10 * 60
/** After a failed check or download (say, no internet), try again in an hour. */
const RETRY_MS = 60 * 60_000
/** Update notices leave the bell after a day. */
const NOTICE_MS = 24 * 60 * 60_000

const LAST_CHECK_KEY = 'updates.lastCheckAt'
/** The version that finished downloading but is not installed yet, with its notes. */
const PENDING_KEY = 'updates.pending'
/** The version this PC was last updated to, kept for the "updated" notice. */
const UPDATED_KEY = 'updates.updated'

let state: UpdateState = { status: 'unsupported' }
let notify: (state: UpdateState) => void = () => {}

function set(next: UpdateState): void {
  // The notices outlive the status they came from.
  state = { ...next, ready: state.ready, updated: state.updated }
  notify(state)
}

function remember(checkedAt: number): void {
  writeRuntime(LAST_CHECK_KEY, checkedAt)
}

function fresh(news: UpdateNews | null | undefined): UpdateNews | undefined {
  return news && Date.now() - news.at < NOTICE_MS ? news : undefined
}

/** The release text from GitHub, as a few short plain lines. */
export function releaseLines(notes: UpdateInfo['releaseNotes']): string[] {
  const html = Array.isArray(notes) ? notes.map((note) => note.note ?? '').join('\n') : (notes ?? '')
  const text = (part: string): string =>
    part
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/^[\s*#-]+/, '')
      .trim()
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((match) => text(match[1]))
  const lines = items.length > 0 ? items : html.split(/<br\s*\/?>|<\/p>|<\/h\d>|\n/i).map(text)
  return lines
    .filter((line) => line.length > 0)
    .slice(0, 4)
    .map((line) => (line.length > 120 ? `${line.slice(0, 117)}…` : line))
}

function toast(title: string, body: string): void {
  if (!Notification.isSupported()) return
  const note = new Notification({ title, body, icon: iconPath() })
  note.on('click', () => createSettingsWindow())
  note.show()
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

  // Just updated: the download from last time is now the running version.
  const pending = readRuntime<UpdateNews | null>(PENDING_KEY, null)
  if (pending && pending.version === app.getVersion()) {
    const updated = { ...pending, at: Date.now() }
    writeRuntime(UPDATED_KEY, updated)
    writeRuntime(PENDING_KEY, null)
    toast(`jojo is updated to ${updated.version}`, updated.notes[0] ?? 'Open jojo to see what is new.')
  }

  state = {
    status: 'idle',
    ready: pending && pending.version !== app.getVersion() ? fresh(pending) : undefined,
    updated: fresh(readRuntime<UpdateNews | null>(UPDATED_KEY, null))
  }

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
    const known = readRuntime<UpdateNews | null>(PENDING_KEY, null)
    // The same download picked up again after a restart keeps its first time, so it still expires.
    const ready =
      known && known.version === info.version
        ? known
        : { version: info.version, notes: releaseLines(info.releaseNotes), at: Date.now() }
    writeRuntime(PENDING_KEY, ready)
    state = { ...state, ready: fresh(ready) }
    set({ status: 'ready', version: info.version })
    if (ready !== known) {
      toast(`jojo ${info.version} is ready`, 'It installs on its own when you lock the PC or step away.')
    }
  })
  autoUpdater.on('error', (error) => {
    remember(Date.now() - CHECK_EVERY_MS + RETRY_MS)
    set({ status: 'error', version: state.version, error: error?.message?.split('\n')[0] ?? 'Update failed' })
  })

  setTimeout(() => {
    void checkIfDue(MIN_GAP_MS)
    setInterval(() => {
      void checkIfDue(CHECK_EVERY_MS)
      if (powerMonitor.getSystemIdleTime() >= IDLE_INSTALL_SECONDS) installUpdate()
      // Let a notice drop out of the bell once its day is over.
      const ready = fresh(state.ready)
      const updated = fresh(state.updated)
      if (ready !== state.ready || updated !== state.updated) {
        state = { ...state, ready, updated }
        notify(state)
      }
    }, TICK_MS).unref?.()
  }, FIRST_CHECK_MS).unref?.()
  // Locking the PC (Win+L) means the user has stepped away: a good moment to update.
  powerMonitor.on('lock-screen', () => installUpdate())
  // Coming back to the PC, or waking it, is a good moment to look for a new version.
  powerMonitor.on('unlock-screen', () => void checkIfDue(MIN_GAP_MS))
  powerMonitor.on('resume', () => void checkIfDue(MIN_GAP_MS))
}

/** Checks when `gap` has passed since the last check, so GitHub is not asked again and again. */
async function checkIfDue(gap: number): Promise<void> {
  const last = readRuntime<number>(LAST_CHECK_KEY, 0)
  // A download from before a restart is picked up again at once (from the cache, no new download).
  const waiting = state.ready !== undefined && state.status === 'idle'
  if (!waiting && Date.now() - last < gap) return
  await checkForUpdate()
}

export function updateState(): UpdateState {
  return state
}

export async function checkForUpdate(): Promise<UpdateState> {
  // Never interrupt a check or download, or check again once one is waiting to install.
  if (['unsupported', 'checking', 'downloading', 'ready'].includes(state.status)) return state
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
