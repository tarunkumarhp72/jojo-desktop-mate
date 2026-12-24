import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { REMIND_BEFORE, clock, nextStart, occursOn, startsAt, timeProblem } from '@shared/events'
import { addDays, dateKey } from '@shared/festivals'
import type { CalendarEvent, CalendarState, EventRepeat, EventType, Festival, GoogleEvent, GoogleState } from '@shared/types'
import { bridge } from '../../lib/bridge'
import { useGoogleEvents } from '../../lib/useGoogleEvents'
import { Dialog } from '../Dialog'
import { GoogleDialog } from '../GoogleDialog'
import { Button, Card, GoogleLogo, Icon, IconButton, PanelHeader, Select, TextField, Toggle, cleanIpcError } from '../ui'

const TYPES: { value: EventType; label: string }[] = [
  { value: 'meeting', label: 'Meeting' },
  { value: 'call', label: 'Call' },
  { value: 'task', label: 'Task' },
  { value: 'birthday', label: 'Birthday' },
  { value: 'other', label: 'Other' }
]
const REPEATS: { value: EventRepeat; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Monday to Friday' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' }
]
const REMIND = REMIND_BEFORE.map((minutes) => ({
  value: String(minutes),
  label:
    minutes === 0
      ? 'At the start'
      : minutes === 60
        ? '1 hour before'
        : minutes === 1440
          ? '1 day before'
          : `${minutes} minutes before`
}))
const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1).padStart(2, '0'),
  label: new Date(2026, i, 1).toLocaleDateString([], { month: 'long' })
}))
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const toDate = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const longDate = (key: string): string =>
  toDate(key).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = (key: string): string =>
  toDate(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

/** Weeks from Monday that cover the month, as date keys. */
function monthDays(year: number, month: number): string[] {
  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 6) % 7
  const length = new Date(year, month + 1, 0).getDate()
  const cells = Math.ceil((lead + length) / 7) * 7
  return Array.from({ length: cells }, (_, i) => dateKey(new Date(year, month, 1 - lead + i)))
}

const hhmm = (at: Date): string => `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`

/** The next whole hour, for a new event. */
function nextHour(): { date: string; time: string } {
  const at = new Date(Date.now() + 60 * 60_000)
  return { date: dateKey(at), time: `${String(at.getHours()).padStart(2, '0')}:00` }
}

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d={back ? 'm12 5-5 5 5 5' : 'm8 5 5 5-5 5'} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

type DayItem = { at: number } & ({ own: CalendarEvent; google?: undefined } | { own?: undefined; google: GoogleEvent })

/** A day's own and Google events by time; whole days come first, with 0 as their time. */
function inOrder(date: string, own: CalendarEvent[], google: GoogleEvent[]): DayItem[] {
  return [
    ...google.map((item): DayItem => ({ google: item, at: item.date === date ? (item.start ?? 0) : 0 })),
    ...own.map((item): DayItem => ({ own: item, at: startsAt(item, date) }))
  ].sort((a, b) => a.at - b.at)
}

