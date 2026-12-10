import { useCallback, useEffect, useRef, useState } from 'react'
import { bridge, isDesktop } from '../lib/bridge'
import { AvatarStage } from './scene/Stage'
import { SpeechBubble } from './SpeechBubble'
import { Toolbar } from './Toolbar'
import { useAvatarEngine } from './useAvatarEngine'

export function AvatarApp() {
  const { settings, state, bubble, walkingDirection, canCountDown, primary, defer, dismiss } = useAvatarEngine()
  const [clickThroughHint, setClickThroughHint] = useState(false)
  const [hovered, setHovered] = useState(false)
  const previousClickThrough = useRef<boolean | null>(null)

  /* ------------------------------------------------------------- dragging */
  useEffect(() => {
    const end = (): void => bridge.window.dragEnd()
    const clearHover = (): void => setHovered(false)
    window.addEventListener('pointerup', end)
    window.addEventListener('blur', end)
    window.addEventListener('blur', clearHover)
    document.addEventListener('mouseleave', clearHover)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('blur', end)
      window.removeEventListener('blur', clearHover)
      document.removeEventListener('mouseleave', clearHover)
    }
  }, [])

  const startDrag = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    bridge.window.dragStart({ x: event.screenX, y: event.screenY })
  }

  /* -------------------------------------------------- click-through pointer */
  useEffect(() => {
    if (!settings?.clickThrough) return

    let interactive: boolean | null = null
    const check = (event: { clientX: number; clientY: number }): void => {
      const element = document.elementFromPoint(event.clientX, event.clientY)
      const next = Boolean(element?.closest('[data-interactive="true"]'))
      if (next === interactive) return
      interactive = next
      // Hand the window back to Windows when the cursor leaves the avatar.
      bridge.window.setIgnoreMouse(!next)
    }

    window.addEventListener('pointermove', check)
    window.addEventListener('mousemove', check)
    return () => {
      window.removeEventListener('pointermove', check)
      window.removeEventListener('mousemove', check)
      bridge.window.setIgnoreMouse(false)
    }
  }, [settings?.clickThrough])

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
      <div className="absolute inset-x-0 bottom-0 top-[150px]">
        <AvatarStage
          state={state}
          modelSource={settings.modelSource}
          subtleMotion={!settings.clickThrough}
          walkingDirection={walkingDirection}
          avatarChoice={settings.avatarChoice ?? 'girl'}
        />
      </div>

      {/* Everything below the head is a drag handle for the frameless window. */}
      <div
        data-interactive="true"
        onPointerDown={startDrag}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        className="absolute inset-x-[18%] bottom-0 top-[30%] z-10 cursor-grab active:cursor-grabbing"
        title="Drag to move"
      />

      {settings.showBubble && bubble && (
        <SpeechBubble
          bubble={bubble}
          name={settings.companionName}
          canCountDown={canCountDown}
          onPrimary={primary}
          onDefer={defer}
          onDismiss={dismiss}
        />
      )}

      <Toolbar
        settings={settings}
        visible={hovered}
        onHoverChange={setHovered}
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
