import * as THREE from 'three'
import type { AvatarState } from '@shared/types'

/**
 * Small procedural motion layered on top of whatever clip is playing, so the
 * body never looks frozen: breathing in the chest and shoulders, a slow weight
 * shift through the spine, and a head that drifts and glances around like a
 * person's. Several bundled clips (idle, talking, waving) only move the arms,
 * which reads as a mannequin; this fills in the torso and head.
 *
 * Rotations are given in the character's own frame (+x left, +y up, +z
 * forward) and applied after mixer.update(). Each frame first undoes the
 * previous frame's offset, so bones without clip tracks never accumulate drift.
 */

type Part = 'spine' | 'chest' | 'neck' | 'head' | 'leftShoulder' | 'rightShoulder'

const BONE_NAMES: Record<Part, string[]> = {
  spine: ['Spine', 'Abdomen'],
  chest: ['Spine2', 'Spine1', 'Torso'],
  neck: ['Neck'],
  head: ['Head'],
  leftShoulder: ['LeftShoulder', 'ShoulderL'],
  rightShoulder: ['RightShoulder', 'ShoulderR']
}

interface Profile {
  breath: number
  sway: number
  look: number
  nod: number
}

/** How much of each motion a state gets. Full-body clips keep only breathing. */
const PROFILES: Record<AvatarState, Profile> = {
  idle: { breath: 1, sway: 1, look: 1, nod: 0 },
  talking: { breath: 1, sway: 0.7, look: 0.6, nod: 1 },
  waving: { breath: 1, sway: 0.6, look: 0.5, nod: 0.3 },
  happy: { breath: 1.2, sway: 0.8, look: 0.4, nod: 0.5 },
  thinking: { breath: 0.8, sway: 0.4, look: 0.2, nod: 0 },
  walking: { breath: 0.5, sway: 0, look: 0.35, nod: 0 },
  standing: { breath: 0.5, sway: 0.2, look: 0.2, nod: 0 },
  sitting: { breath: 0.7, sway: 0.2, look: 0.5, nod: 0 },
  stretching: { breath: 0.6, sway: 0, look: 0, nod: 0 },
  drinking: { breath: 0.4, sway: 0, look: 0, nod: 0 }
}

const DEG = Math.PI / 180

function cleanName(name: string): string {
  return name.replace(/^mixamorig\d*[:_]?/i, '').replace(/^.*:/, '')
}

export interface LifeLayer {
  bones: Partial<Record<Part, THREE.Bone>>
  applied: Map<THREE.Bone, THREE.Quaternion>
  weights: Profile
  time: number
  /** Random phase so two windows never move in lockstep. */
  seed: number
}

export function createLifeLayer(root: THREE.Object3D): LifeLayer {
  const bones: Partial<Record<Part, THREE.Bone>> = {}
  const byName = new Map<string, THREE.Bone>()
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) byName.set(cleanName(node.name), node as THREE.Bone)
  })
  for (const [part, names] of Object.entries(BONE_NAMES) as [Part, string[]][]) {
    for (const name of names) {
      const bone = byName.get(name)
      if (bone) {
        bones[part] = bone
        break
      }
    }
  }
  // A rig with only one spine bone: don't drive it twice.
  if (bones.chest === bones.spine) delete bones.chest
  return {
    bones,
    applied: new Map(),
    weights: { ...PROFILES.idle },
    time: 0,
    seed: Math.random() * 100
  }
}

/** Undo last frame's offsets. Call before mixer.update(). */
export function resetLifeLayer(layer: LifeLayer): void {
  for (const [bone, q] of layer.applied) bone.quaternion.premultiply(_inv.copy(q).invert())
  layer.applied.clear()
}

const _inv = new THREE.Quaternion()
const _facing = new THREE.Quaternion()
const _facingInv = new THREE.Quaternion()
const _parent = new THREE.Quaternion()
const _q = new THREE.Quaternion()
const _euler = new THREE.Euler()

