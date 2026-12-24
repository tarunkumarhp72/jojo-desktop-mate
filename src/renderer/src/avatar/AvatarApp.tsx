import { useCallback, useEffect, useRef, useState } from 'react'
import { bridge, isDesktop } from '../lib/bridge'
import { lookOf } from '../lib/look'
import { useCalendar } from '../lib/useCalendar'
import { useWeather } from '../lib/useWeather'
import { SantaStage } from './scene/SantaStage'
import { AvatarStage, PLAIN } from './scene/Stage'
import { SpeechBubble } from './SpeechBubble'
import { Toolbar } from './Toolbar'
import { useAvatarEngine } from './useAvatarEngine'

const HOVER_GRACE_MS = 600

export function AvatarApp() {
  const { settings, state, bubble, walkingDirection, santa, walk, goingHome, travelling, canCountDown, primary, defer, dismiss } = useAvatarEngine()
  const [clickThroughHint, setClickThroughHint] = useState(false)
  const [hovered, setHovered] = useState(false)
  const previousClickThrough = useRef<boolean | null>(null)
  const dragRef = useRef<HTMLDivElement>(null)
  const cursor = useRef<{ x: number; y: number } | null>(null)
  const overAvatar = useRef(false)
  const refreshPointer = useRef<() => void>(() => {})

  const { season: today } = useCalendar()
  const { weather } = useWeather()
  const season = settings?.festiveAvatar === false ? PLAIN : today
  const santaIsDue = season.festival === 'christmas'

  /* ------------------------------------------------------------- dragging */
  useEffect(() => {
    const end = (): void => bridge.window.dragEnd()
    window.addEventListener('pointerup', end)
    window.addEventListener('blur', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('blur', end)
    }
  }, [])

  const startDrag = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    bridge.window.dragStart({ x: event.screenX, y: event.screenY })
  }

  /* -------------------------------------------------- click-through pointer */
  const onCursorOverAvatar = useCallback((over: boolean) => {
    overAvatar.current = over
    refreshPointer.current()
  }, [])

  useEffect(() => {
    if (!settings) return

    let interactive: boolean | null = null
    let pressed = false
    let hideTimer = 0

    const setInteractive = (next: boolean): void => {
      if (next === interactive) return
      interactive = next
      // Only the drawn avatar, the bubble and the visible controls take the mouse; the rest of the window lets it through.
      bridge.window.setIgnoreMouse(!next)
    }
    const hover = (next: boolean): void => {
      window.clearTimeout(hideTimer)
      if (next) setHovered(true)
      // Leave time to cross the empty gap between the avatar and its controls.
      else hideTimer = window.setTimeout(() => setHovered(false), HOVER_GRACE_MS)
    }
    const refresh = (): void => {
      // A drag must keep the mouse until release, even if the avatar sways away from the cursor.
      if (pressed) return
      const point = cursor.current
      const element = point ? document.elementFromPoint(point.x, point.y) : null
      const onBody = element !== null && element === dragRef.current && overAvatar.current
      hover(onBody || Boolean(element?.closest('[data-toolbar="true"]')))
      setInteractive((onBody && !settings.clickThrough) || Boolean(element?.closest('[data-interactive="true"]')))
    }
    refreshPointer.current = refresh

    const move = (event: MouseEvent): void => {
      cursor.current = { x: event.clientX, y: event.clientY }
      refresh()
    }
    const leave = (): void => {
      cursor.current = null
      refresh()
    }
    const press = (): void => {
      pressed = true
    }
    const release = (): void => {
      pressed = false
      refresh()
    }

    setInteractive(false)
    refresh()
    const unsubscribeProbe = bridge.window.onCursorProbe((point) => {
      cursor.current = point
      refresh()
    })
    window.addEventListener('mousemove', move)
    document.addEventListener('mouseleave', leave)
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('blur', release)
    return () => {
      unsubscribeProbe()
      refreshPointer.current = () => {}
      window.clearTimeout(hideTimer)
      window.removeEventListener('mousemove', move)
      document.removeEventListener('mouseleave', leave)
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      window.removeEventListener('blur', release)
      bridge.window.setIgnoreMouse(false)
    }
  }, [settings?.clickThrough, Boolean(settings)])

  /* ------------------------------------------------------- click-through ux */
  useEffect(() => {
    if (!settings) return
    if (previousClickThrough.current === null) {
      previousClickThrough.current = settings.clickThrough
      return
    }
    if (previousClickThrough.current !== settings.clickThrough) {
      previousClickThrough.current = settings.clickThrough
      if (settings.clickThrough) {
        setClickThroughHint(true)
        window.setTimeout(() => setClickThroughHint(false), 3800)
      }
    }
  }, [settings])

  const togglePin = useCallback(() => {
    if (!settings) return
    void bridge.settings.update({ alwaysOnTop: !settings.alwaysOnTop })
  }, [settings])

  const toggleClickThrough = useCallback(() => {
    if (!settings) return
    void bridge.settings.update({ clickThrough: !settings.clickThrough })
  }, [settings])

  /* --------------------------------------------------------- browser preview */
  useEffect(() => {
    if (isDesktop) return
    const params = new URLSearchParams(window.location.search)
    const forced = params.get('state')
    if (forced) bridge.avatar.play(forced as never)
  }, [])

  if (!settings) {
    return <div className="h-full w-full" />
  }

  return (
    <div className="group relative h-full w-full overflow-hidden" data-avatar-state={state}>
      {/* Keep the 3D canvas bounds fixed so showing/hiding the speech bubble never shifts the avatar vertically. */}
      <div className="absolute inset-x-0 bottom-0 top-[28%]">
        {(santa || santaIsDue) && (
          <div className={`absolute inset-0 ${santa ? '' : 'invisible'}`}>
            <SantaStage
              active={santa}
              state={state}
              direction={walkingDirection}
              travelling={travelling}
              cursor={cursor}
              onCursorOverAvatar={onCursorOverAvatar}
            />
          </div>
        )}
        {!santa && (
          <AvatarStage
            state={state}
            modelSource={settings.modelSource}
            subtleMotion={!settings.clickThrough}
            walkingDirection={walkingDirection}
            avatarChoice={settings.avatarChoice ?? 'girl'}
            season={season}
            walk={walk}
            goingHome={goingHome}
            cursor={cursor}
            onCursorOverAvatar={onCursorOverAvatar}
          />
        )}
      </div>

      {/* Drag handle for the frameless window; only the part the avatar covers takes the mouse. */}
      <div
        ref={dragRef}
        onPointerDown={settings.clickThrough ? undefined : startDrag}
        className={`absolute inset-x-0 bottom-0 top-[28%] z-10 ${settings.clickThrough ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
        title={settings.clickThrough ? undefined : 'Drag to move'}
      />

      {settings.showBubble && bubble && (
        // Santa sits at the back of the sleigh, so his bubble moves to that side.
        <div
          className={`pointer-events-none absolute inset-y-0 z-20 ${
            santa ? `w-[48%] ${walkingDirection === 'right' ? 'left-0' : 'right-0'}` : 'inset-x-0'
          }`}
        >
          <SpeechBubble
            bubble={bubble}
            name={settings.companionName}
            look={lookOf(today, weather?.kind)}
            canCountDown={canCountDown}
            onPrimary={primary}
            onDefer={defer}
            onDismiss={dismiss}
          />
        </div>
      )}

      <Toolbar
        settings={settings}
        visible={hovered}
        onTogglePin={togglePin}
        onToggleClickThrough={toggleClickThrough}
      />

      {clickThroughHint && (
        <div className="animate-fade-up absolute left-1/2 top-2 z-40 -translate-x-1/2 rounded-full bg-amber-400/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-carbon-950 shadow-lg">
          Click-through on
        </div>
      )}
    </div>
  )
}
