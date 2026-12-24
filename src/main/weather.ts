import { app, powerMonitor, shell } from 'electron'
import { forecastUrl, placeName, placesFrom, placesUrl, reportFrom, reverseUrl, rounded, stationsUrl, weatherFrom } from '@shared/weather'
import type { Place, Weather, WeatherState } from '@shared/types'
import { getSettings, readRuntime, writeRuntime } from './db'
import { getSystemIdleSeconds } from './idle'
import { locate, type Position } from './location'

const EVERY_MS = 15 * 60_000
/** Opening the dashboard asks again, but not more often than this. */
const FRESH_FOR_MS = 2 * 60_000
/** Nobody is looking: wait until they are back. */
const AWAY_SECONDS = 30 * 60
/** After a failed download (say, no internet). */
const RETRY_MS = 60_000
/** A laptop can move; ask Windows again after this long. */
const POSITION_FOR_MS = 3 * 60 * 60_000
/** Weather older than this says nothing about now. */
const STALE_MS = 3 * 60 * 60_000
/** Further off than this, the PC's own location can be in another city. */
const ROUGH_METRES = 30_000
/** While the user is in Windows' location settings, look whether it is on yet. */
const WAIT_MS = 5000
const WAIT_FOR_MS = 5 * 60_000

const LAST_KEY = 'weather.last'
const PLACE_KEY = 'weather.place'

let state: WeatherState = { status: 'off', weather: null, roughKm: null }
let changed: (state: WeatherState) => void = () => {}
let timer: NodeJS.Timeout | null = null
let position: (Position & { at: number }) | null = null
/** Only the newest request may change the state. */
let run = 0
let lastTry = 0

function publish(next: WeatherState): void {
  state = next
  changed(state)
}

export function weatherState(): WeatherState {
  return state
}

/** What the sky is doing, when that is known. */
export function currentWeather(): Weather | null {
  return state.weather && Date.now() - state.weather.at < STALE_MS ? state.weather : null
}

export function startWeather(onChange: (state: WeatherState) => void): void {
  changed = onChange
  const last = readRuntime<WeatherState | null>(LAST_KEY, null)
  if (getSettings().weatherEnabled && last?.weather && Date.now() - last.weather.at < STALE_MS) state = last
  void refreshWeather()
  // The network needs a moment after sleep.
  powerMonitor.on('resume', () => again(20_000))
  powerMonitor.on('unlock-screen', () => freshenWeather())
}

/** Someone is about to look: fetch the weather again unless it is only just in. */
export function freshenWeather(): void {
  if (!getSettings().weatherEnabled || state.status === 'loading' || Date.now() - lastTry < FRESH_FOR_MS) return
  void refreshWeather()
}

export function stopWeather(): void {
  if (timer) clearTimeout(timer)
  timer = null
  run++
}

function again(ms: number): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    if (getSystemIdleSeconds() > AWAY_SECONDS) again(EVERY_MS)
    else void refreshWeather()
  }, ms)
}

async function download(url: string): Promise<unknown> {
  const answer = await fetch(url, {
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': `jojo-desktop-mate/${app.getVersion()}` }
  })
  if (!answer.ok) throw new Error(`${new URL(url).hostname} answered ${answer.status}`)
  // "No content": nothing there, such as no airport nearby.
  return answer.status === 204 ? null : answer.json()
}

/** The name for a spot, asked for once and then remembered. */
async function nameOf(spot: Position): Promise<string> {
  const key = `${rounded(spot.latitude)},${rounded(spot.longitude)}`
  const known = readRuntime<{ key: string; name: string } | null>(PLACE_KEY, null)
  if (known?.key === key) return known.name
  try {
    const name = placeName(await download(reverseUrl(spot)))
    if (!name) return 'Your location'
    writeRuntime(PLACE_KEY, { key, name })
    return name
  } catch {
    return 'Your location'
  }
}

/**
 * `asked`: the user has just switched the weather on. Only then, and only when location is
 * off in Windows, its settings open.
 */
export async function refreshWeather(asked = false, waitingSince?: number): Promise<void> {
  const mine = ++run
  lastTry = Date.now()
  if (timer) clearTimeout(timer)
  const { weatherEnabled, weatherPlace } = getSettings()
  if (!weatherEnabled) {
    position = null
    writeRuntime(LAST_KEY, null)
    if (state.status !== 'off') publish({ status: 'off', weather: null, roughKm: null })
    return
  }
  if (asked) publish({ status: 'loading', weather: null, roughKm: null })
  else if (state.status === 'off') publish({ ...state, status: 'loading' })

  let spot: Pick<Place, 'latitude' | 'longitude'> | null = weatherPlace
  let roughKm: number | null = null
  if (!weatherPlace) {
    if (!position || Date.now() - position.at > POSITION_FOR_MS) {
      const found = await locate()
      if (mine !== run) return
      if (found === 'blocked') {
        position = null
        if (state.status !== 'blocked') publish({ status: 'blocked', weather: null, roughKm: null })
        if (asked && process.platform === 'win32') void shell.openExternal('ms-settings:privacy-location')
        const since = asked ? Date.now() : waitingSince
        const waiting = since !== undefined && Date.now() - since < WAIT_FOR_MS
        timer = setTimeout(() => void refreshWeather(false, waiting ? since : undefined), waiting ? WAIT_MS : EVERY_MS)
        return
      }
      if (found) position = { ...found, at: Date.now() }
    }
    spot = position
    if (position && position.accuracy > ROUGH_METRES) roughKm = Math.round(position.accuracy / 1000)
  }

  try {
    if (!spot) throw new Error('Windows did not give a location')
    const here = spot
    const [answer, reports, place] = await Promise.all([
      download(forecastUrl(here)),
      // Only makes it better; the forecast alone is enough.
      roughKm ? null : download(stationsUrl(here)).catch(() => null),
      weatherPlace ? weatherPlace.name : nameOf(position!)
    ])
    const now = Date.now()
    if (mine !== run) return
    publish({ status: 'ready', weather: weatherFrom(answer, place, now, (day) => reportFrom(reports, here, day, now)), roughKm })
    writeRuntime(LAST_KEY, state)
    again(EVERY_MS)
  } catch (error) {
    if (mine !== run) return
    console.warn('[jojo] weather not updated:', error instanceof Error ? error.message : error)
    // Weather from a little while ago is better than none.
    const recent = currentWeather()
    publish({ status: recent ? 'ready' : 'offline', weather: recent, roughKm })
    again(RETRY_MS)
  }
}

export async function searchPlaces(name: string): Promise<Place[]> {
  const text = String(name ?? '').trim().slice(0, 60)
  if (text.length < 2) return []
  try {
    return placesFrom(await download(placesUrl(text)))
  } catch {
    throw new Error('Could not search. Check your internet connection.')
  }
}
