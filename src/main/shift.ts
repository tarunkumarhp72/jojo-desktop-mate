import { EventEmitter } from 'node:events'
import { app, safeStorage } from 'electron'
import type { AppSettings, ShiftPhase, ShiftStatus } from '@shared/types'
import { getSettings, readRuntime, updateSettings, writeRuntime } from './db'

const API_BASE = 'https://3tapi.csgroupdevhub.com'
const API_KEY = '4f26b02a-3888-4f1c-b922-f730d62e89d8'
const ORIGIN = 'https://3t.csgroupdevhub.com'
const REFERER = 'https://3t.csgroupdevhub.com/'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'

/** 9 hours 30 minutes in milliseconds */
export const SHIFT_DURATION_MS = (9 * 60 + 30) * 60_000

const RUNTIME_AUTH_KEY = 'shift.auth'
const RUNTIME_CACHE_KEY = 'shift.cache'

interface StoredShiftAuth {
  email: string
  passwordEnc?: string
  passwordPlain?: string
  token?: string
  employeeName?: string
  employeeNumber?: string
  departmentId?: string
}

interface StoredShiftCache {
  date: string
  punchInAt: number | null
  shiftEndAt: number | null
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

export function extractFirstPunchIn(
  attendanceDetails: AttendanceDetail[] | undefined,
  dateKey: string
): { punchInAt: number; shiftEndAt: number } | null {
  if (!attendanceDetails?.length) return null
  const dayRecord = attendanceDetails.find(
    (item) => typeof item.attendanceDate === 'string' && item.attendanceDate.slice(0, 10) === dateKey
  )
  if (!dayRecord) return null

  const inPunches = (dayRecord.punchRecords ?? [])
    .filter((p) => p.direction?.toLowerCase() === 'in' && typeof p.authTime === 'string' && p.authTime.trim().length > 0)
    .map((p) => p.authTime!.trim())
    .sort((a, b) => a.localeCompare(b))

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

function encryptSecret(plain: string): Pick<StoredShiftAuth, 'passwordEnc' | 'passwordPlain'> {
  try {
    if (app.isReady() && safeStorage.isEncryptionAvailable()) {
      return { passwordEnc: safeStorage.encryptString(plain).toString('base64') }
    }
  } catch {
    // Fall back when OS keyring encryption is unavailable.
  }
  return { passwordPlain: plain }
}

function decryptSecret(auth: StoredShiftAuth | null): string | null {
  if (!auth) return null
  if (auth.passwordEnc) {
    try {
      if (app.isReady() && safeStorage.isEncryptionAvailable()) {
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

async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new Error('Could not reach 3T server. Please check your internet connection.')
  }
  const text = await res.text()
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

export class ShiftService extends EventEmitter {
  private pollTimer: NodeJS.Timeout | null = null
  private phaseTimer: NodeJS.Timeout | null = null
  private syncing: Promise<ShiftStatus> | null = null
  private lastError: string | null = null
  private lastEmittedPhase: ShiftPhase | null = null

  start(): void {
    this.scheduleNextPoll()
    this.phaseTimer = setInterval(() => {
      const current = this.status()
      if (this.lastEmittedPhase !== null && current.phase !== this.lastEmittedPhase) {
        this.emit('change', current)
      }
      this.lastEmittedPhase = current.phase
    }, 15_000)

    const auth = this.readAuth()
    const settings = getSettings()
    if (auth && settings.shiftMode === 'biometric') {
      void this.refresh()
    }
  }

  stop(): void {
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
    const shiftEndAt = sameDay ? (cache?.shiftEndAt ?? null) : null
    const connected = Boolean(auth?.email && (auth.passwordEnc || auth.passwordPlain || auth.token))
    const phase = this.computePhase(settings.shiftMode, connected, punchInAt, shiftEndAt, this.lastError)

    return {
      mode: settings.shiftMode,
      connected,
      employeeName: auth?.employeeName ?? null,
      employeeNumber: auth?.employeeNumber ?? null,
      departmentId: auth?.departmentId ?? null,
      email: auth?.email ?? (settings.biometricEmail || null),
      date: today,
      punchInAt,
      shiftEndAt,
      phase,
      lastSyncedAt: cache?.lastSyncedAt ?? null,
      error: this.lastError
    }
  }

  isBlockingReminders(settings: AppSettings = getSettings()): boolean {
    if (settings.shiftMode !== 'biometric') return false
    return this.status(settings).phase !== 'active'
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
      departmentId: profile.departmentId
    }
    writeRuntime(RUNTIME_AUTH_KEY, auth)
    this.lastError = null

    updateSettings({
      shiftMode: 'biometric',
      biometricEmail: cleanEmail,
      biometricPromptDismissed: true
    })

    return this.refresh()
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

  async refresh(): Promise<ShiftStatus> {
    if (this.syncing) return this.syncing
    this.syncing = this.doRefresh().finally(() => {
      this.syncing = null
      this.scheduleNextPoll()
    })
    return this.syncing
  }

  private async doRefresh(): Promise<ShiftStatus> {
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
      if (!token) {
        if (!password) throw new Error('Saved credentials could not be read; please sign in again')
        token = await apiLogin(auth.email, password)
        auth = { ...auth, token }
        writeRuntime(RUNTIME_AUTH_KEY, auth)
      }

      const fetchWithRetry = async <T>(fn: (t: string) => Promise<T>): Promise<T> => {
        try {
          return await fn(token!)
        } catch (err) {
          if (err instanceof ApiHttpError && err.httpStatus === 401 && password) {
            token = await apiLogin(auth!.email, password)
            auth = { ...auth!, token }
            writeRuntime(RUNTIME_AUTH_KEY, auth)
            return await fn(token)
          }
          throw err
        }
      }

      if (!auth.employeeNumber || !auth.departmentId) {
        const profile = await fetchWithRetry((t) => apiGetUserDetails(t))
        auth = {
          ...auth,
          employeeName: profile.employeeName,
          employeeNumber: profile.employeeNumber,
          departmentId: profile.departmentId
        }
        writeRuntime(RUNTIME_AUTH_KEY, auth)
      }

      const now = new Date()
      const today = localDateKey(now.getTime())
      const details = await fetchWithRetry((t) =>
        apiGetBiometric(t, auth!.employeeNumber!, auth!.departmentId!, now.getMonth() + 1, now.getFullYear())
      )
      const shift = extractFirstPunchIn(details, today)

      const cache: StoredShiftCache = {
        date: today,
        punchInAt: shift?.punchInAt ?? null,
        shiftEndAt: shift?.shiftEndAt ?? null,
        lastSyncedAt: Date.now()
      }
      writeRuntime(RUNTIME_CACHE_KEY, cache)
      this.lastError = null
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err)
    }

    const next = this.status()
    this.lastEmittedPhase = next.phase
    this.emit('change', next)
    return next
  }

  private scheduleNextPoll(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer)
    const current = this.status()
    // Poll every 2 minutes while waiting for today's first punch-in, every 15 minutes otherwise.
    const delayMs = current.mode === 'biometric' && current.connected && current.phase === 'waiting_punch'
      ? 2 * 60_000
      : 15 * 60_000
    this.pollTimer = setTimeout(() => {
      const auth = this.readAuth()
      if (auth && getSettings().shiftMode === 'biometric') {
        void this.refresh()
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
    return raw
  }

  private readCache(): StoredShiftCache | null {
    const raw = readRuntime<StoredShiftCache | null>(RUNTIME_CACHE_KEY, null)
    if (!raw || typeof raw !== 'object' || !raw.date) return null
    return raw
  }
}

export const shiftService = new ShiftService()
