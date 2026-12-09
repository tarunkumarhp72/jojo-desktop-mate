# jojo-desktop-mate — Your Personal 3D Health Companion

A hidden, transparent, always-on-top companion for Windows that temporarily
enters as a full-body 3D human when you need a break. It nudges you to drink
water, stand up, walk, stretch, check your posture and rest your eyes, then
leaves. Nothing stays on your desktop while you work.

Electron + React + TypeScript + Three.js (React Three Fiber) + Tailwind + SQLite.
Everything is local: one SQLite file, no accounts, no network calls at runtime.

> The intervals shipped with jojo-desktop-mate are common working-wellness starting
> points, **not medical advice**. Change them to suit your body and your day.

---

## Highlights

- **Real 3D character** — a rigged, textured human (Mixamo skeleton) rendered in
  a transparent window, with ten states: idle, walking, drinking, stretching, standing, talking,
  happy, thinking, sitting and waving. Anatomically detailed hands and correct
  walking direction are used whenever the selected GLB supplies suitable clips;
  incomplete models fall back safely.
- **Temporary walking reminders** — each reminder enters from bottom-left or
  bottom-right, walks naturally along the bottom edge, faces left/right, and
  stops at an edge. It shows a nearby speech bubble, never the screen centre.
  Random entrance direction varies by reminder; work-area bounds and taskbar are
  respected on the active monitor.
- **Speaks up, then backs off** — reminder speech has **Done!** and
  **Remind me later**. **Done!** logs completion, plays a happy reaction, walks
  out and hides; **Remind me later** reschedules, walks out and hides. Timed
  exercises (eyes, stretch, stand, posture) can show a live countdown.
- **Frameless & draggable** — no title bar, no borders. Drag the body to move it,
  drag the bottom-left grip to resize (aspect ratio preserved).
- **Click-through mode** — the window ignores the mouse so you can work through
  it; hovering the avatar hands control back to jojo-desktop-mate.
- **Always on top, corner snapping, tray control** — pin above other windows,
  snap to any corner, hide to the tray, start with Windows, start minimised.
- **Reminder engine with judgement** — pauses when you have been idle for a few
  minutes, respects quiet hours, and never stacks two reminders on top of each
  other (90 s gap).
- **Settings window** — overview with today's habits and streak, per-habit
  interval/message editing, avatar and window options, sound and speech, data
  controls.

---

## Requirements

- Windows 10/11 (x64)
- Node.js 20 or newer
- A working desktop session (transparent windows need a GPU/compositor)

## Run it

```bash
npm install          # also rebuilds better-sqlite3 for Electron
npm run dev          # electron-vite dev: main, preload and both windows
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run dev` | Run the app with hot reload |
| `npm run build` | Build main, preload and renderer into `out/` |
| `npm run typecheck` | TypeScript for the node and web projects |
| `npm run preview:web` | Open the two windows in a normal browser at `localhost:5199` (demo data, no Electron) |
| `npm run dist:win` | Build and produce an NSIS installer in `release/` |

`preview:web` is handy for UI work without launching Electron:

```
http://localhost:5199/avatar.html?reminder=water   # avatar + a water reminder
http://localhost:5199/avatar.html?reminder=eyes    # avatar + eye-break countdown
http://localhost:5199/settings.html                # settings, filled with demo data
```

---

## The avatar

jojo-desktop-mate ships with a realistic rigged + textured humanoid at
`src/renderer/public/models/character.glb`, on a full Mixamo-compatible skeleton
(including thumb + four fingers per hand). All ten states have per-frame Blender
keyframes at 30 fps: idle, walking, drinking, stretching, standing, talking,
happy, thinking, sitting and waving.

**Choose avatar:** Settings → Avatar → **Choose avatar** switches between
**Boy** and **Girl**. Boy uses `character-boy.glb`; Girl uses `character.glb`.
Both bundled variants ship the same ten animation states. Choosing **Choose .glb**
instead uses your own Mixamo-compatible model; **Demo human** uses the procedural
fallback. Existing saved `avatarChoice` values default to `girl`.

Drinking raises a realistic in-hand water glass, reaches toward the mouth,
sips, lowers, returns and releases. Fingers use relaxed poses + a stronger
five-finger grip during drinking. Sitting places a chair under the character
using the sit pose. Source mesh/clip source and attribution must be checked
before redistribution. The code-built procedural human remains a fallback.

### Rebuilding the character from source

```bash
npm run build:avatar:girl   # or npm run build:avatar:blender
npm run build:avatar:boy

# equivalent:
blender -b -P scripts/blender/build_full_animations.py   # Girl
blender -b -P scripts/blender/build_boy_animations.py    # Boy
```

