import type { AppSettings, Corner, ReminderStyle, SizePreset, TopBarPosition } from '@shared/types'
import { bridge } from '../../lib/bridge'
import { Button, Card, PanelHeader, Row, Segmented, TextField, Toggle } from '../ui'
import type { DeskData } from '../useDeskData'
import { AvatarPicker } from './AvatarPicker'

const CORNERS: { value: Corner; label: string }[] = [
  { value: 'top-left', label: 'Top left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-right', label: 'Bottom right' }
]

function CornerPicker({ value, onChange }: { value: Corner; onChange: (corner: Corner) => void }) {
  return (
    <div className="grid w-[132px] grid-cols-2 gap-1.5 rounded-lg bg-white/[0.03] p-1.5 ring-1 ring-inset ring-white/[0.08]">
      {CORNERS.map((corner) => {
        const active = value === corner.value
        const position = {
          'top-left': 'items-start justify-start',
          'top-right': 'items-start justify-end',
          'bottom-left': 'items-end justify-start',
          'bottom-right': 'items-end justify-end'
        }[corner.value]
        return (
          <button
            key={corner.value}
            type="button"
            title={corner.label}
            aria-label={corner.label}
            onClick={() => onChange(corner.value)}
            className={`pm-focus flex h-[46px] rounded-md transition ${position} ${
              active ? 'bg-mint-400/12 ring-1 ring-inset ring-mint-400/40' : 'bg-white/[0.03] hover:bg-white/[0.06]'
            }`}
          >
            <span className={`m-1.5 h-2 w-2.5 rounded-[2px] ${active ? 'bg-mint-300' : 'bg-sand-500/60'}`} />
          </button>
        )
      })}
    </div>
  )
}

const STYLES: { value: ReminderStyle; label: string; hint: string }[] = [
  { value: 'avatar', label: 'Avatar', hint: 'Walks onto your screen' },
  { value: 'topbar', label: 'Top bar', hint: 'Opens at the top, like a notch' }
]

const SPOTS: { value: TopBarPosition; label: string; place: string }[] = [
  { value: 'left', label: 'Top left', place: 'justify-start' },
  { value: 'center', label: 'Top center', place: 'justify-center' },
  { value: 'right', label: 'Top right', place: 'justify-end' }
]

/** The chosen avatar's face, the same picture the top bar uses. */
function faceFor(settings: AppSettings): string {
  return settings.modelSource === 'bundled' ? `./faces/${settings.avatarChoice}.webp` : './faces/custom.png'
}

/** A small screen showing what each style looks like, with the user's own avatar in it. */
function StyleTile({
  style,
  face,
  active,
  onClick
}: {
  style: (typeof STYLES)[number]
  face: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`pm-focus flex flex-col gap-2.5 rounded-xl p-2.5 text-left transition ${
        active ? 'bg-mint-400/12 ring-1 ring-inset ring-mint-400/40' : 'bg-white/[0.03] ring-1 ring-inset ring-white/[0.06] hover:bg-white/[0.06]'
      }`}
    >
      <span
        className="relative block h-[76px] overflow-hidden rounded-md bg-white/[0.04] ring-1 ring-inset ring-white/[0.08]"
        aria-hidden
      >
        {style.value === 'avatar' ? (
          <>
            <span className="absolute bottom-[38px] right-[34px] rounded-md rounded-br-none bg-carbon-900 px-1.5 py-1 shadow-sm ring-1 ring-white/10">
              <span className="block h-1 w-8 rounded-full bg-sand-500/70" />
              <span className="mt-1 block h-1 w-5 rounded-full bg-sand-500/40" />
            </span>
            <img
              src={face}
              alt=""
              draggable={false}
              className="absolute bottom-2 right-2.5 h-8 w-8 rounded-full object-cover ring-2 ring-carbon-900"
            />
          </>
        ) : (
          <span className="absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#111113] py-1 pl-1 pr-2.5 shadow-sm">
            <img src={face} alt="" draggable={false} className="h-5 w-5 rounded-full object-cover" />
            <span className="block h-1 w-8 rounded-full bg-white/50" />
          </span>
        )}
      </span>
      <span>
        <span className="block text-[length:var(--fs-body)] font-medium text-sand-100">{style.label}</span>
        <span className="block text-[length:var(--fs-micro)] text-sand-500">{style.hint}</span>
      </span>
    </button>
  )
}