/** Smooth, non-repeating wander in [-1, 1]. */
function wander(t: number, a: number, b: number, c: number): number {
  return 0.55 * Math.sin(t * a) + 0.3 * Math.sin(t * b + 1.7) + 0.15 * Math.sin(t * c + 4.1)
}

/** Apply the layer for this frame. Call after mixer.update() and before any arm overlay. */
export function applyLifeLayer(layer: LifeLayer, root: THREE.Object3D, state: AvatarState, dt: number): void {
  layer.time += dt
  const target = PROFILES[state] ?? PROFILES.idle
  const k = 1 - Math.exp(-dt * 3)
  const w = layer.weights
  w.breath += (target.breath - w.breath) * k
  w.sway += (target.sway - w.sway) * k
  w.look += (target.look - w.look) * k
  w.nod += (target.nod - w.nod) * k

  const t = layer.time + layer.seed

  // ~14 breaths a minute; inhale is a little quicker than exhale.
  const phase = (t / 4.3) % 1
  const breath = phase < 0.42 ? Math.sin((phase / 0.42) * Math.PI * 0.5) : Math.cos(((phase - 0.42) / 0.58) * Math.PI * 0.5)
  const inhale = breath * w.breath

  // Slow weight shift: the lower spine leans, the chest and neck counter it so the head stays level.
  const shift = wander(t, 0.42, 0.19, 0.83) * w.sway
  const twist = wander(t + 11, 0.31, 0.13, 0.67) * w.sway

  // Head: drifts and glances, with occasional quicker look-aways.
  const glance = Math.tanh(3 * Math.sin(t * 0.23 + 0.4)) * Math.max(0, Math.sin(t * 0.11 + 2))
  const yaw = (wander(t + 5, 0.37, 0.91, 1.7) * 4 + glance * 9) * w.look
  const pitch = wander(t + 23, 0.29, 0.71, 1.3) * 2.5 * w.look
  const tilt = wander(t + 37, 0.23, 0.57, 1.1) * 2.5 * w.look

  // Speech nods: quick small pitches in bursts.
  const nod = Math.sin(t * 4.6) * (0.5 + 0.5 * Math.sin(t * 1.1)) * 3 * w.nod
  const nodTilt = Math.sin(t * 1.7 + 0.6) * 2.5 * w.nod

  // [pitch about +x (positive bows forward), yaw about +y, roll about +z (positive drops the right side)], degrees
  const offsets: Partial<Record<Part, [number, number, number]>> = {
    spine: [0.4 * inhale, twist * 2, shift * 1.8],
    chest: [-1.2 * inhale, twist * 1.2, -shift * 1.1],
    neck: [0.5 * inhale + pitch * 0.4 + nod * 0.4, yaw * 0.4, -shift * 0.4 + tilt * 0.4 + nodTilt * 0.4],
    head: [pitch * 0.6 + nod * 0.6, yaw * 0.6 - twist * 1.6, -shift * 0.3 + tilt * 0.6 + nodTilt * 0.6],
    leftShoulder: [0, 0, 1.6 * inhale],
    rightShoulder: [0, 0, -1.6 * inhale]
  }

  root.updateMatrixWorld(true)
  root.getWorldQuaternion(_facing)
  _facingInv.copy(_facing).invert()

  for (const [part, deg] of Object.entries(offsets) as [Part, [number, number, number]][]) {
    const bone = layer.bones[part]
    if (!bone || !bone.parent) continue
    if (Math.abs(deg[0]) + Math.abs(deg[1]) + Math.abs(deg[2]) < 1e-4) continue
    // Character-frame delta -> world -> bone's local (pre-multiplied) frame.
    _euler.set(deg[0] * DEG, deg[1] * DEG, deg[2] * DEG, 'YXZ')
    _q.setFromEuler(_euler).premultiply(_facing).multiply(_facingInv)
    bone.parent.getWorldQuaternion(_parent)
    const local = _parent.clone().invert().multiply(_q).multiply(_parent)
    bone.quaternion.premultiply(local)
    layer.applied.set(bone, local)
  }
  root.updateMatrixWorld(true)
}
