import type { Place, Weather, WeatherKind } from './types'

/** Open-Meteo: free, no key, for apps without ads or subscriptions. Asks to be named. */
const FORECAST = 'https://api.open-meteo.com/v1/forecast'
/** Airport weather reports (METAR), measured every half hour: free, no key. */
const STATIONS = 'https://aviationweather.gov/api/data/metar'
const PLACES = 'https://geocoding-api.open-meteo.com/v1/search'
/** OpenStreetMap's own place names; one request when the place changes. */
const REVERSE = 'https://nominatim.openstreetmap.org/reverse'

/** About a kilometre: enough for the weather, and all that ever leaves the PC. */
export const rounded = (degrees: number): number => Math.round(degrees * 100) / 100

export function forecastUrl({ latitude, longitude }: Pick<Place, 'latitude' | 'longitude'>): string {
  const query = new URLSearchParams({
    latitude: String(rounded(latitude)),
    longitude: String(rounded(longitude)),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code',
    hourly: 'weather_code,precipitation_probability',
    forecast_hours: '8',
    timeformat: 'unixtime',
    timezone: 'auto'
  })
  return `${FORECAST}?${query}`
}

/** Reports from airports in a box of about 45 km each way. */
export function stationsUrl({ latitude, longitude }: Pick<Place, 'latitude' | 'longitude'>): string {
  const [lat, lon] = [rounded(latitude), rounded(longitude)]
  const box = [lat - 0.42, lon - 0.46, lat + 0.42, lon + 0.46].map((value) => value.toFixed(2)).join()
  return `${STATIONS}?${new URLSearchParams({ bbox: box, format: 'json' })}`
}

export function placesUrl(name: string): string {
  return `${PLACES}?${new URLSearchParams({ name, count: '6', countryCode: 'IN', language: 'en' })}`
}

export function reverseUrl({ latitude, longitude }: Pick<Place, 'latitude' | 'longitude'>): string {
  const query = new URLSearchParams({
    lat: String(rounded(latitude)),
    lon: String(rounded(longitude)),
    zoom: '14',
    format: 'jsonv2',
    'accept-language': 'en'
  })
  return `${REVERSE}?${query}`
}

/** WMO weather codes, as Open-Meteo sends them. */
export function describe(code: number, day: boolean): { kind: WeatherKind; text: string } {
  if (code <= 1) return { kind: 'clear', text: day ? 'Sunny' : 'Clear night' }
  if (code === 2) return { kind: 'cloudy', text: 'Partly cloudy' }
  if (code === 3) return { kind: 'cloudy', text: 'Cloudy' }
  if (code === 45 || code === 48) return { kind: 'fog', text: 'Foggy' }
  if (code >= 51 && code <= 57) return { kind: 'rain', text: 'Drizzle' }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { kind: 'snow', text: 'Snow' }
  if (code >= 95) return { kind: 'storm', text: 'Thunderstorm' }
  if (code === 61 || code === 80) return { kind: 'rain', text: 'Light rain' }
  if (code === 65 || code === 82) return { kind: 'rain', text: 'Heavy rain' }
  return { kind: 'rain', text: 'Rain' }
}

/** Older reports are left alone. */
const REPORT_FOR_MS = 100 * 60_000
const STATION_KM = 45

export interface Report {
  kind: WeatherKind
  text: string
  temperature: number
  humidity: number | null
  station: { name: string; km: number; at: number }
}

/** What an airport observer or sensor saw: "+TSRA", "FG", "HZ" and the cloud cover. */
export function describeReport(codes: string, cover: string, miles: number | null, day: boolean): { kind: WeatherKind; text: string } {
  // "VC" is only in the neighbourhood.
  const seen = codes.split(/\s+/).filter((code) => code && !code.startsWith('VC'))
  const has = (pattern: RegExp): string | undefined => seen.find((code) => pattern.test(code))
  if (has(/TS/)) return { kind: 'storm', text: 'Thunderstorm' }
  if (has(/SN|SG|PL|GS/)) return { kind: 'snow', text: 'Snow' }
  const rain = has(/RA/)
  if (rain) return { kind: 'rain', text: rain.startsWith('-') ? 'Light rain' : rain.startsWith('+') ? 'Heavy rain' : 'Rain' }
  if (has(/DZ/)) return { kind: 'rain', text: 'Drizzle' }
  if (has(/FG/)) return { kind: 'fog', text: 'Foggy' }
  const hazy = has(/HZ|FU/) ? 'Hazy' : has(/BR/) ? 'Misty' : has(/DU|SA|DS|SS|PO/) ? 'Dusty' : null
  if (hazy && ((miles !== null && miles < 1) || cover === 'OVX')) return { kind: 'fog', text: hazy }
  const kind = /SCT|BKN|OVC|OVX/.test(cover) ? 'cloudy' : 'clear'
  if (hazy) return { kind, text: hazy }
  if (kind === 'cloudy') return { kind, text: cover === 'SCT' ? 'Partly cloudy' : 'Cloudy' }
  return { kind, text: day ? 'Sunny' : 'Clear night' }
}

