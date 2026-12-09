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
    <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-600 shadow-[0_8px_24px_-10px_rgba(31,184,135,0.9)]">
      <svg viewBox="0 0 20 20" className="h-4 w-4 text-carbon-950" fill="currentColor">
        <path d="M10 2.6s5.2 5.3 5.2 9a5.2 5.2 0 0 1-10.4 0c0-3.7 5.2-9 5.2-9Z" />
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
    <div className="flex h-screen overflow-hidden bg-carbon-950 text-sand-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(900px_420px_at_-10%_-10%,rgba(31,184,135,0.10),transparent_60%),radial-gradient(700px_400px_at_110%_10%,rgba(56,189,248,0.06),transparent_55%)]" />

      <aside className="relative z-10 flex w-[232px] shrink-0 flex-col border-r border-white/[0.06] bg-carbon-900/50 px-3 py-4">
        <div className="flex items-center gap-2.5 px-2">
          <BrandMark />
          <div>
            <p className="font-display text-[14px] font-semibold tracking-[-0.01em] text-sand-100">jojo-desktop-mate</p>
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-sand-500">Health companion</p>
          </div>
        </div>

        <nav className="mt-6 space-y-0.5">
          {NAV.map((item) => {
            const isActive = item.id === tab
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`pm-focus group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                  isActive ? 'bg-white/[0.06] text-sand-100' : 'text-sand-500 hover:bg-white/[0.03] hover:text-sand-200'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-mint-400" />
                )}
                <span className={isActive ? 'text-mint-300' : 'text-sand-500 group-hover:text-sand-300'}>
                  <Icon name={item.icon} />
                </span>
                <span className="flex-1">
                  <span className="block text-[12.5px] font-medium">{item.label}</span>
                  <span className="block text-[10.5px] text-sand-500/80">{item.hint}</span>
                </span>
              </button>
            )
          })}
        </nav>

        <div className="mt-auto space-y-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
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
              className="pm-focus mt-2 w-full rounded-md bg-white/[0.05] py-1 text-[10.5px] font-medium text-sand-300 transition hover:bg-white/[0.09] hover:text-sand-100"
            >
              {paused ? 'Resume' : 'Pause 1 hour'}
            </button>
          </div>
          <p className="px-1 text-[10px] text-sand-500/70">v{data.version} · on-device only</p>
        </div>
      </aside>

      <main className="pm-scroll relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[820px] px-8 pb-12 pt-8">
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
