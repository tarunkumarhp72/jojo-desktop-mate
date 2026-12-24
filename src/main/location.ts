import { execFile } from 'node:child_process'

export interface Position {
  latitude: number
  longitude: number
  /** How far off it may be, in metres. */
  accuracy: number
}

/** Windows' location service, the same one Maps uses. Electron's own needs a paid Google key. */
const ASK = `$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Devices.Geolocation.Geolocator, Windows.Devices.Geolocation, ContentType = WindowsRuntime]
[void][Windows.Devices.Geolocation.Geoposition, Windows.Devices.Geolocation, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Wait-For($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(20000)) { throw 'timeout' }
  $task.Result
}
$access = Wait-For ([Windows.Devices.Geolocation.Geolocator]::RequestAccessAsync()) ([Windows.Devices.Geolocation.GeolocationAccessStatus])
if ("$access" -ne 'Allowed') { 'blocked'; exit }
$locator = New-Object Windows.Devices.Geolocation.Geolocator
$locator.DesiredAccuracy = [Windows.Devices.Geolocation.PositionAccuracy]::High
$found = (Wait-For ($locator.GetGeopositionAsync()) ([Windows.Devices.Geolocation.Geoposition])).Coordinate
$plain = [Globalization.CultureInfo]::InvariantCulture
[string]::Join(' ', @($found.Point.Position.Latitude.ToString($plain), $found.Point.Position.Longitude.ToString($plain), $found.Accuracy.ToString($plain)))`

/** Where the PC is. `blocked` when location is off in Windows, null when it can't be told. */
export function locate(): Promise<Position | 'blocked' | null> {
  // Elsewhere the user types a city.
  if (process.platform !== 'win32') return Promise.resolve('blocked')
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ASK, 'utf16le').toString('base64')],
      { timeout: 50_000, windowsHide: true },
      (error, output) => {
        const answer = output.trim()
        if (answer === 'blocked') return resolve('blocked')
        const [latitude, longitude, accuracy] = answer.split(' ').map(Number)
        const usable = !error && [latitude, longitude, accuracy].every(Number.isFinite)
        resolve(usable ? { latitude, longitude, accuracy } : null)
      }
    )
  })
}
