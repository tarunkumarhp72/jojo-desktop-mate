import { useState, type FormEvent } from 'react'
import type { AppSettings, Place, Weather, WeatherState } from '@shared/types'
import { bridge } from '../lib/bridge'
import { Moon, Sun } from './Seasons'
import { Button, Row, TextField, Toggle, cleanIpcError } from './ui'
import type { DeskData } from './useDeskData'

const CLOUD = 'M14 37a9 9 0 0 1 1.5-17.8 13 13 0 0 1 24.5-1.2A9.7 9.7 0 0 1 38 37Z'

/** A small picture of the sky. */
export function WeatherIcon({ weather, className }: { weather: Pick<Weather, 'kind' | 'day'>; className: string }) {
  const { kind, day } = weather
  const covered = kind !== 'clear'
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {(kind === 'clear' || kind === 'cloudy') &&
        (day ? (
          <g transform={covered ? 'translate(9 -7) scale(0.8)' : undefined}>
            <Sun x={24} y={24} size={0.72} />
          </g>
        ) : (
          <g transform={covered ? 'translate(30 15) scale(0.62)' : 'translate(24 24) scale(0.92)'}>
            <Moon size={0.72} />
          </g>
        ))}
      {covered && kind !== 'fog' && (
        <path d={CLOUD} transform="translate(0 -3)" fill={kind === 'cloudy' ? '#dbe4ee' : '#a9b8c9'} stroke="#8798ab" strokeWidth="1.2" />
      )}
      {(kind === 'rain' || kind === 'storm') && (
        <path d="M17 37l-2.5 6M26 37l-2.5 6M35 37l-2.5 6" stroke="#3b8fe0" strokeWidth="2.6" strokeLinecap="round" />
      )}
      {kind === 'storm' && <path d="M27 24l-7 10h5l-2 9 8-12h-5l3-7Z" fill="#fbbf24" stroke="#d98a06" strokeWidth="1" />}
      {kind === 'snow' && [15, 24, 33].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 43 : 39} r="2.2" fill="#8fc0ea" />)}
      {kind === 'fog' && (
        <path d="M10 15h24M6 22h32M12 29h30M8 36h26" stroke="#9aa9ba" strokeWidth="3.2" strokeLinecap="round" />
      )}
    </svg>
  )
}

/** Windows can tell where the PC is; on Linux the user types a city. */
const ON_LINUX = bridge.app.platform === 'linux'

/** Temperature and sky, in the free half of the first card. */
export function WeatherBlock({ state }: { state: WeatherState }) {
  const { status, weather, roughKm } = state
  if (status === 'off') return null
  if (!weather) {
    return (
      <div className="min-w-[170px] text-left sm:text-right">
        <p className="text-[length:var(--fs-hint)] text-sand-500">
          {status === 'blocked'
            ? ON_LINUX
              ? 'Choose your city in General.'
              : 'Location is off in Windows.'
            : status === 'offline'
              ? 'No weather right now. Trying again soon.'
              : 'Looking up your weather…'}
        </p>
        {status === 'blocked' && !ON_LINUX && (
          <Button size="sm" className="mt-2" onClick={() => bridge.weather.openSettings()}>
            Turn it on
          </Button>
        )}
      </div>
    )
  }
  return (
    <div className="@container min-w-0 max-w-[270px] flex-1 basis-[116px]" role="group" aria-label="Weather">
    {/* Narrow: only what matters. */}
    <div className="flex items-center gap-2 @[200px]:gap-3">
      <WeatherIcon weather={weather} className="h-9 w-9 shrink-0 @[200px]:h-14 @[200px]:w-14" />
      <div className="min-w-0">
        <p className="flex items-baseline gap-2 whitespace-nowrap">
          <span className="font-display text-[20px] font-semibold leading-none @[200px]:text-[26px] tabular-nums text-sand-100">
            {weather.temperature}°C
          </span>
          <span className="hidden text-[length:var(--fs-body)] font-medium text-sand-200 @[200px]:inline">{weather.text}</span>
        </p>
        <p className="mt-1 truncate text-[length:var(--fs-hint)] font-medium text-sand-200 @[200px]:hidden">{weather.text}</p>
        <p className="mt-0.5 truncate @[200px]:mt-1.5 text-[length:var(--fs-hint)] text-sand-300" title={weather.place}>
          {roughKm ? `Near ${weather.place}` : weather.place}
        </p>
        <p className="mt-0.5 hidden whitespace-nowrap text-[length:var(--fs-micro)] text-sand-500 @[200px]:block">
          {weather.soon ?? `Feels like ${weather.feelsLike}° · Humidity ${weather.humidity}%`}
        </p>
      </div>
    </div>
    </div>
  )
}

