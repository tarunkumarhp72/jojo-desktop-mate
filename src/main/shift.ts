import { EventEmitter } from 'node:events'
import { app, safeStorage } from 'electron'
import type { AppSettings, DailyShiftRecord, DayType, ManualShift, ShiftPhase, ShiftPunch, ShiftStatus } from '@shared/types'
import { getSettings, readRuntime, updateSettings, writeRuntime } from './db'
import { isUserActive } from './idle'
import {
  SHIFT_DURATION_MS,
  editManualShift,
  getDayType,
  getManualShift,
  setDayType,
  shiftDurationMs,
  startManualShiftIfNeeded
} from './manual-shift'

const API_BASE = 'https://3tapi.csgroupdevhub.com'
/** Put in at build time from .env.local (see electron.vite.config.ts); never stored in git. */
const API_KEY = __JOJO_3T_API_KEY__
const ORIGIN = 'https://3t.csgroupdevhub.com'
const REFERER = 'https://3t.csgroupdevhub.com/'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'

/** Daily biometric attendance cron window (08:00 AM to 03:00 PM local time, every 15 minutes) */
export const BIOMETRIC_CRON_START_HOUR = 8
export const BIOMETRIC_CRON_END_HOUR = 15
export const BIOMETRIC_POLL_INTERVAL_MS = 15 * 60_000

/** Spreads scheduled checks so every PC does not reach 3T in the same second. */
const POLL_JITTER_MS = 3 * 60_000
/** Least time between automatic syncs while the punch-in is still missing, and once it is known. */
const SYNC_GAP_WAITING_MS = 5 * 60_000
const SYNC_GAP_PUNCHED_MS = 30 * 60_000
/** Repeated clicks on "Sync now" inside this window share one sync. */
const MANUAL_SYNC_GAP_MS = 15_000
/** Wi-Fi is often still connecting right after sign-in, so an unreachable server is retried. */
const OFFLINE_RETRY_DELAYS_MS = [10_000, 30_000, 60_000, 120_000]
const REQUEST_TIMEOUT_MS = 30_000
/** No keyboard or mouse for this long counts as away. */
const IDLE_SECONDS = 600

const RUNTIME_AUTH_KEY = 'shift.auth'
const PHOTO_RETRY_MS = 10 * 60_000
const RUNTIME_CACHE_KEY = 'shift.cache'

interface StoredShiftAuth {
  email: string
  passwordEnc?: string
  passwordPlain?: string
  token?: string
  /** The token, encrypted with the OS keyring; `token` is only kept in memory. */
  tokenEnc?: string
  employeeName?: string
  employeeNumber?: string
  departmentId?: string
  designation?: string
  departmentName?: string
  profileImage?: string
}

interface StoredShiftCache {
  date: string
  punchInAt: number | null
  shiftEndAt: number | null
  todayPunches?: ShiftPunch[]
  monthlyShifts?: DailyShiftRecord[]
  lastSyncedAt: number | null
}

interface LoginResponse {
  message?: string[]
  model?: { token?: string }
}

interface UserDetailsResponse {
  message?: string[]
  model?: {
    userProfile?: {
      firstName?: string
      lastName?: string
      email?: string
      employeeNumber?: string
      departmentId?: string | number
      departmentName?: string
      designation?: string
      profileImage?: string
    }
  }
}

interface PunchRecord {
  direction?: string
  authTime?: string
}

interface AttendanceDetail {
  attendanceDate?: string
  inTime?: string
  outTime?: string
  duration?: number
  punchRecords?: PunchRecord[]
}

interface BiometricResponse {
  message?: string[]
  model?: {
    employeeNumber?: string
    attendanceDetails?: AttendanceDetail[]
  }[]
}

function localDateKey(ms = Date.now()): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseLocalDateTime(dateKey: string, timeStr: string): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey.trim())
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(timeStr.trim())
  if (!dateMatch || !timeMatch) return null
  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2]) - 1
  const day = Number(dateMatch[3])
  const hour = Number(timeMatch[1])
  const minute = Number(timeMatch[2])
  const second = Number(timeMatch[3] ?? '0')
  const dt = new Date(year, month, day, hour, minute, second, 0)
  return Number.isNaN(dt.getTime()) ? null : dt.getTime()
}

