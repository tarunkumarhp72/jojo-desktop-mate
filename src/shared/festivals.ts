import type { Festival } from './types'
import { BUNDLED_FESTIVALS } from './festivals-data'

/** Google's public "Holidays in India" calendar: free, no key, no sign-in. */
export const FESTIVAL_FEED =
  'https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics'

/** Spellings people here know better than the feed's. */
const NAMES: Record<string, string> = {
  'Ramzan Id': 'Eid al-Fitr',
  Bakrid: 'Bakrid (Eid al-Adha)',
  'Diwali/Deepavali': 'Diwali',
  'Holika Dahana': 'Holika Dahan',
  'Karaka Chaturthi': 'Karwa Chauth',
  'Naraka Chaturdasi': 'Choti Diwali',
  'Bhai Duj': 'Bhai Dooj',
  'Mahatma Gandhi Jayanti': 'Gandhi Jayanti',
  'Chhat Puja (Pratihar Sashthi/Surya Sashthi)': 'Chhath Puja',
  'Maha Shivaratri': 'Maha Shivratri',
  'Rama Navami': 'Ram Navami'
}
/** The same festival listed a second time. */
const SKIP = new Set(['Janmashtami (Smarta)'])

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return dateKey(new Date(y, m - 1, d + days))
}

/** Local YYYY-MM-DD. */
export function dateKey(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

/** Days the feed leaves out or has wrong, counted from one it has right. */
const FROM_ANOTHER: { name: string; from: string; days: number }[] = [
  { name: 'Lohri', from: 'Makar Sankranti', days: -1 },
  // The feed puts the bonfire on the day of the colours; it is lit the evening before.
  { name: 'Holika Dahan', from: 'Holi', days: -1 },
  { name: 'Dhanteras', from: 'Diwali', days: -2 }
]

function complete(feed: Festival[]): Festival[] {
  const list = feed.filter((item) => item.name !== 'Holika Dahan')
  const missing = FROM_ANOTHER.flatMap(({ name, from, days }) => {
    const years = new Set(list.filter((item) => item.name === name).map((item) => item.date.slice(0, 4)))
    return list
      .filter((item) => item.name === from && !years.has(item.date.slice(0, 4)))
      .map((item) => ({ date: addDays(item.date, days), name, holiday: false, tentative: false }))
  })
  return [...list, ...missing].sort((a, b) => a.date.localeCompare(b.date) || Number(b.holiday) - Number(a.holiday))
}

export function festivalsFromIcs(ics: string): Festival[] {
  // Long lines are folded: a line break followed by a space.
  const text = ics.replace(/\r?\n[ \t]/g, '')
  const list: Festival[] = []
  const seen = new Set<string>()
  for (const block of text.split('BEGIN:VEVENT').slice(1)) {
    const field = (name: string): string => new RegExp(`^${name}[^:\\r\\n]*:(.*)$`, 'm').exec(block)?.[1].trim() ?? ''
    const day = /^(\d{4})(\d{2})(\d{2})/.exec(field('DTSTART'))
    const title = field('SUMMARY').replace(/\\([,;\\])/g, '$1')
    if (!day || !title) continue
    const plain = title.replace(/\s*\(tentative\)$/i, '')
    const name = (NAMES[plain] ?? plain).slice(0, 80)
    const date = `${day[1]}-${day[2]}-${day[3]}`
    if (SKIP.has(plain) || seen.has(date + name)) continue
    seen.add(date + name)
    list.push({ date, name, holiday: field('DESCRIPTION').startsWith('Public holiday'), tentative: plain !== title })
  }
  return complete(list)
}

/** The list that ships with jojo, for a PC that has never been online. */
export function bundledFestivals(): Festival[] {
  return complete(
    BUNDLED_FESTIVALS.trim()
      .split('\n')
      .map((line) => {
        const [date, flags, name] = line.split('|')
        return { date, name, holiday: flags.includes('h'), tentative: flags.includes('t') }
      })
  )
}
