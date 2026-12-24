/**
 * Types shared between the Electron main process, the preload bridge and both
 * renderer windows. Keep this file free of runtime imports.
 */

export type AvatarState =
  | 'idle'
  | 'walking'
  | 'drinking'
  | 'stretching'
  | 'standing'
  | 'talking'
  | 'happy'
  | 'thinking'
  | 'sitting'
  | 'waving'

export type ReminderId = string

export interface NewReminderInput {
  label: string
  blurb: string
  message: string
  intervalMinutes: number
  durationSeconds: number
  animation: AvatarState
  accent: string
}

export interface Reminder {
  id: ReminderId
  label: string
  blurb: string
  /** What the avatar says when the reminder fires. Editable by the user. */
  message: string
  intervalMinutes: number
  /** Length of the activity, in seconds. Used for the countdown ring. */
  durationSeconds: number
  enabled: boolean
  animation: AvatarState
  /** Accent colour used by the settings UI. */
  accent: string
  glyph: string
}

export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export type SizePreset = 'small' | 'medium' | 'large'
export type ThemeMode = 'system' | 'light' | 'dark'
export type ShiftScheduleMode = 'manual' | 'biometric'
export type ShiftPhase = 'manual' | 'unconfigured' | 'waiting_punch' | 'active' | 'ended' | 'error'
export type AvatarChoice = 'boy' | 'girl' | 'boy-casual' | 'remy' | 'xbot' | 'robot' | 'woman'

/** How a reminder appears: the walking avatar, or a small bar at the top of the screen. */
export type ReminderStyle = 'avatar' | 'topbar'
export type TopBarPosition = 'left' | 'center' | 'right'

export interface AppSettings {
  companionName: string
  sizePreset: SizePreset
  corner: Corner
  /** Last known window position, in screen pixels. Null means "use corner". */
  position: { x: number; y: number } | null
  alwaysOnTop: boolean
  clickThrough: boolean
  showBubble: boolean
  voiceEnabled: boolean
  soundEnabled: boolean
  launchAtLogin: boolean
  snoozeMinutes: number
  /** Epoch ms. While in the future the engine stays quiet. */
  pausedUntil: number | null
  modelSource: 'procedural' | 'bundled' | 'file'
  modelPath: string | null
  /** Built-in avatar variant used when modelSource is `bundled`. */
  avatarChoice: AvatarChoice
  theme: ThemeMode
  shiftMode: ShiftScheduleMode
  biometricEmail: string
  biometricPromptDismissed: boolean
  reminderStyle: ReminderStyle
  topBarPosition: TopBarPosition
  /** Snow, kites, a sunset and the like over the whole screen. */
  screenEffects: boolean
  /** Santa, caps, flags and kites for the avatar. */
  festiveAvatar: boolean
  /** Show the weather and let it change the look. Uses the PC's location unless a place is chosen. */
  weatherEnabled: boolean
  weatherPlace: Place | null
}

export interface ReminderFire {
  reminderId: ReminderId
  message: string
  animation: AvatarState
  durationSeconds: number
  intervalMinutes: number
  firedAt: number
  /** False when this already is a "Remind me later" repeat. */
  canSnooze: boolean
  /** Set when this comes from the calendar rather than a break: "Meeting", "3:30 PM". */
  event?: { label: string; when: string }
  /** The goodbye at the end of the shift: the avatar walks in with its laptop bag. */
  shiftEnd?: { goodbye: string; effects: ScreenEffect[] }
}

/* ---------------------------------------------------------------- calendar */

export type EventType = 'meeting' | 'call' | 'task' | 'birthday' | 'other'
export type EventRepeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly'

/** Something the user put in the calendar. Dates are local. */
export interface CalendarEvent {
  id: number
  title: string
  type: EventType
  /** YYYY-MM-DD of the first occurrence. */
  date: string
  /** HH:MM, 24 hours. */
  time: string
  remindMinutes: number
  repeat: EventRepeat
  /** Also in the user's Google Calendar. */
  google: boolean
}
/** `key` is the same for every try at saving one new event, so a second try can't add it to Google twice. */
export type CalendarEventInput = Omit<CalendarEvent, 'id'> & { id?: number; key?: string }