function parseIsoLocalTime(isoStr: string): number | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(isoStr.trim())
  if (!m) return null
  return parseLocalDateTime(m[1], m[2])
}

function isoTimePart(isoStr: string | undefined): string | null {
  if (typeof isoStr !== 'string') return null
  const m = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})/.exec(isoStr.trim())
  return m ? m[1] : null
}

function formatEpochHms(ms: number): string {
  const d = new Date(ms)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function normalizePunches(records: PunchRecord[] | undefined): ShiftPunch[] {
  return (records ?? [])
    .filter((p) => typeof p.authTime === 'string' && p.authTime.trim().length > 0)
    .map((p) => ({
      direction: (p.direction ?? '').trim().toLowerCase() || 'in',
      authTime: p.authTime!.trim()
    }))
    .sort((a, b) => a.authTime.localeCompare(b.authTime))
}

export function extractFirstPunchIn(
  attendanceDetails: AttendanceDetail[] | undefined,
  dateKey: string
): { punchInAt: number; shiftEndAt: number } | null {
  if (!attendanceDetails?.length) return null
  const dayRecord = attendanceDetails.find(
    (item) => typeof item.attendanceDate === 'string' && item.attendanceDate.slice(0, 10) === dateKey
  )
  if (!dayRecord) return null

  const inPunches = normalizePunches(dayRecord.punchRecords)
    .filter((p) => p.direction === 'in')
    .map((p) => p.authTime)

  let punchInAt: number | null = null
  if (inPunches.length > 0) {
    punchInAt = parseLocalDateTime(dateKey, inPunches[0])
  }
  if (punchInAt === null && typeof dayRecord.inTime === 'string' && dayRecord.inTime.trim().length > 0) {
    punchInAt = parseIsoLocalTime(dayRecord.inTime)
  }
  if (punchInAt === null) return null

  return {
    punchInAt,
    shiftEndAt: punchInAt + SHIFT_DURATION_MS
  }
}

export function extractShiftHistory(
  attendanceDetails: AttendanceDetail[] | undefined,
  dateKey: string
): { todayPunches: ShiftPunch[]; monthlyShifts: DailyShiftRecord[] } {
  if (!attendanceDetails?.length) return { todayPunches: [], monthlyShifts: [] }

  const monthlyShifts: DailyShiftRecord[] = []
  for (const item of attendanceDetails) {
    if (typeof item.attendanceDate !== 'string' || item.attendanceDate.length < 10) continue
    const dayDate = item.attendanceDate.slice(0, 10)
    const punches = normalizePunches(item.punchRecords)
    const firstInTime = punches.find((p) => p.direction === 'in')?.authTime ?? isoTimePart(item.inTime)
    const lastPunch = punches[punches.length - 1]
    const lastOutFromRecords = [...punches].reverse().find((p) => p.direction === 'out')?.authTime ?? null
    const outTime =
      lastPunch?.direction === 'in' ? null : (lastOutFromRecords ?? isoTimePart(item.outTime))

    const firstInMs = firstInTime ? parseLocalDateTime(dayDate, firstInTime) : null
    const shiftEndTime = firstInMs !== null ? formatEpochHms(firstInMs + SHIFT_DURATION_MS) : null

    monthlyShifts.push({
      date: dayDate,
      inTime: firstInTime,
      outTime,
      shiftEndTime,
      duration: typeof item.duration === 'number' && Number.isFinite(item.duration) ? item.duration : null,
      punches
    })
  }

  monthlyShifts.sort((a, b) => b.date.localeCompare(a.date))
  const todayPunches = monthlyShifts.find((s) => s.date === dateKey)?.punches ?? []
  return { todayPunches, monthlyShifts }
}

export function hasStrongEncryption(): boolean {
  if (!app.isReady() || !safeStorage.isEncryptionAvailable()) return false
  if (process.platform === 'linux') {
    return safeStorage.getSelectedStorageBackend() !== 'basic_text'
  }
  return true
}

function encryptSecret(plain: string): Pick<StoredShiftAuth, 'passwordEnc' | 'passwordPlain'> {
  try {
    if (hasStrongEncryption()) {
      return { passwordEnc: safeStorage.encryptString(plain).toString('base64') }
    }
  } catch {
    // Fall back when OS keyring encryption is unavailable.
  }
  if (process.platform === 'linux') return {}
  return { passwordPlain: plain }
}

/** Saves the sign-in with the token encrypted too, so the database file alone does not give access to 3T. */
function saveAuth(auth: StoredShiftAuth): void {
  const { token, tokenEnc: _old, ...rest } = auth
  const sealed = token ? encryptSecret(token) : {}
  writeRuntime(RUNTIME_AUTH_KEY, sealed.passwordEnc ? { ...rest, tokenEnc: sealed.passwordEnc } : { ...rest, token })
}

function decryptSecret(auth: StoredShiftAuth | null): string | null {
  if (!auth) return null
  if (auth.passwordEnc) {
    try {
      if (hasStrongEncryption()) {
        return safeStorage.decryptString(Buffer.from(auth.passwordEnc, 'base64'))
      }
    } catch {
      return null
    }
  }
  return auth.passwordPlain ?? null
}

function baseHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-api-key': API_KEY,
    Origin: ORIGIN,
    Referer: REFERER,
    'User-Agent': USER_AGENT
  }
  if (token) headers.authorization = `Bearer ${token}`
  return headers
}

