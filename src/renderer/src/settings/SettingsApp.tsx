import { useState } from 'react'
import { AvatarPanel } from './panels/AvatarPanel'
import { General } from './panels/General'
import { Overview } from './panels/Overview'
import { Reminders } from './panels/Reminders'
import { Icon, type IconName } from './ui'
import { useDeskData } from './useDeskData'

type Tab = 'overview' | 'reminders' | 'avatar' | 'general'

const NAV: { id: Tab; label: string; icon: IconName; hint: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'home', hint: 'Today at a glance' },
  { id: 'reminders', label: 'Reminders', icon: 'bell', hint: 'Interval and wording' },
  { id: 'avatar', label: 'Avatar', icon: 'person', hint: 'Window and 3D model' },
  { id: 'general', label: 'General', icon: 'sliders', hint: 'Startup, sound, data' }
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

  if (!data.settings) {
    return (
      <div className="grid h-screen place-items-center bg-carbon-950 text-[12px] text-sand-500">
        Loading your companion…
      </div>
    )
  }

  const settings = data.settings
  const paused = Boolean(data.status?.pausedUntil && data.status.pausedUntil > Date.now())
  const active = NAV.find((item) => item.id === tab) ?? NAV[0]

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-carbon-950 text-sand-100 md:flex-row">
      <aside className="relative z-10 flex shrink-0 flex-row items-center justify-between gap-3 border-b border-white/[0.07] bg-carbon-900 px-3 py-2.5 md:w-[228px] md:flex-col md:items-stretch md:justify-start md:border-b-0 md:border-r md:py-4">
        <div className="flex items-center gap-2.5 px-1 md:px-2">
          <BrandMark />
          <div className="hidden sm:block">
            <p className="font-display text-[13.5px] font-semibold tracking-[-0.01em] text-sand-100">jojo-desktop-mate</p>
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-sand-500">Health companion</p>
          </div>
        </div>

        <nav className="flex flex-row gap-1 md:mt-6 md:flex-col md:space-y-0.5 md:gap-0">
          {NAV.map((item) => {
            const isActive = item.id === tab
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`pm-focus group relative flex items-center gap-2 rounded-md px-2.5 py-2 text-left transition md:w-full md:gap-2.5 ${
                  isActive ? 'bg-white/[0.07] text-sand-100' : 'text-sand-500 hover:bg-white/[0.04] hover:text-sand-200'
                }`}
              >
                {isActive && (
                  <span className="hidden md:block absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-sm bg-mint-400" />
                )}
                <span className={isActive ? 'text-mint-300' : 'text-sand-500 group-hover:text-sand-300'}>
                  <Icon name={item.icon} />
                </span>
                <span className="flex-1">
                  <span className="block text-[12px] font-medium md:text-[12.5px]">{item.label}</span>
                  <span className="hidden text-[10.5px] text-sand-500/80 md:block">{item.hint}</span>
                </span>
              </button>
            )
          })}
        </nav>

        <div className="hidden md:mt-auto md:block md:space-y-2">
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
            <div className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${paused ? 'bg-amber-300' : 'bg-mint-400'}`} />
              <p className="text-[11px] font-medium text-sand-200">
                {paused ? 'Reminders paused' : 'Reminders running'}
              </p>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-sand-500">
              {paused
                ? `Back in ${Math.max(1, Math.round(((data.status?.pausedUntil ?? 0) - Date.now()) / 60_000))} minutes.`
                : `${data.reminders.filter((r) => r.enabled).length} habits active today.`}
            </p>
            <button
              type="button"
              onClick={() => void data.pause(paused ? null : 60)}
              className="pm-focus mt-2 w-full rounded-md bg-white/[0.06] py-1 text-[10.5px] font-medium text-sand-300 transition hover:bg-white/[0.1] hover:text-sand-100"
            >
              {paused ? 'Resume' : 'Pause 1 hour'}
            </button>
          </div>
          <p className="px-1 text-[10px] text-sand-500/70">v{data.version} · on-device only</p>
        </div>
      </aside>

      <main className="pm-scroll relative z-10 flex-1 overflow-y-auto">
        <div className="w-full px-4 pb-10 pt-5 sm:px-7 sm:pt-7 lg:px-9">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-mint-400/70">
            {active.hint}
          </p>

          {tab === 'overview' && <Overview data={data} settings={settings} notify={() => undefined} />}
          {tab === 'reminders' && <Reminders data={data} />}
          {tab === 'avatar' && <AvatarPanel data={data} settings={settings} />}
          {tab === 'general' && <General data={data} settings={settings} />}
        </div>
      </main>
    </div>
  )
}
