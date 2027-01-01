import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, AvatarState, ReminderFire, ReminderId, WalkMotion } from '@shared/types'
import { bridge } from '../lib/bridge'
import { playChime } from '../lib/audio'
import { hush, speak } from '../lib/speech'
import type { BubbleModel } from './bubble'

interface ActiveReminder {
  fire: ReminderFire
  phase: 'prompt' | 'counting'
  remaining: number
}

/** How long a preview from Settings stays on screen: an animation, and one with a message. */
const PREVIEW_MS = 4000
const PREVIEW_MESSAGE_MS = 12_000
/** The goodbye goes by itself after a while, and gets a last wave. */
const SHIFT_END_MS = 25_000
const GOODBYE_MS = 2200

export const PRAISE: Record<ReminderId, string> = {
  water: 'Nice, well hydrated.',
  movement: 'Good. Move around a bit.',
  walk: 'Enjoy the walk.',
  stretch: 'Feels better, right?',
  eyes: 'Good. Blink a few times.',
  posture: 'Looking good.'
}

/** Reminders where the duration is the actual exercise, so we run a timer. */
export function isTimedExercise(fire: ReminderFire): boolean {
  if (fire.durationSeconds > 90) return false
  return fire.reminderId === 'eyes' || fire.reminderId === 'stretch' || fire.reminderId === 'movement' || fire.reminderId === 'posture'
}

/** A walk with the moment it began, on the clock of performance.now(). */
export interface ActiveWalk extends WalkMotion {
  startedAt: number
}

export interface AvatarEngine {
  settings: AppSettings | null
  state: AvatarState
  bubble: BubbleModel | null
  walkingDirection: 'left' | 'right'
  /** Santa's sleigh is out instead of the avatar. */
  santa: boolean
  /** The walk across the screen that is under way. */
  walk: ActiveWalk | null
  /** The shift is over: the avatar has its laptop bag. */
  goingHome: boolean
  /** On the way in or out, not standing with a reminder. */
  travelling: 'enter' | 'exit' | null
  activeId: ReminderId | null
  mode: 'hidden' | 'bubble' | 'plain'
  primary: () => void
  defer: () => void
  dismiss: () => void
  canCountDown: boolean
}

