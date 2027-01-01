import * as THREE from 'three'
import { aim, boneNamed, type Rig } from './boneOverlay'

/** Hands that really hold what the avatar carries: a closed fist round a stick, or two hands on a drum. */

type Side = 'Left' | 'Right'

interface Hand {
  side: Side
  arm: THREE.Bone
  fore: THREE.Bone
  hand: THREE.Bone
  index?: THREE.Bone
  middle?: THREE.Bone
  pinky?: THREE.Bone
  /** Finger bones with their turn when the hand is closed. */
  closed: { bone: THREE.Bone; turn: THREE.Quaternion }[]
  /** The same bones with the hand flat. */
  flat: { bone: THREE.Bone; turn: THREE.Quaternion }[]
  /** Joints from the knuckle to the tip, index finger first. */
  fingers: THREE.Object3D[][]
  thumb: THREE.Object3D[]
  /** Which way the palm faces, in the hand's own frame. */
  palm: THREE.Vector3
}

export interface Hands {
  left: Hand
  right: Hand
}

/** Bend of each finger joint in a fist, in degrees, from the knuckle out. */
const FIST = [62, 84, 52]
const THUMB = [30, 34, 38]

function readHand(model: THREE.Object3D, rig: Rig, side: Side): Hand {
  const [arm, fore, hand] =
    side === 'Left' ? [rig.leftArm, rig.leftFore, rig.leftHand] : [rig.rightArm, rig.rightFore, rig.rightHand]
  const at = (bone: THREE.Object3D): THREE.Vector3 => bone.getWorldPosition(new THREE.Vector3())
  // In the rest pose the arms are out to the sides with the palms down.
  const down = new THREE.Vector3(0, -1, 0)
  const knuckles = boneNamed(model, [`${side}HandMiddle1`, `${side}HandIndex1`])
  const fingers = knuckles ? at(knuckles).sub(at(hand)).normalize() : down
  // The thumb folds over the fingers rather than along the palm.
  const over = fingers.clone().addScaledVector(down, 0.9).normalize()
  const closed: Hand['closed'] = []
  const chains: THREE.Object3D[][] = []
  if (!rig.compact) {
    for (const finger of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) {
      const joints = [1, 2, 3].map((n) => boneNamed(model, [`${side}Hand${finger}${n}`]))
      const chain: THREE.Object3D[] = joints.flatMap((bone) => (bone ? [bone] : []))
      const tip = chain.at(-1)?.children[0]
      chains.push(tip ? [...chain, tip] : chain)
      joints.forEach((bone, i) => {
        const next = joints[i + 1] ?? bone?.children[0]
        if (!bone || !bone.parent) return
        const along = next ? at(next).sub(at(bone)) : at(bone).sub(at(bone.parent))
        const axis = along.normalize().cross(finger === 'Thumb' ? over : down).normalize()
        const bend = (finger === 'Thumb' ? THUMB : FIST)[i]
        const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion())
        const turn = new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(bend))
        closed.push({
          bone,
          turn: parent.clone().invert().multiply(turn).multiply(parent).multiply(bone.quaternion)
        })
      })
    }
  }
  return {
    side,
    arm,
    fore,
    hand,
    index: boneNamed(model, [`${side}HandIndex1`]) ?? undefined,
    middle: boneNamed(model, [`${side}HandMiddle1`]) ?? undefined,
    pinky: boneNamed(model, [`${side}HandPinky1`]) ?? undefined,
    closed,
    flat: closed.map(({ bone }) => ({ bone, turn: bone.quaternion.clone() })),
    fingers: chains.slice(0, 4).filter((chain) => chain.length > 2),
    thumb: chains[4] ?? [],
    palm: down.applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize()
  }
}

/** Call while the model is still in its rest pose. */
export function readHands(model: THREE.Object3D, rig: Rig): Hands {
  model.updateMatrixWorld(true)
  return { left: readHand(model, rig, 'Left'), right: readHand(model, rig, 'Right') }
}

const at = (bone: THREE.Object3D): THREE.Vector3 => bone.getWorldPosition(new THREE.Vector3())

