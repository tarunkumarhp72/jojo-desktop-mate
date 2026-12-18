# Building jojo for Ubuntu

Instructions for a coding agent working **on an Ubuntu desktop** (22.04 or 24.04, x64). Goal: a
`.deb` and an `AppImage` that behave like the Windows app. Nothing here has been built or run on
Linux yet, so treat every step as unproven until the checks at the end pass.

Ground rules:

- Windows must keep working. Put Linux behaviour behind `process.platform === 'linux'`.
- Keep the reminder and shift rules as they are (`src/main/reminders.ts`, `src/main/manual-shift.ts`,
  `src/main/shift.ts`).
- Do not add 3T API calls. All automatic syncs go through `shiftService.syncNow()`, which limits them.
  Never call `refresh()` from a new event.
- Never print or commit 3T credentials. Ask the user to sign in themselves when a test needs it.

## 1. Set up

```bash
sudo apt update
sudo apt install -y git curl build-essential fakeroot dpkg libfuse2t64 || sudo apt install -y git curl build-essential fakeroot dpkg libfuse2
node --version   # needs 22 or newer; install with nvm if it is older
npm ci
npm run typecheck
npm run dev
```

`libfuse2` (`libfuse2t64` on 24.04) is only needed to run the AppImage. Do not copy `node_modules`
from Windows: it holds the Windows Electron binary.

If `npm run dev` stops with a `chrome-sandbox` or "No usable sandbox" error, it is Ubuntu 24.04
blocking unprivileged user namespaces. For development only:

```bash
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

Do not ship the app with `--no-sandbox`.

## 2. Code changes

Electron marks these features as Windows/macOS only, so they do nothing on Linux as written.

### 2.1 Run under X11 (`src/main/index.ts`)

Ubuntu uses Wayland by default. There an app cannot place its own window, stay on top or read the
cursor position, and jojo needs all three. Use XWayland instead. The switch has to be on the command
line, because Electron picks the platform before the app's code runs:

- packaged app: `linux.executableArgs: ['--ozone-platform=x11']` in `electron-builder.yml`
- development: `npm run dev -- -- --ozone-platform=x11`
- autostart entry (2.3): include the same flag

Confirm it worked: `xlsclients | grep -i jojo` must list the app (package `x11-utils`).

### 2.2 Clicks around the avatar (`setIgnoreMouse` in `src/main/windows.ts`)

On Windows the window ignores the mouse but still receives movement (`forward: true`), and
`SilhouetteProbe.tsx` switches it on when the cursor is over the avatar. `forward` does not exist on
Linux, so the window would never learn that the cursor is back: **the avatar and the bubble buttons
could never be clicked.**

Fix: while the window is visible and ignoring the mouse, poll `screen.getCursorScreenPoint()` in the
main process about every 50 ms. When the point changes and is inside the window, send it to the
renderer in window coordinates; send "left" once when it goes outside. In `AvatarApp.tsx`, feed those
into the existing `move` and `leave` handlers. Stop polling when the window is hidden or is taking the
mouse. Reuse the probe; do not replace it with a rectangle.

`setShape` looks like an alternative but also clips drawing, which would cut the moving avatar.

### 2.3 Start at login (`src/main/autostart.ts`)

`app.setLoginItemSettings` is not available on Linux. Write or delete
`~/.config/autostart/jojo.desktop` (use `$XDG_CONFIG_HOME` if set):

```ini
[Desktop Entry]
Type=Application
Name=jojo
Exec="/opt/jojo/jojo" --ozone-platform=x11 --hidden
X-GNOME-Autostart-enabled=true
```

Use `process.env.APPIMAGE` as the path when it is set, otherwise `process.execPath`. An AppImage's
`execPath` is a temporary mount that is gone after a restart. `ensureAutoStart()` should rewrite the
file when the path in it differs from the running app.

### 2.4 Sync on unlock (`src/main/index.ts`)

`powerMonitor`'s `unlock-screen` event does not fire on Linux. Listen to the desktop instead by
spawning this and reading its output line by line:

```bash
gdbus monitor --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver
```

`ActiveChanged (false,)` means unlocked: call `shiftService.syncNow()`. Kill the child on
`before-quit`, and carry on without it if `gdbus` is missing.

### 2.5 Idle and lock detection

`powerMonitor.getSystemIdleTime()` and `getSystemIdleState()` drive the first login of the day, held
reminders and 3T polling. Log both while using the PC, after 5 idle minutes and while locked. If idle
time stays at 0, or the state is never `idle` or `locked`, read it from
`org.gnome.Mutter.IdleMonitor.GetIdletime` over D-Bus (milliseconds). Put that in one helper used by
both `reminders.ts` and `shift.ts`.

### 2.6 Smaller checks

- **Tray:** Ubuntu shows it through its AppIndicator extension, which is on by default. A left click
  may only open the menu, so every action must be reachable from the menu.
- **Password storage:** `safeStorage` uses GNOME Keyring. If `isEncryptionAvailable()` is false,
  `encryptSecret` in `shift.ts` falls back to storing the 3T password as **plain text**. On Linux also
  check `safeStorage.getSelectedStorageBackend()`: `basic_text` is not real protection. In both cases
  keep only the token and ask the user to sign in again when it expires.
- **Transparent window:** if the background is black, create the avatar window about 300 ms after
  `ready`.
- **Text:** "Launch at Windows start" (`tray.ts`, `General.tsx`) and "Follow your Windows appearance"
  should not say Windows on Linux.

## 3. Packaging

Add to `electron-builder.yml`:

```yaml
linux:
  target:
    - target: deb
      arch: [x64]
    - target: AppImage
      arch: [x64]
  icon: resources/icon.png
  category: Utility
  maintainer: ASK THE USER
  synopsis: 3D desk health companion
  executableName: jojo
  executableArgs: ['--ozone-platform=x11']
  artifactName: ${productName}-${version}-${arch}.${ext}
  files:
    - package.json   # needed: a list of only exclusions packs the whole project
    - '!node_modules/better-sqlite3/prebuilds/{darwin,win32,linuxmusl}-*.node'
    - '!node_modules/better-sqlite3/prebuilds/linux-arm64.node'
