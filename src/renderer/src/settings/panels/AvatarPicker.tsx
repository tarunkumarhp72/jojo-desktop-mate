import { useCallback, useState } from 'react'
import type { AppSettings, AvatarChoice } from '@shared/types'
import { AVATAR_CATALOG } from '@shared/avatars'
import { AvatarStage } from '../../avatar/scene/Stage'

export function AvatarPicker({
  value,
  modelSource,
  onChange
}: {
  value: AvatarChoice
  modelSource: AppSettings['modelSource']
  onChange: (choice: AvatarChoice) => void
}) {
  const bundledSelected = modelSource === 'bundled'
  const activeAvatar = AVATAR_CATALOG.find((item) => item.id === value)
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({})

  const markLoaded = useCallback((id: string) => {
    setLoadedMap((prev) => (prev[id] ? prev : { ...prev, [id]: true }))
  }, [])

  return (
    <section
      className="pm-card p-5"
      aria-labelledby="avatar-picker-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="avatar-picker-title" className="text-[length:var(--fs-title)] font-semibold text-sand-100">
            Character
          </h2>
          <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">
            The one you pick replaces the avatar on your desktop.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {bundledSelected && activeAvatar && (
            <span className="rounded-md border border-mint-400/25 bg-mint-400/10 px-2.5 py-1 text-[length:var(--fs-micro)] font-semibold text-mint-300">
              Active: {activeAvatar.label}
            </span>
          )}
          <span className="rounded-md bg-white/[0.05] px-2.5 py-1 text-[length:var(--fs-micro)] font-medium text-sand-400">
            {bundledSelected ? '1 selected' : 'Custom / Demo'}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Avatar">
        {AVATAR_CATALOG.map((option) => {
          const selected = bundledSelected && value === option.id
          const ready = Boolean(loadedMap[option.id])
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.id)}
              className={`pm-focus group relative flex flex-col overflow-hidden rounded-lg border p-3 text-left transition ${
                selected
                  ? 'border-mint-400/70 bg-mint-400/[0.07]'
                  : 'border-white/[0.07] bg-carbon-850/40 hover:border-sand-500/30 hover:bg-white/[0.04]'
              }`}
            >
              <div className="relative h-48 w-full overflow-hidden rounded-md bg-carbon-950/60">
                {!ready ? (
                  <div
                    data-shimmer={`avatar-${option.id}`}
                    className="pm-shimmer absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-md"
                    aria-hidden="true"
                  >
                    <div className="h-10 w-10 rounded-full bg-white/[0.08]" />
                    <div className="h-20 w-12 rounded-t-2xl rounded-b-lg bg-white/[0.06]" />
                  </div>
                ) : null}
                <div className={`h-full w-full transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`}>
                  <AvatarStage
                    state="idle"
                    modelSource="bundled"
                    avatarChoice={option.id}
                    subtleMotion={false}
                    onReady={() => markLoaded(option.id)}
                  />
                </div>
                <span className="pointer-events-none absolute left-2 top-2 rounded bg-zinc-900/80 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
                  {option.tag}
                </span>
                {selected && (
                  <span
                    className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-md bg-mint-400 text-carbon-950"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="m3 8.4 3.1 3.1L13 4.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                )}
              </div>
              <div className="mt-3 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[length:var(--fs-title)] font-semibold text-sand-100">{option.label}</p>
                  {selected && (
                    <span className="text-[length:var(--fs-micro)] font-semibold text-mint-300">Selected</span>
                  )}
                </div>
                <p className="mt-1 text-[length:var(--fs-hint)] leading-relaxed text-sand-500">{option.description}</p>
              </div>
              <p className="mt-2.5 text-[length:var(--fs-micro)] font-medium text-mint-300/80">Full body · 10 animations</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}
