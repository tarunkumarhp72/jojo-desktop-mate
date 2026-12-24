import type { AppSettings, FestivalTheme, Season } from '@shared/types'

/** Pictures of the avatars in what they wear that day. */
const DRESSED: Partial<Record<FestivalTheme, string>> = {
  christmas: 'winter',
  'new-year': 'new-year',
  lohri: 'lohri',
  sankranti: 'winter',
  'republic-day': 'republic-day',
  'independence-day': 'independence-day',
  diwali: 'diwali'
}

/** The chosen avatar's face, dressed for the season. */
export function faceFor(settings: AppSettings, season?: Season): string {
  if (settings.modelSource !== 'bundled') return './faces/custom.png'
  const dressed = season && settings.festiveAvatar ? (season.festival ? DRESSED[season.festival] : season.winter && 'winter') : null
  return `./faces/${dressed ? `${dressed}/` : ''}${settings.avatarChoice}.webp`
}
