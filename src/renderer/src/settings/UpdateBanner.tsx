import { useState } from 'react'
import { bridge } from '../lib/bridge'
import { Button } from './ui'
import { useUpdate } from './useUpdate'

/** Shown on every Settings page once a new version is found, until it is installed. */
export function UpdateBanner() {
  const update = useUpdate()
  const [hidden, setHidden] = useState<string | null>(null)
  const show =
    (update.status === 'available' || update.status === 'downloading' || update.status === 'ready') &&
    hidden !== `${update.status}:${update.version}`
  if (!show) return null

  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-white/[0.04] px-4 py-3 ring-1 ring-inset ring-white/10"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[length:var(--fs-body)] font-medium text-sand-100">
          {update.status === 'ready'
            ? `Version ${update.version} is ready to install`
            : update.status === 'downloading'
              ? `Downloading version ${update.version}…`
              : `Version ${update.version} is available`}
        </p>
        <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">
          {update.status === 'ready'
            ? 'jojo restarts in a few seconds. Your reminders and history stay as they are.'
            : update.status === 'downloading'
              ? 'You can keep working. jojo tells you when it is ready.'
              : 'Your reminders and history stay as they are.'}
        </p>
        {update.status === 'downloading' && (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <div
              className="h-full rounded-full bg-sand-100 transition-[width] duration-300"
              style={{ width: `${update.percent ?? 0}%` }}
            />
          </div>
        )}
      </div>
      {update.status === 'available' && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setHidden(`${update.status}:${update.version}`)}>
            Later
          </Button>
          <Button variant="solid" size="sm" onClick={() => bridge.updates.download()}>
            Download update
          </Button>
        </div>
      )}
      {update.status === 'ready' && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setHidden(`${update.status}:${update.version}`)}>
            When I quit
          </Button>
          <Button variant="solid" size="sm" onClick={() => bridge.updates.install()}>
            Restart and update
          </Button>
        </div>
      )}
    </div>
  )
}