function DayCell({
  date,
  inMonth,
  today,
  past,
  selected,
  festivals,
  events,
  google,
  onSelect,
  onCreate
}: {
  date: string
  inMonth: boolean
  today: boolean
  past: boolean
  selected: boolean
  festivals: Festival[]
  events: CalendarEvent[]
  google: GoogleEvent[]
  onSelect: () => void
  onCreate: () => void
}) {
  const chips = [
    ...festivals.map((item) => ({
      key: item.name,
      text: item.name,
      full: item.name,
      look: item.holiday ? 'holiday' : 'festival'
    })),
    ...inOrder(date, events, google).map(({ own, google: item, at }) => ({
      key: own ? `e${own.id}` : `g${item.id}`,
      text: (own ?? item).title,
      full: at ? `${clock(at)} ${(own ?? item).title}` : (own ?? item).title,
      look: own ? (own.type as string) : 'google'
    }))
  ]
  const shown = chips.length > 3 ? chips.slice(0, 2) : chips
  const spoken = chips.length > 0 ? `: ${chips.map((chip) => chip.full).join(', ')}` : ''
  return (
    <button
      type="button"
      aria-label={`${longDate(date)}${spoken}`}
      aria-pressed={selected}
      // A day that is over can only be looked at, when there is something on it.
      disabled={past && chips.length === 0}
      aria-current={today ? 'date' : undefined}
      onClick={onSelect}
      onDoubleClick={onCreate}
      className={`pm-focus relative flex min-h-[58px] min-w-0 flex-col items-stretch gap-[3px] border-b border-r border-white/[0.07] p-1 text-left align-top transition sm:min-h-[84px] sm:p-1.5 ${
        selected ? 'pm-cal-selected' : 'enabled:hover:bg-white/[0.04]'
      } ${past ? 'bg-white/[0.03] disabled:cursor-not-allowed' : ''} ${inMonth ? '' : 'opacity-45'}`}
    >
      <span
        className={`grid h-[22px] w-[22px] place-items-center rounded-full text-[length:var(--fs-micro)] font-medium tabular-nums ${
          today ? 'bg-mint-400 text-carbon-950' : past ? 'text-sand-500 opacity-60' : 'text-sand-300'
        }`}
      >
        {toDate(date).getDate()}
      </span>
      {shown.map((chip) => (
        <span key={chip.key} title={chip.full} className={`pm-cal-chip pm-cal-${chip.look}`}>
          <span className="hidden truncate sm:block">{chip.text}</span>
        </span>
      ))}
      {chips.length > shown.length && (
        <span className="px-1 text-[length:var(--fs-micro)] leading-none text-sand-500">
          +{chips.length - shown.length}
          <span className="hidden sm:inline"> more</span>
        </span>
      )}
    </button>
  )
}

const FIELD =
  'pm-focus w-full rounded-lg bg-white/[0.04] px-3 py-2 text-[length:var(--fs-body)] text-sand-100 ring-1 ring-inset ring-white/10 transition focus:ring-mint-400/50'
const WIDE_SELECT = '[&>button]:h-[38px] [&>button]:w-full [&>button]:justify-between [&>button]:rounded-lg'

type Draft = Omit<CalendarEvent, 'id'> & { id?: number }

