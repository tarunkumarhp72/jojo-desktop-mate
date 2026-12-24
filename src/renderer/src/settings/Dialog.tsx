import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Card } from './ui'

/** A window over the page. Everything behind it is out of reach until it closes. */
export function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose)
  close.current = onClose
  const shade = useRef<HTMLDivElement>(null)
  // Read now: a field in the dialog may take the focus before the effect runs.
  const [before] = useState(() => document.activeElement as HTMLElement | null)

  useEffect(() => {
    const page = document.getElementById('root')
    page?.setAttribute('inert', '')
    if (!shade.current?.contains(document.activeElement)) shade.current?.focus()
    // An open dropdown handles Escape first and marks it as used.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) close.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      page?.removeAttribute('inert')
      before?.focus?.()
    }
  }, [before])

  return createPortal(
    <div
      ref={shade}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="pm-dialog-shade fixed outline-none inset-0 z-40 grid place-items-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <Card className="pm-dialog pm-window-no-drag flex max-h-[calc(100dvh-2rem)] w-full max-w-[460px] flex-col overflow-hidden shadow-2xl">{children}</Card>
    </div>,
    document.body
  )
}
