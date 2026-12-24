import { useEffect, useState } from 'react'
import type { WeatherState } from '@shared/types'
import { bridge } from './bridge'

/** The weather where the user is, kept up to date by the main process. */
export function useWeather(): WeatherState {
  const [state, setState] = useState<WeatherState>({ status: 'off', weather: null, roughKm: null })
  useEffect(() => {
    void bridge.weather.get().then(setState)
    return bridge.weather.onChange(setState)
  }, [])
  return state
}
