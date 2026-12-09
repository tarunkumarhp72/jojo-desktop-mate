import { Button, Card, NumberField, PanelHeader, Slider, TextField, Toggle } from '../ui'
import type { DeskData } from '../useDeskData'

const PRESETS = [
  { label: '20 min', value: 20 },
  { label: '45 min', value: 45 },
  { label: '60 min', value: 60 },
  { label: '90 min', value: 90 }
]

export function Reminders({ data }: { data: DeskData }) {
  return (
    <>
      <PanelHeader
        eyebrow="Reminder engine"
        title="Your daily rhythm"
        description="Turn each habit on or off, choose how often it should come back, and rewrite what your companion says. Changes apply immediately."
        actions={
          <Button variant="ghost" onClick={() => void data.resetReminders()}>
            Reset defaults
          </Button>
        }
      />

      <div className="space-y-3">
        {data.reminders.map((reminder) => (
          <Card key={reminder.id} className={`p-4 transition-opacity ${reminder.enabled ? '' : 'opacity-55'}`}>
            <div className="flex items-start gap-3.5">
              <div
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[17px] ring-1 ring-inset"
                style={{
                  background: `${reminder.accent}18`,
                  borderColor: `${reminder.accent}33`,
                  boxShadow: `inset 0 0 0 1px ${reminder.accent}30`
                }}
              >
                {reminder.glyph}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[13.5px] font-semibold text-sand-100">{reminder.label}</h2>
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-sand-500">
                        {reminder.animation}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-sand-500">{reminder.blurb}</p>
                  </div>
                  <Toggle
                    checked={reminder.enabled}
                    label={`Enable ${reminder.label}`}
                    onChange={(enabled) => data.updateReminder(reminder.id, { enabled })}
                  />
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
                      min={1}
                      max={480}
                      suffix="min"
                      onChange={(intervalMinutes) => data.updateReminder(reminder.id, { intervalMinutes })}
                    />
                    <NumberField
                      value={reminder.durationSeconds}
                      min={5}
                      max={600}
                      suffix="sec"
                      onChange={(durationSeconds) => data.updateReminder(reminder.id, { durationSeconds })}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-end gap-2">
                  <div className="flex-1">
                    <span className="mb-1 block text-[10.5px] font-medium uppercase tracking-[0.12em] text-sand-500">
                      What I say
                    </span>
                    <TextField
                      value={reminder.message}
                      onChange={(message) => data.updateReminder(reminder.id, { message })}
                      placeholder="Hey! Time to drink some water."
                    />
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => data.previewReminder(reminder.id)}>
                    Preview
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <p className="mt-5 text-[11px] leading-relaxed text-sand-500">
        Reminders pause automatically when you have been away from the keyboard for a few minutes, and
        during quiet hours. Nothing stacks up while you are out.
      </p>
    </>
  )
}