/** Like the corner picker: one spot per place along the top of the screen. */
function TopBarPicker({ value, onChange }: { value: TopBarPosition; onChange: (position: TopBarPosition) => void }) {
  return (
    <div className="grid w-[198px] grid-cols-3 gap-1.5 rounded-lg bg-white/[0.03] p-1.5 ring-1 ring-inset ring-white/[0.08]">
      {SPOTS.map((spot) => {
        const active = value === spot.value
        return (
          <button
            key={spot.value}
            type="button"
            title={spot.label}
            aria-label={spot.label}
            aria-pressed={active}
            onClick={() => onChange(spot.value)}
            className={`pm-focus flex h-[46px] items-start rounded-md transition ${spot.place} ${
              active ? 'bg-mint-400/12 ring-1 ring-inset ring-mint-400/40' : 'bg-white/[0.03] hover:bg-white/[0.06]'
            }`}
          >
            <span className={`m-1.5 h-2 w-5 rounded-full ${active ? 'bg-mint-300' : 'bg-sand-500/60'}`} />
          </button>
        )
      })}
    </div>
  )
}

function ReminderStyleCard({ data, settings }: { data: DeskData; settings: AppSettings }) {
  const style = settings.reminderStyle ?? 'avatar'
  return (
    <Card className="mb-4">
      <div className="grid gap-4 p-5 lg:grid-cols-2">
        <div>
          <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">How reminders appear</h2>
          <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">
            The avatar walks in, or a small bar opens at the top of your main screen.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {STYLES.map((item) => (
              <StyleTile
                key={item.value}
                style={item}
                face={faceFor(settings)}
                active={style === item.value}
                onClick={() => void data.updateSettings({ reminderStyle: item.value })}
              />
            ))}
          </div>
        </div>
        {style === 'topbar' ? (
          <div className="flex flex-col justify-between gap-4 lg:border-l lg:border-white/5 lg:pl-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-[length:var(--fs-title)] font-medium text-sand-100">Position</h3>
                <p className="mt-0.5 text-[length:var(--fs-hint)] text-sand-500">Where the bar opens.</p>
              </div>
              <TopBarPicker
                value={settings.topBarPosition ?? 'center'}
                onChange={(topBarPosition) =>
                  void data.updateSettings({ topBarPosition }).then(() => bridge.topBar.preview())
                }
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <p className="text-[length:var(--fs-hint)] text-sand-500">See it in place, without logging anything.</p>
              <Button size="sm" variant="ghost" onClick={() => bridge.topBar.preview()}>
                Show a sample
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center rounded-lg bg-white/[0.03] p-3 lg:ml-1">
            <p className="text-[length:var(--fs-hint)] leading-relaxed text-sand-500">
              The settings below control the avatar. With the top bar, the avatar stays hidden unless you open it
              from the tray.
            </p>
          </div>
        )}
      </div>
    </Card>
  )
}

