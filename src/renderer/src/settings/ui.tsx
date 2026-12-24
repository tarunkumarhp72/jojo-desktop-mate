import { useEffect, useState, type ReactNode } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'

/* ------------------------------------------------------------------ layout */

export function PanelHeader({
  title,
  description,
  actions
}: {
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      {/* The buttons move under the text before the text gets narrow. */}
      <div className="min-w-[min(100%,220px)] flex-1">
        <h1 className="font-display text-[length:var(--fs-page)] font-semibold leading-tight text-sand-100">
          {title}
        </h1>
        <p className="mt-1 max-w-[60ch] text-[length:var(--fs-body)] leading-relaxed text-sand-500">{description}</p>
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
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:flex-nowrap sm:gap-6 ${className}`}>
      <div className="min-w-0">
        <p className="text-[length:var(--fs-title)] font-medium text-sand-100">{title}</p>
        {hint ? <p className="mt-0.5 text-[length:var(--fs-hint)] leading-snug text-sand-500">{hint}</p> : null}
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
  type = 'button',
  disabled,
  className = ''
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'solid' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  type?: 'button' | 'submit'
  disabled?: boolean
  className?: string
}) {
  const base =
    'pm-focus inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-40'
  const sizes =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-[length:var(--fs-hint)]'
      : 'px-3.5 py-2 text-[length:var(--fs-body)]'
  const variants = {
    solid: 'bg-mint-400 text-carbon-950 hover:bg-mint-300 active:scale-[0.99]',
    ghost: 'text-sand-200 ring-1 ring-inset ring-white/10 hover:bg-white/5 hover:text-sand-100',
    danger: 'text-red-200/90 ring-1 ring-inset ring-red-400/20 hover:bg-red-500/10'
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${sizes} ${variants[variant]} ${className}`}>
      {children}
    </button>
  )
}

/** An icon alone; its name shows on hover and is read aloud. */
export function IconButton({
  icon,
  label,
  onClick,
  danger = false,
  disabled
}: {
  icon: IconName
  label: string
  onClick: () => void
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`pm-focus grid h-7 w-7 shrink-0 place-items-center rounded-md text-sand-500 transition disabled:opacity-40 ${
        danger ? 'hover:bg-red-500/10 hover:text-red-500' : 'hover:bg-white/10 hover:text-sand-100'
      }`}
    >
      <Icon name={icon} className="h-4 w-4" />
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
        className="w-[46px] bg-transparent text-right text-[length:var(--fs-body)] font-medium text-sand-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      {suffix ? <span className="text-[length:var(--fs-micro)] text-sand-500">{suffix}</span> : null}
    </div>
  )
}

export function cleanIpcError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '').trim() || 'Request failed'
}

export function TextField({
  value,
  onChange,
  placeholder,
  type = 'text',
  autoFocus = false,
  className = ''
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: 'text' | 'email' | 'password'
  autoFocus?: boolean
  className?: string
}) {
  const [revealed, setRevealed] = useState(false)
  const isPassword = type === 'password'
  const inputType = isPassword ? (revealed ? 'text' : 'password') : type

  return (
    <div className="relative w-full">
      <input
        type={inputType}
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`pm-focus w-full rounded-lg bg-white/[0.04] px-3 py-2 text-[length:var(--fs-body)] text-sand-100 placeholder:text-sand-500/60 ring-1 ring-inset ring-white/10 transition focus:ring-mint-400/50 ${
          isPassword ? 'pr-10' : ''
        } ${className}`}
      />
      {isPassword ? (
        <button
          type="button"
          onClick={() => setRevealed((prev) => !prev)}
          aria-label={revealed ? 'Hide password' : 'Show password'}
          title={revealed ? 'Hide password' : 'Show password'}
          className="pm-focus absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-sand-500 transition hover:bg-white/5 hover:text-sand-100"
        >
          {revealed ? (
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3 3l14 14" strokeLinecap="round" />
              <path d="M8.5 8.5a2.1 2.1 0 0 0 3 3" strokeLinecap="round" />
              <path
                d="M10 4.8c4 0 7.1 2.7 8.3 5.2-.6 1.2-1.6 2.5-3 3.5M6.1 6.3C4.1 7.4 2.6 9 1.7 10c1.2 2.5 4.3 5.2 8.3 5.2 1.3 0 2.5-.3 3.6-.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path
                d="M1.7 10C2.9 7.2 6 4.8 10 4.8s7.1 2.4 8.3 5.2c-1.2 2.8-4.3 5.2-8.3 5.2S2.9 12.8 1.7 10Z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="10" cy="10" r="2.3" />
            </svg>
          )}
        </button>
      ) : null}
    </div>
  )
}

