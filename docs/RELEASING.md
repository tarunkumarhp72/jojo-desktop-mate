# Releasing jojo

Installed copies of jojo (1.2.3 and later) look for updates on GitHub Releases when the user signs in, unlocks or wakes the PC (at most every 30 minutes), and once a day otherwise. They pick the highest version number among all releases, so the **Latest** tick does not matter to them; pre-releases (tags like `v1.3.0-beta`) and releases without `latest.yml` are skipped. A new version shows in the bell and as a Windows pop-up, with the release notes. Nothing downloads until the user picks **Download**. A downloaded update installs when jojo closes or the PC restarts, or at once with **Restart now**; if the PC shut down before it could install, the next start installs it. After it installs, the bell says so. These notices leave the bell after a day.

Versions 1.2.0 to 1.2.2 only look at the release ticked **Latest**, so keep that tick on the newest release.

Write the release description as a bullet list (`- Fixed …`): the first four points are shown as "What's new".

## Before the first build: the 3T key

The 3T API key is not in git. Put it in `.env.local` in the project folder (git ignores this file):

```
JOJO_3T_API_KEY=<the key>
```

`JOJO_GOOGLE_CLIENT_ID` and `JOJO_GOOGLE_CLIENT_SECRET` go in the same file; without them the build works, but has no Google Calendar button. `.env.example` shows the format. A build without the key stops with an error, so a release can never ship without it.

## Each release

1. Check that `.env.local` has the 3T key.
1. Raise `version` in `package.json`, for example `1.2.0` to `1.2.1`. The updater compares this number, so a release with the same version is never offered.
2. Build the Windows installer:

   ```powershell
   npm run dist:win
   ```

3. Create a GitHub release with the tag `v1.2.1` and upload these three files from `release/`:
   - `jojo-1.2.1-setup.exe`
   - `jojo-1.2.1-setup.exe.blockmap`
   - `latest.yml`

   Without `latest.yml` the release is invisible to the updater. The `.blockmap` lets jojo download only the parts that changed.

Or build and upload in one step with a GitHub token that can write to the repository:

```powershell
$env:GH_TOKEN = "<token>"
npm run release:win
```

This creates a draft release; publish it on GitHub when it looks right.

## Good to know

- Versions released before 1.2.0 have no updater. People on those need to install 1.2.0 once by hand; later versions then arrive on their own.
- The installer is not code-signed, so Windows may still show "Windows protected your PC" when it runs.
- To try the update flow without GitHub, serve a folder with a newer installer and its `latest.yml`, and start jojo with `JOJO_UPDATE_URL=http://127.0.0.1:8765`. Test downloads go to `%LOCALAPPDATA%\jojo-updater-test`.
- Ubuntu `.deb` builds are not set up for updates yet.
