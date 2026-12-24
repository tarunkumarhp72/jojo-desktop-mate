import { useEffect, useState, type FormEvent } from 'react'
import type { AppSettings, Season, ShiftStatus } from '@shared/types'
import { DialogScene } from './Christmas'
import { FestivalDialogScene } from './Festival'
import { faceFor } from '../lib/face'
import { Button, Card, Icon, TextField, cleanIpcError } from './ui'
import type { DeskData } from './useDeskData'

type Step = 'name' | 'prompt' | 'form' | 'success'

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function Link3tModal({
  data,
  settings,
  season,
  manualOpen = false,
  onManualClose
}: {
  data: DeskData
  settings: AppSettings
  season: Season
  manualOpen?: boolean
  onManualClose?: () => void
}) {
  const [step, setStep] = useState<Step>('name')
  const [keepOpen, setKeepOpen] = useState(false)
  const [buddyName, setBuddyName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [email, setEmail] = useState(settings.biometricEmail || '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [linkedShift, setLinkedShift] = useState<ShiftStatus | null>(null)

  useEffect(() => {
    if (!manualOpen) return
    setError(null)
    setPassword('')
    setStep('form')
  }, [manualOpen])

  const needsSetup = data.shift !== null && !settings.biometricPromptDismissed && !data.shift.connected
  if (!needsSetup && !keepOpen && !manualOpen) return null

  const handleSkip = () => {
    setKeepOpen(false)
    if (manualOpen) {
      onManualClose?.()
      return
    }
    void data.updateSettings({ biometricPromptDismissed: true })
  }

  const handleSaveName = async (event: FormEvent) => {
    event.preventDefault()
    const clean = buddyName.trim()
    if (!clean) {
      setNameError('Please enter a name for your desktop buddy.')
      return
    }
    setNameError(null)
    await data.updateSettings({ companionName: clean })
    setStep('prompt')
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const next = await data.loginShift(email, password)
      setPassword('')
      setLinkedShift(next)
      setKeepOpen(true)
      setStep('success')
    } catch (err) {
      setError(cleanIpcError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDone = () => {
    setKeepOpen(false)
    onManualClose?.()
  }

  return (
    <div
      className="pm-dialog-shade fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
    >
      <Card className="pm-dialog w-full max-w-[440px] p-6 shadow-2xl">
        {season.festival === 'christmas' ? (
          <DialogScene face={faceFor(settings, season)} />
        ) : (
          <FestivalDialogScene festival={season.festival ?? season.name} face={faceFor(settings, season)} />
        )}
        {step === 'name' ? (
          <form onSubmit={(e) => void handleSaveName(e)}>
            <div className="flex items-start gap-3">
              <div>
                <h2 id="onboarding-modal-title" className="font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">
                  Name your desktop buddy
                </h2>
                <p className="mt-1 text-[length:var(--fs-body)] leading-relaxed text-sand-500">
                  Choose a name for your 3D desk companion. You can change it anytime in Avatar settings.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div>
                <label className="mb-1.5 block text-[length:var(--fs-hint)] font-medium text-sand-200">
                  Buddy name
                </label>
                <TextField
                  autoFocus
                  value={buddyName}
                  onChange={(value) => {
                    setBuddyName(value)
                    if (nameError) setNameError(null)
                  }}
                  placeholder="jojo"
                />
              </div>
              {nameError ? (
                <div
                  role="alert"
                  className="rounded-lg bg-red-500/10 px-3 py-2 text-[length:var(--fs-hint)] text-red-500 ring-1 ring-inset ring-red-500/25"
                >
                  {nameError}
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" size="md" onClick={handleSkip}>
                Skip setup
              </Button>
              <Button type="submit" variant="solid" size="md">
                Continue
              </Button>
            </div>
          </form>
        ) : null}

        {step === 'prompt' ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.06] text-sand-100 ring-1 ring-inset ring-white/10">
                  <Icon name="bell" />
                </div>
                <div>
                  <h2 id="onboarding-modal-title" className="font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">
                    Link with 3T
                  </h2>
                  <p className="mt-1 text-[length:var(--fs-body)] leading-relaxed text-sand-500">
                    Connect your 3T attendance account so jojo starts reminders on your first daily biometric punch-in and tracks your 9h 30m shift countdown automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep('name')}
                className="pm-focus shrink-0 rounded-md px-2 py-1 text-[length:var(--fs-hint)] text-sand-500 hover:bg-white/5 hover:text-sand-100"
              >
                Back
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" size="md" onClick={handleSkip}>
                Skip for now
              </Button>
              <Button variant="solid" size="md" onClick={() => setStep('form')}>
                Link with 3T
              </Button>
            </div>
          </div>
        ) : null}

        {step === 'form' ? (
          <form onSubmit={(e) => void handleSubmit(e)}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="onboarding-modal-title" className="font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">
                  Sign in to 3T
                </h2>
                <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">
                  Enter your 3T work email and password to sync today&apos;s shift.
                </p>
              </div>
              {!manualOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    setStep('prompt')
                  }}
                  className="pm-focus rounded-md px-2 py-1 text-[length:var(--fs-hint)] text-sand-500 hover:bg-white/5 hover:text-sand-100"
                >
                  Back
                </button>
              ) : null}
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1.5 block text-[length:var(--fs-hint)] font-medium text-sand-200">
                  Username / Work email
                </label>
                <TextField
                  type="email"
                  autoFocus
                  value={email}
                  onChange={setEmail}
                  placeholder="name@company.com"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[length:var(--fs-hint)] font-medium text-sand-200">
                  Password
                </label>
                <TextField
                  type="password"
                  value={password}
                  onChange={setPassword}
                  placeholder="Enter your 3T password"
                />
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-lg bg-red-500/10 px-3 py-2 text-[length:var(--fs-hint)] text-red-500 ring-1 ring-inset ring-red-500/25"
                >
                  {error}
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" size="md" onClick={handleSkip} disabled={busy}>
                {manualOpen ? 'Cancel' : 'Skip'}
              </Button>
              <Button type="submit" variant="solid" size="md" disabled={busy || !email.trim() || !password}>
                {busy ? 'Linking…' : 'Link account'}
              </Button>
            </div>
          </form>
        ) : null}

        {step === 'success' ? (
          <div>
            <div className="flex items-start gap-3">
              <div
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                style={{ backgroundColor: '#34d39922', color: '#10b981' }}
              >
                <Icon name="check" />
              </div>
              <div>
                <h2 id="onboarding-modal-title" className="font-display text-[length:var(--fs-modal)] font-semibold text-sand-100">
                  3T account linked
                </h2>
                <p className="mt-1 text-[length:var(--fs-body)] text-sand-500">
                  Signed in as{' '}
                  <strong className="font-medium text-sand-100">
                    {linkedShift?.employeeName ?? linkedShift?.email}
                  </strong>
                  {linkedShift?.employeeNumber ? ` (${linkedShift.employeeNumber})` : ''}.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-white/[0.03] px-3.5 py-3 text-[length:var(--fs-hint)] ring-1 ring-inset ring-white/10">
              {linkedShift?.punchInAt && linkedShift?.shiftEndAt ? (
                <p className="text-sand-200">
                  Today&apos;s punch-in: <strong>{formatClock(linkedShift.punchInAt)}</strong> · Shift ends at{' '}
                  <strong>{formatClock(linkedShift.shiftEndAt)}</strong>.
                </p>
              ) : (
                <p className="text-sand-300">
                  No punch-in recorded yet for today ({linkedShift?.date}). Reminders will start automatically on your first punch.
                </p>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <Button variant="solid" size="md" onClick={handleDone}>
                Continue to dashboard
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