export function useAvatarEngine(): AvatarEngine {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [state, setState] = useState<AvatarState>('idle')
  const [bubble, setBubble] = useState<BubbleModel | null>(null)
  const [walkingDirection, setWalkingDirection] = useState<'left' | 'right'>('right')
  const [santa, setSanta] = useState(false)
  const [travelling, setTravelling] = useState<'enter' | 'exit' | null>(null)
  const [walk, setWalk] = useState<ActiveWalk | null>(null)
  const [goingHome, setGoingHome] = useState(false)
  const [active, setActive] = useState<ActiveReminder | null>(null)
  const [mode, setMode] = useState<'hidden' | 'bubble' | 'plain'>('bubble')

  const settingsRef = useRef<AppSettings | null>(null)
  const activeRef = useRef<ActiveReminder | null>(null)
  const timers = useRef<Set<number>>(new Set())

  const syncSettings = useCallback((next: AppSettings) => {
    settingsRef.current = next
    setSettings(next)
    setMode(next.showBubble ? 'bubble' : 'plain')
  }, [])

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
    return id
  }, [])

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current.clear()
  }, [])

  const updateActive = useCallback((next: ActiveReminder | null) => {
    activeRef.current = next
    setActive(next)
  }, [])

  /** The animation preview from Settings that is playing, if any. */
  const previewRef = useRef<{ autoHide: boolean } | null>(null)

  const endPreview = useCallback(() => {
    const preview = previewRef.current
    previewRef.current = null
    if (!preview) return
    setState('idle')
    if (preview.autoHide) bridge.app.hideAvatar()
  }, [])

  useEffect(() => {
    void bridge.settings.get().then(syncSettings)
    const off = bridge.settings.onChange(syncSettings)
    return () => {
      off()
      clearTimers()
      hush()
    }
  }, [syncSettings, clearTimers])

  const complete = useCallback(() => {
    clearTimers()
    const current = activeRef.current
    updateActive(null)
    if (current) {
      void bridge.reminders.acknowledge({ reminderId: current.fire.reminderId, action: 'completed' })
    }
    if (current?.fire.shiftEnd) {
      hush()
      setState('waving')
      setBubble({ kind: 'note', tone: 'celebrate', message: current.fire.shiftEnd.goodbye })
      later(() => bridge.avatar.leave(), GOODBYE_MS)
      return
    }
    // A meeting is not a break: no praise, the user has somewhere to be.
    if (current?.fire.event) {
      hush()
      void bridge.avatar.leave()
      return
    }
    setState('happy')
    setBubble({
      kind: 'note',
      tone: 'celebrate',
      message: (current && PRAISE[current.fire.reminderId]) || 'Nicely done.'
    })
    if (settingsRef.current?.soundEnabled) playChime('success')
    later(() => {
      void bridge.avatar.leave()
    }, 1400)
  }, [clearTimers, updateActive, later])

  const defer = useCallback(() => {
    clearTimers()
    hush()
    const current = activeRef.current
    updateActive(null)
    if (current) {
      void bridge.reminders.acknowledge({ reminderId: current.fire.reminderId, action: 'snoozed' })
    }
    const minutes = current?.fire.shiftEnd ? 30 : (settingsRef.current?.snoozeMinutes ?? 10)
    setState(current?.fire.shiftEnd ? 'happy' : 'thinking')
    setBubble({
      kind: 'note',
      tone: 'snooze',
      message: current?.fire.shiftEnd ? `OK, ${minutes} more minutes.` : `OK, in ${minutes} min.`
    })
    later(() => {
      void bridge.avatar.leave()
    }, 1200)
  }, [clearTimers, updateActive, later])

  const dismiss = useCallback(() => {
    clearTimers()
    hush()
    const current = activeRef.current
    if (!current && previewRef.current) {
      setBubble(null)
      endPreview()
      return
    }
    updateActive(null)
    if (current) {
      void bridge.reminders.acknowledge({ reminderId: current.fire.reminderId, action: 'dismissed' })
    }
    void bridge.avatar.leave()
  }, [clearTimers, updateActive, endPreview])

  const primary = useCallback(() => {
    const current = activeRef.current
    if (!current) {
      setBubble(null)
      endPreview()
      return
    }
    if (current.phase === 'prompt' && isTimedExercise(current.fire)) {
      clearTimers()
      updateActive({ ...current, phase: 'counting', remaining: current.fire.durationSeconds })
      return
    }
    complete()
  }, [clearTimers, updateActive, complete, endPreview])

  const handleFire = useCallback(
    (fire: ReminderFire) => {
      clearTimers()
      hush()
      previewRef.current = null
      const next: ActiveReminder = { fire, phase: 'prompt', remaining: fire.durationSeconds }
      updateActive(next)
      setState(fire.animation)
      setBubble({
        kind: 'reminder',
        shiftEnd: Boolean(fire.shiftEnd),
        event: fire.event && `${fire.event.label} · ${fire.event.when}`,
        message: fire.message,
        phase: 'prompt',
        total: Math.max(1, fire.durationSeconds),
        canSnooze: fire.canSnooze,
        remaining: fire.durationSeconds
      })

      if (settingsRef.current?.soundEnabled) playChime('reminder')
      if (settingsRef.current?.voiceEnabled) speak(fire.message)

      // Nothing should linger on the desktop forever if the user walked away.
      later(() => {
        if (activeRef.current?.fire.firedAt === fire.firedAt) {
          void bridge.reminders.acknowledge({ reminderId: fire.reminderId, action: 'dismissed' })
          updateActive(null)
          void bridge.avatar.leave()
        }
      }, fire.shiftEnd ? SHIFT_END_MS : 75_000)
    },
    [clearTimers, updateActive, later]
  )

  useEffect(() => {
    const offFire = bridge.reminders.onFire(handleFire)

    const offMotion = bridge.avatar.onMotion((payload) => {
      if (payload.direction) setWalkingDirection(payload.direction)
      setSanta(Boolean(payload.santa))
      // The message can arrive late while the page wakes up; the window is already moving.
      const late = payload.walk?.startsAt ? Date.now() - payload.walk.startsAt : 0
      setWalk(payload.walk ? { ...payload.walk, startedAt: performance.now() - late } : null)
      setTravelling(payload.phase === 'enter' || payload.phase === 'exit' ? payload.phase : null)
      if (payload.phase === 'enter' || payload.phase === 'hidden') setGoingHome(Boolean(payload.goingHome))
      if (payload.phase === 'enter') {
        setState('walking')
        setBubble(null)
      } else if (payload.phase === 'stop') {
        setState((current) => (current === 'walking' ? 'idle' : current))
      } else if (payload.phase === 'exit') {
        setBubble(null)
        setState('walking')
      } else {
        setBubble(null)
        setState('idle')
      }
    })

    const offPlay = bridge.avatar.onPlay((payload) => {
      // A reminder on screen is never cut short by a preview.
      if (activeRef.current) return
      clearTimers()
      // One preview right after another still ends with the avatar put away.
      previewRef.current = { autoHide: Boolean(payload.autoHide) || Boolean(previewRef.current?.autoHide) }
      setState(payload.state)
      if (payload.message) {
        setBubble({ kind: 'note', tone: 'greeting', message: payload.message })
      }
      // A plain animation plays for a few seconds; a message waits a little longer for "Got it".
      later(
        () => {
          setBubble(null)
          endPreview()
        },
        payload.message ? PREVIEW_MESSAGE_MS : PREVIEW_MS
      )
    })

    return () => {
      offFire()
      offMotion()
      offPlay()
    }
  }, [handleFire, clearTimers, later, endPreview])

  // Ticking countdown for timed exercises.
  useEffect(() => {
    if (active?.phase !== 'counting') return
    if (active.remaining <= 0) {
      complete()
      return
    }
    const id = window.setTimeout(() => {
      updateActive(active ? { ...active, remaining: active.remaining - 1 } : null)
    }, 1000)
    return () => window.clearTimeout(id)
  }, [active, complete, updateActive])

  // Mirror the countdown into the bubble without recomputing the whole model.
  useEffect(() => {
    if (!active) return
    setBubble((current) => {
      if (!current || current.kind !== 'reminder') return current
      if (current.phase === active.phase && current.remaining === active.remaining) return current
      return { ...current, phase: active.phase, remaining: active.remaining }
    })
  }, [active])


  return {
    settings,
    state,
    bubble,
    walkingDirection,
    santa,
    walk,
    goingHome,
    travelling,
    activeId: active?.fire.reminderId ?? null,
    mode,
    primary,
    defer,
    dismiss,
    canCountDown: active ? isTimedExercise(active.fire) : false
  }
}
