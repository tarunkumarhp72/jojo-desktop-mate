import type { WalkMotion } from './types'

/** Height of the 3D view at the avatar, in metres (camera distance and angle in Stage.tsx). */
export const VIEW_METRES = 2.706
/** The 3D view fills this share of the avatar window's height; the bubble has the rest. */
export const VIEW_SHARE = 0.72

/** Setting off and coming to a stop. */
const RAMP_MS = 450

/** How long a walk takes at the avatar's own pace, `speed` in metres a second. */
export function planWalk(distance: number, speed: number, windowHeight: number): WalkMotion {
  const pixelsPerMetre = (windowHeight * VIEW_SHARE) / VIEW_METRES
  const cruise = (Math.abs(distance) / (speed * pixelsPerMetre)) * 1000
  // Nobody waits longer than this for a reminder, even on a very wide screen; the steps get quicker.
  return { distance: Math.abs(distance), durationMs: Math.round(Math.min(10_000, cruise + RAMP_MS)) }
}

/**
 * Share of the way covered after `elapsed` ms. The window and the legs both use this, so a foot
 * on the floor stays where it is.
 */
export function walkedShare(elapsed: number, { durationMs }: WalkMotion): number {
  const t = Math.min(1, Math.max(0, elapsed / durationMs))
  const ramp = Math.min(0.5, RAMP_MS / durationMs)
  const whole = 1 - ramp
  if (t < ramp) return (t * t) / (2 * ramp) / whole
  if (t > 1 - ramp) return 1 - ((1 - t) * (1 - t)) / (2 * ramp) / whole
  return (t - ramp / 2) / whole
}
