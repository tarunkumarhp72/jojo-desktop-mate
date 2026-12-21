import { useCallback, useEffect, useState } from 'react'
import { bridge } from '../lib/bridge'
import { AvatarPanel } from './panels/AvatarPanel'
import { General } from './panels/General'
import { Overview } from './panels/Overview'
import { Reminders } from './panels/Reminders'
import { Link3tModal } from './Link3tModal'
import { Icon, type IconName } from './ui'
import { useDeskData } from './useDeskData'
import { DAY_LENGTH } from './DayType'
import { NotificationBell } from './NotificationBell'
import { UpdateBanner } from './UpdateBanner'

type Tab = 'overview' | 'reminders' | 'avatar' | 'general'

const NAV: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'reminders', label: 'Reminders', icon: 'bell' },
  { id: 'avatar', label: 'Avatar', icon: 'person' },
  { id: 'general', label: 'General', icon: 'sliders' }
]

function BrandMark() {
  return (
    <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/15 bg-[#242426]">
      <svg viewBox="0 0 20 20" className="h-5 w-5" fill="#f4f4f5">
        {/* Top row: j . */}
        <rect x="3" y="1.4" width="2.2" height="2" rx="0.3" />
        <rect x="3" y="4.2" width="2.2" height="5.6" rx="0.3" />
        <rect x="1" y="7.8" width="4.2" height="2" rx="0.3" />
        {/* Top row: o */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M6.4 4.2h6.6v5.6H6.4V4.2Zm2.2 2v1.6h2.2V6.2H8.6Z"
        />
        {/* Top row: . */}
        <rect x="14.2" y="7.8" width="2.2" height="2" rx="0.3" />
        {/* Bottom row: j */}
        <rect x="6.4" y="11" width="2.2" height="6.8" rx="0.3" />
        <rect x="4.4" y="15.8" width="4.2" height="2" rx="0.3" />
        {/* Bottom row: o */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M9.8 11h6.8v6.8H9.8V11Zm2.2 2.1v2.6h2.4v-2.6H12Z"
        />
      </svg>
    </div>
  )
}

export function SettingsApp() {
  const data = useDeskData()
  const [tab, setTab] = useState<Tab>('overview')
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const openGeneral = useCallback(() => setTab('general'), [])
  const themeSetting = data.settings?.theme ?? 'system'

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const resolved = themeSetting === 'system' ? (mq.matches ? 'dark' : 'light') : themeSetting
      document.documentElement.dataset.theme = resolved
    }
    apply()
    if (themeSetting !== 'system') return
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [themeSetting])

  if (!data.settings) {
    return (
      <div className="pm-settings-root grid h-screen place-items-center bg-carbon-950 text-[length:var(--fs-body)] text-sand-500">
        Loading…
      </div>
    )
  }

  const settings = data.settings
  const paused = Boolean(data.status?.pausedUntil && data.status.pausedUntil > Date.now())

  return (
    <div className="pm-settings-root flex h-screen flex-col overflow-hidden bg-carbon-950 text-sand-100 sm:flex-row">
      <div className="pm-window-drag pointer-events-auto absolute inset-x-0 top-0 z-30 h-9 sm:right-auto sm:w-[196px] md:w-[228px]" />
      <aside className="relative z-10 flex shrink-0 flex-row items-center justify-between gap-3 border-b border-white/[0.07] bg-carbon-900 px-3 pb-2.5 pt-9 sm:w-[196px] md:w-[228px] sm:flex-col sm:items-stretch sm:justify-start sm:border-b-0 sm:border-r sm:pb-5 sm:pt-9">
        <div className="flex items-center gap-2.5 px-1 md:px-2">
          <BrandMark />
          <div className="hidden sm:block">
            <p className="font-display text-[length:var(--fs-title)] font-semibold tracking-[-0.01em] text-sand-100">jojo</p>
            <p className="text-[length:var(--fs-micro)] text-sand-500">Desk break reminders</p>
          </div>
        </div>

        <nav className="pm-window-no-drag flex flex-row gap-1 sm:mt-6 sm:flex-col sm:space-y-0.5 sm:gap-0">
          {NAV.map((item) => {
            const isActive = item.id === tab
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`pm-focus group relative flex items-center gap-2 rounded-md px-2.5 py-2 text-left transition sm:w-full sm:gap-2.5 ${
                  isActive ? 'bg-white/[0.07] text-sand-100' : 'text-sand-500 hover:bg-white/[0.04] hover:text-sand-200'
                }`}
              >
                {isActive && (
                  <span className="hidden sm:block absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-sm bg-mint-400" />
                )}
                <span className={isActive ? 'text-mint-300' : 'text-sand-500 group-hover:text-sand-300'}>
                  <Icon name={item.icon} />
                </span>
                <span className="flex-1 text-[length:var(--fs-body)] font-medium">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="hidden sm:mt-auto sm:block sm:space-y-2">
          <div className="px-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  paused || (data.shift?.mode === 'biometric' && data.shift.phase !== 'active')
                    ? 'bg-amber-400'
                    : 'bg-sand-100'
                }`}
              />
              <p className="text-[length:var(--fs-hint)] font-medium text-sand-200">
                {paused
                  ? 'Reminders paused'
                  : data.shift?.mode === 'biometric' && data.shift.phase === 'waiting_punch'
                    ? 'Waiting for punch-in'
                    : data.shift?.mode === 'biometric' && data.shift.phase === 'ended'
                      ? 'Shift ended'
                      : data.shift?.mode === 'biometric' && data.shift.phase === 'unconfigured'
                        ? '3T sign-in needed'
                        : 'Reminders running'}
              </p>
            </div>
            <p className="mt-1 text-[length:var(--fs-micro)] leading-snug text-sand-500">
              {paused
                ? `Back in ${Math.max(1, Math.round(((data.status?.pausedUntil ?? 0) - Date.now()) / 60_000))} minutes.`
                : data.shift?.mode === 'biometric' && data.shift.phase === 'waiting_punch'
                  ? 'Starts on first 3T punch.'
                  : data.shift?.mode === 'biometric' && data.shift.phase === 'ended'
                    ? `${DAY_LENGTH[data.shift.dayType ?? 'full']} shift complete.`
                    : `${data.reminders.filter((r) => r.enabled).length} habits active today.`}
            </p>
          </div>
          <p className="px-2 text-[length:var(--fs-micro)] text-sand-500/70">v{data.version} · on-device only</p>
        </div>
      </aside>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {/* The window's own buttons sit at the top right on Windows and Linux. */}
        <div className="pm-window-drag hidden h-9 shrink-0 items-center justify-end border-b border-white/[0.07] bg-carbon-950 sm:flex">
          <div className={bridge.app.platform === 'darwin' ? 'mr-3' : 'mr-[150px]'}>
            <NotificationBell data={data} openGeneral={openGeneral} />
          </div>
        </div>
        <main className="pm-scroll flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1680px] px-5 pb-12 pt-5 sm:px-8 sm:pt-6 lg:px-12">
            <UpdateBanner />
            {tab === 'overview' && (
              <Overview
                data={data}
                settings={settings}
                notify={() => undefined}
                onOpenGeneral={() => setTab('general')}
                onOpenLink3t={() => setLinkModalOpen(true)}
              />
            )}
            {tab === 'reminders' && <Reminders data={data} />}
            {tab === 'avatar' && <AvatarPanel data={data} settings={settings} />}
            {tab === 'general' && <General data={data} settings={settings} />}
          </div>
        </main>
      </div>

      <Link3tModal
        data={data}
        settings={settings}
        manualOpen={linkModalOpen}
        onManualClose={() => setLinkModalOpen(false)}
      />
    </div>
  )
}
