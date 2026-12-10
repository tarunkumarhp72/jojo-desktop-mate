import * as THREE from 'three'
import type { AvatarState } from '@shared/types'

/**
 * Gestures for states the model ships no animation clip for. Each pose aims
 * the real skeleton's bones (upper arm, forearm, head) at directions given in
 * the character's own frame: +x = character's left, +y = up, +z = forward.
 * The overlay runs after the mixer, on top of the idle clip, and is blended
 * in and out by a weight so switching states never snaps.
 */

type Vec = [number, number, number]

interface Pose {
  rightArm?: Vec
  rightFore?: Vec
  leftArm?: Vec
  leftFore?: Vec
  head?: Vec
  /** Vertical bounce of the whole body, metres. */
  bounce?: number
  bottle?: boolean
}

const v = (x: number, y: number, z: number): Vec => [x, y, z]

function poseFor(state: AvatarState, t: number): Pose | null {
  switch (state) {
    case 'waving': {
      const s = Math.sin(t * 7)
      return {
        rightArm: v(-0.75, 0.55, 0.2),
        rightFore: v(-0.15 + 0.45 * s, 1, 0.15),
        head: v(-0.06, 1, 0.08)
      }
    }
    case 'drinking': {
      // Raise, sip for a moment, lower a little, repeat.
      const sip = 0.5 - 0.5 * Math.cos(Math.min(1, (t % 4) / 1.2) * Math.PI)
      return {
        rightArm: v(-0.3, -0.5 + 0.2 * sip, 0.8),
        rightFore: v(0.45, 0.85, 0.05 - 0.25 * sip),
        head: v(0, 1, -0.25 * sip),
        bottle: true
      }
    }
    case 'stretching': {
      const sway = Math.sin(t * 1.4) * 0.18
      return {
        rightArm: v(-0.18 + sway, 1, 0.02),
        rightFore: v(0.05 + sway, 1, 0),
        leftArm: v(0.18 + sway, 1, 0.02),
        leftFore: v(-0.05 + sway, 1, 0),
        head: v(sway * 0.5, 1, -0.1)
      }
    }
    case 'thinking': {
      const tilt = Math.sin(t * 0.8) * 0.04
      return {
        rightArm: v(-0.15, -0.65, 0.5),
        rightFore: v(0.5, 0.8, 0.3),
        leftArm: v(0.2, -0.9, 0.3),
        leftFore: v(-0.85, 0.1, 0.45),
        head: v(-0.14 + tilt, 1, 0.12)
      }
    }
    case 'happy': {
      const pump = Math.sin(t * 6) * 0.12
      return {
        rightArm: v(-0.65, 0.75 + pump, 0.15),
        rightFore: v(-0.35, 1, 0.1),
        leftArm: v(0.65, 0.75 - pump, 0.15),
        leftFore: v(0.35, 1, 0.1),
        head: v(0, 1, -0.12),
        bounce: Math.abs(Math.sin(t * 6)) * 0.04
      }
    }
    case 'talking': {
      const a = Math.sin(t * 3.1)
      const b = Math.sin(t * 2.3 + 1.3)
      return {
        rightArm: v(-0.3, -0.9, 0.3),
        rightFore: v(-0.25 + 0.2 * a, 0.15 + 0.15 * a, 1),
        leftArm: v(0.3, -0.92, 0.25),
        leftFore: v(0.25 + 0.2 * b, 0.05 + 0.15 * b, 1),
        head: v(0.05 * b, 1, 0.08 + 0.06 * a)
      }
    }
    default:
      return null
  }
}

export const OVERLAY_STATES: ReadonlySet<AvatarState> = new Set([
  'waving',
  'drinking',
  'stretching',
  'thinking',
  'happy',
  'talking'
])

export interface Rig {
  rightArm: THREE.Bone
  rightFore: THREE.Bone
  rightHand: THREE.Bone
  rightMiddle1?: THREE.Bone
  leftArm: THREE.Bone
  leftFore: THREE.Bone
  leftHand: THREE.Bone
  head: THREE.Bone
  headTop: THREE.Bone
}

function findBone(root: THREE.Object3D, suffix: string): THREE.Bone | null {
  let found: THREE.Bone | null = null
  root.traverse((node) => {
    if (!found && (node as THREE.Bone).isBone && node.name.replace(/^mixamorig\d*[:_]?/i, '').replace(/^.*:/, '') === suffix) {
      found = node as THREE.Bone
    }
  })
  return found
}

export function findRig(root: THREE.Object3D): Rig | null {
  const names: Record<keyof Omit<Rig, 'rightMiddle1'>, string> = {
    rightArm: 'RightArm',
    rightFore: 'RightForeArm',
    rightHand: 'RightHand',
    leftArm: 'LeftArm',
    leftFore: 'LeftForeArm',
    leftHand: 'LeftHand',
    head: 'Head',
    headTop: 'HeadTop_End'
  }
  const rig: Partial<Rig> = {}
  for (const [key, name] of Object.entries(names) as [keyof Omit<Rig, 'rightMiddle1'>, string][]) {
    const bone = findBone(root, name)
    if (!bone) return null
    rig[key] = bone
  }
  rig.rightMiddle1 = findBone(root, 'RightHandMiddle1') ?? undefined
  return rig as Rig
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _delta = new THREE.Quaternion()
const _boneWorld = new THREE.Quaternion()
const _parentWorld = new THREE.Quaternion()
const _target = new THREE.Quaternion()

/** Rotate `bone` so that bone→child points along `dir` (world space), blended by `weight`. */
function aim(bone: THREE.Bone, child: THREE.Object3D, dir: THREE.Vector3, weight: number): void {
  bone.getWorldPosition(_a)
  child.getWorldPosition(_b)
  _b.sub(_a)
  if (_b.lengthSq() < 1e-10) return
  _b.normalize()

  _delta.setFromUnitVectors(_b, dir)
  bone.getWorldQuaternion(_boneWorld)
  bone.parent!.getWorldQuaternion(_parentWorld)
  _target.copy(_delta).multiply(_boneWorld).premultiply(_parentWorld.invert())
  bone.quaternion.slerp(_target, weight)
  bone.updateMatrixWorld(true)
}

export interface OverlayResult {
  bounce: number
  bottle: boolean
}

/** Applies the pose for `state` at time `t` with blend `weight`. Call after mixer.update(). */
export function applyOverlay(
  rig: Rig,
  root: THREE.Object3D,
  state: AvatarState,
  t: number,
  weight: number
): OverlayResult {
  const pose = poseFor(state, t)
  if (!pose || weight <= 0.001) return { bounce: 0, bottle: false }

  root.updateMatrixWorld(true)
  const facing = root.getWorldQuaternion(new THREE.Quaternion())
  const dirOf = (vec: Vec): THREE.Vector3 => _dir.set(...vec).normalize().applyQuaternion(facing)

  if (pose.rightArm) aim(rig.rightArm, rig.rightFore, dirOf(pose.rightArm), weight)
  if (pose.rightFore) aim(rig.rightFore, rig.rightHand, dirOf(pose.rightFore), weight)
  if (pose.leftArm) aim(rig.leftArm, rig.leftFore, dirOf(pose.leftArm), weight)
  if (pose.leftFore) aim(rig.leftFore, rig.leftHand, dirOf(pose.leftFore), weight)
  if (pose.head) aim(rig.head, rig.headTop, dirOf(pose.head), weight * 0.8)

  return { bounce: (pose.bounce ?? 0) * weight, bottle: !!pose.bottle && weight > 0.5 }
}
