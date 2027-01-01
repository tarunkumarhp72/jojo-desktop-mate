import { app, Notification, powerMonitor } from 'electron'
import { rm } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { autoUpdater, type UpdateInfo } from 'electron-updater'
import type { UpdateNews, UpdateState } from '@shared/types'
import { readRuntime, writeRuntime } from './db'
import { createSettingsWindow, iconPath } from './windows'

/** Releases live here (see `publish` in electron-builder.yml). */
const RELEASES = 'https://github.com/tarunkumarhp72/jojo-desktop-mate'

const FIRST_CHECK_MS = 20_000
/** Signing in, unlocking and waking the PC check for a new version, but not more often than this. */
const MIN_GAP_MS = 30 * 60_000
/** For a PC that is never locked or restarted, still look once a day. */
const CHECK_EVERY_MS = 24 * 60 * 60_000
const TICK_MS = 60_000
/** After a failed check (say, no internet), try again in an hour. */
const RETRY_MS = 60 * 60_000
/** Update notices leave the bell after a day. */
const NOTICE_MS = 24 * 60 * 60_000

const LAST_CHECK_KEY = 'updates.lastCheckAt'
/** The newest version found, so the pop-up is shown once per version. */
const FOUND_KEY = 'updates.found'
/** A version the user downloaded that is not installed yet, with its notes. */
const PENDING_KEY = 'updates.pending'
/** The version a start-up install was tried for, so a failing installer cannot loop. */
const TRIED_KEY = 'updates.triedInstall'
/** The version this PC was last updated to, kept for the "updated" notice. */
const UPDATED_KEY = 'updates.updated'

let state: UpdateState = { status: 'unsupported' }
let notify: (state: UpdateState) => void = () => {}
let feedBase = RELEASES
/** Test runs never run the installer, which would replace the jojo installed on this PC. */
let testRun = false
/** Install as soon as the download is ready: set when a download from before a restart is picked up. */
let installWhenReady = false

function set(next: UpdateState): void {
  // The notices outlive the status they came from.
  state = { ...next, found: state.found, ready: state.ready, updated: state.updated }
  notify(state)
}

function fresh(news: UpdateNews | null | undefined): UpdateNews | undefined {
  return news && Date.now() - news.at < NOTICE_MS ? news : undefined
}