class ApiHttpError extends Error {
  constructor(
    public readonly httpStatus: number,
    message: string
  ) {
    super(message)
  }
}

export function extractApiError(parsed: unknown, httpStatus?: number): string {
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>
    if (Array.isArray(obj.message) && obj.message.length > 0) {
      const joined = obj.message.map((m) => String(m)).filter(Boolean).join(', ')
      if (joined) return joined
    }
    if (typeof obj.message === 'string' && obj.message.trim().length > 0) {
      return obj.message.trim()
    }
    if (obj.errors && typeof obj.errors === 'object') {
      const msgs: string[] = []
      for (const val of Object.values(obj.errors as Record<string, unknown>)) {
        if (Array.isArray(val)) msgs.push(...val.map((v) => String(v)).filter(Boolean))
        else if (typeof val === 'string' && val.trim()) msgs.push(val.trim())
      }
      if (msgs.length > 0) return msgs.join(', ')
    }
    if (typeof obj.title === 'string' && obj.title.trim().length > 0) {
      return obj.title.trim()
    }
    if (typeof obj.error_description === 'string' && obj.error_description.trim().length > 0) {
      return obj.error_description.trim()
    }
  }
  return httpStatus ? `3T request failed (${httpStatus})` : '3T authentication failed'
}

class OfflineError extends Error {}

async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response
  let text: string
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    text = await res.text()
  } catch (err) {
    // A server that is slow to answer must not be hit again by the quick offline retries.
    if (err instanceof Error && err.name === 'TimeoutError') throw new Error('3T took too long to respond.')
    throw new OfflineError('Could not reach 3T server. Please check your internet connection.')
  }
  let parsed: T | null = null
  try {
    parsed = text ? (JSON.parse(text) as T) : null
  } catch {
    parsed = null
  }
  if (!res.ok) {
    throw new ApiHttpError(res.status, extractApiError(parsed, res.status))
  }
  if (!parsed) throw new Error('3T returned an empty response')
  return parsed
}

const PASSWORD_SALT_SUFFIX = '$%^IgrdFGh(&^R!@#$T+LjUG'