Requires Blender 5.x; put `blender` on PATH or call its full executable path.

- `scripts/blender/build_animations.py` contains shared Blender pose samplers,
  per-frame keyframes, spine/finger motion, and two-link arm inverse kinematics.
- `scripts/blender/build_full_animations.py` selects the full-finger realistic
  humanoid source, all ten clips, and the output `character.glb`.
- `scripts/blender/build_boy_animations.py` applies the same clips to the
  five-finger Mixamo Soldier rig and outputs `character-boy.glb`.
- `scripts/build-avatar.mjs` remains available for merging separately supplied
  Mixamo/Blender clips into a simplified source character.

### Another GLB


Pick **Settings → Avatar → Choose .glb**. Any Mixamo-style humanoid works; it is
scaled to 1.78 m using its skeleton and put on the floor. Clip names are
fuzzy-matched:

| State | Matched against |
| --- | --- |
| idle | `idle`, `breath`, `stand` |
| walking | `walk` |
| drinking | `drink`, `water`, `bottle`, `sip` |
| stretching | `stretch`, `reach`, `yoga` |
| standing | `stand`, `ready`, `getup` |
| talking | `talk`, `speak`, `gesture`, `explain` |
| happy | `happy`, `cheer`, `clap`, `celebrate`, `laugh` |
| thinking | `think`, `ponder`, `consider` |
| sitting | `sit`, `chair`, `seated` |
| waving | `wave`, `hello`, `greet`, `salute` |

---

## Defaults

| Reminder | Interval | Exercise | Animation |
| --- | --- | --- | --- |
| Drink water | 45 min | — | drinking |
| Stand up | 60 min | 60 s | standing |
| Walking break | 2 h | 5 min | walking |
| Stretch | 90 min | 60 s | stretching |
| Eye break | 20 min | 20 s | thinking |
| Posture check | 50 min | 30 s | sitting |

Quiet hours default to **22:00–07:00**. "Remind me later" snoozes for 10 minutes.
Everything above is editable in the settings window and stored in SQLite.

---

## Windows and behaviour

- **Move** — drag anywhere on the body (the bubble and toolbar stay clickable).
- **Resize** — drag the grip in the bottom-left corner, or pick S / M / L in
  settings. Re-docking to a corner keeps the window on screen.
- **Toolbar** (appears on hover at the bottom): settings, always-on-top,
  click-through, hide.
- **Tray** — show/hide, pause 30 min / 1 h / 3 h, click-through and always-on-top
  toggles, animation previews, launch at login, settings, quit.
- **Click-through** uses `setIgnoreMouseEvents(true, { forward: true })`; the
  renderer watches `elementFromPoint` and re-enables input when the cursor is
  over the avatar or its bubble.

## Where data lives

A single SQLite file at `%APPDATA%/jojo-desktop-mate/pixelmate.db` (WAL mode):

- `settings` — key/value app settings
- `reminders` — interval, message, enablement, animation per habit
- `events` — every completed / snoozed / dismissed reminder
- `runtime` — scheduler state (last fired times)

**Settings → General** shows the exact path and can clear reminder history.

---

## Project layout

```
src/
  main/            Electron main process
    index.ts         app lifecycle, single instance, power monitor
    windows.ts       transparent avatar window, settings window, drag/resize
    reminders.ts     scheduling, quiet hours, idle handling, snooze
    db.ts            better-sqlite3 schema, seeds, stats, streak
    model.ts         GLB selection and bundled-model state
    tray.ts          tray menu
    ipc.ts           every IPC channel
  preload/index.ts   contextBridge surface (window.pixelmate)
  shared/            types, IPC channel names, defaults
  renderer/
    avatar.html      transparent avatar window
    settings.html    settings window
    src/avatar/      speech bubble, toolbar, engine hook, 3D scene
    src/settings/    four settings panels
    public/models/   drop character.glb here
```

The 3D scene is deliberately dependency-light: lights baked from Lightformers
(no HDR download), a `ContactShadows` disc for grounding, and a small camera rig
that drifts a few centimetres with the pointer.

## License

jojo-desktop-mate application source is MIT. Fonts/icons and procedural-character code
remain generated/original. The shipped `character.glb` contains Blender-authored
animation keyframes added for jojo-desktop-mate on a third-party realistic humanoid
source; verify the upstream mesh + texture + motion licence before
redistribution. Local source material in `new-avatar-content/` is not required
for runtime and is ignored for repository commits.