export function AvatarPanel({
  data,
  settings
}: {
  data: DeskData
  settings: AppSettings
}) {
  const model = data.model

  return (
    <>
      <PanelHeader
        title="Avatar"
        description="How reminders appear, and the model, size and placement of the desktop character. The tray menu has the same options."
      />

      <ReminderStyleCard data={data} settings={settings} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">Name</h2>
          <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">The name shown on the speech bubble.</p>
          <div className="mt-3">
            <TextField
              value={settings.companionName}
              placeholder="jojo"
              onChange={(companionName) => void data.updateSettings({ companionName })}
            />
          </div>
          <div className="mt-4 rounded-lg bg-white/[0.03] p-3">
            <p className="text-[length:var(--fs-hint)] leading-relaxed text-sand-500">
              Tip: drag the avatar anywhere on screen with the mouse. The position is remembered
              between launches.
            </p>
          </div>
        </Card>

        <Card>
          <Row title="Size" hint="Medium is a good starting point.">
            <Segmented<SizePreset>
              value={settings.sizePreset}
              onChange={(sizePreset) => void data.updateSettings({ sizePreset })}
              options={[
                { value: 'small', label: 'S' },
                { value: 'medium', label: 'M' },
                { value: 'large', label: 'L' }
              ]}
            />
          </Row>
          <div className="h-px bg-white/5" />
          <Row title="Corner" hint="Snap the window to a corner of the primary screen.">
            <CornerPicker
              value={settings.corner}
              onChange={(corner) => {
                void data.updateSettings({ corner })
                bridge.window.moveToCorner(corner)
              }}
            />
          </Row>
          <div className="h-px bg-white/5" />
          <Row title="Back to corner" hint="After dragging the avatar around, put it back in the corner above. Drag the grip at its bottom-left to resize.">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => bridge.window.snapToCorner()}
            >
              Snap
            </Button>
          </Row>
        </Card>
      </div>

      <Card className="mt-4">
        <Row title="Always on top" hint="Keep the avatar above other windows.">
          <Toggle
            checked={settings.alwaysOnTop}
            label="Always on top"
            onChange={(alwaysOnTop) => void data.updateSettings({ alwaysOnTop })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row
          title="Click-through mode"
          hint="Mouse clicks pass through to your work. Hover the avatar to interact again."
        >
          <Toggle
            checked={settings.clickThrough}
            label="Click-through"
            onChange={(clickThrough) => void data.updateSettings({ clickThrough })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row title="Speech bubble" hint="Show the message card above the avatar.">
          <Toggle
            checked={settings.showBubble}
            label="Show bubble"
            onChange={(showBubble) => void data.updateSettings({ showBubble })}
          />
        </Row>
        <div className="h-px bg-white/5" />
        <Row title="Ambient gestures" hint="Occasional waving, thinking and pacing while idle.">
          <Toggle
            checked={settings.idleAnimations}
            label="Ambient gestures"
            onChange={(idleAnimations) => void data.updateSettings({ idleAnimations })}
          />
        </Row>
      </Card>

      <div className="mt-4">
        <AvatarPicker
          value={settings.avatarChoice ?? 'girl'}
          modelSource={settings.modelSource}
          onChange={(avatarChoice) => void data.updateSettings({ avatarChoice, modelSource: 'bundled' })}
        />
      </div>

      <Card className="mt-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[length:var(--fs-title)] font-semibold text-sand-100">3D model</h2>
            <p className="mt-1 text-[length:var(--fs-hint)] text-sand-500">
              Drop in any humanoid GLB and jojo will retarget it to the built-in animation set.
            </p>
          </div>
          <span className="rounded-md bg-mint-400/10 px-2.5 py-1 text-[length:var(--fs-micro)] font-semibold uppercase tracking-wider text-mint-300">
            {model?.source ?? 'procedural'}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-4 rounded-xl bg-white/[0.03] px-3.5 py-3">
          <div className="min-w-0">
            <p className="truncate text-[length:var(--fs-body)] font-medium text-sand-100">{model?.name ?? '—'}</p>
            <p className="mt-0.5 text-[length:var(--fs-micro)] text-sand-500">
              {model?.error
                ? model.error
                : model?.source === 'procedural'
                  ? 'Shaded procedural human — works with zero downloads.'
                  : 'Loaded from disk.'}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="solid" size="sm" onClick={() => void data.pickModel()}>
              Choose .glb
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void data.useBundledModel()}>
              Bundled
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void data.useProceduralModel()}>
              Demo human
            </Button>
          </div>
        </div>

        <div className="mt-3 grid gap-2 text-[length:var(--fs-micro)] leading-relaxed text-sand-500">
          <p>
            <span className="font-semibold text-sand-300">Bundled</span> expects a file at{' '}
            <code className="rounded bg-white/[0.06] px-1 py-0.5 text-[length:var(--fs-micro)] text-sand-200">
              src/renderer/public/models/character.glb
            </code>
            . Any Mixamo / Ready Player Me humanoid works; it is scaled to 1.78 m automatically.
          </p>
          <p>
            Animation clips are matched by name: idle, walk, drink, stretch, stand, talk, happy,
            think, sit, wave. Missing clips fall back to idle, so the app never breaks on a new model.
          </p>
        </div>
      </Card>
    </>
  )
}