export function encrypt3tPassword(plain: string): string {
  if (plain.startsWith('H&6d') && plain.endsWith('#wD') && plain.includes('-')) return plain
  const b64 = Buffer.from(`${plain}${PASSWORD_SALT_SUFFIX}`, 'utf8').toString('base64')
  const reversed = `0${b64}`.split('').reverse().join('')
  const pattern = [4, 5, 6]
  const chunks: string[] = []
  let i = 0
  let p = 0
  while (i < reversed.length) {
    const size = pattern[p % pattern.length]
    chunks.push(reversed.slice(i, i + size))
    i += size
    p += 1
  }
  return `H&6d${chunks.join('-')}#wD`
}

async function apiLogin(email: string, password: string): Promise<string> {
  const encryptedPassword = encrypt3tPassword(password)
  const data = await fetchJson<LoginResponse>(`${API_BASE}/api/Account/Login`, {
    method: 'POST',
    headers: {
      ...baseHeaders(),
      'content-type': 'application/json; charset=utf-8'
    },
    body: JSON.stringify({ email, password: encryptedPassword })
  })
  const token = data.model?.token
  if (!token) {
    const msg = extractApiError(data)
    throw new Error(msg === '3T authentication failed' ? 'Login did not return an access token' : msg)
  }
  return token
}

async function apiGetUserDetails(token: string): Promise<{
  employeeName: string
  employeeNumber: string
  departmentId: string
  designation: string | null
  departmentName: string | null
  profileImage: string | null
  email: string
}> {
  const data = await fetchJson<UserDetailsResponse>(`${API_BASE}/api/UserProfile/GetUserDetails`, {
    method: 'GET',
    headers: baseHeaders(token)
  })
  const p = data.model?.userProfile
  if (!p?.employeeNumber || p.departmentId === undefined || p.departmentId === null) {
    throw new Error('Could not read employee profile from 3T')
  }
  const fullName = [p.firstName, p.lastName].filter(Boolean).join(' ').trim()
  return {
    employeeName: fullName || p.email || p.employeeNumber,
    employeeNumber: String(p.employeeNumber),
    departmentId: String(p.departmentId),
    designation: p.designation?.trim() || null,
    departmentName: p.departmentName?.trim() || null,
    profileImage: p.profileImage?.trim() || null,
    email: p.email ?? ''
  }
}

async function apiGetBiometric(
  token: string,
  employeeNumber: string,
  departmentId: string,
  month: number,
  year: number
): Promise<AttendanceDetail[]> {
  const qs = new URLSearchParams({
    EmployeeId: employeeNumber,
    DepartmentId: departmentId,
    IsUnAssigned: 'False',
    Month: String(month),
    Year: String(year)
  })
  const data = await fetchJson<BiometricResponse>(`${API_BASE}/api/Common/attendance/biometric?${qs.toString()}`, {
    method: 'GET',
    headers: baseHeaders(token)
  })
  const record = data.model?.find((m) => m.employeeNumber === employeeNumber) ?? data.model?.[0]
  return record?.attendanceDetails ?? []
}

export function isJwtExpired(
  token: string | undefined,
  bufferMs = 120_000,
  nowMs = Date.now()
): boolean {
  if (!token) return true
  const parts = token.split('.')
  if (parts.length < 2 || !parts[1]) return true
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8')
    const payload = JSON.parse(json) as { exp?: unknown }
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return nowMs + bufferMs >= payload.exp * 1000
    }
    return false
  } catch {
    return false
  }
}

export function isProfileImageExpiring(
  url: string | undefined,
  bufferMs = 30 * 60_000,
  nowMs = Date.now()
): boolean {
  if (!url) return false
  try {
    const se = new URL(url).searchParams.get('se')
    if (!se) return false
    const expMs = Date.parse(se)
    if (!Number.isFinite(expMs)) return false
    return nowMs + bufferMs >= expMs
  } catch {
    return false
  }
}

/**
 * Computes the next biometric attendance check inside the 08:00 AM - 03:00 PM window.
 * Stops polling for the rest of the day once today's first punch-in is recorded or after 03:00 PM.
 */
