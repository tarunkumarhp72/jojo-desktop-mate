<div align="center">

<img src="resources/icon.png" alt="jojo logo" width="112">

# jojo

**A 3D desktop companion for Windows and Ubuntu that reminds you to take healthy breaks.**

It stays hidden while you work, walks onto the screen when a break is due, and walks back off once you are done.

[![Release](https://img.shields.io/github/v/release/tarunkumarhp72/jojo-desktop-mate?label=release&color=2ea44f)](https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Ubuntu-0078D4)](#download)
[![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-3D-000000?logo=threedotjs)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Download](#download) · [Features](#features) · [Screenshots](#screenshots) · [Privacy](#privacy) · [Development](#development)

<br>

| Drink water | Eye break |
| :---: | :---: |
| <img src="docs/screenshots/boy-drink-water.png" alt="Casual Boy facing forward with a water bottle under a water reminder" width="320"> | <img src="docs/screenshots/boy-eye-break.png" alt="Casual Boy standing straight and facing forward under an eye break reminder" width="320"> |

</div>

## Download

Latest version: **v2.2.0** ([release notes](https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/tag/v2.2.0))

| System | File | Size |
| :--- | :--- | :--- |
| Windows 10/11 (x64) | [jojo-2.2.0-setup.exe](https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/download/v2.2.0/jojo-2.2.0-setup.exe) | 121 MB |
| Ubuntu 22.04/24.04 (64-bit) | [jojo-1.0.0-amd64.deb](https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/download/v1.1.1/jojo-1.0.0-amd64.deb) (from v1.1.1) | 115 MB |

### Install on Windows

1. Run the installer and follow the steps.
2. The installer is not code-signed yet, so Windows may show "Windows protected your PC". If you downloaded it from the link above, choose **More info**, then **Run anyway**.
3. jojo opens in the system tray. Pick an avatar and set your reminders in Settings.

### Install on Ubuntu / Linux

Download and install the `.deb` package from a terminal:

```bash
wget https://github.com/tarunkumarhp72/jojo-desktop-mate/releases/download/v1.1.1/jojo-1.0.0-amd64.deb
sudo apt update
sudo apt install ./jojo-1.0.0-amd64.deb
```

Then open **jojo** from your apps menu. If you already downloaded the file in your browser, skip `wget` and run the other two commands from the folder it is in. You can also double-click the file to install it with Ubuntu App Center.

To uninstall:

```bash
sudo apt remove jojo
```

## Features

| Feature | What you get |
| :--- | :--- |
| **3D avatars** | Seven built in: Remy, Girl, Vanguard Boy, Casual Boy, Cyber Bot, Expressive Bot and Realistic Woman. |
| **Natural motion** | Ten animations, including drinking water, stretching, standing up and eye break. Breathing, weight shifts and glances run on top, so the avatar never freezes. |
| **Break reminders** | The avatar walks in with a reminder card. Choose **Done** or **Later**; timed breaks show a countdown. |
| **Custom tasks** | Add your own reminders, or edit the title, message, interval, duration and animation of any built-in one. |
| **End of the day** | A heads-up 10 minutes before your shift ends. Then the sun goes down over your screen and the avatar walks past with a laptop bag and your breaks for the day. Ask for 30 more minutes, or say bye. |
| **Calendar** | Add meetings, calls, tasks and birthdays, once or repeating. jojo reminds you on time, even outside your shift or while breaks are paused. Indian festivals and holidays are already in it. |
| **Google Calendar** (optional, preview) | See your Google events next to jojo's, and copy the reminders you choose to Google. Until Google finishes its review of the app, only invited accounts can connect. |
| **Festivals and seasons** | The avatar and the app change with winter, spring, summer, monsoon and autumn, and dress up for Christmas, New Year, Lohri, Makar Sankranti, Republic Day, Holi, Independence Day and Diwali. |
| **Weather** (optional) | The temperature on the dashboard, and a theme that follows the real sky: sun, clouds, rain, thunderstorms, snow and night. |
| **Top bar** | Prefer something smaller? Reminders can open as a small bar at the top of the screen instead of the avatar. |
| **Stays out of the way** | Transparent window you can drag, resize and snap to corners. Clicks beside the avatar go to the app behind it. |
| **Working hours** | Reminders run for 9h 30m from your 3T punch-in, or from your first login of the day in Manual mode. You can change today's hours, or mark today as a half day or short leave. Reminders missed while you are away are dropped, not queued. |
| **3T attendance** (optional) | Today's punches, a shift countdown and monthly history. Syncs when you start the app or unlock the PC, at a limited rate. |
| **Start at login** | Launches in the tray when you sign in. Turned on once when you link 3T; switch it off anytime in Settings. |

> [!NOTE]
> Default intervals, such as 45 minutes for water or 20 minutes for eye rest, are general desk-work suggestions, not medical advice.

## Screenshots

### Overview
![Overview with shift countdown, completion rate and habit chart](docs/screenshots/overview.png)

### Calendar
![Calendar with festivals, Google Calendar events and upcoming reminders](docs/screenshots/calendar.png)

### Festivals and weather
![The Overview at Christmas, on Diwali, on Independence Day and during a thunderstorm](docs/screenshots/themes.png)

### Reminders
![Reminder list with interval sliders and spoken messages](docs/screenshots/reminders.png)

<details>
<summary><b>More screenshots: working hours and avatar gallery</b></summary>

### Working hours
![General settings with 3T Biometric and Manual shift modes](docs/screenshots/working-hours.png)

### Avatar gallery
![Gallery of built-in avatars](docs/screenshots/avatars.png)

</details>

## Privacy

Reminders, calendar events, settings and history stay on your machine in SQLite. There is no tracking and no account is needed. jojo contacts the 3T server only if you link a 3T attendance account. Once a day it downloads Google's public calendar of Indian holidays; nothing about you is sent. It also checks GitHub for new versions. Weather is off until you turn it on: jojo then asks Open-Meteo, aviationweather.gov and OpenStreetMap about your location, rounded to about 1 km, or about the city you pick. If you connect Google Calendar, jojo reads its events to show them, without storing them, and sends only the reminders you choose. The sign-in is kept encrypted on your PC.

## Support the project

If jojo helps you take better breaks, please give the repository a star. It helps other people find it.

<div align="center">

<a href="https://github.com/tarunkumarhp72/jojo-desktop-mate"><img src="docs/screenshots/star-repo.gif" alt="Clicking the Star button at the top of the jojo-desktop-mate repository page" width="640"></a>

</div>

Found a bug or have an idea? [Open an issue](https://github.com/tarunkumarhp72/jojo-desktop-mate/issues).

## Development

Requirements: Node.js 22.12+ on Windows 10/11 (x64) or 64-bit Ubuntu.

**Windows** (`main` branch)

```powershell
git clone https://github.com/tarunkumarhp72/jojo-desktop-mate.git
cd jojo-desktop-mate
npm install
npm run dev
```

**Ubuntu / Linux** ([`linux` branch](https://github.com/tarunkumarhp72/jojo-desktop-mate/tree/linux))

```bash
git clone -b linux https://github.com/tarunkumarhp72/jojo-desktop-mate.git
cd jojo-desktop-mate
npm install
npm run dev
```

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Run Electron in development mode with hot reload |
| `npm run build` | Build the main, preload and renderer bundles into `out/` |
| `npm run typecheck` | Run TypeScript checks for Node and browser targets |
| `npm run preview:web` | Preview the UI in a browser at `http://localhost:5199` |
| `npm run dist:win` | Build the Windows installer into `release/` |
| `npm run dist:linux` | Build the Ubuntu `.deb` package into `release/` (`linux` branch only) |

Background on the Ubuntu changes is in [docs/UBUNTU_BUILD.md](docs/UBUNTU_BUILD.md).

### Project structure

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

<details>
<summary><b>Rebuilding the avatars (optional)</b></summary>

The five reminder actions (drink water, stretch, stand up, posture check, eye break) are retargeted from motion-capture clips in `scripts/blender/motions/` (generated with Tripo text-to-motion). `scripts/blender/build_animations.py` aims each Mixamo bone along the captured direction, adds hand IK (bottle to mouth, hand over the eyes) and a few per-clip tweaks. Rebuild every humanoid avatar with Blender 5.x:

```powershell
blender -b -P scripts/blender/build_all_avatars.py -- girl boy woman xbot boy-casual
```

Source rigs (`Michelle.glb`, `Soldier-clean.glb`, `Woman_01-rigged.glb`) are kept in `scripts/blender/sources/`; boy-casual also needs the local `new-avatar-content/` folder. The woman is built separately by `scripts/woman/` from the local `new-avatar-content - 2/` folder, with expressions of her own. The robot is not rebuilt: a Blender re-export breaks its rig, so its actions are posed at runtime in `src/renderer/src/avatar/scene/boneOverlay.ts`, and its stand-up is blended from its sit and stand poses in `GltfCharacter.tsx`.

To check a change, run `npm run preview:web` and open `avatar.html?avatar=<id>`; `window.__pixelmateDemo.avatar.play('drinking')` plays a state.

</details>