/** Middle of the closed fist, and the line of a stick held in it (up is the thumb's side). */
function gripOf({ side, hand, index, middle, pinky, palm }: Hand): { centre: THREE.Vector3; axis: THREE.Vector3 } {
  const wrist = at(hand)
  const knuckle = middle ?? index
  const facing = palm.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())).normalize()
  if (!knuckle) return { centre: wrist, axis: new THREE.Vector3(0, 1, 0) }
  const along = at(knuckle).sub(wrist)
  const axis =
    index && pinky
      ? at(index).sub(at(pinky)).normalize()
      : along
          .clone()
          .cross(facing)
          .normalize()
          .multiplyScalar(side === 'Left' ? -1 : 1)
  return { centre: wrist.addScaledVector(along, 0.92).addScaledVector(facing, 0.3 * along.length()), axis }
}

/** Turn the forearm and the hand about the forearm, so a stick in the fist points along `up`. */
function rollGrip(hand: Hand, up: THREE.Vector3, weight: number): void {
  rollHand(hand, () => gripOf(hand).axis, up, weight)
}

/** Turn a bone about `along` until `current` points along `goal`. */
function turnAbout(bone: THREE.Bone, along: THREE.Vector3, current: THREE.Vector3, goal: THREE.Vector3, weight: number): void {
  const flat = (vector: THREE.Vector3): THREE.Vector3 => vector.clone().addScaledVector(along, -vector.dot(along)).normalize()
  const [now, want] = [flat(current), flat(goal)]
  const angle = Math.atan2(now.clone().cross(want).dot(along), now.dot(want))
  const turn = new THREE.Quaternion().setFromAxisAngle(along, angle * weight)
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
  bone.updateMatrixWorld(true)
}

/** Turn the forearm and the hand about the forearm until `current` points along `goal`. */
function rollHand(hand: Hand, current: () => THREE.Vector3, goal: THREE.Vector3, weight: number): void {
  const along = at(hand.hand).sub(at(hand.fore)).normalize()
  // Half in the forearm, as in a real arm, then what is left in the wrist.
  turnAbout(hand.fore, along, current(), goal, 0.5 * weight)
  turnAbout(hand.hand, along, current(), goal, weight)
}

function closeFist({ closed }: Hand, weight: number): void {
  for (const { bone, turn } of closed) bone.quaternion.slerp(turn, weight)
}

/** The hollow the curled fingers make; a stick in the fist runs through it. */
function hollowOf(hand: Hand): THREE.Vector3 {
  if (hand.fingers.length === 0) return gripOf(hand).centre
  const sum = new THREE.Vector3()
  for (const chain of hand.fingers) {
    const middle = new THREE.Vector3()
    for (const joint of chain) middle.add(at(joint))
    sum.add(middle.divideScalar(chain.length))
  }
  return sum.divideScalar(hand.fingers.length)
}

/** Lay the thumb across the front of the closed fingers. */
function wrapThumb({ fingers, thumb }: Hand, hollow: THREE.Vector3): void {
  if (thumb.length < 3 || fingers.length < 2) return
  const front = new THREE.Vector3()
  for (const chain of fingers.slice(0, 2)) front.add(at(chain[1])).add(at(chain[2]))
  front.divideScalar(4)
  front.addScaledVector(front.clone().sub(hollow).normalize(), 0.013)
  const tip = thumb.at(-1)!
  for (let pass = 0; pass < 4; pass++) {
    for (const bone of thumb.slice(0, 2).reverse()) {
      aim(bone as THREE.Bone, tip as THREE.Bone, front.clone().sub(at(bone)).normalize(), 1)
    }
  }
}

