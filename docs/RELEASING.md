# Releasing jojo

Installed copies of jojo look for updates on GitHub Releases, about 20 seconds after they start and then every 6 hours. When a newer version is found, Settings shows a banner and the tray menu shows **Update to version …**. The user downloads it, then picks **Restart and update**, or the update installs the next time jojo quits.

## Each release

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
