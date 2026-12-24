import { execFile } from 'node:child_process'
import { isScreenLocked } from './idle'

/** Windows' own answer to "may I interrupt?": 1 locked or screen saver, 2 full-screen app, 3 full-screen game, 4 presentation. */
const ASK = `$n = Add-Type -Namespace Jojo -Name State -PassThru -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'
$s = 0
[void]$n::SHQueryUserNotificationState([ref]$s)
$s`

/** Is the PC locked, or something full screen, such as a presentation? False when it can't be told. */
export function screenTaken(): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(isScreenLocked())
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ASK, 'utf16le').toString('base64')],
      { timeout: 6000, windowsHide: true },
      (error, output) => resolve(!error && ['1', '2', '3', '4'].includes(output.trim()))
    )
  })
}