/** An event read from Google Calendar. It is shown, never stored. */
export interface GoogleEvent {
  id: string
  /** The same for every repeat of one event. */
  series: string
  title: string
  /** First and last day, YYYY-MM-DD. */
  date: string
  endDate: string
  /** Null for a whole day. */
  start: number | null
  /** Its page in Google Calendar. */
  link: string | null
}

export interface GoogleState {
  /** This build knows how to sign in. */
  available: boolean
  /** The connected account. */
  email: string | null
}

export interface Festival {
  date: string
  name: string
  /** A public holiday, not only an observance. */
  holiday: boolean
  /** Depends on the moon and may move by a day. */
  tentative: boolean
}

export type FestivalTheme =
  | 'christmas'
  | 'new-year'
  | 'lohri'
  | 'sankranti'
  | 'republic-day'
  | 'holi'
  | 'independence-day'
  | 'diwali'
export type ScreenEffect = 'snow' | 'fireworks' | 'embers' | 'kites' | 'petals' | 'sunset' | 'night' | 'confetti'
  | 'rain' | 'storm' | 'blossom' | 'leaves' | 'gulal'

export type SeasonName = 'winter' | 'spring' | 'summer' | 'monsoon' | 'autumn'

export interface Season {
  /** The time of year in India; the look on a day without a festival. */
  name: SeasonName
  winter: boolean
  festival: FestivalTheme | null
  /** "Happy Dhanteras": festivals of several days have a name for each. */
  title?: string
}

/* ----------------------------------------------------------------- weather */

export interface Place {
  name: string
  latitude: number
  longitude: number
}

export type WeatherKind = 'clear' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow'

export interface Weather {
  kind: WeatherKind
  /** "Light rain". */
  text: string
  /** In °C. */
  temperature: number
  feelsLike: number
  humidity: number
  day: boolean
  place: string
  /** When it was fetched. */
  at: number
  /** The airport that measured it; null when it comes from a forecast. */
  station: { name: string; km: number; at: number } | null
  /** "Rain likely around 3 PM", when it is dry now. */
  soon: string | null
}

export interface WeatherState {
  /** `blocked`: location is off in Windows. `offline`: could not be fetched. */
  status: 'off' | 'loading' | 'ready' | 'blocked' | 'offline'
  weather: Weather | null
  /** How far off the PC's own location may be, in km, when that is too much to trust. */
  roughKm: number | null
}

/** A reminder that came due while the PC was off or asleep. */
export interface MissedEvent {
  id: number
  title: string
  start: number
}

export interface CalendarState {
  events: CalendarEvent[]
  festivals: Festival[]
  missed: MissedEvent[]
  season: Season
  google: GoogleState
}

export interface ReminderAction {
  reminderId: ReminderId
  action: 'completed' | 'snoozed' | 'dismissed'
}

export interface DayStats {
  completed: number
  snoozed: number
  dismissed: number
}

export interface DailyPoint extends DayStats {
  /** Local YYYY-MM-DD date key. */
  day: string
  /** Short weekday label (e.g. "Mon"). */
  label: string
}

export interface Stats {
  today: DayStats
  total: DayStats
  /** Consecutive days (ending today or yesterday) with at least one completion. */
  streakDays: number
  perReminder: Record<ReminderId, number>
  /** Last 7 days ordered oldest to today. */
  weekly: DailyPoint[]
  /** Completed break counts across 8 three-hour buckets today (00-03 .. 21-24). */
  hourlyToday: number[]
}