/** Flag or kite in the left hand, forearm out in front. Returns where the stick goes. */
export function holdStick(
  { left }: Hands,
  model: THREE.Object3D,
  up: THREE.Vector3,
  time: number,
  /** How much the arm is raised; a stretch or a cheer keeps its own arms. */
  raised: number
): THREE.Vector3 {
  const facing = model.getWorldQuaternion(new THREE.Quaternion())
  const towards = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z).normalize().applyQuaternion(facing)
  if (raised > 0.001) {
    const sway = Math.sin(time * 1.7) * 0.05
    aim(left.arm, left.fore, towards(0.3, -0.93, 0.16), raised)
    aim(left.fore, left.hand, towards(0.3 + sway, 0.3 + sway, 0.85), raised)
    // The wrist bends so that the stick stands square in the fist.
    const level = towards(0.3 + sway, 0.3 + sway, 0.85)
    level.addScaledVector(up, -level.dot(up)).normalize()
    if (left.middle ?? left.index) aim(left.hand, (left.middle ?? left.index)!, level, raised)
    rollGrip(left, up, raised)
  }
  closeFist(left, 1)
  left.hand.updateMatrixWorld(true)
  const hollow = hollowOf(left)
  wrapThumb(left, hollow)
  return hollow
}

/** A friendly wave beside the head: elbow bent, open palm to the viewer. `time` counts from the start of the wave. */
export function waveHand({ right }: Hands, model: THREE.Object3D, time: number, weight: number): void {
  if (weight <= 0.001) return
  const facing = model.getWorldQuaternion(new THREE.Quaternion())
  const towards = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z).normalize().applyQuaternion(facing)
  // Four swings, a short rest, and again.
  const beat = time % 3.4
  const swing = Math.sin(beat * 9.2) * THREE.MathUtils.smoothstep(beat, 0, 0.25) * (1 - THREE.MathUtils.smoothstep(beat, 2.5, 2.75))
  aim(right.arm, right.fore, towards(-0.8, -0.38 + swing * 0.03, 0.42), weight)
  aim(right.fore, right.hand, towards(-0.2 - swing * 0.26, 1, 0.2), weight)
  const palm = (): THREE.Vector3 => right.palm.clone().applyQuaternion(right.hand.getWorldQuaternion(new THREE.Quaternion()))
  rollHand(right, palm, towards(0.12, 0, 1), weight)
  const knuckle = right.middle ?? right.index
  if (knuckle) {
    // The hand trails the forearm a little.
    aim(right.hand, knuckle, towards(-0.1 - swing * 0.42, 1, 0.05), weight)
    rollHand({ ...right, fore: right.hand }, palm, towards(0.12, 0, 1), weight)
  }
  for (const { bone, turn } of right.flat) bone.quaternion.slerp(turn, weight * 0.85)
}

/** Raised arms end in a straight, open hand with the palm to the viewer; the clips bend the wrists outwards. */
export function straightenHands(hands: Hands, model: THREE.Object3D, weight: number): void {
  if (weight <= 0.001) return
  const front = new THREE.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()))
  for (const hand of [hands.left, hands.right]) {
    const knuckle = hand.middle ?? hand.index
    if (!knuckle) continue
    const along = at(hand.hand).sub(at(hand.fore)).normalize()
    // Only once the arm is up, so nothing turns while it hangs at the side.
    const share = weight * THREE.MathUtils.smoothstep(along.y, 0.1, 0.7)
    aim(hand.hand, knuckle, along, share)
    rollHand(hand, () => hand.palm.clone().applyQuaternion(hand.hand.getWorldQuaternion(new THREE.Quaternion())), front, share)
    for (const { bone, turn } of hand.flat) bone.quaternion.slerp(turn, share * 0.85)
  }
}

/** Bend an arm so the wrist reaches `target`, with the elbow out to the side and back. */
function reach({ side, arm, fore, hand }: Hand, target: THREE.Vector3, facing: THREE.Quaternion, weight: number): void {
  const shoulder = at(arm)
  const [upper, lower] = [shoulder.distanceTo(at(fore)), at(fore).distanceTo(at(hand))]
  const line = target.clone().sub(shoulder)
  const distance = Math.min(line.length(), (upper + lower) * 0.995)
  line.normalize()
  const elbow = new THREE.Vector3(side === 'Left' ? 0.75 : -0.75, -0.35, -0.55).applyQuaternion(facing)
  elbow.addScaledVector(line, -elbow.dot(line)).normalize()
  const cos = THREE.MathUtils.clamp((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance), -1, 1)
  const bend = line.clone().multiplyScalar(cos).addScaledVector(elbow, Math.sqrt(1 - cos * cos))
  aim(arm, fore, bend, weight)
  aim(fore, hand, target.clone().sub(at(fore)).normalize(), weight)
}

