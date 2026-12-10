import type { ReactNode } from 'react'

/* ------------------------------------------------------------------ layout */

export function PanelHeader({
  eyebrow,
  title,
  description,
  actions
}: {
  eyebrow: string
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-mint-400/80">{eyebrow}</p>
        <h1 className="mt-1.5 font-display text-[22px] font-semibold leading-tight tracking-[-0.01em] text-sand-100 sm:text-[25px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-[56ch] text-[12.5px] leading-relaxed text-sand-500">{description}</p>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2 pt-0.5">{actions}</div> : null}
    </header>
  )
}

export function Card({
  children,
  className = '',
  as: Tag = 'section'
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div'
}) {
  return <Tag className={`pm-card ${className}`}>{children}</Tag>
}

export function Row({
  title,
  hint,
  children,
  className = ''
}: {
  title: string
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:flex-nowrap sm:gap-6 ${className}`}>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-sand-100">{title}</p>
        {hint ? <p className="mt-0.5 text-[11.5px] leading-snug text-sand-500">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ inputs */

export function Button({
  children,
  onClick,
  variant = 'ghost',
  size = 'md',
  disabled,
  className = ''
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'solid' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  disabled?: boolean
  className?: string
}) {
  const base =
    'pm-focus inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-40'
  const sizes = size === 'sm' ? 'px-2.5 py-1.5 text-[11.5px]' : 'px-3.5 py-2 text-[12.5px]'
  const variants = {
    solid: 'bg-mint-400 text-carbon-950 hover:bg-mint-300 active:scale-[0.99]',
    ghost: 'text-sand-200 ring-1 ring-inset ring-white/10 hover:bg-white/5 hover:text-sand-100',
    danger: 'text-red-200/90 ring-1 ring-inset ring-red-400/20 hover:bg-red-500/10'
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`${base} ${sizes} ${variants[variant]} ${className}`}>
      {children}
    </button>
  )
}

export function Toggle({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`pm-focus relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-200 ${
        checked ? 'bg-mint-400' : 'bg-white/12'
      }`}
    >
      <span
        className={`absolute top-[3px] h-4 w-4 rounded-full shadow-sm transition-all duration-200 ${
          checked ? 'left-[19px] bg-carbon-950' : 'left-[3px] bg-sand-200'
        }`}
      />
    </button>
  )
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-1.5 w-full cursor-pointer appearance-none rounded-md bg-white/10 accent-mint-400 outline-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-mint-400"
    />
  )
}

export function NumberField({
  value,
  min,
  max,
  suffix,
  onChange
}: {
  value: number
  min: number
  max: number
  suffix?: string
  onChange: (value: number) => void
}) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2 py-1 ring-1 ring-inset ring-white/10 focus-within:ring-mint-400/50">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(next)
        }}
        className="w-[46px] bg-transparent text-right text-[12.5px] font-medium text-sand-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      {suffix ? <span className="text-[11px] text-sand-500">{suffix}</span> : null}
    </div>
  )
}

export function TextField({
  value,
  onChange,
  placeholder,
  className = ''
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className={`pm-focus w-full rounded-lg bg-white/[0.04] px-3 py-2 text-[12.5px] text-sand-100 placeholder:text-sand-500/60 ring-1 ring-inset ring-white/10 transition focus:ring-mint-400/50 ${className}`}
    />
  )
}

export function TimeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="time"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="pm-focus rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[12.5px] font-medium text-sand-100 ring-1 ring-inset ring-white/10 transition focus:ring-mint-400/50 [color-scheme:dark]"
    />
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-inset ring-white/10">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`pm-focus rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium transition ${
            value === option.value
              ? 'bg-mint-400/15 text-mint-200 ring-1 ring-inset ring-mint-400/30'
              : 'text-sand-500 hover:text-sand-200'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------- stats */

export function StatTile({
  label,
  value,
  unit,
  hint,
  accent = '#f4f4f5',
  icon = 'check'
}: {
  label: string
  value: number | string
  unit?: string
  hint?: string
  accent?: string
  icon?: IconName
}) {
  return (
    <article className="pm-card flex min-w-0 flex-col justify-between gap-3.5 px-4 py-3.5">
      <div className="flex items-center gap-2.5">
        <span
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-carbon-950"
          style={{ backgroundColor: accent }}
        >
          <Icon name={icon} className="h-3.5 w-3.5" />
        </span>
        <p className="truncate text-[12.5px] font-medium tracking-tight text-sand-200">{label}</p>
      </div>
      <div>
        <p className="font-display text-[24px] font-semibold leading-none tabular-nums text-sand-100">
          {value}
          {unit ? <span className="ml-1.5 text-[12px] font-normal text-sand-500">{unit}</span> : null}
        </p>
        {hint ? <p className="mt-1.5 text-[11px] leading-snug text-sand-500">{hint}</p> : null}
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------- icons */

export function Icon({ name, className = 'h-[17px] w-[17px]' }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    home: <path d="M3.5 8.6 10 3.5l6.5 5.1V16a.9.9 0 0 1-.9.9H4.4a.9.9 0 0 1-.9-.9V8.6Z" />,
    bell: (
      <>
        <path d="M5.5 8.6a4.5 4.5 0 1 1 9 0c0 3 .8 4.3 1.3 4.9H4.2c.5-.6 1.3-1.9 1.3-4.9Z" />
        <path d="M8.2 16.1a2 2 0 0 0 3.6 0" />
      </>
    ),
    person: (
      <>
        <circle cx="10" cy="6.6" r="2.6" />
        <path d="M4.6 16.4c.5-2.7 2.7-4.3 5.4-4.3s4.9 1.6 5.4 4.3" />
      </>
    ),
    sliders: (
      <>
        <path d="M4 6.5h12M4 13.5h12" />
        <circle cx="8" cy="6.5" r="1.6" />
        <circle cx="13" cy="13.5" r="1.6" />
      </>
    ),
    play: <path d="M7.4 5.3v9.4l7.2-4.7-7.2-4.7Z" />,
    pause: (
      <>
        <path d="M7.6 5.4v9.2M12.4 5.4v9.2" />
      </>
    ),
    drop: <path d="M10 3.4s4.4 4.5 4.4 7.7a4.4 4.4 0 0 1-8.8 0C5.6 7.9 10 3.4 10 3.4Z" />,
    check: <path d="M4.8 10.4l3.2 3.2 7.2-7.2" />
  }

  const filled = name === 'play'
  return (
    <svg
      viewBox="0 0 20 20"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

export type IconName = 'home' | 'bell' | 'person' | 'sliders' | 'play' | 'pause' | 'drop' | 'check'