```

A `.deb` needs a maintainer in the form `Name <email>`, and it is visible to everyone who installs
the package. Ask the user what to use. The build also needs `homepage` in `package.json`; ask for
that too.

Keep `prebuilds/linux-x64.node`, or the app crashes on start when it opens its database. The Windows
exclusions live under `win.files` so they do not affect this build.

Add to `package.json` scripts, then build:

```json
"dist:linux": "npm run build && electron-builder --linux --config electron-builder.yml"
```

```bash
npm run dist:linux
ls -lh release/
npx asar list release/linux-unpacked/resources/app.asar | grep -vE '^/(out|node_modules)' # only package.json
```

## 4. Check

Install and run the real package, not only `npm run dev`:

```bash
sudo apt install ./release/jojo-*.deb
jojo
```

1. Settings opens, reminders are listed and still there after a restart (SQLite works).
2. All seven avatars load with a transparent background.
3. Preview a reminder: the avatar walks in at the bottom edge and stays above other windows.
4. The bubble buttons click and show the hand cursor. Clicks beside the avatar reach the app behind.
   The avatar can be dragged.
5. Turn on start at login, log out and in: jojo starts by itself.
6. Manual mode shows today's first login as the start and 9h 30m later as the end.
7. Lock for more than 10 minutes and unlock: no burst of reminders.
8. With 3T linked by the user, unlocking syncs. "Last synced" changes at most once every 5 minutes
   before the punch-in and once every 30 minutes after it.
9. Run the AppImage: `chmod +x release/jojo-*.AppImage && ./release/jojo-*.AppImage`. On Ubuntu 24.04
   it can fail with a sandbox error that the `.deb` does not have. If so, recommend the `.deb`.
10. Uninstall with `sudo apt remove jojo`.

Report which of these passed, failed or were not tried, on which Ubuntu version, and whether the
session was Wayland or X11 (`echo $XDG_SESSION_TYPE`). Run `npm run typecheck` before finishing.