/** A head too big for the clips, which were made for a smaller one. Points are in the head's own frame. */
export interface BigHead {
  bone: THREE.Bone
  /** In front of the hair above the eyes. */
  brow: THREE.Vector3
  lips: THREE.Vector3
  centre: THREE.Vector3
  /** Half the width and half the height, in metres. */
  half: { x: number; y: number }
}

/** Call in the rest pose. */
export function measureHead(bone: THREE.Bone, points: THREE.Vector3[]): BigHead {
  const base = at(bone)
  const height = Math.max(...points.map((point) => point.y)) - base.y
  const front = (share: number, band: number): THREE.Vector3 => {
    const y = base.y + height * share
    const near = points.filter((point) => Math.abs(point.y - y) < height * band)
    return bone.worldToLocal(new THREE.Vector3(base.x, y, Math.max(...near.map((point) => point.z))))
  }
  const wide = points.map((point) => Math.abs(point.x - base.x)).sort((a, b) => a - b)
  return {
    bone,
    brow: front(0.6, 0.12),
    lips: front(0.15, 0.06),
    centre: bone.worldToLocal(new THREE.Vector3(base.x, base.y + height / 2, base.z)),
    half: { x: wide[Math.floor(wide.length * 0.97)], y: height / 2 }
  }
}

/** Hands on their way up go round a big head, not through it. */
export function clearHead(hands: Hands, model: THREE.Object3D, head: BigHead, weight: number): void {
  if (weight <= 0.001) return
  const out = new THREE.Vector3(1, 0, 0).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()))
  const centre = head.bone.localToWorld(head.centre.clone())
  for (const hand of [hands.left, hands.right]) {
    const knuckle = hand.middle ?? hand.index
    if (!knuckle) continue
    const side = hand.side === 'Left' ? 1 : -1
    const from = at(hand.hand).lerp(at(knuckle), 0.5).sub(centre)
    const room = head.half.x + at(hand.hand).distanceTo(at(knuckle)) * 0.9
    const beside = 1 - THREE.MathUtils.smoothstep(Math.abs(from.y), head.half.y, head.half.y * 1.6)
    const short = Math.max(0, room - from.dot(out) * side)
    nudgeHand(hand, out.clone().multiplyScalar(side * short), beside * weight)
  }
}

/** The eye-break clip was made for a smaller head: bring its raised hand from behind a big one to the brow. */
export function shadeEyes({ right }: Hands, model: THREE.Object3D, { bone: head, brow }: BigHead, weight: number): void {
  const knuckle = right.middle ?? right.index
  if (weight <= 0.001 || !knuckle) return
  const arm = at(right.arm).distanceTo(at(right.fore)) + at(right.fore).distanceTo(at(right.hand))
  // Comes and goes with the clip's own raise.
  const share = weight * THREE.MathUtils.smoothstep((at(right.hand).y - at(right.arm).y) / arm, -0.15, 0.3)
  if (share <= 0.001) return
  const facing = model.getWorldQuaternion(new THREE.Quaternion())
  const towards = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z).normalize().applyQuaternion(facing)
  const along = towards(1, 0.1, 0.12)
  const palm = at(right.hand).distanceTo(at(knuckle))
  const wrist = head.localToWorld(brow.clone()).addScaledVector(towards(0, 0, 1), palm * 0.9).addScaledVector(along, -palm * 1.7)
  reach(right, wrist, facing, share)
  aim(right.hand, knuckle, along, share)
  const facesNow = right.palm.clone().applyQuaternion(right.hand.getWorldQuaternion(new THREE.Quaternion()))
  turnAbout(right.hand, along, facesNow, towards(0, -1, -0.2), share)
  for (const { bone, turn } of right.flat) bone.quaternion.slerp(turn, share * 0.85)
}

/** Turn a hand at the wrist, by the turn that takes `from` to `to`. */
export function turnHand({ hand }: Hand, from: THREE.Vector3, to: THREE.Vector3, weight: number): void {
  const turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from, to), weight)
  const parent = hand.parent!.getWorldQuaternion(new THREE.Quaternion())
  hand.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
  hand.updateMatrixWorld(true)
}

