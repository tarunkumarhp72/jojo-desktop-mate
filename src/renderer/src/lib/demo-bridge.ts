import { DEFAULT_REMINDERS, DEFAULT_SETTINGS } from '@shared/defaults'
import { checkEvent, clock, eventMessage } from '@shared/events'
import { bundledFestivals } from '@shared/festivals'
import { getAvatarDefinition } from '@shared/avatars'
import { planWalk } from '@shared/gait'
import { seasonOn } from '@shared/season'
import { placesFrom, placesUrl } from '@shared/weather'
import type {
  GoogleEvent,
  WeatherState,
  AppSettings,
  AvatarMotion,
  AvatarState,
  CalendarState,
  DailyPoint,
  DayStats,
  EngineStatus,
  ManualShift,
  PixelmateApi,
  Reminder,
  ReminderAction,
  ReminderFire,
  ReminderId,
  ShiftStatus,
  Stats
} from '@shared/types'

type Listener<T> = (payload: T) => void

/**
 * In-memory stand-in for the Electron bridge. It exists so the renderer can be
 * opened in a normal browser (`npm run preview:web`) while designing the UI.
 * Nothing here touches the real database.
 */
export function createDemoBridge(): PixelmateApi {
  const settings: AppSettings = { ...DEFAULT_SETTINGS }
  // `?avatar=woman` previews a specific gallery avatar in the browser.
  const avatarParam = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('avatar')
  if (avatarParam) settings.avatarChoice = avatarParam as AppSettings['avatarChoice']
  let reminders: Reminder[] = DEFAULT_REMINDERS.map((reminder) => ({ ...reminder }))
  const events: { id: ReminderId; action: 'completed' | 'snoozed' | 'dismissed'; at: number }[] = []

  const settingsListeners = new Set<Listener<AppSettings>>()
  const fireListeners = new Set<Listener<ReminderFire>>()
  const statusListeners = new Set<Listener<EngineStatus>>()
  const statsListeners = new Set<Listener<Stats>>()
  const shiftListeners = new Set<Listener<ShiftStatus>>()
  const playListeners = new Set<Listener<{ state: AvatarState; message?: string }>>()
  const motionListeners = new Set<Listener<AvatarMotion>>()

  const emptyDay = (): DayStats => ({ completed: 0, snoozed: 0, dismissed: 0 })

  const dayKey = (d: Date): string => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const DEMO_SHIFT_MS = (9 * 60 + 30) * 60_000
  const demoManualShift = (): ManualShift => {
    const startAt = Date.now() - 3600_000
    return { startAt, endAt: startAt + DEMO_SHIFT_MS }
  }

  let demoShift: ShiftStatus = {
    mode: settings.shiftMode,
    connected: false,
    employeeName: null,
    employeeNumber: null,
    departmentId: null,
    designation: null,
    departmentName: null,
    profileImage: null,
    email: null,
    date: dayKey(new Date()),
    punchInAt: null,
    shiftEndAt: null,
    manualShift: demoManualShift(),
    dayType: 'full',
    todayPunches: [],
    monthlyShifts: [],
    phase: 'manual',
    lastSyncedAt: null,
    error: null
  }

  const buildStats = (): Stats => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const today = emptyDay()
    const total = emptyDay()
    const perReminder = Object.fromEntries(DEFAULT_REMINDERS.map((r) => [r.id, 0])) as Record<ReminderId, number>

    const weekStart = new Date(start)
    weekStart.setDate(weekStart.getDate() - 6)
    const weeklyMap = new Map<string, DailyPoint>()
    const weekly: DailyPoint[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart)
      d.setDate(weekStart.getDate() + i)
      const key = dayKey(d)
      const pt: DailyPoint = { day: key, label: d.toLocaleDateString('en-US', { weekday: 'short' }), ...emptyDay() }
      weeklyMap.set(key, pt)
      weekly.push(pt)
    }
    const hourlyToday = Array.from({ length: 8 }, () => 0)

    for (const event of events) {
      total[event.action] += 1
      if (event.at >= start.getTime()) {
        today[event.action] += 1
        if (event.action === 'completed') {
          perReminder[event.id] = (perReminder[event.id] ?? 0) + 1
          hourlyToday[Math.min(7, Math.floor(new Date(event.at).getHours() / 3))] += 1
        }
      }
      const pt = weeklyMap.get(dayKey(new Date(event.at)))
      if (pt) pt[event.action] += 1
    }

    return { today, total, streakDays: today.completed > 0 ? 1 : 0, perReminder, weekly, hourlyToday }
  }

  const status = (): EngineStatus => {
    const nextFireAt: EngineStatus['nextFireAt'] = {}
    for (const reminder of reminders) {
      if (reminder.enabled) nextFireAt[reminder.id] = Date.now() + reminder.intervalMinutes * 60_000
    }
    return { pausedUntil: settings.pausedUntil, nextFireAt, idleMinutes: 2 }
  }

  const emitSettings = (): void => settingsListeners.forEach((listener) => listener({ ...settings }))
  const emitStats = (): void => statsListeners.forEach((listener) => listener(buildStats()))

  const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
  const demoReminder = params.get('reminder')
  if (demoReminder) {
    setTimeout(() => {
      const reminder = reminders.find((r) => r.id === demoReminder) ?? reminders[0]
      const payload: ReminderFire = {
        reminderId: reminder.id,
        message: reminder.message,
        animation: reminder.animation,
        durationSeconds: reminder.durationSeconds,
        intervalMinutes: reminder.intervalMinutes,
        firedAt: Date.now(),
        canSnooze: true
      }
      fireListeners.forEach((listener) => listener(payload))
    }, 900)
  }

  // `?walk=right` (or left) walks 900 pixels the way the real window does.
  const walkTo = params.get('walk') as 'left' | 'right' | null
  if (walkTo) {
    setTimeout(() => {
      const walk = planWalk(900, getAvatarDefinition(settings.avatarChoice).walkSpeed, window.innerHeight)
      ;(window as unknown as { __walk: object }).__walk = { ...walk, startedAt: performance.now() }
      motionListeners.forEach((listener) => listener({ phase: 'enter', direction: walkTo, walk, goingHome: params.has('home') }))
      setTimeout(() => motionListeners.forEach((listener) => listener({ phase: 'stop', direction: walkTo })), walk.durationMs)
    }, Number(params.get('after') ?? 3000))
  }

  // `?home=1` shows the end of the shift; with `walk` the avatar walks in with its bag.
  if (params.has('home') && !walkTo) {
    setTimeout(() => {
      motionListeners.forEach((listener) => listener({ phase: 'enter', direction: 'right', goingHome: true }))
      motionListeners.forEach((listener) => listener({ phase: 'stop', direction: 'right' }))
      fireListeners.forEach((listener) =>
        listener({
          reminderId: 'shift-end',
          message: 'Shift complete!',
          animation: 'waving',
          durationSeconds: 60,
          intervalMinutes: 0,
          firedAt: Date.now(),
          canSnooze: true,
          event: { label: '9h 30m', when: '7 breaks · 5 water' },
          shiftEnd: { goodbye: 'See you tomorrow!', effects: ['sunset'] }
        })
      )
    }, 1500)
  }

  // `?santa=enter` (or stop, exit) shows the sleigh; add `&direction=left` to turn it round.
  const santaPhase = params.get('santa') as AvatarMotion['phase'] | null
  if (santaPhase) {
    const direction = params.get('direction') === 'left' ? 'left' : 'right'
    setTimeout(() => motionListeners.forEach((listener) => listener({ phase: santaPhase, direction, santa: true })), 300)
  }

  // `?today=2027-01-13` previews another day; `?event=1` shows a calendar reminder.
  const [ty, tm, td] = (params.get('today') ?? dayKey(new Date())).split('-').map(Number)
  let nextEventId = 1
  const calendar: CalendarState = {
    events: [],
    festivals: bundledFestivals(),
    missed: [],
    google: { available: params.get('google') !== 'none', email: params.get('google') === 'on' ? 'you@gmail.com' : null },
    season: seasonOn(bundledFestivals(), new Date(ty, tm - 1, td))
  }
  // `?weather=rain&temp=27&night=1` shows a sky; `?weather=blocked` the message without a location.
  const TEXT = { clear: 'Sunny', cloudy: 'Partly cloudy', fog: 'Foggy', rain: 'Light rain', storm: 'Thunderstorm', snow: 'Snow' }
  const weatherListeners = new Set<Listener<WeatherState>>()
  const weatherNow = (): WeatherState => {
    if (!settings.weatherEnabled) return { status: 'off', weather: null, roughKm: null }
    const asked = params.get('weather') ?? 'clear'
    if (asked === 'blocked' || asked === 'offline') return { status: asked, weather: null, roughKm: null }
    const kind = (asked in TEXT ? asked : 'clear') as keyof typeof TEXT
    const temperature = Number(params.get('temp') ?? 24)
    const day = !params.has('night')
    return {
      status: 'ready',
      weather: {
        kind,
        text: kind === 'clear' && !day ? 'Clear night' : TEXT[kind],
        temperature,
        feelsLike: temperature + 1,
        humidity: 62,
        day,
        place: settings.weatherPlace?.name ?? 'Connaught Place, New Delhi',
        at: Date.now(),
        station: { name: 'New Delhi', km: 12, at: Date.now() - 12 * 60_000 },
        soon: params.get('soon')
      },
      roughKm: params.has('rough') && !settings.weatherPlace ? 40 : null
    }
  }
  if (params.has('weather')) settings.weatherEnabled = true
  const calendarListeners = new Set<Listener<CalendarState>>()
  const emitCalendar = (): CalendarState => {
    calendar.events = [...calendar.events].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    calendarListeners.forEach((listener) => listener({ ...calendar }))
    return { ...calendar }
  }
  if (params.has('event')) {
    const start = Date.now() + 10 * 60_000
    setTimeout(
      () =>
        fireListeners.forEach((listener) =>
          listener({
            reminderId: 'event:1',
            message: eventMessage({ title: 'Client meeting', type: 'meeting' }, start, Date.now()),
            animation: 'waving',
            durationSeconds: 60,
            intervalMinutes: 0,
            firedAt: Date.now(),
            canSnooze: true,
            event: { label: 'Meeting', when: clock(start) }
          })
        ),
      900
    )
  }

  const api: PixelmateApi = {
    app: {
      version: async () => '1.0.0-demo',
      platform: 'win32',
      openSettings: () => undefined,
      hideAvatar: () => undefined
    },
    settings: {
      get: async () => ({ ...settings }),
      update: async (patch) => {
        Object.assign(settings, patch)
        emitSettings()
        weatherListeners.forEach((listener) => listener(weatherNow()))
        return { ...settings }
      },
      onChange: (callback) => {
        settingsListeners.add(callback)
        return () => settingsListeners.delete(callback)
      }
    },
    reminders: {
      list: async () => reminders.map((r) => ({ ...r })),
      create: async (input) => {
        reminders = [
          ...reminders,
          {
            id: `custom-${Date.now()}`,
            label: input.label.trim() || 'Custom break',
            blurb: input.blurb.trim() || 'Time for a quick break.',
            message: input.message.trim() || input.blurb.trim() || 'Time for a quick break.',
            intervalMinutes: input.intervalMinutes,
            durationSeconds: input.durationSeconds,
            enabled: true,
            animation: input.animation,
            accent: input.accent || '#a1a1aa',
            glyph: '•'
          }
        ]
        return reminders.map((r) => ({ ...r }))
      },
      update: async (id, patch) => {
        reminders = reminders.map((r) => (r.id === id ? { ...r, ...patch, id } : r))
        return reminders.map((r) => ({ ...r }))
      },
      remove: async (id) => {
        reminders = reminders.filter((r) => r.id !== id)
        return reminders.map((r) => ({ ...r }))
      },
      reset: async () => {
        reminders = DEFAULT_REMINDERS.map((r) => ({ ...r }))
        return reminders.map((r) => ({ ...r }))
      },
      fireNow: async (id) => {
        const reminder = reminders.find((r) => r.id === id)
        if (!reminder) return
        const payload: ReminderFire = {
          reminderId: reminder.id,
          message: reminder.message,
          animation: reminder.animation,
          durationSeconds: reminder.durationSeconds,
          intervalMinutes: reminder.intervalMinutes,
          firedAt: Date.now(),
          canSnooze: true
        }
        fireListeners.forEach((listener) => listener(payload))
      },
      acknowledge: async (action: ReminderAction) => {
        events.push({ id: action.reminderId, action: action.action, at: Date.now() })
        emitStats()
      },
      pause: async (minutes) => {
        settings.pausedUntil = minutes === null ? null : Date.now() + minutes * 60_000
        emitSettings()
        return status()
      },
      status: async () => status(),
      onFire: (callback) => {
        fireListeners.add(callback)
        return () => fireListeners.delete(callback)
      },
      onStatus: (callback) => {
        statusListeners.add(callback)
        return () => statusListeners.delete(callback)
      }
    },
    calendar: {
      get: async () => ({ ...calendar }),
      save: async (input) => {
        const event = { ...checkEvent(input), id: input.id ?? nextEventId++ }
        calendar.events = [...calendar.events.filter((item) => item.id !== event.id), event]
        return emitCalendar()
      },
      remove: async (id) => {
        calendar.events = calendar.events.filter((item) => item.id !== id)
        return emitCalendar()
      },
      clearMissed: async () => {
        calendar.missed = []
        return emitCalendar()
      },
      // `?google=on` starts connected, `?google=none` is a build without the sign-in.
      connectGoogle: async () => {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        calendar.google = { available: true, email: 'you@gmail.com' }
        return emitCalendar()
      },
      cancelGoogle: async () => undefined,
      openInGoogle: async () => undefined,
      googleEvents: async () => {
        const on = (days: number, hour: number | null, title: string, length = 0): GoogleEvent => {
          const at = new Date()
          at.setDate(at.getDate() + days)
          at.setHours(hour ?? 0, 0, 0, 0)
          const last = new Date(at)
          last.setDate(last.getDate() + length)
          return { id: title, series: title, title, date: dayKey(at), endDate: dayKey(last), start: hour === null ? null : at.getTime(), link: null }
        }
        return calendar.google.email
          ? [on(0, 16, 'Design review'), on(1, 11, 'Sprint planning'), on(4, null, 'Team trip', 2), on(6, 15, 'Doctor')]
          : []
      },
      disconnectGoogle: async () => {
        calendar.google = { available: true, email: null }
        return emitCalendar()
      },
      onChange: (callback) => {
        calendarListeners.add(callback)
        return () => calendarListeners.delete(callback)
      }
    },
    weather: {
      get: async () => weatherNow(),
      search: async (name) => placesFrom(await (await fetch(placesUrl(name))).json()),
      openSettings: () => undefined,
      onChange: (cb) => {
        weatherListeners.add(cb)
        return () => weatherListeners.delete(cb)
      }
    },
    stats: {
      get: async () => buildStats(),
      onChange: (callback) => {
        statsListeners.add(callback)
        return () => statsListeners.delete(callback)
      }
    },
    shift: {
      status: async () => ({ ...demoShift, mode: settings.shiftMode }),
      login: async (email) => {
        const now = Date.now()
        const start = now - 2 * 3600_000
        const today = dayKey(new Date())
        const yday = new Date(now - 86_400_000)
        const d2 = new Date(now - 2 * 86_400_000)
        const demoAvatar =
          "data:image/svg+xml;utf8," +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0ea5e9"/><circle cx="32" cy="24" r="11" fill="#f8fafc"/><path d="M14 54c3-10 12-15 18-15s15 5 18 15" fill="#f8fafc"/></svg>'
          )
        const todayPunches = [
          { direction: 'in', authTime: '09:38:36' },
          { direction: 'out', authTime: '11:02:14' },
          { direction: 'in', authTime: '11:18:05' }
        ]
        demoShift = {
          mode: 'biometric',
          connected: true,
          employeeName: 'Demo User',
          employeeNumber: 'DEMO001',
          departmentId: '1',
          designation: 'Software Engineer',
          departmentName: 'Product',
          profileImage: demoAvatar,
          email,
          date: today,
          punchInAt: start,
          shiftEndAt: start + DEMO_SHIFT_MS,
          manualShift: demoShift.manualShift,
          dayType: demoShift.dayType,
          todayPunches,
          monthlyShifts: [
            {
              date: today,
              inTime: '09:38:36',
              outTime: null,
              shiftEndTime: '19:08:36',
              duration: 2.1,
              punches: todayPunches
            },
            {
              date: dayKey(yday),
              inTime: '10:15:10',
              outTime: '19:52:40',
              shiftEndTime: '19:45:10',
              duration: 9.37,
              punches: [
                { direction: 'in', authTime: '10:15:10' },
                { direction: 'out', authTime: '19:52:40' }
              ]
            },
            {
              date: dayKey(d2),
              inTime: '09:50:00',
              outTime: '19:30:12',
              shiftEndTime: '19:20:00',
              duration: 9.40,
              punches: [
                { direction: 'in', authTime: '09:50:00' },
                { direction: 'out', authTime: '19:30:12' }
              ]
            },
            {
              date: dayKey(new Date(d2.getTime() - 86_400_000 * 2)),
              inTime: '10:28:00',
              outTime: '18:03:00',
              shiftEndTime: '19:58:00',
              duration: 7.34,
              punches: [
                { direction: 'in', authTime: '10:28:00' },
                { direction: 'out', authTime: '18:03:00' }
              ]
            },
            {
              date: dayKey(new Date(d2.getTime() - 86_400_000 * 3)),
              inTime: '10:05:00',
              outTime: '14:55:00',
              shiftEndTime: '19:35:00',
              duration: 4.5,
              punches: [
                { direction: 'in', authTime: '10:05:00' },
                { direction: 'out', authTime: '14:55:00' }
              ]
            }
          ],
          phase: 'active',
          lastSyncedAt: now,
          error: null
        }
        settings.shiftMode = 'biometric'
        settings.biometricEmail = email
        settings.biometricPromptDismissed = true
        settingsListeners.forEach((l) => l({ ...settings }))
        shiftListeners.forEach((l) => l(demoShift))
        return demoShift
      },
      setManual: async ({ start, end }) => {
        const at = (value: string): number => {
          const [h, m] = value.split(':').map(Number)
          return new Date().setHours(h, m, 0, 0)
        }
        const current = demoShift.manualShift ?? demoManualShift()
        const startAt = start ? at(start) : current.startAt
        demoShift = {
          ...demoShift,
          manualShift: { startAt, endAt: end ? at(end) : start ? startAt + DEMO_SHIFT_MS : current.endAt }
        }
        shiftListeners.forEach((l) => l(demoShift))
        return demoShift
      },
      setDayType: async (dayType) => {
        const minutes = { full: 570, half: 285, short: 450 }[dayType]
        const manual = demoShift.manualShift
        demoShift = {
          ...demoShift,
          dayType,
          shiftEndAt: demoShift.punchInAt !== null ? demoShift.punchInAt + minutes * 60_000 : null,
          manualShift: manual ? { startAt: manual.startAt, endAt: manual.startAt + minutes * 60_000 } : manual
        }
        shiftListeners.forEach((l) => l(demoShift))
        return demoShift
      },
      logout: async () => {
        settings.shiftMode = 'manual'
        demoShift = {
          ...demoShift,
          mode: 'manual',
          connected: false,
          designation: null,
          departmentName: null,
          profileImage: null,
          punchInAt: null,
          shiftEndAt: null,
          todayPunches: [],
          monthlyShifts: [],
          phase: 'manual'
        }
        settingsListeners.forEach((l) => l({ ...settings }))
        shiftListeners.forEach((l) => l(demoShift))
        return demoShift
      },
      photoFailed: () => undefined,
      refresh: async () => {
        shiftListeners.forEach((l) => l(demoShift))
        return demoShift
      },
      onChange: (callback) => {
        shiftListeners.add(callback)
        return () => shiftListeners.delete(callback)
      }
    },
    window: {
      setIgnoreMouse: () => undefined,
      dragStart: () => undefined,
      dragEnd: () => undefined,
      resizeStart: () => undefined,
      resizeEnd: () => undefined,
      moveToCorner: () => undefined,
      snapToCorner: () => undefined,
      onCursorProbe: () => () => undefined
    },
    model: {
      loadBytes: async () => null
    },
    data: {
      location: async () => '%APPDATA%/jojo/pixelmate.db (demo)',
      clearHistory: async () => {
        events.length = 0
        emitStats()
        return buildStats()
      }
    },
    avatar: {
      play: (state, message) => playListeners.forEach((listener) => listener({ state, message })),
      onPlay: (callback) => {
        playListeners.add(callback)
        return () => playListeners.delete(callback)
      },
      leave: () => {
        motionListeners.forEach((listener) => listener({ phase: 'hidden' }))
      },
      onMotion: (callback) => {
        motionListeners.add(callback)
        return () => motionListeners.delete(callback)
      }
    },
    updates: {
      state: async () => ({ status: 'unsupported' as const }),
      check: async () => ({ status: 'unsupported' as const }),
      download: () => undefined,
      install: () => undefined,
      onChange: () => () => undefined
    },
    topBar: {
      preview: () => undefined,
      onPreview: () => () => undefined,
      closed: () => undefined,
      setShape: () => undefined,
      // `?behind=light` or `dark` puts something behind the glass.
      onBackdrop: (listener) => {
        const behind = params.get('behind')
        if (behind) {
          const [a, b] = behind === 'light' ? ['%23f4f6fa', '%23cfdcf2'] : ['%23101820', '%23344a66']
          const url = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='460' height='150'%3E%3Crect width='460' height='150' fill='${a}'/%3E%3Cpath d='M120 0h140v150H60Z' fill='${b}'/%3E%3C/svg%3E`
          setTimeout(() => listener({ url, light: behind === 'light' }), 100)
        }
        return () => undefined
      }
    }
  }

  // Handy while previewing in a browser: __pixelmate.avatar.play('walking')
  if (typeof window !== 'undefined') {
    ;(window as unknown as { __pixelmate?: PixelmateApi }).__pixelmate = api
  }

  // Handle for browser automation (screenshot tests drive avatar states through it).
  if (typeof window !== 'undefined') (window as unknown as { __pixelmateDemo: PixelmateApi }).__pixelmateDemo = api
  return api
}
