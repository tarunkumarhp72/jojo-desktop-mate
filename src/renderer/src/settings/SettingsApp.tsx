import { useCallback, useEffect, useState } from 'react'
import { bridge } from '../lib/bridge'
import { AvatarPanel } from './panels/AvatarPanel'
import { General } from './panels/General'
import { Overview } from './panels/Overview'
import { Reminders } from './panels/Reminders'
import { Link3tModal } from './Link3tModal'
import type { MissedEvent } from '@shared/types'
import { Icon, type IconName } from './ui'
import { useDeskData } from './useDeskData'
import { NotificationBell } from './NotificationBell'
import { UpdateBanner } from './UpdateBanner'
import { ChristmasBackdrop, ChristmasTree, LightString, SantaHat, SidebarSnow } from './Christmas'
import { Bunting, FestivalBackdrop, FestivalEmblem, SidebarDrift, type DashboardLook } from './Festival'
import { useCalendar } from '../lib/useCalendar'
import { useWeather } from '../lib/useWeather'
import { Calendar } from './panels/Calendar'

type Tab = 'overview' | 'reminders' | 'calendar' | 'avatar' | 'general'

const NAV: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'reminders', label: 'Reminders', icon: 'bell' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'avatar', label: 'Avatar', icon: 'person' },
  { id: 'general', label: 'General', icon: 'sliders' }
]

const NONE: MissedEvent[] = []

function BrandMark({ festive }: { festive: boolean }) {
  return (
    <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/15 bg-[#242426]">
      {festive && <SantaHat className="absolute -left-2.5 -top-3 z-10 w-8 -rotate-[18deg]" />}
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

  const { calendar, season } = useCalendar()
  const festive = season.festival === 'christmas'
  // Never a bare page: without a festival, the season.
  const festival: DashboardLook | null = season.festival === 'christmas' ? null : (season.festival ?? season.name)
  const weather = useWeather()
  const sky = festival && !season.festival ? weather.weather : null
  const night = sky !== null && !sky.day
  // It gets dark in here when it is dark outside, unless the user has chosen White.
  const gloomy = night || sky?.kind === 'storm'
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = (): void => {
      const resolved = themeSetting === 'system' ? (mq.matches || gloomy ? 'dark' : 'light') : themeSetting
      document.documentElement.dataset.theme = resolved
    }
    apply()
    if (themeSetting !== 'system') return
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [themeSetting, gloomy])
  useEffect(() => {
    document.documentElement.toggleAttribute('data-night', night && themeSetting !== 'light')
  }, [night, themeSetting])
  useEffect(() => {
    const page = document.documentElement
    page.dataset.season = season.festival ?? season.name
    page.toggleAttribute('data-festive', festival !== null)
  }, [season.festival, season.name, festival])

  // The decorations rest while another window is in use.
  useEffect(() => {
    const page = document.documentElement
    const update = (): void => {
      page.toggleAttribute('data-resting', document.hidden || !document.hasFocus())
    }
    update()
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  if (!data.settings) {
    return (
      <div className="pm-settings-root grid h-screen place-items-center bg-carbon-950 text-[length:var(--fs-body)] text-sand-500">
        Loading…
      </div>
    )
  }

  const settings = data.settings

  return (
    <div className="pm-settings-root flex h-screen flex-col overflow-hidden bg-carbon-950 text-sand-100 sm:flex-row">
      <div className="pm-window-drag pointer-events-auto absolute inset-x-0 top-0 z-30 h-9 sm:right-auto sm:w-[196px] md:w-[228px]" />
      <aside className="pm-sidebar relative z-10 flex shrink-0 flex-row items-center justify-between gap-3 border-b border-white/[0.07] bg-carbon-900 px-3 pb-2.5 pt-9 sm:w-[196px] md:w-[228px] sm:flex-col sm:items-stretch sm:justify-start sm:border-b-0 sm:border-r sm:pb-5 sm:pt-9">
        {festive && <SidebarSnow />}
        {festival && <SidebarDrift festival={festival} weather={weather.weather} />}
        <div className="flex items-center gap-2.5 px-1 md:px-2">
          <BrandMark festive={festive} />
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
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`pm-focus group relative flex items-center gap-2 rounded-md px-2.5 py-2 text-left transition sm:w-full sm:gap-2.5 ${
                  isActive ? 'bg-white/[0.07] text-sand-100' : 'text-sand-500 hover:bg-white/[0.04] hover:text-sand-200'
                }`}
              >
                {isActive && (
                  <span className="hidden sm:block absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-sm bg-mint-400" />
                )}
                <span className={`hidden sm:block ${isActive ? 'text-mint-300' : 'text-sand-500 group-hover:text-sand-300'}`}>
                  <Icon name={item.icon} />
                </span>
                <span className="flex-1 text-[length:var(--fs-body)] font-medium">{item.label}</span>
              </button>
            )
          })}
        </nav>

        {festive && (
          <div className="hidden sm:mt-auto sm:block">
            <ChristmasTree />
          </div>
        )}
        {festival && (
          <div className="hidden sm:mt-auto sm:block">
            <FestivalEmblem festival={festival} />
          </div>
        )}
        <div className={`hidden sm:block sm:space-y-2 sm:mt-1`}>
          <p className="px-2 text-[length:var(--fs-micro)] text-sand-500/70">v{data.version} · on-device only</p>
        </div>
      </aside>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {festive && <ChristmasBackdrop />}
        {festival && <FestivalBackdrop festival={festival} weather={weather.weather} />}
        {/* The window's own buttons sit at the top right on Windows and Linux. */}
        <div className="pm-title-bar pm-window-drag hidden h-9 shrink-0 items-center justify-end border-b border-white/[0.07] bg-carbon-950 sm:flex">
          <div className={bridge.app.platform === 'darwin' ? 'mr-3' : 'mr-[150px]'}>
            <NotificationBell data={data} missed={calendar?.missed ?? NONE} openGeneral={openGeneral} />
          </div>
        </div>
        <main className="pm-scroll flex-1 overflow-y-auto">
          {festive && <LightString />}
          {festival && <Bunting festival={festival} />}
          <div className={`mx-auto w-full max-w-[1680px] px-5 pb-12 sm:px-8 lg:px-12 ${season.festival ? 'pt-11' : 'pt-5 sm:pt-6'}`}>
            <UpdateBanner />
            {tab === 'overview' && (
              <Overview
                data={data}
                settings={settings}
                season={season}
                weather={weather}
                notify={() => undefined}
                onOpenGeneral={() => setTab('general')}
                onOpenLink3t={() => setLinkModalOpen(true)}
              />
            )}
            {tab === 'reminders' && <Reminders data={data} />}
            {tab === 'calendar' && calendar && <Calendar calendar={calendar} />}
            {tab === 'avatar' && <AvatarPanel data={data} settings={settings} />}
            {tab === 'general' && <General data={data} settings={settings} weather={weather} />}
          </div>
        </main>
      </div>

      <Link3tModal
        data={data}
        settings={settings}
        season={season}
        manualOpen={linkModalOpen}
        onManualClose={() => setLinkModalOpen(false)}
      />
    </div>
  )
}