/** Move a hand by `by` without turning it, bending the arm the way it already bends. */
export function nudgeHand(hand: Hand, by: THREE.Vector3, weight: number): void {
  if (weight <= 0.001) return
  const [shoulder, elbow, wrist] = [at(hand.arm), at(hand.fore), at(hand.hand)]
  const held = hand.hand.getWorldQuaternion(new THREE.Quaternion())
  const target = wrist.clone().addScaledVector(by, weight)
  const [upper, lower] = [shoulder.distanceTo(elbow), elbow.distanceTo(wrist)]
  const line = target.clone().sub(shoulder)
  const distance = Math.min(line.length(), (upper + lower) * 0.995)
  line.normalize()
  const out = elbow.clone().sub(shoulder)
  out.addScaledVector(line, -out.dot(line)).normalize()
  const cos = THREE.MathUtils.clamp((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance), -1, 1)
  aim(hand.arm, hand.fore, line.clone().multiplyScalar(cos).addScaledVector(out, Math.sqrt(1 - cos * cos)), 1)
  aim(hand.fore, hand.hand, target.clone().sub(at(hand.fore)).normalize(), 1)
  const parent = hand.hand.parent!.getWorldQuaternion(new THREE.Quaternion())
  hand.hand.quaternion.copy(parent.invert().multiply(held))
  hand.hand.updateMatrixWorld(true)
}

/** Both hands on the drum, beating a bhangra rhythm. `drum` lies along its own y axis. */
export function playDrum(hands: Hands, model: THREE.Object3D, drum: THREE.Object3D, half: number, time: number, weight: number): void {
  if (weight <= 0.001) return
  const facing = model.getWorldQuaternion(new THREE.Quaternion())
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(facing)
  const up = new THREE.Vector3(0, 1, 0)
  const beat = time * 2.1
  for (const hand of [hands.left, hands.right]) {
    // The drum's +y end is on the avatar's right.
    const end = hand.side === 'Right' ? 1 : -1
    const skin = drum.localToWorld(new THREE.Vector3(0, end * half, 0))
    const out = skin.clone().sub(at(drum)).normalize()
    // Right hand on the beat, left hand twice as often and softer.
    const swing = hand.side === 'Right' ? Math.abs(Math.sin(beat * Math.PI)) : Math.abs(Math.cos(beat * Math.PI * 2)) * 0.6
    const knuckle = hand.middle ?? hand.index
    const palm = knuckle ? at(knuckle).distanceTo(at(hand.hand)) : 0.08
    const wrist = skin.addScaledVector(out, 0.028 + swing * 0.075).addScaledVector(forward, -palm * 1.1)
    reach(hand, wrist, facing, weight)
    if (!knuckle) continue
    aim(hand.hand, knuckle, forward.clone().addScaledVector(out, 0.1 + swing * 0.45).normalize(), weight)
    rollGrip(hand, up, weight)
  }
}

/** The right hand round the strap in front of the chest. `strap` has its y axis along the strap and z away from the body. */
export function holdStrap({ right }: Hands, model: THREE.Object3D, strap: THREE.Object3D, weight: number): void {
  if (weight <= 0.001) return
  const facing = model.getWorldQuaternion(new THREE.Quaternion())
  const turn = strap.getWorldQuaternion(new THREE.Quaternion())
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn)
  const out = new THREE.Vector3(0, 0, 1).applyQuaternion(turn)
  const inwards = new THREE.Vector3(1, 0.3, 0.15).normalize().applyQuaternion(facing)
  const target = at(strap)
  const knuckle = right.middle ?? right.index
  const palm = knuckle ? at(knuckle).distanceTo(at(right.hand)) : 0.08
  // First guess, then once more with the fist where it really ended up.
  const wrist = target.clone().addScaledVector(inwards, -palm).addScaledVector(out, 0.03)
  for (let pass = 0; pass < 2; pass++) {
    reach(right, wrist, facing, weight)
    if (knuckle) aim(right.hand, knuckle, inwards, weight)
    rollGrip(right, up, weight)
    wrist.add(target.clone().addScaledVector(out, 0.012).sub(gripOf(right).centre))
  }
  closeFist(right, weight)
}