function EventForm({
  initial,
  google,
  onDone
}: {
  initial: Draft
  google: GoogleState
  onDone: (date: string | null) => void
}) {
  const [key] = useState(() => crypto.randomUUID())
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(id)
  }, [])

  const before = initial.id === undefined ? null : initial
  const today = dateKey(new Date(now))
  const filled = draft.date !== '' && draft.time !== ''
  const problem = filled ? timeProblem(draft, before, now) : null
  // A repeat whose time is over for today is fine, but it begins later.
  const first = filled && !problem && draft.repeat !== 'none' && draft.date === today ? nextStart(draft, now) : null
  const firstDay = first === null ? today : dateKey(new Date(first))

  const pickDate = (date: string): void => {
    const next = nextHour()
    const over = date === today && draft.repeat === 'none' && draft.time !== '' && startsAt(draft, date) <= Date.now()
    set(over && next.date === today ? { date, time: next.time } : { date })
  }
  const set = (patch: Partial<Draft>): void => {
    setDraft((current) => ({ ...current, ...patch }))
    setError(null)
  }

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!draft.title.trim()) return setError('Give it a title.')
    if (!draft.date || !draft.time) return setError('Pick a date and a time.')
    if (timeProblem(draft, before, Date.now())) return setNow(Date.now())
    setBusy(true)
    try {
      await bridge.calendar.save({ ...draft, key })
      onDone(draft.date)
    } catch (err) {
      setError(cleanIpcError(err))
      setBusy(false)
    }
  }

  const label = 'mb-1 block text-[length:var(--fs-hint)] text-sand-500'
  return (
    <form noValidate onSubmit={(event) => void save(event)} className="flex min-h-0 flex-col">
      {/* In a low window the fields scroll and the buttons stay in view. */}
      <div className="min-h-0 space-y-3 overflow-y-auto p-5 pb-3">
        <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">
          {initial.id === undefined ? 'New reminder' : 'Edit reminder'}
        </h2>
        <label className="block">
          <span className={label}>Title</span>
          <TextField value={draft.title} onChange={(title) => set({ title })} placeholder="Client meeting" autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block min-w-0">
            <span className={label}>Date</span>
            <input
              type="date"
              value={draft.date}
              min={before && before.date < today ? before.date : today}
              onChange={(event) => pickDate(event.target.value)}
              className={FIELD}
            />
          </label>
          <label className="block min-w-0">
            <span className={label}>Time</span>
            <input
              type="time"
              value={draft.time}
              min={draft.date === today && draft.repeat === 'none' ? hhmm(new Date(now + 60_000)) : undefined}
              aria-invalid={problem !== null}
              onChange={(event) => set({ time: event.target.value })}
              className={FIELD}
            />
          </label>
          {(problem || firstDay !== today) && (
            <p
              role={problem ? 'alert' : undefined}
              className={`col-span-2 -mt-1 text-[length:var(--fs-hint)] ${problem ? 'text-red-500' : 'text-sand-500'}`}
            >
              {problem ?? `Starts ${shortDate(firstDay)}, as this time is over for today.`}
            </p>
          )}
          <div className={WIDE_SELECT}>
            <span className={label}>Type</span>
            <Select label="Type" value={draft.type} options={TYPES} onChange={(type) => set({ type })} />
          </div>
          <div className={WIDE_SELECT}>
            <span className={label}>Remind me</span>
            <Select
              label="Remind me"
              value={String(draft.remindMinutes)}
              options={REMIND}
              onChange={(minutes) => set({ remindMinutes: Number(minutes) })}
            />
          </div>
          <div className={`col-span-2 ${WIDE_SELECT}`}>
            <span className={label}>Repeat</span>
            <Select label="Repeat" value={draft.repeat} options={REPEATS} onChange={(repeat) => set({ repeat })} />
          </div>
        </div>
        {google.email && (
          <div className="flex items-center justify-between gap-4 rounded-lg px-3 py-2.5 ring-1 ring-inset ring-white/10">
            <div className="min-w-0">
              <p className="text-[length:var(--fs-body)] font-medium text-sand-100">Add to Google Calendar</p>
              <p className="mt-0.5 truncate text-[length:var(--fs-hint)] text-sand-500">
                {initial.google && !draft.google ? 'Saving removes it from Google Calendar.' : google.email}
              </p>
            </div>
            <Toggle label="Add to Google Calendar" checked={draft.google} onChange={(value) => set({ google: value })} />
          </div>
        )}
        {error && (
          <p role="alert" className="text-[length:var(--fs-hint)] text-red-500">
            {error}
          </p>
        )}
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-white/[0.07] px-5 py-3">
        <Button size="sm" onClick={() => onDone(null)}>
          Cancel
        </Button>
        <Button size="sm" variant="solid" type="submit" disabled={busy || problem !== null}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  )
}

