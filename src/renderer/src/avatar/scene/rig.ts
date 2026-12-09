import type { AvatarState } from '@shared/types'

/** Every articulated pivot in the procedural character. */
export type Joint =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'armL'
  | 'forearmL'
  | 'handL'
  | 'armR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'kneeL'
  | 'footL'
  | 'thighR'
  | 'kneeR'
  | 'footR'

export const JOINTS: Joint[] = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'armL',
  'forearmL',
  'handL',
  'armR',
  'forearmR',
  'handR',
  'thighL',
  'kneeL',
  'footL',
  'thighR',
  'kneeR',
  'footR'
]

export type Vec3 = [number, number, number]

/** A full description of the body at one instant. Angles are radians. */
export interface Frame {
  joints: Record<Joint, Vec3>
  rootY: number
  mouth: number
  smile: number
  bottle: number
  chair: number
  gaze: [number, number]
}

export const REST_JOINTS: Record<Joint, Vec3> = {
  hips: [0, 0, 0],
  spine: [0, 0, 0],
  chest: [0, 0, 0],
  neck: [0, 0, 0],
  head: [0, 0, 0],
  // Arms hang down; positive Z on the +X arm swings it away from the body.
  armL: [0.02, 0, 0.12],
  forearmL: [-0.14, 0, 0],
  handL: [0, 0, 0],
  armR: [0.02, 0, -0.12],
  forearmR: [-0.14, 0, 0],
  handR: [0, 0, 0],
  thighL: [0, 0, 0.015],
  kneeL: [0.02, 0, 0],
  footL: [0, 0, 0],
  thighR: [0, 0, -0.015],
  kneeR: [0.02, 0, 0],
  footR: [0, 0, 0]
}

export function makeFrame(
  partial: Omit<Partial<Frame>, 'joints'> & { joints?: Partial<Record<Joint, Vec3>> } = {}
): Frame {
  return {
    joints: { ...REST_JOINTS, ...partial.joints },
    rootY: partial.rootY ?? 0,
    mouth: partial.mouth ?? 0,
    smile: partial.smile ?? 0.18,
    bottle: partial.bottle ?? 0,
    chair: partial.chair ?? 0,
    gaze: partial.gaze ?? [0, 0]
  }
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))
export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/** A window that fades in and out, useful for one-shot gestures. */
const envelope = (t: number, inStart: number, inEnd: number, outStart: number, outEnd: number): number =>
  smoothstep(inStart, inEnd, t) * (1 - smoothstep(outStart, outEnd, t))

/* -------------------------------------------------------------------------- */
/*                                   poses                                    */
/* -------------------------------------------------------------------------- */

function idle(t: number): Frame {
  const breath = Math.sin(t * 1.55)
  const sway = Math.sin(t * 0.55)
  const glance = Math.sin(t * 0.31)

  return makeFrame({
    rootY: 0.004 * breath,
    joints: {
      hips: [0, 0.02 * sway, 0.015 * sway],
      spine: [0.012 * breath, 0.01 * sway, 0.008 * sway],
      chest: [-0.02 * breath, 0.012 * sway, 0.01 * sway],
      neck: [0.01 * breath, -0.02 * sway, 0],
      head: [-0.015 * breath, 0.07 * glance, 0.02 * sway],
      armL: [0.03 + 0.015 * breath, 0, 0.13 + 0.012 * breath],
      armR: [0.03 + 0.015 * breath, 0, -0.13 - 0.012 * breath],
      forearmL: [-0.15 - 0.02 * breath, 0, 0],
      forearmR: [-0.15 - 0.02 * breath, 0, 0]
    }
  })
}

function walking(t: number): Frame {
  const w = t * Math.PI * 2 * 1.55
  const swing = Math.sin(w)
  const opposite = Math.sin(w + Math.PI)

  return makeFrame({
    rootY: 0.022 * Math.abs(Math.cos(w)) - 0.012,
    joints: {
      hips: [0, 0.1 * swing, 0.02 * Math.cos(w)],
      spine: [0.02, -0.04 * swing, 0],
      chest: [0.03, -0.08 * swing, 0],
      head: [0, 0.06 * swing, 0],
      thighL: [-0.5 * swing, 0, 0.02],
      kneeL: [Math.max(0, Math.sin(w - 0.6)) * 1.0 + 0.05, 0, 0],
      footL: [0.18 * Math.max(0, -swing), 0, 0],
      thighR: [-0.5 * opposite, 0, -0.02],
      kneeR: [Math.max(0, Math.sin(w + Math.PI - 0.6)) * 1.0 + 0.05, 0, 0],
      footR: [0.18 * Math.max(0, -opposite), 0, 0],
      armL: [0.45 * opposite, 0, 0.15],
      armR: [0.45 * swing, 0, -0.15],
      forearmL: [-0.4 - 0.2 * opposite, 0, 0],
      forearmR: [-0.4 - 0.2 * swing, 0, 0]
    }
  })
}

