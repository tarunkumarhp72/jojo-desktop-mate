import { getAvatarDefinition } from '@shared/avatars'
import { VIEW_METRES, VIEW_SHARE, planWalk } from '@shared/gait'
import type { WalkMotion } from '@shared/types'

const { walkSpeed } = getAvatarDefinition('girl')

/** Her walk across `distance` pixels, in a canvas `height` pixels high. */
export function walkAcross(distance: number, height: number): WalkMotion {
  // In the app the canvas is only this share of the avatar's window.
  return planWalk(distance, walkSpeed, height / VIEW_SHARE)
}

/** An hour's walk, for ground that passes under her while she stays in view. */
export function walkOnAndOn(height: number): WalkMotion {
  const seconds = 3600
  return { distance: (height / VIEW_METRES) * walkSpeed * seconds, durationMs: seconds * 1000 }
}
