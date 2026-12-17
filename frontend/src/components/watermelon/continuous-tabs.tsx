// Watermelon UI "Continuous Tabs" (MIT, ui.watermelon.sh), with tab roles and arrow keys added.
import { useId, type KeyboardEvent } from 'react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

interface ContinuousTabsProps<T extends string> {
  label: string
  tabs: { id: T; label: string }[]
  active: T
  onChange: (id: T) => void
}

export function ContinuousTabs<T extends string>({ label, tabs, active, onChange }: ContinuousTabsProps<T>) {
  const pill = useId()

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const index = tabs.findIndex((tab) => tab.id === active)
    const next = tabs[(index + step + tabs.length) % tabs.length]
    onChange(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="relative flex items-center gap-1 rounded-xl bg-black/35 p-1"
    >
      {tabs.map((tab) => {
        const isActive = active === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={isActive}
            aria-controls="install-panel"
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className="relative flex-1 rounded-lg px-4 py-2"
          >
            {isActive && (
              <motion.span
                layoutId={pill}
                transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.9 }}
                className="absolute inset-0 rounded-lg bg-white"
              />
            )}
            <span
              className={cn(
                'relative z-10 font-semibold transition-colors duration-200',
                isActive ? 'text-ink' : 'text-muted-foreground hover:text-white'
              )}
            >
              {tab.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