function decode(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

/** The release text from GitHub, as a few short plain lines. */
export function releaseLines(notes: UpdateInfo['releaseNotes']): string[] {
  const html = Array.isArray(notes) ? notes.map((note) => note.note ?? '').join('\n') : (notes ?? '')
  const text = (part: string): string =>
    decode(part.replace(/<[^>]+>/g, ''))
      .replace(/^[\s*#-]+/, '')
      .trim()
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((match) => text(match[1]))
  const lines = items.length > 0 ? items : html.split(/<br\s*\/?>|<\/p>|<\/h\d>|\n/i).map(text)
  return lines
    .filter((line) => line.length > 0)
    .slice(0, 4)
    .map((line) => (line.length > 120 ? `${line.slice(0, 117)}…` : line))
}

/** "1.2.3" or "v1.2.3" as numbers; null for anything else, pre-releases (1.3.0-beta) included. */
function versionParts(tag: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag.trim())
  return match ? match.slice(1).map(Number) : null
}

export function newerThan(a: string, b: string): boolean {
  const x = versionParts(a)
  const y = versionParts(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

interface Release {
  tag: string
  notes: string[]
}

/** Every published release in the GitHub feed, newest version first, whatever is ticked as "Latest". */
export function releasesFromFeed(xml: string): Release[] {
  const releases: Release[] = []
  for (const entry of xml.split('<entry>').slice(1)) {
    const tag = /\/releases\/tag\/([^"]+)"/.exec(entry)?.[1]
    if (!tag || !versionParts(decodeURIComponent(tag))) continue
    const content = /<content[^>]*>([\s\S]*?)<\/content>/.exec(entry)?.[1] ?? ''
    releases.push({ tag: decodeURIComponent(tag), notes: releaseLines(decode(content)) })
  }
  return releases.sort((a, b) => (newerThan(a.tag, b.tag) ? -1 : newerThan(b.tag, a.tag) ? 1 : 0))
}

/** The highest release above this version that can really be installed (it has latest.yml). */
async function newestRelease(): Promise<Release | null> {
  const feed = await fetch(`${feedBase}/releases.atom`, { signal: AbortSignal.timeout(20_000) })
  if (!feed.ok) throw new Error(`GitHub answered ${feed.status}`)
  for (const release of releasesFromFeed(await feed.text())) {
    if (!newerThan(release.tag, app.getVersion())) break
    const yml = await fetch(`${feedBase}/releases/download/${release.tag}/latest.yml`, {
      method: 'HEAD',
      signal: AbortSignal.timeout(20_000)
    })
    if (yml.ok) return release
  }
  return null
}

function toast(title: string, body: string): void {
  if (!Notification.isSupported()) return
  const note = new Notification({ title, body, icon: iconPath() })
  note.on('click', () => createSettingsWindow())
  note.show()
}

/**
 * Updates come from GitHub Releases. jojo looks when the user signs in, unlocks or wakes the PC,
 * and tells them in the bell and a pop-up. Downloading is the user's choice; a downloaded update
 * installs when jojo closes (or the PC restarts), or at once with Restart now.
 */
export function startUpdater(onChange: (state: UpdateState) => void): void {
  notify = onChange
  // For testing against a local copy of the GitHub pages: JOJO_UPDATE_URL=http://localhost:8765
  const testFeed = process.env.JOJO_UPDATE_URL
  if (!app.isPackaged && !testFeed) return
  if (testFeed) {
    feedBase = testFeed
    testRun = true
    const config = join(app.getPath('userData'), 'test-app-update.yml')
    writeFileSync(config, `provider: generic\nurl: ${testFeed}\nupdaterCacheDirName: jojo-updater-test\n`)
    autoUpdater.forceDevUpdateConfig = true
    autoUpdater.updateConfigPath = config
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = !testRun
  autoUpdater.logger = null

  // Just updated: the download from last time is now the running version.
  const pending = readRuntime<UpdateNews | null>(PENDING_KEY, null)
  if (pending && !newerThan(pending.version, app.getVersion())) {
    writeRuntime(PENDING_KEY, null)
    if (pending.version === app.getVersion()) {
      const updated = { ...pending, at: Date.now() }
      writeRuntime(UPDATED_KEY, updated)
      toast(`jojo is updated to ${updated.version}`, updated.notes[0] ?? 'Open jojo to see what is new.')
    }
  }
  const waiting = readRuntime<UpdateNews | null>(PENDING_KEY, null)
  // electron-updater leaves the installer of the last update behind (about 120 MB).
  if (!waiting && !testRun && process.platform === 'win32' && process.env.LOCALAPPDATA) {
    void rm(join(process.env.LOCALAPPDATA, 'jojo-updater', 'pending'), { recursive: true, force: true }).catch(() => undefined)
  }
  const found = readRuntime<UpdateNews | null>(FOUND_KEY, null)
  state = {
    status: 'idle',
    found: found && newerThan(found.version, app.getVersion()) ? fresh(found) : undefined,
    ready: waiting ? fresh(waiting) : undefined,
    updated: fresh(readRuntime<UpdateNews | null>(UPDATED_KEY, null))
  }

  autoUpdater.on('download-progress', (progress) =>
    set({ status: 'downloading', version: state.version, percent: Math.round(progress.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => {
    const notes = state.found?.version === info.version ? state.found.notes : []
    const known = readRuntime<UpdateNews | null>(PENDING_KEY, null)
    const ready = known?.version === info.version ? known : { version: info.version, notes, at: Date.now() }
    writeRuntime(PENDING_KEY, ready)
    state = { ...state, ready: fresh(ready) }
    set({ status: 'ready', version: info.version })
    if (installWhenReady) installUpdate()
  })
  autoUpdater.on('error', (error) => {
    writeRuntime(LAST_CHECK_KEY, Date.now() - CHECK_EVERY_MS + RETRY_MS)
    installWhenReady = false
    set({ status: 'error', version: state.version, error: error?.message?.split('\n')[0] ?? 'Update failed' })
  })

  // Downloaded before, but the PC was shut down before it could install: install it now, once.
  if (waiting && newerThan(waiting.version, app.getVersion()) && readRuntime(TRIED_KEY, null) !== waiting.version) {
    writeRuntime(TRIED_KEY, waiting.version)
    installWhenReady = true
    void checkForUpdate().then(() => {
      if (state.status === 'available') downloadUpdate()
    })
  }

  setTimeout(() => {
    void checkIfDue(MIN_GAP_MS)
    setInterval(() => {
      void checkIfDue(CHECK_EVERY_MS)
      // Let a notice drop out of the bell once its day is over.
      const next = { found: fresh(state.found), ready: fresh(state.ready), updated: fresh(state.updated) }
      if (next.found !== state.found || next.ready !== state.ready || next.updated !== state.updated) {
        state = { ...state, ...next }
        notify(state)
      }
    }, TICK_MS).unref?.()
  }, FIRST_CHECK_MS).unref?.()
  // Coming back to the PC, or waking it, is a good moment to look for a new version.
  powerMonitor.on('unlock-screen', () => void checkIfDue(MIN_GAP_MS))
  powerMonitor.on('resume', () => void checkIfDue(MIN_GAP_MS))
}

/** Checks when `gap` has passed since the last check, so GitHub is not asked again and again. */
async function checkIfDue(gap: number): Promise<void> {
  if (Date.now() - readRuntime<number>(LAST_CHECK_KEY, 0) < gap) return
  await checkForUpdate()
}

export function updateState(): UpdateState {
  return state
}

export async function checkForUpdate(): Promise<UpdateState> {
  // Never interrupt a check or download, or check again once one is waiting to install.
  if (['unsupported', 'checking', 'downloading', 'ready'].includes(state.status)) return state
  set({ status: 'checking', version: state.version })
  try {
    const release = await newestRelease()
    writeRuntime(LAST_CHECK_KEY, Date.now())
    if (!release) {
      set({ status: 'none' })
      return state
    }
    const version = release.tag.replace(/^v/, '')
    autoUpdater.setFeedURL({ provider: 'generic', url: `${feedBase}/releases/download/${release.tag}` })
    const result = await autoUpdater.checkForUpdates()
    if (!result?.isUpdateAvailable) {
      set({ status: 'none' })
      return state
    }
    const known = readRuntime<UpdateNews | null>(FOUND_KEY, null)
    if (known?.version !== version) {
      const found = { version, notes: release.notes, at: Date.now() }
      writeRuntime(FOUND_KEY, found)
      state = { ...state, found }
      toast(`jojo ${version} is available`, release.notes[0] ?? 'Open jojo to download it.')
    } else if (!state.found) {
      state = { ...state, found: known }
    }
    set({ status: 'available', version })
  } catch (error) {
    writeRuntime(LAST_CHECK_KEY, Date.now() - CHECK_EVERY_MS + RETRY_MS)
    set({ status: 'error', error: error instanceof Error ? error.message.split('\n')[0] : 'Update check failed' })
  }
  return state
}

export function downloadUpdate(): void {
  if (state.status !== 'available' && !(state.status === 'error' && state.version)) return
  set({ status: 'downloading', version: state.version, percent: 0 })
  autoUpdater.downloadUpdate().catch(() => undefined)
}

export function installUpdate(): void {
  if (state.status !== 'ready') return
  if (testRun) {
    writeRuntime('updates.testInstall', state.version)
    return
  }
  // Runs the installer silently and starts the new version afterwards.
  setImmediate(() => autoUpdater.quitAndInstall(true, true))
}

