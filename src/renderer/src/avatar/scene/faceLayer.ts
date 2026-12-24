import * as THREE from 'three'
import type { AvatarState } from '@shared/types'

/**
 * Expressions for models that have the shapes for them (blink, smile, open, brows): eyes that
 * blink, a mood for each state, and a mouth that moves while talking. Other models are left alone.
 */

type Shape = 'blink' | 'smile' | 'open' | 'brows'
const SHAPES: Shape[] = ['blink', 'smile', 'open', 'brows']

/** Where the face settles in each state. */
const MOODS: Record<AvatarState, Partial<Record<Shape, number>>> = {
  idle: { smile: 0.55 },
  walking: { smile: 0.5 },
  waving: { smile: 0.95, brows: 0.55, open: 0.16 },
  happy: { smile: 1, brows: 0.5, open: 0.42, blink: 0.18 },
  talking: { smile: 0.55, brows: 0.2 },
  thinking: { smile: 0.25, brows: 0.7, blink: 0.16 },
  drinking: { smile: 0.1, blink: 0.12 },
  stretching: { smile: 0.45, blink: 0.75 },
  standing: { smile: 0.5 },
  sitting: { smile: 0.55 }
}

export interface FaceLayer {
  meshes: THREE.Mesh[]
  now: Record<Shape, number>
  time: number
  /** Seconds into the blink; negative while waiting for the next one. */
  blink: number
  /** The lips, carried by the head. */
  mouth: { head: THREE.Bone; at: THREE.Vector3 } | null
}

/** Where the inside of the mouth was put: the middle of the small sheet that opens. */
function findMouth(meshes: THREE.Mesh[]): FaceLayer['mouth'] {
  const sheet = [...meshes].sort((a, b) => a.geometry.getAttribute('position').count - b.geometry.getAttribute('position').count)[0] as THREE.SkinnedMesh
  const position = sheet.geometry.getAttribute('position')
  const open = sheet.geometry.morphAttributes.position?.[sheet.morphTargetDictionary!.open]
  if (!sheet.isSkinnedMesh || !open) return null
  const at = new THREE.Vector3()
  let count = 0
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(open.getY(i)) < 1e-4) continue
    at.add(new THREE.Vector3().fromBufferAttribute(position, i))
    count++
  }
  const bone = sheet.skeleton.bones.findIndex(({ name }) => /head$/i.test(name))
  if (count === 0 || bone < 0) return null
  at.divideScalar(count).applyMatrix4(sheet.bindMatrix).applyMatrix4(sheet.skeleton.boneInverses[bone])
  return { head: sheet.skeleton.bones[bone], at }
}

export function createFaceLayer(root: THREE.Object3D): FaceLayer | null {
  const meshes: THREE.Mesh[] = []
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh && mesh.morphTargetDictionary && 'blink' in mesh.morphTargetDictionary) meshes.push(mesh)
  })
  if (meshes.length === 0) return null
  return { meshes, now: { blink: 0, smile: 0.2, open: 0, brows: 0 }, time: Math.random() * 50, blink: -1.5, mouth: findMouth(meshes) }
}

const SHUT = 0.07
const OPEN = 0.13

/** 0 open, 1 shut. Down fast, up a little slower, like a real lid. */
function lid(t: number): number {
  if (t <= 0) return 0
  if (t < SHUT) return t / SHUT
  return Math.max(0, 1 - (t - SHUT) / OPEN)
}

export function updateFace(face: FaceLayer, state: AvatarState, dt: number): void {
  face.time += dt
  const t = face.time
  const mood = MOODS[state] ?? MOODS.idle

  face.blink += dt
  if (face.blink > SHUT + OPEN) {
    // Every few seconds, now and then twice in a row.
    face.blink = Math.random() < 0.16 ? -0.09 : -(1.8 + Math.random() * 3.6)
  }

  // Small changes that never repeat keep the face from freezing between blinks.
  const drift = 0.5 * Math.sin(t * 0.53) + 0.3 * Math.sin(t * 0.91 + 2) + 0.2 * Math.sin(t * 1.7 + 4)
  const goal: Record<Shape, number> = {
    blink: mood.blink ?? 0,
    smile: (mood.smile ?? 0) + drift * 0.1,
    brows: (mood.brows ?? 0) + Math.max(0, Math.sin(t * 0.37 + 1)) ** 8 * 0.45,
    open: mood.open ?? 0
  }
  if (state === 'talking') {
    // Syllables, with a breath between the phrases.
    const phrase = Math.sin(t * 1.1) > -0.65 ? 1 : 0
    goal.open = phrase * (0.12 + 0.62 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 4.1 + 0.8)))
  }
  if (state === 'stretching') goal.blink *= 0.6 + 0.4 * Math.sin(t * 0.8)

  for (const shape of SHAPES) {
    const speed = shape === 'open' ? 18 : 5
    face.now[shape] += (goal[shape] - face.now[shape]) * (1 - Math.exp(-dt * speed))
  }
  const values = { ...face.now, blink: Math.max(face.now.blink, lid(face.blink)) }
  for (const mesh of face.meshes) {
    for (const shape of SHAPES) {
      const index = mesh.morphTargetDictionary![shape]
      if (index !== undefined) mesh.morphTargetInfluences![index] = Math.min(1, Math.max(0, values[shape]))
    }
  }
}
