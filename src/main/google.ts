import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { safeStorage, shell } from 'electron'
import { googleEvent } from '@shared/events'
import { addDays, dateKey } from '@shared/festivals'
import type { CalendarEventInput, GoogleEvent, GoogleState } from '@shared/types'
import { readRuntime, writeRuntime } from './db'
import { hasStrongEncryption } from './shift'

const CLIENT_ID = __JOJO_GOOGLE_CLIENT_ID__
const CLIENT_SECRET = __JOJO_GOOGLE_CLIENT_SECRET__
/** Only events on calendars the user owns. */
const SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const ACCOUNT_KEY = 'google.account'
const SIGN_IN_MS = 5 * 60_000
const TIMEOUT_MS = 15_000

interface Account {
  email: string
  /** Refresh token, encrypted by Windows for this user. */
  refreshEnc: string
}

interface Tokens {
  access_token?: string
  refresh_token?: string
  id_token?: string
  expires_in?: number
  scope?: string
  error?: string
}
const readTokens = async (response: Response): Promise<Tokens> => (await response.json().catch(() => ({}))) as Tokens

let access: { token: string; until: number } | null = null
let cancelSignIn: (() => void) | null = null

const account = (): Account | null => readRuntime<Account | null>(ACCOUNT_KEY, null)

export function googleState(): GoogleState {
  return { available: CLIENT_ID !== '', email: account()?.email ?? null }
}

export const googleConnected = (): boolean => account() !== null

function forget(): void {
  access = null
  writeRuntime(ACCOUNT_KEY, null)
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    throw new Error("Couldn't reach Google. Check your internet and try again.")
  }
}

const form = (values: Record<string, string>): RequestInit => ({
  method: 'POST',
  body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...values })
})

/* ---------------------------------------------------------------- sign in */

const page = (title: string, text: string): string =>
  `<!doctype html><meta charset="utf-8"><title>jojo</title><body style="font:16px system-ui;display:grid;place-content:center;min-height:90vh;text-align:center"><h1 style="font-size:22px;margin:0">${title}</h1><p>${text}</p>`

