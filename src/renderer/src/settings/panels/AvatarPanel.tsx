import type { Corner, SizePreset } from '@shared/types'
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

export function AvatarPanel({
  data,
  settings
}: {
  data: DeskData
  settings: import('@shared/types').AppSettings
}) {
  const model = data.model

  return (
    <>
      <PanelHeader
        title="Avatar"
        description="Model, size and placement of the desktop character. The tray menu has the same options."
      />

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