function drinking(t: number): Frame {
  const raise = envelope(t, 0.05, 1.1, 4.4, 5.6)
  const tilt = smoothstep(1.15, 1.9, t) * (1 - smoothstep(3.7, 4.5, t))
  const sip = Math.sin(t * 6.5) * 0.02 * tilt

  return makeFrame({
    rootY: 0.005 * raise,
    bottle: raise,
    mouth: 0.25 * tilt,
    smile: 0.35,
    joints: {
      hips: [0, 0.03 * raise, 0],
      spine: [-0.02 * tilt, 0.02 * raise, 0],
      chest: [-0.04 * tilt, 0.04 * raise, 0],
      neck: [-0.1 * tilt, 0.05 * tilt, 0],
      head: [-0.2 * tilt + sip, 0.06 * tilt, 0.02 * tilt],
      armR: [-1.62 * raise + sip, 0, 0.5 * raise],
      forearmR: [-1.95 * raise, -0.15 * raise, 0],
      handR: [0.25 * raise, 0.2 * raise, 0],
      armL: [0.04, 0, 0.14],
      forearmL: [-0.2, 0, 0]
    }
  })
}

function stretching(t: number): Frame {
  const up = envelope(t, 0.1, 1.3, 4.1, 5.3)
  const breath = Math.sin(t * 1.3)
  const sway = Math.sin(t * 0.9)

  return makeFrame({
    rootY: 0.025 * up + 0.004 * breath,
    smile: 0.25,
    joints: {
      hips: [0, 0.04 * sway * up, 0.02 * sway * up],
      spine: [-0.06 * up, 0.03 * sway * up, 0],
      chest: [-0.1 * up, 0.03 * sway * up, 0.02 * sway * up],
      neck: [-0.06 * up, 0, 0],
      head: [-0.14 * up, 0.05 * sway * up, 0],
      armL: [0.15 * up, 0, 0.13 + 2.3 * up],
      armR: [0.15 * up, 0, -0.13 - 2.3 * up],
      forearmL: [-0.45 * up, 0, 0],
      forearmR: [-0.45 * up, 0, 0],
      thighL: [0, 0, 0.02 + 0.03 * up],
      thighR: [0, 0, -0.02 - 0.03 * up]
    }
  })
}

function standing(t: number): Frame {
  const shift = Math.sin(t * 1.1)
  const look = Math.sin(t * 0.7)

  return makeFrame({
    rootY: 0.01 + 0.006 * shift,
    joints: {
      hips: [0, 0.05 * shift, 0.04 * shift],
      spine: [0.03, 0.02 * shift, 0.01 * shift],
      chest: [0.05, 0.03 * shift, 0],
      neck: [0.02, 0.04 * look, 0],
      head: [0.03, 0.16 * look, 0.02 * shift],
      armL: [0.22, 0, 0.2],
      armR: [0.22, 0, -0.2],
      forearmL: [-0.3, 0, 0],
      forearmR: [-0.3, 0, 0],
      thighL: [0.05, 0, 0.03],
      thighR: [-0.04, 0, -0.03],
      kneeL: [0.06, 0, 0],
      kneeR: [0.03, 0, 0]
    }
  })
}

function talking(t: number): Frame {
  const a = Math.sin(t * 2.1)
  const b = Math.sin(t * 3.4 + 1.2)
  const c = Math.sin(t * 1.3)
  const jaw = 0.5 + 0.5 * Math.sin(t * 11.5)

  return makeFrame({
    mouth: jaw,
    smile: 0.5,
    gaze: [0.1 * c, 0.05 * b],
    joints: {
      hips: [0, 0.02 * a, 0.02 * b],
      spine: [0.02 * a, 0.04 * b, 0],
      chest: [0.01 * b, 0.06 * b, 0],
      neck: [0.02, 0.05 * a, 0],
      head: [0.04 + 0.05 * a, 0.14 * c, 0.05 * b],
      armR: [-0.55 - 0.3 * a, 0, 0.16 + 0.12 * b],
      forearmR: [-1.1 - 0.35 * b, 0.25 * a, 0],
      handR: [0.1 * a, 0.35 * a, 0.2 * b],
      armL: [-0.15, 0, 0.18],
      forearmL: [-0.35 - 0.2 * b, 0, 0],
      handL: [0, 0, 0.2 * a]
    }
  })
}

