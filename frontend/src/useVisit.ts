import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_REMINDERS } from '@shared/defaults'

const IDS = ['water', 'stretch', 'eyes'] as const
const HABITS = IDS.map((id) => DEFAULT_REMINDERS.find((reminder) => reminder.id === id)!)

const SETTLE_MS = 500
const CHEER_MS = 2200
const AWAY_MS = 4000

type Phase = 'loading' | 'entering' | 'settling' | 'reminding' | 'cheering' | 'leaving' | 'away'

/** The app's reminder loop: walk in, remind, walk off, come back with the next habit. */
export function useVisit() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const after = (ms: number, next: () => void) => {
      const timer = setTimeout(next, ms)
      return () => clearTimeout(timer)
    }
    if (phase === 'settling') return after(SETTLE_MS, () => setPhase('reminding'))
    if (phase === 'cheering') return after(CHEER_MS, () => setPhase('leaving'))
    if (phase === 'away') {
      return after(AWAY_MS, () => {
        setIndex((current) => (current + 1) % HABITS.length)
        setPhase('entering')
      })
    }
  }, [phase])

  const ready = useCallback(() => setPhase((current) => (current === 'loading' ? 'entering' : current)), [])
  const walked = useCallback(
    () => setPhase((current) => (current === 'entering' ? 'settling' : current === 'leaving' ? 'away' : current)),
    []
  )
  const done = (): void => setPhase('cheering')
  const later = (): void => setPhase('leaving')

  return { phase, habit: HABITS[index], ready, walked, done, later }
}

export type Visit = ReturnType<typeof useVisit>