/** Saves on blur or Enter: the browser reports half-typed times as valid values. */
export function TimeField({
  value,
  label,
  onCommit
}: {
  value: string
  label: string
  onCommit: (value: string) => void
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])

  const commit = (): void => {
    if (!draft) setDraft(value)
    else if (draft !== value) onCommit(draft)
  }

  return (
    <input
      type="time"
      aria-label={label}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
      }}
      className="pm-focus rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[length:var(--fs-body)] font-medium text-sand-100 ring-1 ring-inset ring-white/10 transition focus:ring-mint-400/50"
    />
  )
}

/** shadcn-style select on Radix: a compact trigger and a popover list with a tick on the chosen item. */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  align = 'end'
}: {
  value: T
  options: { value: T; label: string; hint?: string }[]
  onChange: (value: T) => void
  label: string
  align?: 'start' | 'end'
}) {
  const current = options.find((option) => option.value === value)
  return (
    <SelectPrimitive.Root value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectPrimitive.Trigger
        aria-label={label}
        className="pm-focus inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[length:var(--fs-hint)] font-medium text-sand-200 ring-1 ring-inset ring-white/10 transition hover:bg-white/5 hover:text-sand-100 data-[state=open]:bg-white/5"
      >
        <SelectPrimitive.Value>{current?.label}</SelectPrimitive.Value>
        <SelectPrimitive.Icon>
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-sand-500" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          align={align}
          sideOffset={6}
          className="pm-card z-50 max-h-[min(212px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden p-1 shadow-xl shadow-black/20"
        >
          <SelectPrimitive.Viewport className="pm-select-list">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                className="relative flex cursor-pointer select-none items-center justify-between gap-4 rounded-md py-1.5 pl-2.5 pr-7 text-[length:var(--fs-hint)] text-sand-200 outline-none data-[highlighted]:bg-white/5 data-[highlighted]:text-sand-100"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                {option.hint ? <span className="tabular-nums text-sand-500">{option.hint}</span> : null}
                <SelectPrimitive.ItemIndicator className="absolute right-2 inline-flex">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m5 10.5 3.2 3.2L15 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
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
          className={`pm-focus rounded-[7px] px-2.5 py-1 text-[length:var(--fs-hint)] font-medium transition ${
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
    calendar: (
      <>
        <rect x="3.6" y="4.8" width="12.8" height="11.6" rx="1.6" />
        <path d="M3.6 8.6h12.8M7 3.2v3M13 3.2v3" />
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
    pencil: <path d="m4 16 .7-3.2L13 4.5a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2l-8.3 8.3L4 16Zm7.7-10.2 2.5 2.5" />,
    trash: <path d="M4 5.8h12M8 5.8V4.3c0-.4.3-.8.8-.8h2.4c.5 0 .8.4.8.8v1.5M5.4 5.8l.7 9.4c0 .7.6 1.3 1.3 1.3h5.2c.7 0 1.3-.6 1.3-1.3l.7-9.4M8.5 9v4.4M11.5 9v4.4" />,
    open: <path d="M8.5 5H5.2c-.7 0-1.2.5-1.2 1.2v8.6c0 .7.5 1.2 1.2 1.2h8.6c.7 0 1.2-.5 1.2-1.2v-3.3M11.5 4H16v4.5M15.7 4.3 9.5 10.5" />,
    plus: <path d="M10 4.5v11M4.5 10h11" />,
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

/** Google's own mark, in its own colours. */
export function GoogleLogo({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export type IconName = 'home' | 'bell' | 'calendar' | 'person' | 'sliders' | 'play' | 'pause' | 'drop' | 'check' | 'plus' | 'pencil' | 'trash' | 'open'
