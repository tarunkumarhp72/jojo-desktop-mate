import { useEffect, useState } from 'react'
import type { GoogleState } from '@shared/types'
import { bridge } from '../lib/bridge'
import { Dialog } from './Dialog'
import { Button, GoogleLogo, cleanIpcError } from './ui'

export function GoogleDialog({ google, onClose }: { google: GoogleState; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Closing the dialog also gives up a sign-in that is still waiting.
  useEffect(() => () => void bridge.calendar.cancelGoogle(), [])

  const run = async (work: () => Promise<unknown>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      setError(cleanIpcError(err))
    }
    setBusy(false)
  }

  return (
    <Dialog label="Google Calendar" onClose={onClose}>
      <div className="p-5">
        <h2 className="text-[length:var(--fs-modal)] font-semibold text-sand-100">Google Calendar</h2>
        <p className="mt-1.5 break-words text-[length:var(--fs-body)] leading-relaxed text-sand-500">
          {google.email
            ? `Connected as ${google.email}. Your Google events show in jojo's calendar, and a new reminder can go to Google too.`
            : busy
              ? 'Your browser is open. Choose your account there, tick the calendar box and press Allow.'
              : google.available
                ? "Sign in with your browser. Your Google events will show in jojo's calendar. jojo never sees your password."
                : 'Google sign-in is not set up in this version of jojo yet.'}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-[length:var(--fs-hint)] text-red-500">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {google.email && (
            <Button disabled={busy} onClick={() => void run(() => bridge.calendar.disconnectGoogle())}>
              Disconnect
            </Button>
          )}
          <Button variant={google.email ? 'solid' : 'ghost'} onClick={onClose}>
            {google.email ? 'Done' : google.available ? 'Cancel' : 'Close'}
          </Button>
          {!google.email && google.available && (
            <Button variant="solid" disabled={busy} onClick={() => void run(() => bridge.calendar.connectGoogle())}>
              <span className="-ml-1 grid h-5 w-5 place-items-center rounded-full bg-[#ffffff]">
                <GoogleLogo className="h-3.5 w-3.5" />
              </span>
              {busy ? 'Waiting for Google…' : 'Sign in with Google'}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