function kmBetween(a: Pick<Place, 'latitude' | 'longitude'>, latitude: number, longitude: number): number {
  const east = (longitude - a.longitude) * Math.cos((a.latitude * Math.PI) / 180)
  return Math.hypot(latitude - a.latitude, east) * 111.2
}

/** The nearest fresh report, or null when no airport is close enough. */
export function reportFrom(answer: unknown, spot: Pick<Place, 'latitude' | 'longitude'>, day: boolean, now: number): Report | null {
  const near = (Array.isArray(answer) ? (answer as Record<string, unknown>[]) : [])
    .flatMap((item) => {
      const { lat, lon, temp, obsTime } = item
      if ([lat, lon, temp, obsTime].some((value) => typeof value !== 'number')) return []
      return [{ item, km: kmBetween(spot, lat as number, lon as number), at: (obsTime as number) * 1000 }]
    })
    .filter(({ km, at }) => km <= STATION_KM && now - at < REPORT_FOR_MS)
    .sort((a, b) => a.km - b.km)[0]
  if (!near) return null
  const { item, km, at } = near
  const temperature = item.temp as number
  const dew = typeof item.dewp === 'number' ? item.dewp : null
  // "6+" miles is as far as anyone looks.
  const miles = Number.parseFloat(String(item.visib ?? ''))
  // Magnus: how much of the water it could hold the air holds.
  const vapour = (degrees: number): number => Math.exp((17.625 * degrees) / (243.04 + degrees))
  return {
    ...describeReport(String(item.wxString ?? ''), String(item.cover ?? ''), Number.isFinite(miles) ? miles : null, day),
    temperature,
    humidity: dew === null ? null : Math.min(100, Math.round((100 * vapour(dew)) / vapour(temperature))),
    // "New Delhi/Gandhi Intl, DL, IN"
    station: { name: String(item.name ?? item.icaoId ?? 'airport').split(/[/,]/)[0].replace(/\s+(Intl|Arpt|Airport)$/i, '').trim().slice(0, 40), km: Math.round(km), at }
  }
}

/** The first hour that will probably be wet, when it is dry now. */
function rainSoon(answer: unknown, kind: WeatherKind, now: number): string | null {
  if (kind === 'rain' || kind === 'storm') return null
  const hourly = (answer as { hourly?: Record<string, unknown> })?.hourly ?? {}
  const [times, codes, chances] = ['time', 'weather_code', 'precipitation_probability'].map((name) =>
    Array.isArray(hourly[name]) ? (hourly[name] as number[]) : []
  )
  const hour = times.findIndex((time, i) => time * 1000 > now && codes[i] >= 51 && (chances[i] ?? 0) >= 50)
  if (hour < 0) return null
  const clock = new Date(times[hour] * 1000).toLocaleTimeString([], { hour: 'numeric' })
  return `${codes[hour] >= 95 ? 'Thunderstorm' : 'Rain'} likely around ${clock}`
}

/** The forecast's idea of now, corrected by an airport's own measurement when there is one. Throws when the answer is not a forecast. */
export function weatherFrom(
  answer: unknown,
  place: string,
  at: number,
  measured?: (day: boolean) => Report | null
): Weather {
  const now = (answer as { current?: Record<string, unknown> })?.current ?? {}
  const number = (name: string): number => {
    const value = now[name]
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`The forecast has no ${name}`)
    return value
  }
  const day = number('is_day') === 1
  const report = measured?.(day) ?? null
  const sky = report ?? describe(number('weather_code'), day)
  const temperature = report?.temperature ?? number('temperature_2m')
  return {
    kind: sky.kind,
    text: sky.text,
    temperature: Math.round(temperature),
    // The same difference as in the forecast: wind and sun are not in the report.
    feelsLike: Math.round(temperature + number('apparent_temperature') - number('temperature_2m')),
    humidity: report?.humidity ?? Math.round(number('relative_humidity_2m')),
    day,
    place,
    at,
    station: report?.station ?? null,
    soon: rainSoon(answer, sky.kind, at)
  }
}

export function placesFrom(answer: unknown): Place[] {
  const results = (answer as { results?: Record<string, unknown>[] })?.results ?? []
  return results.flatMap(({ name, admin2, admin1, latitude, longitude }) => {
    if (typeof name !== 'string' || typeof latitude !== 'number' || typeof longitude !== 'number') return []
    const area = [admin2, admin1].filter((item): item is string => typeof item === 'string' && item !== name)
    return [{ name: [name, area.at(-1)].filter(Boolean).join(', ').slice(0, 80), latitude, longitude }]
  })
}

/** "Karol Bagh, New Delhi" from OpenStreetMap's address. */
export function placeName(answer: unknown): string | null {
  const address = (answer as { address?: Record<string, string> })?.address ?? {}
  const first = (...names: string[]): string | undefined => names.map((name) => address[name]).find(Boolean)
  const area = first('suburb', 'neighbourhood', 'quarter', 'village', 'town', 'city_district')
  const city = first('city', 'town', 'municipality', 'county', 'state_district')
  const parts = [...new Set([area, city].filter((item): item is string => Boolean(item)))]
  return parts.join(', ').slice(0, 80) || address.state || null
}
