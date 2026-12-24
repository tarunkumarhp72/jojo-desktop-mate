import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, ReminderFire } from '@shared/types'
import { bridge } from '../lib/bridge'
import { playChime } from '../lib/audio'
import { hush, speak } from '../lib/speech'
import { PRAISE, isTimedExercise } from '../avatar/useAvatarEngine'

/** closed → small → open → (counting) → note → small → closed */
export type BarPhase = 'closed' | 'small' | 'open' | 'counting' | 'note'

export interface TopBar {
  settings: AppSettings | null
  phase: BarPhase
  fire: ReminderFire | null
  label: string
  remaining: number
  note: string
  timed: boolean
  primary: () => void
  later: () => void
  skip: () => void
}

const GROW_MS = 90
const SHRINK_MS = 420
const NOTE_MS = 1500
/** Nothing should stay on screen forever if the user walked away. */
const UNANSWERED_MS = 75_000

export function useTopBar(): TopBar {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [phase, setPhase] = useState<BarPhase>('closed')
  const [fire, setFire] = useState<ReminderFire | null>(null)
  const [label, setLabel] = useState('')
  const [remaining, setRemaining] = useState(0)
  const [note, setNote] = useState('')

  const settingsRef = useRef<AppSettings | null>(null)
  const fireRef = useRef<ReminderFire | null>(null)
  /** Samples shown from Settings are never written to the history. */
  const sampleRef = useRef(false)
  const timers = useRef<number[]>([])

  const after = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])
  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }, [])

  useEffect(() => {
    const sync = (next: AppSettings): void => {
      settingsRef.current = next
      setSettings(next)
    }
    void bridge.settings.get().then(sync)
    return bridge.settings.onChange(sync)
  }, [])

  const acknowledge = useCallback((action: 'completed' | 'snoozed' | 'dismissed') => {
    const current = fireRef.current
    fireRef.current = null
    if (current && !sampleRef.current) void bridge.reminders.acknowledge({ reminderId: current.reminderId, action })
  }, [])

  /** Shrink to the small capsule, then let it fold away; the window hides once that animation ends. */
  const close = useCallback(
    (delay: number) => {
      after(delay, () => setPhase('small'))
      after(delay + SHRINK_MS, () => setPhase('closed'))
    },
    [after]
  )

  const finish = useCallback(
    (action: 'completed' | 'snoozed', message: string) => {
      clearTimers()
      hush()
      acknowledge(action)
      setNote(message)
      setPhase('note')
      if (action === 'completed' && settingsRef.current?.soundEnabled) playChime('success')
      close(NOTE_MS)
    },
    [acknowledge, clearTimers, close]
  )

  const complete = useCallback(() => {
    const current = fireRef.current
    if (current?.shiftEnd) {
      finish('completed', current.shiftEnd.goodbye)
      return
    }
    if (current?.event) {
      clearTimers()
      hush()
      acknowledge('completed')
      close(0)
      return
    }
    finish('completed', current ? PRAISE[current.reminderId] ?? 'Nicely done.' : 'Nicely done.')
  }, [finish, acknowledge, clearTimers, close])

  const show = useCallback(
    (next: ReminderFire, sample: boolean) => {
      clearTimers()
      hush()
      fireRef.current = next
      sampleRef.current = sample
      setFire(next)
      setRemaining(next.durationSeconds)
      setLabel(next.event?.label ?? '')
      if (!next.event) void bridge.reminders.list().then((list) => {
        if (fireRef.current === next) setLabel(list.find((item) => item.id === next.reminderId)?.label ?? '')
      })
      setPhase('small')
      after(GROW_MS, () => setPhase('open'))
      if (sample) return
      if (settingsRef.current?.soundEnabled) playChime('reminder')
      if (settingsRef.current?.voiceEnabled) speak(next.message)
      after(UNANSWERED_MS, () => {
        if (fireRef.current !== next) return
        acknowledge('dismissed')
        close(0)
      })
    },
    [acknowledge, after, clearTimers, close]
  )

  useEffect(() => {
    const offFire = bridge.reminders.onFire((next) => show(next, false))
    const offSample = bridge.topBar.onPreview((next) => show(next, true))
    return () => {
      offFire()
      offSample()
      clearTimers()
      hush()
    }
  }, [show, clearTimers])

  // Count down a timed break, then log it.
  useEffect(() => {
    if (phase !== 'counting') return
    if (remaining <= 0) {
      complete()
      return
    }
    const id = window.setTimeout(() => setRemaining((value) => value - 1), 1000)
    return () => window.clearTimeout(id)
  }, [phase, remaining, complete])

  const timed = fire ? isTimedExercise(fire) : false

  const primary = useCallback(() => {
    if (phase === 'open' && timed && fire) {
      setRemaining(fire.durationSeconds)
      setPhase('counting')
      return
    }
    complete()
  }, [phase, timed, fire, complete])

  const later = useCallback(() => {
    if (fireRef.current?.shiftEnd) return finish('snoozed', 'OK, 30 more minutes.')
    const minutes = settingsRef.current?.snoozeMinutes ?? 10
    finish('snoozed', `OK, in ${minutes} min.`)
  }, [finish])

  const skip = useCallback(() => {
    clearTimers()
    hush()
    acknowledge('dismissed')
    close(0)
  }, [acknowledge, clearTimers, close])

  return { settings, phase, fire, label, remaining, note, timed, primary, later, skip }
}