/** Opens Google's page in the user's own browser and waits for it to come back to this PC. */
function askGoogle(challenge: string): Promise<{ code: string; redirect: string }> {
  cancelSignIn?.()
  return new Promise((resolve, reject) => {
    const state = randomBytes(24).toString('base64url')
    const server = createServer()
    const finish = (settle: () => void): void => {
      clearTimeout(timer)
      if (cancelSignIn === cancel) cancelSignIn = null
      server.close()
      settle()
    }
    const cancel = (): void => finish(() => reject(new Error('Sign-in cancelled.')))
    const timer = setTimeout(() => finish(() => reject(new Error('Sign-in took too long. Try again.'))), SIGN_IN_MS)
    cancelSignIn = cancel

    let redirect = ''
    server.on('error', () => finish(() => reject(new Error("Couldn't start the sign-in. Try again."))))
    server.on('request', (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      // Anything that does not carry our own secret did not come from this sign-in.
      if (url.pathname !== '/' || url.searchParams.get('state') !== state) {
        res.writeHead(404).end()
        return
      }
      const code = url.searchParams.get('code')
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' })
      res.end(code ? page('Almost done', 'You can close this tab and go back to jojo.') : page('Not connected', 'You can close this tab. Nothing was shared with jojo.'))
      finish(() => (code ? resolve({ code, redirect }) : reject(new Error('Google was not connected.'))))
    })
    server.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const query = new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: redirect,
        response_type: 'code',
        scope: `openid email ${SCOPE}`,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        access_type: 'offline',
        prompt: 'consent select_account'
      })
      shell
        .openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${query}`)
        .catch(() => finish(() => reject(new Error("Couldn't open your browser."))))
    })
  })
}

/** The address in Google's ID token. It came straight from Google over https, so it needs no signature check. */
function emailIn(idToken: unknown): string {
  try {
    const { email } = JSON.parse(Buffer.from(String(idToken).split('.')[1], 'base64url').toString('utf8'))
    return typeof email === 'string' && email ? email : 'Google account'
  } catch {
    return 'Google account'
  }
}

export async function connectGoogle(): Promise<void> {
  if (!CLIENT_ID) throw new Error('Google sign-in is not set up in this version of jojo.')
  if (!hasStrongEncryption()) throw new Error("The sign-in can't be stored safely on this PC.")
  const verifier = randomBytes(48).toString('base64url')
  const { code, redirect } = await askGoogle(createHash('sha256').update(verifier).digest('base64url'))
  const response = await request(
    TOKEN_URL,
    form({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect })
  )
  const tokens = await readTokens(response)
  if (!response.ok || !tokens.refresh_token || !tokens.access_token) throw new Error('Google did not finish the sign-in. Try again.')
  // Google lets people untick single permissions.
  if (!String(tokens.scope ?? '').split(' ').includes(SCOPE)) {
    throw new Error('jojo needs the calendar permission. Connect again and tick its box.')
  }
  access = { token: tokens.access_token, until: Date.now() + (Number(tokens.expires_in) || 0) * 1000 }
  const refreshEnc = safeStorage.encryptString(tokens.refresh_token).toString('base64')
  writeRuntime(ACCOUNT_KEY, { email: emailIn(tokens.id_token), refreshEnc } satisfies Account)
}

export function cancelGoogle(): void {
  cancelSignIn?.()
}

function refreshToken(): string | null {
  const saved = account()
  if (!saved) return null
  try {
    return safeStorage.decryptString(Buffer.from(saved.refreshEnc, 'base64'))
  } catch {
    return null
  }
}

/** Forgets the account here even when Google can't be told. */
export async function disconnectGoogle(): Promise<void> {
  const token = refreshToken()
  forget()
  if (token) {
    await request('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token }) }).catch(() => undefined)
  }
}

/* ----------------------------------------------------------------- events */

const SIGNED_OUT = 'Your Google sign-in has ended. Connect Google Calendar again.'

async function accessToken(): Promise<string> {
  if (access && access.until - 60_000 > Date.now()) return access.token
  const token = refreshToken()
  if (!token) {
    forget()
    throw new Error(SIGNED_OUT)
  }
  const response = await request(TOKEN_URL, form({ grant_type: 'refresh_token', refresh_token: token }))
  const reply = await readTokens(response)
  if (reply.error === 'invalid_grant') {
    forget()
    throw new Error(SIGNED_OUT)
  }
  if (!response.ok || !reply.access_token) throw new Error('Google is not answering right now. Try again.')
  access = { token: reply.access_token, until: Date.now() + (Number(reply.expires_in) || 0) * 1000 }
  return access.token
}

async function call(method: string, path: string, body?: object): Promise<Response> {
  const send = async (): Promise<Response> =>
    request(EVENTS_URL + path, {
      method,
      headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body)
    })
  let response = await send()
  if (response.status === 401) {
    access = null
    response = await send()
  }
  return response
}

const ok = (status: number): boolean => status >= 200 && status < 300
const refused = (status: number): Error => new Error(`Google Calendar did not accept it (error ${status}). Try again.`)

/** Creates the event, or changes it when it is already there. Safe to repeat: the id is always the same. */
export async function putGoogleEvent(id: string, event: CalendarEventInput, exists: boolean): Promise<void> {
  const body = { ...googleEvent(event, Intl.DateTimeFormat().resolvedOptions().timeZone), status: 'confirmed' }
  if (exists) {
    const { status } = await call('PATCH', `/${id}`, body)
    if (ok(status)) return
    if (status !== 404) throw refused(status)
  }
  let { status } = await call('POST', '', { ...body, id })
  // An earlier try got through although its answer did not.
  if (status === 409) status = (await call('PATCH', `/${id}`, body)).status
  if (!ok(status)) throw refused(status)
}

export async function removeGoogleEvent(id: string): Promise<void> {
  const { status } = await call('DELETE', `/${id}`)
  if (!ok(status) && status !== 404 && status !== 410) throw refused(status)
}

interface GoogleItem {
  id: string
  status?: string
  summary?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
  recurringEventId?: string
  eventType?: string
  htmlLink?: string
  attendees?: { self?: boolean; responseStatus?: string }[]
}

const FIELDS =
  'nextPageToken,items(id,status,summary,start,end,recurringEventId,eventType,htmlLink,attendees(self,responseStatus))'
const DAY_MS = 24 * 60 * 60_000
/** Far more than anyone has in a month or two. */
const MAX_PAGES = 8

/** The event's page, in the connected account: the browser may have several, and opens the first one otherwise. */
function pageOf(item: GoogleItem): string | null {
  if (!item.htmlLink?.startsWith('https://www.google.com/calendar/')) return null
  const url = new URL(item.htmlLink)
  const email = account()?.email
  if (email?.includes('@')) url.searchParams.set('authuser', email)
  return url.toString()
}

export async function openGoogleEvent(id: string): Promise<void> {
  const response = await call('GET', `/${id}?fields=id,status,htmlLink`)
  const item = response.ok ? ((await response.json()) as GoogleItem) : null
  if (response.status === 404 || response.status === 410 || item?.status === 'cancelled') {
    throw new Error('It is not in Google Calendar any more. Edit and save it to put it back.')
  }
  const page = item && pageOf(item)
  if (!page) throw new Error(`Google Calendar did not answer (error ${response.status}).`)
  await shell.openExternal(page)
}

function readItem(item: GoogleItem): GoogleEvent | null {
  if (item.status === 'cancelled' || item.eventType === 'workingLocation') return null
  if (item.attendees?.some((person) => person.self && person.responseStatus === 'declined')) return null
  const base = {
    id: item.id,
    series: item.recurringEventId ?? item.id,
    title: item.summary?.trim() || '(No title)',
    link: pageOf(item)
  }
  // Google's last day is the day after.
  if (item.start?.date) {
    const last = item.end?.date ? addDays(item.end.date, -1) : item.start.date
    return { ...base, date: item.start.date, endDate: last < item.start.date ? item.start.date : last, start: null }
  }
  const start = Date.parse(item.start?.dateTime ?? '')
  if (Number.isNaN(start)) return null
  const end = Date.parse(item.end?.dateTime ?? '')
  const date = dateKey(new Date(start))
  // A late meeting that runs past midnight stays on its own day.
  return { ...base, date, endDate: end - start >= DAY_MS ? dateKey(new Date(end - 1)) : date, start }
}

/** The main calendar's events from one day to another, both included. */
export async function readGoogleEvents(from: string, to: string): Promise<GoogleEvent[]> {
  const midnight = (date: string): string => {
    const [y, m, d] = date.split('-').map(Number)
    return new Date(y, m - 1, d).toISOString()
  }
  const query = new URLSearchParams({
    timeMin: midnight(from),
    timeMax: midnight(addDays(to, 1)),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
    fields: FIELDS
  })
  const events: GoogleEvent[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const response = await call('GET', `?${query}`)
    if (!response.ok) throw new Error(`Google Calendar did not answer (error ${response.status}).`)
    const reply = (await response.json()) as { items?: GoogleItem[]; nextPageToken?: string }
    for (const item of reply.items ?? []) {
      const event = readItem(item)
      if (event) events.push(event)
    }
    if (!reply.nextPageToken) break
    query.set('pageToken', reply.nextPageToken)
  }
  return events
}