function happy(t: number): Frame {
  const bounce = Math.abs(Math.sin(t * 4.4))
  const wiggle = Math.sin(t * 3.1)

  return makeFrame({
    rootY: 0.055 * bounce,
    mouth: 0.35,
    smile: 1,
    joints: {
      hips: [0, 0.04 * wiggle, 0.02 * wiggle],
      spine: [-0.03 * bounce, 0.03 * wiggle, 0],
      chest: [-0.05 * bounce, 0.04 * wiggle, 0],
      neck: [-0.04, 0, 0],
      head: [-0.1 * bounce, 0.06 * wiggle, 0.03 * wiggle],
      armL: [-0.85, 0, 1.05 + 0.25 * wiggle],
      armR: [-0.85, 0, -1.05 - 0.25 * wiggle],
      forearmL: [-0.75, 0, 0.2],
      forearmR: [-0.75, 0, -0.2],
      handL: [0, 0, 0.3],
      handR: [0, 0, -0.3],
      thighL: [0, 0, 0.04],
      thighR: [0, 0, -0.04],
      kneeL: [0.05 + 0.06 * bounce, 0, 0],
      kneeR: [0.05 + 0.06 * bounce, 0, 0]
    }
  })
}

function thinking(t: number): Frame {
  const drift = Math.sin(t * 0.8)
  const tap = Math.sin(t * 2.2)

  return makeFrame({
    gaze: [0.45, 0.35],
    smile: 0.1,
    joints: {
      hips: [0, 0.02 * drift, 0.02 * drift],
      spine: [0.03, 0.03 * drift, 0],
      chest: [0.02, 0.04 * drift, 0.01 * drift],
      neck: [0.05, -0.06, 0.05],
      head: [0.08 + 0.02 * tap, -0.16 + 0.04 * drift, 0.12],
      armR: [-1.3, 0, 0.34],
      forearmR: [-2.0, 0.1, 0],
      handR: [-0.15 + 0.05 * tap, 0.15, 0],
      armL: [-0.2, 0, 0.16],
      forearmL: [-0.75, 0, 0],
      handL: [0, 0, 0.15]
    }
  })
}

function sitting(t: number): Frame {
  const breath = Math.sin(t * 1.4)
  const drift = Math.sin(t * 0.5)

  return makeFrame({
    rootY: -0.42 + 0.003 * breath,
    chair: 1,
    joints: {
      hips: [0.06, 0.03 * drift, 0.02 * drift],
      spine: [0.03, 0.02 * drift, 0],
      chest: [-0.02 * breath, 0.03 * drift, 0],
      neck: [0.02, 0, 0],
      head: [0.02 - 0.01 * breath, 0.08 * drift, 0.02 * drift],
      thighL: [-1.4, 0, 0.08],
      thighR: [-1.4, 0, -0.08],
      kneeL: [1.35, 0, 0],
      kneeR: [1.35, 0, 0],
      footL: [0.08, 0, 0],
      footR: [0.08, 0, 0],
      armL: [-0.55, 0, 0.1],
      armR: [-0.55, 0, -0.1],
      forearmL: [-0.95, 0, 0],
      forearmR: [-0.95, 0, 0]
    }
  })
}

function waving(t: number): Frame {
  const wave = Math.sin(t * 8.5)
  const enter = envelope(t, 0.05, 0.5, 8.5, 9.5)

  return makeFrame({
    smile: 0.9,
    joints: {
      hips: [0, 0.02 * wave, 0],
      spine: [0, 0.02 * wave, 0],
      chest: [-0.02, 0.03 * wave, 0],
      neck: [-0.03, -0.04, 0],
      head: [-0.04, -0.05, -0.05 + 0.02 * wave],
      // Upper arm out level with the shoulder, elbow bent so the hand is up.
      armR: [-0.28 - 0.04 * wave, 0, -0.13 - 0.98 * enter],
      forearmR: [-0.12, 0, (-1.46 + 0.17 * wave) * enter],
      handR: [0.05 * wave, 0, 0.22 * wave * enter],
      armL: [0.04, 0, 0.16],
      forearmL: [-0.2, 0, 0]
    }
  })
}

const SAMPLERS: Record<AvatarState, (t: number) => Frame> = {
  idle,
  walking,
  drinking,
  stretching,
  standing,
  talking,
  happy,
  thinking,
  sitting,
  waving
}

export function samplePose(state: AvatarState, t: number): Frame {
  const sampler = SAMPLERS[state] ?? idle
  try {
    return sampler(t)
  } catch {
    return idle(t)
  }
}
