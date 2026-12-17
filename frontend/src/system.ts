export type System = 'windows' | 'ubuntu'

/** Null on phones, Macs and anything else jojo has no build for. */
export function detectSystem(): System | null {
  const agent = navigator.userAgent
  if (/Windows NT/.test(agent)) return 'windows'
  return /Linux|X11/.test(agent) && !/Android|CrOS/.test(agent) ? 'ubuntu' : null
}