function statusText({ status, weather, roughKm }: WeatherState, chosen: Place | null): string {
  if (status === 'blocked' && ON_LINUX) return 'Type your city below to see its weather.'
  if (status === 'blocked') return 'Location is off in Windows. Turn it on there, or type your city below.'
  if (status === 'offline') return 'The weather could not be fetched. jojo keeps trying.'
  if (!weather) return 'Looking up your weather…'
  if (chosen) return `Showing the weather for ${chosen.name}. ${source(weather)}`
  if (roughKm) {
    return `This PC only knows roughly where it is (within ${roughKm} km), so this may be another city. Type yours below.`
  }
  return `Using this PC's location: ${weather.place}. ${source(weather)}`
}

function source({ station, at }: Weather): string {
  const clock = (ms: number): string => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return station
    ? `Measured at ${station.name} airport, ${station.km} km away, at ${clock(station.at)}.`
    : `From the forecast, updated ${clock(at)}.`
}

/** The switch in General, with a way to choose the place by hand. */
export function WeatherRows({ data, settings, state }: { data: DeskData; settings: AppSettings; state: WeatherState }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Place[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const search = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (query.trim().length < 2) return
    setBusy(true)
    setError(null)
    try {
      setFound(await bridge.weather.search(query))
    } catch (err) {
      setFound(null)
      setError(cleanIpcError(err))
    }
    setBusy(false)
  }
  const choose = (weatherPlace: Place | null): void => {
    setFound(null)
    setQuery('')
    void data.updateSettings({ weatherPlace })
  }

  return (
    <>
      <Row
        title="Weather"
        hint={`Show the temperature on the dashboard and let the real sky change the theme. ${ON_LINUX ? 'Choose a city first.' : "Uses this PC's location, to about 1 km."}`}
      >
        <Toggle
          checked={settings.weatherEnabled}
          label="Weather"
          onChange={(weatherEnabled) => void data.updateSettings({ weatherEnabled })}
        />
      </Row>
      {settings.weatherEnabled && (
        <div className="space-y-3 px-5 pb-4">
          <p aria-live="polite" className="text-[length:var(--fs-hint)] text-sand-300">
            {statusText(state, settings.weatherPlace)}
          </p>
          {state.status === 'blocked' && !ON_LINUX && (
            <Button size="sm" onClick={() => bridge.weather.openSettings()}>
              Open Windows location settings
            </Button>
          )}
          <form onSubmit={(event) => void search(event)} className="flex max-w-[420px] items-center gap-2">
            <div className="min-w-0 flex-1">
              <TextField value={query} onChange={setQuery} placeholder="Type your city" />
            </div>
            <Button size="sm" type="submit" disabled={busy || query.trim().length < 2}>
              {busy ? 'Searching…' : 'Search'}
            </Button>
            {settings.weatherPlace && !ON_LINUX && (
              <Button size="sm" onClick={() => choose(null)}>
                Use my location
              </Button>
            )}
          </form>
          {error && (
            <p role="alert" className="text-[length:var(--fs-hint)] text-red-500">
              {error}
            </p>
          )}
          {found && (
            <div className="flex flex-wrap gap-2">
              {found.length === 0 && (
                <p className="text-[length:var(--fs-hint)] text-sand-500">No place in India with that name.</p>
              )}
              {found.map((place) => (
                <Button key={`${place.latitude},${place.longitude}`} size="sm" onClick={() => choose(place)}>
                  {place.name}
                </Button>
              ))}
            </div>
          )}
          <p className="text-[length:var(--fs-micro)] text-sand-500">
            Airport reports from aviationweather.gov, forecast by Open-Meteo.com (CC BY 4.0). Place names © OpenStreetMap contributors.
          </p>
        </div>
      )}
    </>
  )
}
