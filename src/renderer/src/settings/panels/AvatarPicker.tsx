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

  return (
    <section
      className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5"
      aria-labelledby="avatar-picker-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-mint-300/80">
            Companion gallery
          </p>
          <h2 id="avatar-picker-title" className="mt-1 text-[15px] font-semibold text-sand-100">
            Choose your avatar
          </h2>
          <p className="mt-1 text-[11.5px] text-sand-500">
            Select one companion card below. Only your selected avatar appears on the desktop.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {bundledSelected && activeAvatar && (
            <span className="rounded-full border border-mint-400/25 bg-mint-400/10 px-2.5 py-1 text-[10px] font-semibold text-mint-300">
              Active: {activeAvatar.label}
            </span>
          )}
          <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-sand-400">
            {bundledSelected ? '1 selected' : 'Custom / Demo'}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Avatar">
        {AVATAR_CATALOG.map((option) => {
          const selected = bundledSelected && value === option.id
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.id)}
              className={`pm-focus group relative flex flex-col overflow-hidden rounded-xl border p-3 text-left transition ${
                selected
                  ? 'border-mint-400/60 bg-mint-400/[0.08] shadow-[0_12px_32px_-22px_rgba(69,211,164,0.95)]'
                  : 'border-white/[0.07] bg-black/15 hover:border-white/20 hover:bg-white/[0.04]'
              }`}
            >
              <div className="relative h-48 w-full overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_20%,rgba(127,233,195,0.12),transparent_62%)]">
                <AvatarStage state="idle" modelSource="bundled" avatarChoice={option.id} subtleMotion={false} />
                <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-sand-300 backdrop-blur">
                  {option.tag}
                </span>
                {selected && (
                  <span
                    className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-mint-400 text-carbon-950 shadow-lg"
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
                  <p className="text-[13.5px] font-semibold text-sand-100">{option.label}</p>
                  {selected && (
                    <span className="text-[10px] font-semibold text-mint-300">Selected</span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-sand-500">{option.description}</p>
              </div>
              <p className="mt-2.5 text-[10px] font-medium text-mint-300/80">Full body · 10 animations</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}
