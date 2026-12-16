# jojo

A lightweight 3D desktop health companion for Windows. It stays hidden while you work, walks onto the screen when it is time for a short break, and walks back off once you are done.

Reminders, settings and history stay on your machine in SQLite. There is no tracking and no account is needed. Linking a 3T attendance account is optional, and only then does jojo contact the 3T server.

## Download

**[Download jojo v1.0.0 for Windows](https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/download/v1.0.0/jojo-1.0.0-setup.exe)** (127 MB, Windows 10/11 x64) or see the [release page](https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/tag/v1.0.0).

Run the installer and follow the steps. It is not code-signed yet, so Windows may show "Windows protected your PC". If you downloaded it from the link above, choose **More info**, then **Run anyway**.

> Default break intervals (such as 45 minutes for water or 20 minutes for eye rest) are general desk-work suggestions, not medical advice. You can edit or add your own tasks anytime.

---

## Screenshots

### Reminders on your desktop

| Drink water | Eye break |
| :---: | :---: |
| <img src="docs/screenshots/boy-drink-water.png" alt="Casual Boy facing forward with a water bottle under a water reminder" width="360"> | <img src="docs/screenshots/boy-eye-break.png" alt="Casual Boy standing straight and facing forward under an eye break reminder" width="360"> |

### Overview
![Overview with shift countdown, completion rate and habit chart](docs/screenshots/overview.png)

### Reminders
![Reminder list with interval sliders and spoken messages](docs/screenshots/reminders.png)

### Working hours
![General settings with 3T Biometric and Manual shift modes](docs/screenshots/working-hours.png)

### Avatar gallery
![Gallery of built-in avatars](docs/screenshots/avatars.png)

---

## What It Does

- **7 built-in 3D avatars**: Choose between Remy, Girl, Vanguard Boy, Casual Boy, Cyber Bot, Expressive Bot, and Realistic Woman, or load your own Mixamo-compatible `.glb` file.
- **10 companion animations**: Idle, walking, drinking water, stretching, standing up, talking, happy, eye break, sitting posture, and waving. Breathing, weight shifts and glances run on top so the avatar never freezes.
- **Walking reminder flow**: Walks in from the bottom edge, shows a reminder card with **Done!** (or a countdown for timed breaks) and **Remind me later**, and walks back off-screen when finished.
- **Custom reminder tasks**: Create your own break reminders, edit titles, descriptions, intervals, durations, animations, and spoken messages, or disable any built-in habit.
- **Desktop-friendly controls**: Frameless transparent window, drag to move, bottom-left grip to resize, hover-only toolbar, click-through mode, corner snapping, and system tray menu. Clicks beside the avatar go to the app behind it.
- **Working hours**: Reminders run for 9h 30m from your 3T punch-in, or in Manual mode from your first login of the day. You can change today's hours in Settings. Reminders missed while you are away are dropped, not queued.
- **Optional 3T attendance**: Shows today's punches, a shift countdown and monthly history. It syncs when you start the app or unlock the PC, at a limited rate.
- **Start with Windows**: Launches in the tray when you sign in. Turned on once when you link 3T; switch it off anytime in Settings.

---

## Running Locally

Requirements: Windows 10/11 (x64) and Node.js 22.12+.

```powershell
npm install
npm run dev
```

Useful scripts:

- `npm run dev` - Run Electron in development mode with hot reload
- `npm run build` - Build main, preload, and renderer bundles into `out/`
- `npm run typecheck` - Run TypeScript checks for Node and browser targets
- `npm run preview:web` - Preview the UI in a browser at `http://localhost:5199`
- `npm run dist:win` - Build the Windows release package into `release/`
- [docs/UBUNTU_BUILD.md](docs/UBUNTU_BUILD.md) - What to change and run to build for Ubuntu

---

## Rebuilding Avatars (Optional)

The five reminder actions (drink water, stretch, stand up, posture check, eye break) are retargeted from motion-capture clips in `scripts/blender/motions/` (generated with Tripo text-to-motion). `scripts/blender/build_animations.py` aims each Mixamo bone along the captured direction, adds hand IK (bottle to mouth, hand over the eyes) and a few per-clip tweaks. Rebuild every humanoid avatar with Blender 5.x:

```powershell
blender -b -P scripts/blender/build_all_avatars.py -- girl boy woman xbot boy-casual
```

Source rigs (`Michelle.glb`, `Soldier-clean.glb`, `Woman_01-rigged.glb`) are kept in `scripts/blender/sources/`; boy-casual also needs the local `new-avatar-content/` folder. The woman's skin weights are cleaned by `scripts/blender/weight_cleanup.py`, which removes weights on bones far from each vertex (that is what pulled her jacket into spikes). The robot is not rebuilt: a Blender re-export breaks its rig, so its actions are posed at runtime in `src/renderer/src/avatar/scene/boneOverlay.ts`, and its stand-up is blended from its sit and stand poses in `GltfCharacter.tsx`.

To check a change, run `npm run preview:web` and open `avatar.html?avatar=<id>`; `window.__pixelmateDemo.avatar.play('drinking')` plays a state.

---

## Project Structure

```text
src/
  main/        Electron main process, SQLite store, tray, window motion, IPC
  preload/     Context bridge (window.pixelmate)
  shared/      Shared types, avatar catalog, defaults, IPC channel names
  renderer/    3D avatar window (Three.js / R3F) and Settings dashboard
resources/     App and tray icons, installer image
scripts/       Icon, installer image, Blender animation and GLB builders
docs/          Screenshots and the Ubuntu build guide
```