export function computeNextBiometricPoll(
  nowMs: number,
  hasTodayPunchIn: boolean
): { pollNow: boolean; delayMs: number } {
  const d = new Date(nowMs)
  const y = d.getFullYear()
  const m = d.getMonth()
  const day = d.getDate()
  const startToday = new Date(y, m, day, BIOMETRIC_CRON_START_HOUR, 0, 0, 0).getTime()
  const endToday = new Date(y, m, day, BIOMETRIC_CRON_END_HOUR, 0, 0, 0).getTime()
  const nextMorning = new Date(y, m, day + 1, BIOMETRIC_CRON_START_HOUR, 0, 0, 0).getTime()

  if (hasTodayPunchIn) {
    return { pollNow: false, delayMs: Math.max(60_000, nextMorning - nowMs) }
  }
  if (nowMs < startToday) {
    return { pollNow: false, delayMs: Math.max(1_000, startToday - nowMs) }
  }
  if (nowMs > endToday) {
    return { pollNow: false, delayMs: Math.max(60_000, nextMorning - nowMs) }
  }

  const candidate = nowMs + BIOMETRIC_POLL_INTERVAL_MS
  if (candidate <= endToday) {
    return { pollNow: true, delayMs: BIOMETRIC_POLL_INTERVAL_MS }
  }
  if (nowMs < endToday - 5_000) {
    return { pollNow: true, delayMs: endToday - nowMs }
  }
  return { pollNow: true, delayMs: Math.max(60_000, nextMorning - nowMs) }
}

const OVERTIME_KEY = 'shift.overtime'

/** The end of a shift, later when the user asked for more time today. */
function withOvertime(startAt: number, endAt: number): number {
  const overtime = readRuntime<{ startAt: number; until: number } | null>(OVERTIME_KEY, null)
  // A synced punch can move the start a little; another day's start is far away.
  return overtime && Math.abs(overtime.startAt - startAt) < 3_600_000 ? Math.max(endAt, overtime.until) : endAt
}

export class ShiftService extends EventEmitter {
  private pollTimer: NodeJS.Timeout | null = null
  private phaseTimer: NodeJS.Timeout | null = null
  private syncing: Promise<ShiftStatus> | null = null
  private lastError: string | null = null
  private retryTimer: NodeJS.Timeout | null = null
  private offline = false
  private lastAttemptAt = 0
  /** When a fresh profile photo link was last asked for, so a broken photo cannot flood 3T. */
  private photoAskedAt = 0
  private lastEmittedPhase: ShiftPhase | null = null
  private lastKnownDate = localDateKey()

  start(): void {
    this.lastKnownDate = localDateKey()
    this.scheduleNextPoll()
    this.phaseTimer = setInterval(() => {
      const today = localDateKey()
      const dateChanged = today !== this.lastKnownDate
      if (dateChanged) {
        this.lastKnownDate = today
      }
      const current = this.status()
      if (dateChanged || (this.lastEmittedPhase !== null && current.phase !== this.lastEmittedPhase)) {
        this.emit('change', current)
      }
      this.lastEmittedPhase = current.phase
      if (dateChanged) {
        this.scheduleNextPoll()
      }
    }, 15_000)

    this.syncNow()
  }

  /** Sync because the user just arrived (app start, screen unlock, switching to 3T), unless the data is still fresh. */
  syncNow(): void {
    const cache = this.readCache()
    const today = cache?.date === localDateKey() ? cache : null
    // The cache survives a restart, so reopening the app does not cost another request.
    const sinceLast = Date.now() - Math.max(this.lastAttemptAt, today?.lastSyncedAt ?? 0)
    const gap = today?.punchInAt ? SYNC_GAP_PUNCHED_MS : SYNC_GAP_WAITING_MS
    if (!this.offline && sinceLast >= 0 && sinceLast < gap) return
    void this.syncWithRetry(0)
  }