export type AvatarWalkDirection = 'left' | 'right'
export type AvatarMotion = {
  phase: 'enter' | 'stop' | 'exit' | 'hidden'
  direction?: AvatarWalkDirection
  /** Santa's sleigh is out instead of the avatar. */
  santa?: boolean
  /** Going home: with a laptop bag, to the middle of the screen. */
  goingHome?: boolean
  /** The way the window travels, for legs that keep up with it. */
  walk?: WalkMotion
}

export interface WalkMotion {
  /** In screen pixels. */
  distance: number
  durationMs: number
}

export interface ShiftPunch {
  direction: 'in' | 'out' | string
  authTime: string
}

export interface DailyShiftRecord {
  date: string
  inTime: string | null
  outTime: string | null
  shiftEndTime: string | null
  duration: number | null
  punches: ShiftPunch[]
}

/** How long today runs: a full day, a half day or a full day less a short leave. */
export type DayType = 'full' | 'half' | 'short'

/** Shift length for each day type: 9h 30m, half of it, and 2 hours less. */
export const DAY_TYPE_MINUTES: Record<DayType, number> = { full: 570, half: 285, short: 450 }

/** Working hours for today, in epoch ms. */
export interface ManualShift {
  startAt: number
  endAt: number
}

export interface ShiftStatus {
  mode: ShiftScheduleMode
  connected: boolean
  employeeName: string | null
  employeeNumber: string | null
  departmentId: string | null
  designation: string | null
  departmentName: string | null
  profileImage: string | null
  email: string | null
  /** Local YYYY-MM-DD date string used for today's attendance lookup. */
  date: string
  /** Epoch ms of today's first biometric "in" punch (null if not punched in yet or manual). */
  punchInAt: number | null
  /** Epoch ms of shift end (punchInAt + 9h 30m). */
  shiftEndAt: number | null
  /** Today's manual shift: first login + 9h 30m unless edited. Null before the first login. */
  manualShift: ManualShift | null
  /** Today's day type, chosen by the user; full unless changed. Both shift modes use it. */
  dayType: DayType
  todayPunches: ShiftPunch[]
  monthlyShifts: DailyShiftRecord[]
  phase: ShiftPhase
  lastSyncedAt: number | null
  error: string | null
}

export interface EngineStatus {
  pausedUntil: number | null
  nextFireAt: Partial<Record<ReminderId, number>>
  /** Minutes since the user last touched the keyboard / mouse. */
  idleMinutes: number
}

/** Where the app's own update stands. `unsupported` in development builds. */
/** A version for the bell: ready to install, or just installed. */
export interface UpdateNews {
  version: string
  /** A few lines from the GitHub release text. */
  notes: string[]
  /** When it happened; the notice goes away a day later. */
  at: number
}

export interface UpdateState {
  status: 'unsupported' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
  /** The new version, once one is found. */
  version?: string
  /** Download progress, 0 to 100. */
  percent?: number
  error?: string
  /** A newer version on GitHub, for the bell. */
  found?: UpdateNews
  /** Downloaded and waiting to install, for the bell. */
  ready?: UpdateNews
  /** Installed since jojo last ran, for the bell. */
  updated?: UpdateNews
}

