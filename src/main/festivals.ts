import { FESTIVAL_FEED, bundledFestivals, dateKey, festivalsFromIcs } from '@shared/festivals'
import { seasonOn } from '@shared/season'
import type { Festival, Season } from '@shared/types'
import { readRuntime, writeRuntime } from './db'

const LIST_KEY = 'festivals.list'
const NEXT_KEY = 'festivals.nextFetchAt'
const FETCH_EVERY_MS = 24 * 60 * 60_000
/** After a failed download (say, no internet), try again in an hour. */
const RETRY_MS = 60 * 60_000

let list: Festival[] | null = null
let fetching = false

export function festivals(): Festival[] {
  list ??= readRuntime<Festival[] | null>(LIST_KEY, null) ?? bundledFestivals()
  return list
}

/** Download the list when a day has passed. Returns true when it changed. */
export async function refreshFestivals(): Promise<boolean> {
  if (fetching || Date.now() < readRuntime(NEXT_KEY, 0)) return false
  fetching = true
  try {
    const answer = await fetch(FESTIVAL_FEED, { signal: AbortSignal.timeout(20_000) })
    if (!answer.ok) throw new Error(`The festival calendar answered ${answer.status}`)
    const next = festivalsFromIcs(await answer.text()).filter((item) => item.date >= '2026-12')
    // Keep the list we have if this one is not a full calendar.
    const year = String(new Date().getFullYear() + 1)
    if (next.filter((item) => item.date.startsWith(year)).length < 15) throw new Error('The festival calendar looks incomplete')
    writeRuntime(NEXT_KEY, Date.now() + FETCH_EVERY_MS)
    if (JSON.stringify(next) === JSON.stringify(festivals())) return false
    list = next
    writeRuntime(LIST_KEY, next)
    return true
  } catch (error) {
    writeRuntime(NEXT_KEY, Date.now() + RETRY_MS)
    console.warn('[jojo] festivals not updated:', error instanceof Error ? error.message : error)
    return false
  } finally {
    fetching = false
  }
}

let cached: { key: string; from: Festival[]; season: Season } | null = null

/** Today's look. For testing another day: JOJO_TODAY=2027-01-13. */
export function currentSeason(): Season {
  const test = /^(\d{4})-(\d{2})-(\d{2})$/.exec(process.env.JOJO_TODAY ?? '')
  const now = test ? new Date(+test[1], +test[2] - 1, +test[3], 12) : new Date()
  const key = dateKey(now)
  const from = festivals()
  if (cached?.key !== key || cached.from !== from) cached = { key, from, season: seasonOn(from, now) }
  return cached.season
}
