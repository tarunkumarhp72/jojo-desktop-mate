import { DEFAULT_REMINDERS } from './defaults'
import { addDays, dateKey } from './festivals'
import type { Festival, FestivalTheme, Reminder, ScreenEffect, Season, SeasonName, WeatherKind } from './types'

/** Festivals from the calendar that change how jojo looks, with a title for each of their days. */
const THEMED: { name: string; theme: FestivalTheme; days: Record<number, string> }[] = [
  { name: 'Lohri', theme: 'lohri', days: { 0: 'Happy Lohri' } },
  { name: 'Makar Sankranti', theme: 'sankranti', days: { 0: 'Happy Makar Sankranti' } },
  { name: 'Republic Day', theme: 'republic-day', days: { 0: 'Happy Republic Day' } },
  { name: 'Holi', theme: 'holi', days: { [-1]: 'Happy Holika Dahan', 0: 'Happy Holi' } },
  { name: 'Independence Day', theme: 'independence-day', days: { 0: 'Happy Independence Day' } },
  {
    name: 'Diwali',
    theme: 'diwali',
    days: {
      [-2]: 'Happy Dhanteras',
      [-1]: 'Happy Choti Diwali',
      0: 'Happy Diwali',
      1: 'Happy Govardhan Puja',
      2: 'Happy Bhai Dooj'
    }
  }
]

/** India's year: the monsoon reaches most of the country around the middle of June. */
export function seasonName(now: Date): SeasonName {
  const [month, day] = [now.getMonth() + 1, now.getDate()]
  if (month === 12 || month === 1) return 'winter'
  if (month <= 3) return 'spring'
  if (month <= 5 || (month === 6 && day < 15)) return 'summer'
  if (month <= 9) return 'monsoon'
  return 'autumn'
}

/** What jojo looks like on a day. A festival wins over the season. */
export function seasonOn(festivals: Festival[], now: Date): Season {
  const [month, day] = [now.getMonth() + 1, now.getDate()]
  const name = seasonName(now)
  const season: Season = { name, winter: name === 'winter', festival: null }
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) return { ...season, festival: 'new-year' }
  if (month === 12 && day >= 15) return { ...season, festival: 'christmas' }
  const today = dateKey(now)
  for (const { name: festival, theme, days } of THEMED) {
    for (const item of festivals) {
      if (item.name !== festival) continue
      const title = Object.entries(days).find(([offset]) => addDays(item.date, Number(offset)) === today)?.[1]
      if (title) return { ...season, festival: theme, title }
    }
  }
  return season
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
const SEASON_EFFECT: Record<SeasonName, ScreenEffect | null> = {
  winter: 'snow',
  spring: 'blossom',
  summer: null,
  monsoon: 'rain',
  autumn: 'leaves'
}

/** What moves over the screen while a reminder is up. `sky` is the real weather, when it is known. */
export function effectFor({ name, festival }: Season, sky?: WeatherKind): ScreenEffect | null {
  if (festival) return FESTIVAL_EFFECT[festival] ?? 'snow'
  if (sky === 'rain' || sky === 'storm') return sky
  if (sky === 'snow') return 'snow'
  // No rain on the screen while the sun is out.
  if (sky && name === 'monsoon') return null
  return SEASON_EFFECT[name]
}

/** The year being welcomed: on 31 December it is the next one. */
export function newYear(now = new Date()): number {
  return now.getFullYear() + (now.getMonth() === 11 ? 1 : 0)
}

const WINTER_MESSAGES: Record<string, string> = {
  water: 'Time for some warm water.',
  movement: 'Stand up and warm up.',
  walk: 'A short walk will warm you up.',
  stretch: 'Stretch those cold shoulders.'
}

function greeting({ festival, title }: Season): string | null {
  if (festival === 'christmas') return 'Ho ho ho!'
  if (festival === 'new-year') return 'Happy New Year!'
  return title ? `${title}!` : null
}

/** A message the user wrote is never replaced. */
export function seasonalMessage(reminder: Pick<Reminder, 'id' | 'message'>, season: Season): string {
  const original = DEFAULT_REMINDERS.find((item) => item.id === reminder.id)?.message
  if (reminder.message !== original) return reminder.message
  const text = (season.winter && WINTER_MESSAGES[reminder.id]) || reminder.message
  return [greeting(season), text].filter(Boolean).join(' ')
}
