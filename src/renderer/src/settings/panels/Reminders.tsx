import { useState } from 'react'
import type { AvatarState, NewReminderInput, Reminder } from '@shared/types'
import { Button, Card, Icon, type IconName, NumberField, PanelHeader, Slider, TextField, Toggle } from '../ui'
import type { DeskData } from '../useDeskData'

const PRESETS = [
  { label: '20 min', value: 20 },
  { label: '45 min', value: 45 },
  { label: '60 min', value: 60 },
  { label: '90 min', value: 90 }
]

const ANIMATION_OPTIONS: { value: AvatarState; label: string }[] = [
  { value: 'drinking', label: 'Drinking' },
  { value: 'standing', label: 'Standing' },
  { value: 'walking', label: 'Walking' },
  { value: 'stretching', label: 'Stretching' },
  { value: 'thinking', label: 'Eye break / Look far' },
  { value: 'sitting', label: 'Posture / Sitting' },
  { value: 'waving', label: 'Waving' },
  { value: 'happy', label: 'Happy' },
  { value: 'talking', label: 'Talking' },
  { value: 'idle', label: 'Idle' }
]

const ACCENTS = ['#f4f4f5', '#38bdf8', '#fb923c', '#fbbf24', '#f472b6', '#a1a1aa']

const ICON_BY_ANIMATION: Record<AvatarState, IconName> = {
  drinking: 'drop',
  standing: 'person',
  walking: 'play',
  stretching: 'sliders',
  thinking: 'bell',
  sitting: 'home',
  waving: 'play',
  happy: 'check',
  talking: 'bell',
  idle: 'person'
}

const EMPTY_FORM: NewReminderInput = {
  label: '',
  blurb: '',
  message: '',
  intervalMinutes: 45,
  durationSeconds: 30,
  animation: 'waving',
  accent: '#f4f4f5'
}

function ReminderForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel
}: {
  initial: NewReminderInput
  submitLabel: string
  onSubmit: (values: NewReminderInput) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<NewReminderInput>(initial)

  return (
    <Card className="p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
            Task title
          </label>
          <TextField
            value={form.label}
            placeholder="e.g. Deep breathing"
            onChange={(label) => setForm((f) => ({ ...f, label }))}
          />
        </div>
        <div>
          <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
            Short description
          </label>
          <TextField
            value={form.blurb}
            placeholder="e.g. Three slow breaths away from the screen."
            onChange={(blurb) => setForm((f) => ({ ...f, blurb }))}
          />
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
            Avatar animation
          </label>
          <select
            value={form.animation}
            onChange={(e) => setForm((f) => ({ ...f, animation: e.target.value as AvatarState }))}
            className="pm-focus w-full rounded-lg bg-white/[0.04] px-3 py-2 text-[12.5px] text-sand-100 ring-1 ring-inset ring-white/[0.07]"
          >
            {ANIMATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-carbon-900 text-sand-100">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
            Interval
          </label>
          <NumberField
            value={form.intervalMinutes}
            min={5}
            max={480}
            suffix="min"
            onChange={(intervalMinutes) => setForm((f) => ({ ...f, intervalMinutes }))}
          />
        </div>

        <div>
          <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
            Duration
          </label>
          <NumberField
            value={form.durationSeconds}
            min={5}
            max={3600}
            suffix="sec"
            onChange={(durationSeconds) => setForm((f) => ({ ...f, durationSeconds }))}
          />
        </div>
      </div>

      <div className="mt-3">
        <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
          Companion message
        </label>
        <TextField
          value={form.message}
          placeholder="What your companion says when this reminder fires."
          onChange={(message) => setForm((f) => ({ ...f, message }))}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">Accent</span>
          <div className="flex gap-1.5">
            {ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Select accent ${color}`}
                onClick={() => setForm((f) => ({ ...f, accent: color }))}
                className={`h-5 w-5 rounded border transition ${
                  form.accent === color ? 'border-white scale-110' : 'border-white/15 opacity-70 hover:opacity-100'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="solid"
            size="sm"
            disabled={!form.label.trim()}
            onClick={() => onSubmit(form)}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    </Card>
  )
}

export function Reminders({ data }: { data: DeskData }) {
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const toForm = (r: Reminder): NewReminderInput => ({
    label: r.label,
    blurb: r.blurb,
    message: r.message,
    intervalMinutes: r.intervalMinutes,
    durationSeconds: r.durationSeconds,
    animation: r.animation,
    accent: r.accent
  })

  return (
    <>
      <PanelHeader
        eyebrow="Reminder engine"
        title="Your daily rhythm"
        description="Create custom tasks, edit intervals and wording, or toggle built-in habits. Changes apply immediately."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => void data.resetReminders()}>
              Reset defaults
            </Button>
            <Button variant="solid" onClick={() => { setCreating((v) => !v); setEditingId(null) }}>
              {creating ? 'Close' : '+ New task'}
            </Button>
          </div>
        }
      />

      {creating && (
        <div className="mb-4">
          <ReminderForm
            initial={EMPTY_FORM}
            submitLabel="Create task"
            onCancel={() => setCreating(false)}
            onSubmit={(values) => {
              void data.createReminder(values)
              setCreating(false)
            }}
          />
        </div>
      )}

      <div className="space-y-3">
        {data.reminders.map((reminder) => {
          const isCustom = reminder.id.startsWith('custom-')
          const isEditing = editingId === reminder.id

          if (isEditing) {
            return (
              <ReminderForm
                key={reminder.id}
                initial={toForm(reminder)}
                submitLabel="Save changes"
                onCancel={() => setEditingId(null)}
                onSubmit={(values) => {
                  data.updateReminder(reminder.id, values)
                  setEditingId(null)
                }}
              />
            )
          }

          return (
            <Card key={reminder.id} className={`p-4 transition-opacity ${reminder.enabled ? '' : 'opacity-55'}`}>
              <div className="flex items-start gap-3.5">
                <div
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-md ring-1 ring-inset"
                  style={{
                    background: `${reminder.accent}18`,
                    color: reminder.accent,
                    boxShadow: `inset 0 0 0 1px ${reminder.accent}35`
                  }}
                >
                  <Icon name={ICON_BY_ANIMATION[reminder.animation] ?? 'bell'} className="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[13.5px] font-semibold text-sand-100">{reminder.label}</h2>
                        <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-sand-400">
                          {reminder.animation}
                        </span>
                        {isCustom && (
                          <span className="rounded border border-white/10 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wider text-sand-300">
                            Custom
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-sand-500">{reminder.blurb}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setEditingId(reminder.id)}>
                        Edit
                      </Button>
                      {isCustom && (
                        <Button variant="danger" size="sm" onClick={() => void data.deleteReminder(reminder.id)}>
                          Delete
                        </Button>
                      )}
                      <Toggle
                        checked={reminder.enabled}
                        label={`Enable ${reminder.label}`}
                        onChange={(enabled) => data.updateReminder(reminder.id, { enabled })}
                      />
                    </div>
                  </div>

                  <div className="mt-3.5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
                          Every
                        </span>
                        <div className="flex gap-1">
                          {PRESETS.map((preset) => (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => data.updateReminder(reminder.id, { intervalMinutes: preset.value })}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                                reminder.intervalMinutes === preset.value
                                  ? 'bg-mint-400/15 text-mint-200'
                                  : 'text-sand-500 hover:text-sand-200'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <Slider
                        min={5}
                        max={180}
                        value={reminder.intervalMinutes}
                        onChange={(intervalMinutes) => data.updateReminder(reminder.id, { intervalMinutes })}
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <NumberField
                        value={reminder.intervalMinutes}
                        min={5}
                        max={480}
                        suffix="min"
                        onChange={(intervalMinutes) => data.updateReminder(reminder.id, { intervalMinutes })}
                      />
                      <NumberField
                        value={reminder.durationSeconds}
                        min={5}
                        max={3600}
                        suffix="sec"
                        onChange={(durationSeconds) => data.updateReminder(reminder.id, { durationSeconds })}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1">
                      <label className="mb-1 block text-[10px] font-medium uppercase tracking-[0.12em] text-sand-500">
                        What I say
                      </label>
                      <TextField
                        value={reminder.message}
                        placeholder="Write what your companion should say..."
                        onChange={(message) => data.updateReminder(reminder.id, { message })}
                      />
                    </div>
                    <div className="pt-4">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => data.previewReminder(reminder.id)}
                      >
                        Preview
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}