function DeleteDialog({ event, connected, onClose }: { event: CalendarEvent; connected: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const remove = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await bridge.calendar.remove(event.id)
      onClose()
    } catch (err) {
      setError(cleanIpcError(err))
      setBusy(false)
    }
  }
  const effects = [
    event.repeat === 'none' ? null : 'All its repeats are deleted.',
    event.google && connected ? 'It is removed from Google Calendar too.' : null,
    "You can't undo this."
  ]
  return (
    <Dialog label="Delete reminder" onClose={() => !busy && onClose()}>
      <div className="p-5">
        <h2 className="break-words text-[length:var(--fs-modal)] font-semibold text-sand-100">Delete “{event.title}”?</h2>
        <p className="mt-1.5 text-[length:var(--fs-body)] leading-relaxed text-sand-500">{effects.filter(Boolean).join(' ')}</p>
        {error && (
          <p role="alert" className="mt-3 text-[length:var(--fs-hint)] text-red-500">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void remove()}
            className="pm-focus rounded-md bg-[#c62828] px-3.5 py-2 text-[length:var(--fs-body)] font-medium text-[#ffffff] transition hover:bg-[#ad1f1f] disabled:opacity-40"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}

function EventRow({
  event,
  date,
  connected,
  onEdit,
  onDelete
}: {
  event: CalendarEvent
  date: string
  connected: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const open = (): void => {
    setError(null)
    bridge.calendar.openInGoogle(event.id).catch((err) => setError(cleanIpcError(err)))
  }
  const details = [
    clock(startsAt(event, date)),
    TYPES.find((item) => item.value === event.type)?.label,
    event.repeat === 'none' ? null : REPEATS.find((item) => item.value === event.repeat)?.label,
    event.google ? 'Google' : null
  ]
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <span className={`pm-cal-dot pm-cal-${event.type} mt-1.5`} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-[length:var(--fs-body)] font-medium text-sand-100">{event.title}</p>
        <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">{details.filter(Boolean).join(' · ')}</p>
        {error && (
          <p role="alert" className="mt-1.5 text-[length:var(--fs-hint)] text-red-500">
            {error}
          </p>
        )}
      </div>
      <div className="-mr-1.5 -mt-1 flex shrink-0">
        {event.google && connected && <IconButton icon="open" label="Open in Google Calendar" onClick={open} />}
        <IconButton icon="pencil" label="Edit" onClick={onEdit} />
        <IconButton icon="trash" label="Delete" danger onClick={onDelete} />
      </div>
    </li>
  )
}

function GoogleRow({ event, at }: { event: GoogleEvent; at: number }) {
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <span className="pm-cal-dot pm-cal-google mt-1.5" />
      <div className="min-w-0 flex-1">
        <p className="break-words text-[length:var(--fs-body)] font-medium text-sand-100">{event.title}</p>
        <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">{at ? clock(at) : 'All day'} · Google</p>
      </div>
      {event.link && (
        <div className="-mr-1.5 -mt-1 shrink-0">
          <IconButton icon="open" label="Open in Google Calendar" onClick={() => window.open(event.link!)} />
        </div>
      )}
    </li>
  )
}

