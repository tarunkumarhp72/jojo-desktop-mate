import { useCallback, useEffect, useRef, useState } from 'react'
import type { GoogleEvent } from '@shared/types'
import { bridge } from './bridge'
import { cleanIpcError } from '../settings/ui'

const EVERY_MS = 5 * 60_000
/** Coming back to the window looks again, but not on every quick switch. */
const REST_MS = 30_000

/** The user's Google events between two days, read again while the page is open. Empty without an account. */
export function useGoogleEvents(
  email: string | null,
  from: string,
  to: string
): { events: GoogleEvent[]; error: string | null; reload: () => void } {
  const [events, setEvents] = useState<GoogleEvent[]>([])
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)
  const readAt = useRef(0)

  const reload = useCallback(() => {
    const turn = ++latest.current
    if (!email) {
      setEvents([])
      setError(null)
      return
    }
    readAt.current = Date.now()
    bridge.calendar.googleEvents(from, to).then(
      (next) => {
        if (turn !== latest.current) return
        setEvents(next)
        setError(null)
      },
      (err) => {
        if (turn === latest.current) setError(cleanIpcError(err))
      }
    )
  }, [email, from, to])

  useEffect(() => {
    reload()
    const id = window.setInterval(reload, EVERY_MS)
    const onFocus = (): void => {
      if (Date.now() - readAt.current > REST_MS) reload()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      latest.current++
      window.clearInterval(id)
      window.removeEventListener('focus', onFocus)
    }
  }, [reload])

  return { events, error, reload }
}
