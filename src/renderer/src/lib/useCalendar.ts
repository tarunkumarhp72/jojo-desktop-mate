import { useEffect, useState } from 'react'
import type { CalendarState, Season } from '@shared/types'
import { bridge } from './bridge'

const PLAIN: Season = { name: 'summer', winter: false, festival: null }

/** Events, festivals and today's look, kept up to date by the main process. */
export function useCalendar(): { calendar: CalendarState | null; season: Season } {
  const [calendar, setCalendar] = useState<CalendarState | null>(null)
  useEffect(() => {
    void bridge.calendar.get().then(setCalendar)
    return bridge.calendar.onChange(setCalendar)
  }, [])
  return { calendar, season: calendar?.season ?? PLAIN }
}
