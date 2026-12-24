import type { FestivalTheme, ScreenEffect, Season, Stats } from './types'

const MINUTE = 60_000
/** The heads-up before the end. */
export const WARN_MS = 10 * MINUTE
/** Later than this (the PC was asleep, or the times were changed) nothing is shown. */
const LATE_MS = 5 * MINUTE
/** An end this close to one already shown is the same one: a synced punch can move it a little. */
const SAME_MS = 9 * MINUTE

/** What has been shown, by the end time it was for. */
export interface ShiftEndLog {
  warned: number
  ended: number
}

/** What the shift's end needs right now. */
export function shiftEndStep(endAt: number, now: number, log: ShiftEndLog): 'warn' | 'end' | 'missed' | null {
  if (now >= endAt) {
    if (Math.abs(endAt - log.ended) < SAME_MS) return null
    return now - endAt > LATE_MS ? 'missed' : 'end'
  }
  if (now >= endAt - WARN_MS && Math.abs(endAt - log.warned) >= SAME_MS) return 'warn'
  return null
}

const FESTIVAL_EFFECT: Partial<Record<FestivalTheme, ScreenEffect>> = {
  'new-year': 'fireworks',
  lohri: 'embers',
  sankranti: 'kites',
  'republic-day': 'petals',
  holi: 'gulal',
  'independence-day': 'petals',
  diwali: 'fireworks'
}

/** The sky at the end of the day: evening or night, confetti before the weekend, a festival's own effect. */
export function farewellEffects(season: Season, endAt: number): ScreenEffect[] {
  const festival = season.festival && FESTIVAL_EFFECT[season.festival]
  if (festival) return [festival]
  const end = new Date(endAt)
  const sky: ScreenEffect = end.getHours() >= 20 || end.getHours() < 5 ? 'night' : 'sunset'
  return isWeekendNext(end) ? [sky, 'confetti'] : [sky]
}

function isWeekendNext(day: Date): boolean {
  return day.getDay() === 5
}

export function goodbye(endAt: number): string {
  return isWeekendNext(new Date(endAt)) ? 'Happy weekend!' : 'See you tomorrow!'
}

export function hours(ms: number): string {
  const minutes = Math.round(ms / MINUTE)
  const [h, m] = [Math.floor(minutes / 60), minutes % 60]
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** "7 breaks · 5 water", or a kind word on a day without breaks. */
export function daySummary(stats: Pick<Stats, 'today' | 'perReminder'>): string {
  const breaks = stats.today.completed
  if (breaks === 0) return 'Well done'
  const water = stats.perReminder.water ?? 0
  return `${breaks} ${breaks === 1 ? 'break' : 'breaks'}${water > 0 ? ` · ${water} water` : ''}`
}
