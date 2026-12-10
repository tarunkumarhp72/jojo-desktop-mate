import { useState } from 'react'
import type { AppSettings, ThemeMode } from '@shared/types'
import { bridge } from '../../lib/bridge'
import { Button, Card, NumberField, PanelHeader, Row, Slider, TimeField, Toggle } from '../ui'
import type { DeskData } from '../useDeskData'

export function General({
  data,
  settings
}: {
  data: DeskData
  settings: AppSettings
}) {
  const [confirmClear, setConfirmClear] = useState(false)

  return (
    <>
      <PanelHeader
        title="General"
        description="Theme, startup, quiet hours, sound and stored data. The app keeps running in the system tray."
      />

      <Card className="mb-4">
        <Row title="Theme" hint="Follow your Windows appearance or choose White or Dark.">
          <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-inset ring-white/10">
            {(
              [
                { value: 'system', label: 'System' },
                { value: 'light', label: 'White' },
                { value: 'dark', label: 'Dark' }
              ] as { value: ThemeMode; label: string }[]
            ).map((opt) => {
              const active = (settings.theme ?? 'system') === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void data.updateSettings({ theme: opt.value })}
                  className={`pm-focus rounded-md px-3 py-1 text-[11.5px] font-medium transition ${
                    active ? 'bg-mint-400 text-carbon-950 shadow-sm' : 'text-sand-300 hover:text-sand-100'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </Row>
      </Card>

      <Card>
        <Row title="Launch at Windows start" hint="Starts minimised to the tray when you sign in.">
          <Toggle
            checked={settings.launchAtLogin}
            label="Launch at login"
            onChange={(launchAtLogin) => void data.updateSettings({ launchAtLogin })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row title="Start minimised" hint="Keep the avatar hidden until the first reminder or a tray click.">
          <Toggle
            checked={settings.startMinimised}
            label="Start minimised"
            onChange={(startMinimised) => void data.updateSettings({ startMinimised })}
          />
        </Row>
      </Card>

      <Card className="mt-4">
        <Row title="Notification sound" hint="A soft two-tone chime when a reminder arrives.">
          <Toggle
            checked={settings.soundEnabled}
            label="Sound"
            onChange={(soundEnabled) => void data.updateSettings({ soundEnabled })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row title="Spoken reminders" hint="Read the message aloud with a Windows system voice.">
          <Toggle
            checked={settings.voiceEnabled}
            label="Voice"
            onChange={(voiceEnabled) => void data.updateSettings({ voiceEnabled })}
          />
        </Row>
      </Card>

      <Card className="mt-4">
        <Row
          title="Quiet hours"
          hint="No nudges during this window. Overnight ranges work too."
        >
          <Toggle
            checked={settings.quietHours.enabled}
            label="Quiet hours"
            onChange={(enabled) =>
              void data.updateSettings({ quietHours: { ...settings.quietHours, enabled } })
            }
          />
        </Row>
        <div className={`flex items-center gap-2 px-4 pb-4 transition-opacity ${settings.quietHours.enabled ? '' : 'pointer-events-none opacity-40'}`}>
          <TimeField
            value={settings.quietHours.start}
            onChange={(start) => void data.updateSettings({ quietHours: { ...settings.quietHours, start } })}
          />
          <span className="text-[11.5px] text-sand-500">to</span>
          <TimeField
            value={settings.quietHours.end}
            onChange={(end) => void data.updateSettings({ quietHours: { ...settings.quietHours, end } })}
          />
          <span className="ml-2 text-[11px] text-sand-500">
            {settings.quietHours.start} until {settings.quietHours.end}
          </span>
        </div>
      </Card>

      <Card className="mt-4">
        <div className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-6">
            <div>
              <p className="text-[13px] font-medium text-sand-100">“Remind me later” delay</p>
              <p className="mt-0.5 text-[11.5px] text-sand-500">
                How long to wait before the same reminder comes back.
              </p>
            </div>
            <NumberField
              value={settings.snoozeMinutes}
              min={1}
              max={120}
              suffix="min"
              onChange={(snoozeMinutes) => void data.updateSettings({ snoozeMinutes })}
            />
          </div>
          <Slider
            min={1}
            max={60}
            value={settings.snoozeMinutes}
            onChange={(snoozeMinutes) => void data.updateSettings({ snoozeMinutes })}
          />
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <h2 className="text-[13px] font-semibold text-sand-100">Your data</h2>
        <p className="mt-1 text-[11.5px] text-sand-500">
          Everything stays on this machine in a single SQLite database.
        </p>
        <div className="mt-3 select-all break-all rounded-lg bg-white/[0.04] px-3 py-2 font-mono text-[11px] text-sand-300 ring-1 ring-inset ring-white/10">
          {data.dbPath || '—'}
        </div>
        <div className="mt-3 flex items-center gap-2">
          {confirmClear ? (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  void data.clearHistory()
                  setConfirmClear(false)
                }}
              >
                Yes, clear history
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
              Clear reminder history
            </Button>
          )}
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[13px] font-semibold text-sand-100">jojo-desktop-mate</h2>
            <p className="mt-1 text-[11.5px] text-sand-500">Version {data.version}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => bridge.app.reload()}>
              Reload windows
            </Button>
            <Button variant="danger" size="sm" onClick={() => bridge.app.quit()}>
              Quit jojo-desktop-mate
            </Button>
          </div>
        </div>
      </Card>
    </>
  )
}
