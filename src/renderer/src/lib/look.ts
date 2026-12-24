import type { FestivalTheme, Season, SeasonName, WeatherKind } from '@shared/types'

/** What a reminder is decorated for: a festival, or the season. */
export type BarLook = SeasonName | FestivalTheme

/** Rain outside is rain on the reminder too, whatever the month. */
export function lookOf(season: Season, sky: WeatherKind | undefined): BarLook {
  return season.festival ?? (sky === 'rain' || sky === 'storm' ? 'monsoon' : season.name)
}