export interface PixelmateApi {
  app: {
    version: () => Promise<string>
    platform: NodeJS.Platform
    openSettings: () => void
    hideAvatar: () => void
  }
  settings: {
    get: () => Promise<AppSettings>
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>
    onChange: (cb: (settings: AppSettings) => void) => () => void
  }
  reminders: {
    list: () => Promise<Reminder[]>
    create: (input: NewReminderInput) => Promise<Reminder[]>
    update: (id: ReminderId, patch: Partial<Reminder>) => Promise<Reminder[]>
    remove: (id: ReminderId) => Promise<Reminder[]>
    reset: () => Promise<Reminder[]>
    fireNow: (id: ReminderId) => Promise<void>
    acknowledge: (action: ReminderAction) => Promise<void>
    pause: (minutes: number | null) => Promise<EngineStatus>
    status: () => Promise<EngineStatus>
    onFire: (cb: (fire: ReminderFire) => void) => () => void
    onStatus: (cb: (status: EngineStatus) => void) => () => void
  }
  calendar: {
    get: () => Promise<CalendarState>
    /** Adds an event, or changes the one with the same id. */
    save: (input: CalendarEventInput) => Promise<CalendarState>
    remove: (id: number) => Promise<CalendarState>
    clearMissed: () => Promise<CalendarState>
    /** Opens the browser; settles when the user is done there. */
    connectGoogle: () => Promise<CalendarState>
    cancelGoogle: () => Promise<void>
    disconnectGoogle: () => Promise<CalendarState>
    /** Events in Google Calendar on these days, without the ones jojo put there. */
    googleEvents: (from: string, to: string) => Promise<GoogleEvent[]>
    /** Shows one of jojo's events in Google Calendar, in the browser. */
    openInGoogle: (id: number) => Promise<void>
    onChange: (cb: (state: CalendarState) => void) => () => void
  }
  weather: {
    get: () => Promise<WeatherState>
    /** Places in India with this name. */
    search: (name: string) => Promise<Place[]>
    /** Windows' own location settings. */
    openSettings: () => void
    onChange: (cb: (state: WeatherState) => void) => () => void
  }
  stats: {
    get: () => Promise<Stats>
    onChange: (cb: (stats: Stats) => void) => () => void
  }
  shift: {
    status: () => Promise<ShiftStatus>
    login: (email: string, password: string) => Promise<ShiftStatus>
    logout: () => Promise<ShiftStatus>
    refresh: () => Promise<ShiftStatus>
    /** The profile photo would not load (its link expires): fetch a fresh one. */
    photoFailed: () => void
    /** Change today's manual shift; times are "HH:MM". */
    setManual: (patch: { start?: string; end?: string }) => Promise<ShiftStatus>
    /** Full day, half day or short leave for today. */
    setDayType: (type: DayType) => Promise<ShiftStatus>
    onChange: (cb: (status: ShiftStatus) => void) => () => void
  }
  window: {
    setIgnoreMouse: (ignore: boolean) => void
    dragStart: (point: { x: number; y: number }) => void
    dragEnd: () => void
    resizeStart: (point: { x: number; y: number }) => void
    resizeEnd: () => void
    moveToCorner: (corner: Corner) => void
    snapToCorner: () => void
    onCursorProbe: (cb: (point: { x: number; y: number } | null) => void) => () => void
  }
  model: {
    loadBytes: () => Promise<{ name: string; buffer: ArrayBuffer } | null>
  }
  data: {
    location: () => Promise<string>
    clearHistory: () => Promise<Stats>
  }
  avatar: {
    /** Ask the avatar window to act out a state (used by settings previews). */
    play: (state: AvatarState, message?: string) => void
    onPlay: (cb: (payload: { state: AvatarState; message?: string; autoHide?: boolean }) => void) => () => void
    /** Walk to a screen edge, leave, and hide. */
    leave: () => void
    onMotion: (cb: (payload: AvatarMotion) => void) => () => void
  }
  updates: {
    state: () => Promise<UpdateState>
    /** Look for a new version now. */
    check: () => Promise<UpdateState>
    download: () => void
    /** Quit, install the downloaded version and start it. */
    install: () => void
    onChange: (cb: (state: UpdateState) => void) => () => void
  }
  topBar: {
    /** Show a sample reminder in the top bar, e.g. after changing its position. */
    preview: () => void
    onPreview: (cb: (fire: ReminderFire) => void) => () => void
    /** The bar finished closing; hide its window. */
    closed: () => void
    /** A picture of the screen behind the bar, for its frosted glass; null when it can't be taken. */
    onBackdrop: (cb: (backdrop: { url: string; light: boolean } | null) => void) => () => void
    /** The part of the window the bar covers; clicks elsewhere go to the app underneath. */
    setShape: (rect: { x: number; y: number; width: number; height: number }) => void
  }
}

declare global {
  interface Window {
    pixelmate?: PixelmateApi
  }
}