  private async syncWithRetry(attempt: number): Promise<void> {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
    if (!this.readAuth() || getSettings().shiftMode !== 'biometric') return
    await this.autoRefresh()
    if (!this.offline || attempt >= OFFLINE_RETRY_DELAYS_MS.length) return
    // An unlock during the request may already have queued a retry.
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => void this.syncWithRetry(attempt + 1), OFFLINE_RETRY_DELAYS_MS[attempt])
  }

  onSystemResume(): void {
    // Windows also wakes by itself at night; only sync when someone is there.
    if (isUserActive(IDLE_SECONDS)) this.syncNow()
    this.scheduleNextPoll()
  }

  /** Profile details rarely change: ask for them on the first sync of the day only, so later ones cost one request. */
  private autoRefresh(): Promise<ShiftStatus> {
    return this.refresh(this.readCache()?.date === localDateKey())
  }

  /** "Sync now" in the settings window. */
  /**
   * The photo link from 3T expires. When it stops loading, or is about to expire, ask for the
   * profile again: at most once every 10 minutes.
   */
  refreshPhoto(): void {
    if (!this.readAuth() || this.syncing || Date.now() - this.photoAskedAt < PHOTO_RETRY_MS) return
    this.photoAskedAt = Date.now()
    void this.refresh(false)
  }

  async refreshFromUser(): Promise<ShiftStatus> {
    const sinceLast = Date.now() - this.lastAttemptAt
    if (!this.offline && sinceLast >= 0 && sinceLast < MANUAL_SYNC_GAP_MS) return this.status()
    return this.refresh()
  }

  /** The first login of the day starts the manual shift. Recorded in 3T mode too, so switching modes keeps it. */
  noteUserPresent(): void {
    if (startManualShiftIfNeeded()) this.emit('change', this.status())
  }

  setManualShift(patch: { start?: string; end?: string }): ShiftStatus {
    writeRuntime(OVERTIME_KEY, null)
    editManualShift(patch)
    const next = this.status()
    this.emit('change', next)
    return next
  }

  /** Full day, half day or short leave for today, in either shift mode. */
  setDayType(type: DayType): ShiftStatus {
    writeRuntime(OVERTIME_KEY, null)
    setDayType(type)
    const next = this.status()
    this.emit('change', next)
    return next
  }

  /** Today's working hours with any overtime, whether they are over or not. */
  todayShift(settings: AppSettings = getSettings()): ManualShift | null {
    const status = this.status(settings)
    if (settings.shiftMode === 'manual') return status.manualShift
    return status.connected && status.punchInAt !== null && status.shiftEndAt !== null
      ? { startAt: status.punchInAt, endAt: status.shiftEndAt }
      : null
  }

  /** Work a little longer today; breaks go on until then. */
  addOvertime(until: number): void {
    const shift = this.todayShift()
    if (!shift || until <= shift.endAt) return
    writeRuntime(OVERTIME_KEY, { startAt: shift.startAt, until })
    this.emit('change', this.status())
  }

  /** The shift reminders run in right now, or null outside working hours. */
  activeShift(settings: AppSettings = getSettings()): ManualShift | null {
    const shift = this.todayShift(settings)
    const now = Date.now()
    return shift && now >= shift.startAt && now < shift.endAt ? shift : null
  }

  stop(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    if (this.pollTimer) {
      clearTimeout(this.pollTimer)
      this.pollTimer = null
    }
    if (this.phaseTimer) {
      clearInterval(this.phaseTimer)
      this.phaseTimer = null
    }
  }

  status(settings: AppSettings = getSettings()): ShiftStatus {
    const auth = this.readAuth()
    const cache = this.readCache()
    const today = localDateKey()
    const sameDay = cache?.date === today
    const punchInAt = sameDay ? (cache?.punchInAt ?? null) : null
    // The end follows today's day type (full, half or short leave), not the cached full-day end.
    const plannedEndAt = punchInAt !== null ? punchInAt + shiftDurationMs() : null
    const shiftEndAt = punchInAt !== null && plannedEndAt !== null ? withOvertime(punchInAt, plannedEndAt) : null
    const manual = getManualShift()
    const connected = Boolean(auth?.email && (auth.passwordEnc || auth.passwordPlain || auth.token))
    // Reopened windows ask for the status first: renew a photo link that has run out.
    if (connected && isProfileImageExpiring(auth?.profileImage)) setImmediate(() => this.refreshPhoto())
    const phase = this.computePhase(settings.shiftMode, connected, punchInAt, shiftEndAt, this.lastError)

    return {
      mode: settings.shiftMode,
      connected,
      employeeName: auth?.employeeName ?? null,
      employeeNumber: auth?.employeeNumber ?? null,
      departmentId: auth?.departmentId ?? null,
      designation: auth?.designation ?? null,
      departmentName: auth?.departmentName ?? null,
      profileImage: auth?.profileImage ?? null,
      email: auth?.email ?? (settings.biometricEmail || null),
      date: today,
      punchInAt,
      shiftEndAt,
      manualShift: manual && { startAt: manual.startAt, endAt: withOvertime(manual.startAt, manual.endAt) },
      todayPunches: sameDay ? (cache?.todayPunches ?? []) : [],
      monthlyShifts: (cache?.monthlyShifts ?? []).map((row) =>
        row.date === today && plannedEndAt !== null ? { ...row, shiftEndTime: formatEpochHms(plannedEndAt) } : row
      ),
      dayType: getDayType(),
      phase,
      lastSyncedAt: cache?.lastSyncedAt ?? null,
      error: this.lastError
    }
  }

  async login(email: string, password: string): Promise<ShiftStatus> {
    const cleanEmail = email.trim()
    if (!cleanEmail || !password) {
      throw new Error('Email and password are required')
    }

    const token = await apiLogin(cleanEmail, password)
    const profile = await apiGetUserDetails(token)

    const secret = encryptSecret(password)
    const auth: StoredShiftAuth = {
      email: cleanEmail,
      ...secret,
      token,
      employeeName: profile.employeeName,
      employeeNumber: profile.employeeNumber,
      departmentId: profile.departmentId,
      designation: profile.designation ?? undefined,
      departmentName: profile.departmentName ?? undefined,
      profileImage: profile.profileImage ?? undefined
    }
    saveAuth(auth)
    this.lastError = null

    updateSettings({
      shiftMode: 'biometric',
      biometricEmail: cleanEmail,
      biometricPromptDismissed: true
    })

    return this.refresh(true)
  }

  logout(): ShiftStatus {
    writeRuntime(RUNTIME_AUTH_KEY, null)
    writeRuntime(RUNTIME_CACHE_KEY, null)
    this.lastError = null
    const settings = updateSettings({ shiftMode: 'manual' })
    const next = this.status(settings)
    this.emit('change', next)
    return next
  }

  async refresh(skipProfile = false): Promise<ShiftStatus> {
    if (this.syncing) return this.syncing
    this.syncing = this.doRefresh(skipProfile).finally(() => {
      this.syncing = null
      this.scheduleNextPoll()
    })
    return this.syncing
  }

  private async doRefresh(skipProfile = false): Promise<ShiftStatus> {
    let auth = this.readAuth()
    if (!auth) {
      this.lastError = null
      const s = this.status()
      this.emit('change', s)
      return s
    }

    try {
      let token = auth.token
      const password = decryptSecret(auth)
      if (!token || isJwtExpired(token)) {
        if (!password) throw new Error('Saved credentials could not be read; please sign in again')
        token = await apiLogin(auth.email, password)
        auth = { ...auth, token }
        saveAuth(auth)
      }

      const fetchWithRetry = async <T>(fn: (t: string) => Promise<T>): Promise<T> => {
        try {
          return await fn(token!)
        } catch (err) {
          if (err instanceof ApiHttpError && (err.httpStatus === 401 || err.httpStatus === 403) && password) {
            token = await apiLogin(auth!.email, password)
            auth = { ...auth!, token }
            saveAuth(auth)
            return await fn(token)
          }
          throw err
        }
      }

      if (!skipProfile || !auth.employeeNumber || !auth.departmentId || isProfileImageExpiring(auth.profileImage)) {
        const profile = await fetchWithRetry((t) => apiGetUserDetails(t))
        auth = {
          ...auth,
          employeeName: profile.employeeName,
          employeeNumber: profile.employeeNumber,
          departmentId: profile.departmentId,
          designation: profile.designation ?? undefined,
          departmentName: profile.departmentName ?? undefined,
          profileImage: profile.profileImage ?? undefined
        }
        saveAuth(auth)
      }

      const now = new Date()
      const today = localDateKey(now.getTime())
      const details = await fetchWithRetry((t) =>
        apiGetBiometric(t, auth!.employeeNumber!, auth!.departmentId!, now.getMonth() + 1, now.getFullYear())
      )
      const shift = extractFirstPunchIn(details, today)
      const history = extractShiftHistory(details, today)

      const cache: StoredShiftCache = {
        date: today,
        punchInAt: shift?.punchInAt ?? null,
        shiftEndAt: shift?.shiftEndAt ?? null,
        todayPunches: history.todayPunches,
        monthlyShifts: history.monthlyShifts,
        lastSyncedAt: Date.now()
      }
      writeRuntime(RUNTIME_CACHE_KEY, cache)
      this.lastError = null
      this.offline = false
    } catch (err) {
      this.offline = err instanceof OfflineError
      this.lastError = err instanceof Error ? err.message : String(err)
    }

    this.lastAttemptAt = Date.now()
    const next = this.status()
    this.lastEmittedPhase = next.phase
    this.emit('change', next)
    return next
  }

  private scheduleNextPoll(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer)
    const current = this.status()
    const hasTodayPunch = current.punchInAt !== null
    const plan = computeNextBiometricPoll(Date.now(), hasTodayPunch)
    const delayMs = Math.min(plan.delayMs + Math.random() * POLL_JITTER_MS, 2_147_483_647)

    this.pollTimer = setTimeout(() => {
      const auth = this.readAuth()
      if (!auth || getSettings().shiftMode !== 'biometric') {
        this.scheduleNextPoll()
        return
      }
      const latest = this.status()
      const latestPlan = computeNextBiometricPoll(Date.now(), latest.punchInAt !== null)
      // Nobody at the PC means no new punch to show; unlocking syncs anyway.
      const present = isUserActive(IDLE_SECONDS)
      if (latestPlan.pollNow && present) {
        void this.autoRefresh()
      } else {
        this.scheduleNextPoll()
      }
    }, delayMs)
  }

  private computePhase(
    mode: AppSettings['shiftMode'],
    connected: boolean,
    punchInAt: number | null,
    shiftEndAt: number | null,
    error: string | null,
    now = Date.now()
  ): ShiftPhase {
    if (mode !== 'biometric') return 'manual'
    if (!connected) return 'unconfigured'
    if (punchInAt !== null && shiftEndAt !== null) {
      if (now < punchInAt) return 'waiting_punch'
      if (now >= shiftEndAt) return 'ended'
      return 'active'
    }
    if (error) return 'error'
    return 'waiting_punch'
  }

  private readAuth(): StoredShiftAuth | null {
    const raw = readRuntime<StoredShiftAuth | null>(RUNTIME_AUTH_KEY, null)
    if (!raw || typeof raw !== 'object' || !raw.email) return null
    if (!raw.tokenEnc) {
      // Saved by an older version: encrypt the token now.
      if (raw.token) saveAuth(raw)
      return raw
    }
    const { tokenEnc, ...rest } = raw
    return { ...rest, token: decryptSecret({ email: raw.email, passwordEnc: tokenEnc }) ?? undefined }
  }

  private readCache(): StoredShiftCache | null {
    const raw = readRuntime<StoredShiftCache | null>(RUNTIME_CACHE_KEY, null)
    if (!raw || typeof raw !== 'object' || !raw.date) return null
    return raw
  }
}

export const shiftService = new ShiftService()
