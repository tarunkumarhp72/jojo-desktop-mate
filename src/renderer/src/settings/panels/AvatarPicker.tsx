import type { AppSettings, AvatarChoice } from '@shared/types'
import { AvatarStage } from '../../avatar/scene/Stage'

const AVATAR_OPTIONS: { value: AvatarChoice; label: string; description: string; tag: string }[] = [
  { value: 'girl', label: 'Girl', description: 'Realistic full-body companion', tag: 'Built in' },
  { value: 'boy', label: 'Boy', description: 'Realistic full-body companion', tag: 'Built in' }
]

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

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4" aria-labelledby="avatar-picker-title">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="avatar-picker-title" className="text-[14px] font-semibold text-sand-100">
            Choose your avatar
          </h2>
          <p className="mt-1 text-[11.5px] text-sand-500">Pick one. Only your selected companion appears.</p>
        </div>
        <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium text-sand-400">1 selected</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Avatar">
        {AVATAR_OPTIONS.map((option) => {
          const selected = bundledSelected && value === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`pm-focus group overflow-hidden rounded-xl border p-3 text-left transition ${
                selected
                  ? 'border-mint-400/55 bg-mint-400/[0.07] shadow-[0_12px_32px_-24px_rgba(69,211,164,0.9)]'
                  : 'border-white/[0.07] bg-black/10 hover:border-white/20 hover:bg-white/[0.04]'
              }`}
            >
              <div className="relative h-44 overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_20%,rgba(127,233,195,0.10),transparent_58%)]">
                <AvatarStage state="idle" modelSource="bundled" avatarChoice={option.value} subtleMotion={false} />
                <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-sand-300 backdrop-blur">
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
              <div className="mt-3">
                <p className="text-[13px] font-semibold text-sand-100">{option.label}</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-sand-500">{option.description}</p>
              </div>
              <p className="mt-2 text-[10px] font-medium text-mint-300/80">Full body · 10 animations</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}
