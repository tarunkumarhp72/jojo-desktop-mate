import type { AppSettings } from '@shared/types'
import { bridge } from '../lib/bridge'

function IconSettings() {
  return (
    <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="10" cy="10" r="2.6" />
      <path d="M10 2.6v1.5M10 15.9v1.5M2.6 10h1.5M15.9 10h1.5M4.8 4.8l1 1M14.2 14.2l1 1M15.2 4.8l-1 1M5.8 14.2l-1 1" strokeLinecap="round" />
    </svg>
  )
}

function IconPin({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4">
      <path d="M7.2 3.2h5.6l-.7 4.2 3 3.1v1.2H4.9v-1.2l3-3.1-.7-4.2Z" strokeLinejoin="round" />
      <path d="M10 11.7v5" strokeLinecap="round" />
    </svg>
  )
}

function IconGhost() {
  return (
    <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M4 15V9a6 6 0 0 1 9.6-4.8" strokeLinecap="round" />
      <path d="M16 9v6l-2-1.4L12 15V9a2 2 0 0 0-2-2H4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3.2 3.2l13.6 13.6" strokeLinecap="round" />
    </svg>
  )
}

function IconEyeOff() {
  return (
    <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M3 3l14 14M8.2 8.3a2.4 2.4 0 0 0 3.4 3.4" strokeLinecap="round" />
      <path d="M5.3 5.5C3.7 6.7 2.6 8.3 2 10c1.4 3.4 4.4 5.4 8 5.4 1.4 0 2.7-.3 3.8-.9M9.2 4.7c.3 0 .5-.1.8-.1 3.6 0 6.6 2 8 5.4-.4 1-1 1.9-1.7 2.7" strokeLinecap="round" />
    </svg>
  )
}

function IconGrip() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 16L16 4M9 16l7-7M14 16l2-2" strokeLinecap="round" />
    </svg>
  )
}

export interface ToolbarProps {
  settings: AppSettings
  visible: boolean
  onHoverChange: (hovered: boolean) => void
  onTogglePin: () => void
  onToggleClickThrough: () => void
}

export function Toolbar({ settings, visible, onHoverChange, onTogglePin, onToggleClickThrough }: ToolbarProps) {
  return (
    <>
      <div
        data-interactive="true"
        data-toolbar="true"
        onPointerEnter={() => onHoverChange(true)}
        onPointerLeave={() => onHoverChange(false)}
        className={`absolute bottom-1.5 left-1/2 z-30 -translate-x-1/2 transition-opacity duration-200 focus-within:pointer-events-auto focus-within:opacity-100 ${
          visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="pm-glass flex items-center gap-0.5 rounded-full px-1 py-1">
          <button
            type="button"
            title="jojo-desktop-mate settings"
            aria-label="Open settings"
            onClick={() => bridge.app.openSettings()}
            className="pm-focus grid h-7 w-7 place-items-center rounded-full text-sand-300 transition hover:bg-white/10 hover:text-sand-100"
          >
            <IconSettings />
          </button>
          <button
            type="button"
            title={settings.alwaysOnTop ? 'Always on top: on' : 'Always on top: off'}
            aria-label="Toggle always on top"
            onClick={onTogglePin}
            className={`pm-focus grid h-7 w-7 place-items-center rounded-full transition hover:bg-white/10 ${
              settings.alwaysOnTop ? 'text-mint-300' : 'text-sand-500 hover:text-sand-100'
            }`}
          >
            <IconPin active={settings.alwaysOnTop} />
          </button>
          <button
            type="button"
            title={settings.clickThrough ? 'Click-through: on — hovering the avatar re-enables clicks' : 'Enable click-through mode'}
            aria-label="Toggle click-through"
            onClick={onToggleClickThrough}
            className={`pm-focus grid h-7 w-7 place-items-center rounded-full transition hover:bg-white/10 ${
              settings.clickThrough ? 'text-amber-300' : 'text-sand-500 hover:text-sand-100'
            }`}
          >
            <IconGhost />
          </button>
          <button
            type="button"
            title="Hide until I need you"
            aria-label="Hide avatar"
            onClick={() => bridge.app.hideAvatar()}
            className="pm-focus grid h-7 w-7 place-items-center rounded-full text-sand-500 transition hover:bg-white/10 hover:text-sand-100"
          >
            <IconEyeOff />
          </button>
        </div>
      </div>

      <button
        type="button"
        data-interactive="true"
        title="Drag to resize"
        aria-label="Resize avatar"
        onPointerDown={(event) => {
          event.stopPropagation()
          const target = event.currentTarget
          target.setPointerCapture(event.pointerId)
          bridge.window.resizeStart({ x: event.screenX, y: event.screenY })
        }}
        onPointerUp={(event) => {
          event.stopPropagation()
          bridge.window.resizeEnd()
        }}
        onPointerCancel={() => bridge.window.resizeEnd()}
        onPointerEnter={() => onHoverChange(true)}
        onPointerLeave={() => onHoverChange(false)}
        className={`absolute bottom-1.5 left-1.5 z-30 grid h-6 w-6 cursor-nesw-resize place-items-center rounded-md text-sand-500/50 transition hover:bg-white/5 hover:text-sand-200 focus-visible:opacity-100 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <IconGrip />
      </button>
    </>
  )
}