export function Calendar({ calendar }: { calendar: CalendarState }) {
  const [today, setToday] = useState(() => dateKey(new Date()))
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null)
  const [googleOpen, setGoogleOpen] = useState(false)
  const { events, festivals, google } = calendar

  // The page may stay open past midnight.
  useEffect(() => {
    const id = window.setInterval(() => setToday(dateKey(new Date())), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const [year, monthNumber] = month.split('-').map(Number)
  // Last year to five years ahead, stretched when the arrows go further.
  const thisYear = Number(today.slice(0, 4))
  const firstYear = Math.min(thisYear - 1, year)
  const years = Array.from({ length: Math.max(thisYear + 5, year) - firstYear + 1 }, (_, i) => String(firstYear + i)).map(
    (value) => ({ value, label: value })
  )
  const days = useMemo(() => monthDays(year, monthNumber - 1), [year, monthNumber])
  const festivalsOn = useMemo(() => {
    const map = new Map<string, Festival[]>()
    for (const item of festivals) map.set(item.date, [...(map.get(item.date) ?? []), item])
    return map
  }, [festivals])
  const eventsOn = (date: string): CalendarEvent[] =>
    events.filter((event) => occursOn(event, date)).sort((a, b) => a.time.localeCompare(b.time))

  const here = useGoogleEvents(google.email, days[0], days[days.length - 1])
  const ahead = useGoogleEvents(google.email, addDays(today, 1), addDays(today, 60))
  const googleOn = (date: string): GoogleEvent[] => here.events.filter((event) => event.date <= date && date <= event.endDate)

  const show = (date: string): void => {
    setSelected(date)
    setMonth(date.slice(0, 7))
  }
  const turn = (by: number): void => setMonth(dateKey(new Date(year, monthNumber - 1 + by, 1)).slice(0, 7))
  const create = (date: string): void => {
    const next = nextHour()
    // Nothing can be added to a day that is over.
    const day = date < next.date ? next.date : date
    show(day)
    setDraft({
      title: '',
      type: 'meeting',
      date: day,
      time: day === next.date ? next.time : '10:00',
      remindMinutes: 10,
      repeat: 'none',
      google: false
    })
  }

  const dayFestivals = festivalsOn.get(selected) ?? []
  const dayItems = inOrder(selected, eventsOn(selected), googleOn(selected))

  // The next few things after today, own events and holidays together.
  const upcoming = useMemo(() => {
    const list: { key: string; date: string; title: string; look: string; time?: string }[] = []
    const series = new Set<string>()
    for (let i = 1; i <= 60 && list.length < 5; i++) {
      const date = addDays(today, i)
      for (const item of festivalsOn.get(date) ?? []) {
        if (item.holiday || item.name === 'Lohri' || item.name === 'Makar Sankranti') {
          list.push({ key: date + item.name, date, title: item.name, look: 'holiday' })
        }
      }
      for (const event of ahead.events) {
        // A repeating event is listed once.
        if (event.date !== date || series.has(event.series)) continue
        series.add(event.series)
        list.push({ key: event.id, date, title: event.title, look: 'google', time: event.start ? clock(event.start) : undefined })
      }
      for (const event of eventsOn(date)) {
        // Something that comes every day would fill the list.
        if (event.repeat === 'daily' || event.repeat === 'weekdays') continue
        list.push({ key: `${date}${event.id}`, date, title: event.title, look: event.type, time: clock(startsAt(event, date)) })
      }
    }
    return list.slice(0, 5)
  }, [today, festivalsOn, events, ahead.events])

  return (
    <>
      <PanelHeader
        title="Calendar"
        description="Meetings, calls and Indian festivals. jojo reminds you on time, even outside your shift."
        actions={
          <>
            <Button className="pm-over-scene" onClick={() => setGoogleOpen(true)}>
              <GoogleLogo className="h-3.5 w-3.5 shrink-0" />
              {/* The address, as people with several accounts look in the wrong one. */}
              <span className="max-w-[170px] truncate" title={google.email ? `Google Calendar: ${google.email}` : undefined}>
                {google.email ?? 'Connect Google'}
              </span>
            </Button>
            <Button variant="solid" onClick={() => create(selected)}>
              <Icon name="plus" className="-ml-0.5 h-4 w-4" />
              New reminder
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-4">
            <h2 className="sr-only" aria-live="polite">
              {new Date(year, monthNumber - 1, 1).toLocaleDateString([], { month: 'long', year: 'numeric' })}
            </h2>
            <Select align="start" label="Month" value={month.slice(5)} options={MONTHS} onChange={(value) => setMonth(`${year}-${value}`)} />
            <Select align="start" label="Year" value={String(year)} options={years} onChange={(value) => setMonth(`${value}-${month.slice(5)}`)} />
            <div className="ml-auto flex items-center gap-1.5">
              {/* Only a way back, so it is gone while today's month is on screen. */}
              {month !== today.slice(0, 7) && (
                <Button size="sm" onClick={() => show(today)}>
                  Back to today
                </Button>
              )}
              {[-1, 1].map((by) => (
                <button
                  key={by}
                  type="button"
                  aria-label={by < 0 ? 'Previous month' : 'Next month'}
                  onClick={() => turn(by)}
                  className="pm-focus grid h-8 w-8 place-items-center rounded-md text-sand-300 transition hover:bg-white/5 hover:text-sand-100"
                >
                  <Chevron back={by < 0} />
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-7 border-t border-white/[0.07]">
            {WEEKDAYS.map((name) => (
              <span
                key={name}
                className="border-b border-white/[0.07] px-1.5 py-1.5 text-[length:var(--fs-micro)] font-medium text-sand-500"
              >
                {name}
              </span>
            ))}
          </div>
          <div className="pm-cal-grid grid grid-cols-7 overflow-hidden rounded-b-[0.6rem]">
            {days.map((date) => (
              <DayCell
                key={date}
                date={date}
                inMonth={date.startsWith(month)}
                today={date === today}
                past={date < today}
                selected={date === selected}
                festivals={festivalsOn.get(date) ?? []}
                events={eventsOn(date)}
                google={googleOn(date)}
                onSelect={() => setSelected(date)}
                onCreate={() => date >= today && create(date)}
              />
            ))}
          </div>
        </Card>

        <div className="grid min-w-0 gap-4">
          <Card className="p-4">
            <div className="flex min-h-7 items-center justify-between gap-2">
              <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">
                {selected === today ? 'Today' : longDate(selected)}
              </h2>
              {selected >= today && (
                <div className="-mr-1.5">
                  <IconButton icon="plus" label="Add to this day" onClick={() => create(selected)} />
                </div>
              )}
            </div>
            {dayFestivals.length + dayItems.length === 0 ? (
              <p className="mt-1.5 text-[length:var(--fs-hint)] text-sand-500">Nothing planned.</p>
            ) : (
              <ul className="mt-1 divide-y divide-white/[0.06]">
                {dayFestivals.map((item) => (
                  <li key={item.name} className="flex items-start gap-2.5 py-2.5">
                    <span className={`pm-cal-dot pm-cal-${item.holiday ? 'holiday' : 'festival'} mt-1.5`} />
                    <div className="min-w-0">
                      <p className="text-[length:var(--fs-body)] font-medium text-sand-100">{item.name}</p>
                      <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">
                        {item.holiday ? 'Public holiday' : 'Festival or observance'}
                        {item.tentative ? ' · the date may move by a day' : ''}
                      </p>
                    </div>
                  </li>
                ))}
                {dayItems.map(({ own, google: item, at }) =>
                  own ? (
                    <EventRow
                      key={own.id}
                      event={own}
                      date={selected}
                      connected={google.email !== null}
                      onEdit={() => setDraft(own)}
                      onDelete={() => setDeleting(own)}
                    />
                  ) : (
                    <GoogleRow key={item.id} event={item} at={at} />
                  )
                )}
              </ul>
            )}
            {here.error && google.email && (
              <p role="alert" className="mt-2 text-[length:var(--fs-hint)] text-sand-500">
                Google events could not be loaded. {here.error}{' '}
                <button type="button" onClick={here.reload} className="pm-focus rounded font-medium text-sand-200 underline">
                  Try again
                </button>
              </p>
            )}
          </Card>

          {upcoming.length > 0 && (
            <Card className="p-4">
              <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Coming up</h2>
              <ul className="mt-1.5">
                {upcoming.map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => show(item.date)}
                      className="pm-focus -mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition hover:bg-white/[0.04]"
                    >
                      <span className={`pm-cal-dot pm-cal-${item.look}`} />
                      <span className="min-w-0 flex-1 truncate text-[length:var(--fs-body)] text-sand-200">{item.title}</span>
                      <span className="shrink-0 text-[length:var(--fs-hint)] tabular-nums text-sand-500">
                        {shortDate(item.date)}
                        {item.time ? `, ${item.time}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {draft && (
        <Dialog label={draft.id === undefined ? 'New reminder' : 'Edit reminder'} onClose={() => setDraft(null)}>
          <EventForm
            initial={draft}
            google={google}
            onDone={(date) => {
              setDraft(null)
              if (date) show(date)
            }}
          />
        </Dialog>
      )}
      {deleting && <DeleteDialog event={deleting} connected={google.email !== null} onClose={() => setDeleting(null)} />}
      {googleOpen && <GoogleDialog google={google} onClose={() => setGoogleOpen(false)} />}
    </>
  )
}
