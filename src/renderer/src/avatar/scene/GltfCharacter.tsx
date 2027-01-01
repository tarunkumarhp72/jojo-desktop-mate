import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { AvatarState, AppSettings, Season } from '@shared/types'
import { getAvatarDefinition } from '@shared/avatars'
import { ProceduralHuman } from './ProceduralHuman'
import { VIEW_METRES, walkedShare } from '@shared/gait'
import type { ActiveWalk } from '../useAvatarEngine'
import { OVERLAY_STATES, applyOverlay, boneNamed, findRig } from './boneOverlay'
import { clearHead, holdStick, holdStrap, measureHead, nudgeHand, playDrum, readHands, shadeEyes, straightenHands, turnHand, waveHand } from './hold'
import { DHOL_HALF, dress, lookFor, measureModel, type Outfit } from './outfit'
import { createFaceLayer, updateFace, type FaceLayer } from './faceLayer'
import { applyLifeLayer, createLifeLayer, resetLifeLayer, type LifeLayer } from './lifeLayer'

const CLIP_HINTS: Record<AvatarState, string[]> = {
  idle: ['idle', 'breath', 'stand'],
  walking: ['walk'],
  drinking: ['drink', 'water', 'bottle', 'sip'],
  stretching: ['stretch', 'reach', 'yoga'],
  standing: ['stand', 'ready', 'getup', 'get up'],
  talking: ['talk', 'speak', 'gesture', 'explain', 'yes', 'agree'],
  happy: ['happy', 'cheer', 'clap', 'celebrate', 'laugh', 'dance', 'thumbsup'],
  thinking: ['think', 'ponder', 'consider'],
  sitting: ['sit', 'chair', 'seated'],
  waving: ['wave', 'waving', 'hello', 'greet', 'salute']
}

interface GltfAsset {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
}

function useGltf(
  source: 'bundled' | 'file',
  avatarChoice: AppSettings['avatarChoice']
): { asset: GltfAsset | null; error: string | null } {
  const [asset, setAsset] = useState<GltfAsset | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setAsset(null)
    setError(null)

    const run = async (): Promise<void> => {
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      let buffer: ArrayBuffer

      if (source === 'file') {
        const bytes = await window.pixelmate?.model.loadBytes()
        if (!bytes) throw new Error('The selected model file could not be read.')
        buffer = bytes.buffer
      } else {
        const modelFile = getAvatarDefinition(avatarChoice).file
        const response = await fetch(`./models/${modelFile}`)
        if (!response.ok) throw new Error(`No bundled model at public/models/${modelFile}`)
        buffer = await response.arrayBuffer()
      }

      const gltf = await loader.parseAsync(buffer, '')
      if (cancelled) return
      setAsset({ scene: gltf.scene as unknown as THREE.Group, animations: gltf.animations })
    }

    run().catch((cause: unknown) => {
      console.error('[jojo] character model failed to load, using procedural human:', cause)
      if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause))
    })

    return () => {
      cancelled = true
    }
  }, [source, avatarChoice])

  return { asset, error }
}

function measureBones(root: THREE.Object3D, space?: THREE.Object3D | null): THREE.Box3 {
  const box = new THREE.Box3()
  const p = new THREE.Vector3()
  const invSpace = space ? space.matrixWorld.clone().invert() : null
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) {
      node.getWorldPosition(p)
      if (invSpace) p.applyMatrix4(invSpace)
      box.expandByPoint(p)
    }
  })
  if (box.isEmpty()) {
    const fallback = new THREE.Box3().setFromObject(root)
    if (invSpace) fallback.applyMatrix4(invSpace)
    return fallback
  }
  return box
}

/** Re-centre on the floor using the posed skeleton in local group space (immune to parent facing yaw). */
function groundPosed(scene: THREE.Object3D): void {
  scene.updateWorldMatrix(true, true)
  const box = measureBones(scene, scene.parent)
  scene.position.x -= (box.min.x + box.max.x) / 2
  scene.position.z -= (box.min.z + box.max.z) / 2
  scene.position.y -= box.min.y
  scene.updateWorldMatrix(true, true)
}

/** Normalises any humanoid GLB to 1.78 m tall with the feet on the floor. */
function prepareScene(source: THREE.Object3D, facingRotationY = 0, boneHeightRatio = 1): THREE.Group {
  const scene = cloneSkeleton(source) as THREE.Group
  if (facingRotationY !== 0) {
    scene.rotation.y += facingRotationY
  }
  scene.updateWorldMatrix(true, true)

  // Skinned meshes report unreliable boxes (bind-space geometry under a scaled
  // armature), so measure the skeleton itself when there is one.
  const measure = (): THREE.Box3 => measureBones(scene)

  const bounds = measure()
  const size = new THREE.Vector3()
  bounds.getSize(size)
  const scale = size.y > 1e-6 ? (1.78 * boneHeightRatio) / size.y : 1
  scene.scale.multiplyScalar(scale)

  scene.updateWorldMatrix(true, true)
  const scaled = measure()
  scene.position.x -= (scaled.min.x + scaled.max.x) / 2
  scene.position.z -= (scaled.min.z + scaled.max.z) / 2
  scene.position.y -= scaled.min.y

  scene.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      const material = mesh.material as THREE.MeshStandardMaterial | undefined
      if (material && 'envMapIntensity' in material) material.envMapIntensity = 1
    }
  })

  return scene
}

/**
 * Metres a walk clip covers in one loop, from how fast the foot on the floor moves back under the
 * body. Leaves the model wherever the last sample put it.
 */
function measureStride(model: THREE.Object3D, mixer: THREE.AnimationMixer, action: THREE.AnimationAction): number {
  const feet = [['LeftToeBase', 'LeftFoot', 'FootL'], ['RightToeBase', 'RightFoot', 'FootR']].map((names) =>
    names.map((name) => boneNamed(model, [name])).find(Boolean)
  )
  const hips = findHips(model)
  const clip = action.getClip()
  const [left, right] = feet
  if (!left || !right || !hips || clip.duration <= 0) return 0
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(model.parent!.getWorldQuaternion(new THREE.Quaternion()))
  const steps = 32
  action.reset().play()
  const samples = Array.from({ length: steps }, (_, i) => {
    action.time = (i / steps) * clip.duration
    mixer.update(0)
    model.updateMatrixWorld(true)
    const body = hips.getWorldPosition(new THREE.Vector3())
    return [left, right].map((foot) => {
      const point = foot.getWorldPosition(new THREE.Vector3())
      return { y: point.y, ahead: point.sub(body).dot(forward) }
    })
  })
  action.stop()
  const speeds: number[] = []
  for (let i = 1; i < steps; i++) {
    const down = samples[i][0].y < samples[i][1].y ? 0 : 1
    speeds.push(((samples[i - 1][down].ahead - samples[i][down].ahead) * steps) / clip.duration)
  }
  return speeds.sort((a, b) => a - b)[speeds.length >> 1] * clip.duration
}

/** States that keep their own left arm: a flag goes up with it. */
const FREE_ARMS: ReadonlySet<AvatarState> = new Set(['stretching', 'happy', 'thinking'])
/** States with nothing better for the hands to do than play the dhol. */
const DRUMMING: ReadonlySet<AvatarState> = new Set(['idle', 'walking', 'happy', 'talking', 'standing'])

/** How far a flag or kite leans away from the body, in radians. */
const HELD_LEAN = 0.32

/** Highest point the camera shows, in metres, with some room for bouncing. */
const VIEW_TOP = 2.42

function GltfCharacter({
  state,
  source,
  avatarChoice,
  season,
  walk,
  goingHome,
  onReady
}: {
  season: Season
  walk: ActiveWalk | null
  goingHome: boolean
  state: AvatarState
  source: 'bundled' | 'file'
  avatarChoice: AppSettings['avatarChoice']
  onReady?: () => void
}) {
  const { asset, error } = useGltf(source, avatarChoice)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  const group = useRef<THREE.Group>(null)
  const mixer = useRef<THREE.AnimationMixer | null>(null)
  const seat = useRef<THREE.Vector3 | null>(null)
  const chair = useRef<THREE.Group>(null)
  const palmLocal = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 1))
  const holdDrinking = useRef(false)
  const bottleScale = useRef(0)
  const actions = useRef<Partial<Record<AvatarState, THREE.AnimationAction>>>({})
  // Looping clip that takes over once the one-shot stand-up clip finishes.
  const marching = useRef<THREE.AnimationAction | null>(null)
  /** Ankles and toes with their height when the foot is flat on the floor. */
  const soles = useRef<{ bone: THREE.Object3D; height: number }[]>([])
  /** Metres the walk clip covers in one loop. */
  const stride = useRef(0)
  const armUp = useRef(0)
  const drumming = useRef(0)
  const standingHipsY = useRef(0)
  const hipsBone = useRef<THREE.Object3D | null>(null)
  const active = useRef<THREE.AnimationAction | null>(null)

  const definition = source === 'bundled' ? getAvatarDefinition(avatarChoice) : null
  const facingRotationY = definition?.facingRotationY ?? 0
  const boneHeightRatio = definition?.boneHeightRatio ?? 1
  const prepared = useMemo(
    () => (asset ? prepareScene(asset.scene, facingRotationY, boneHeightRatio) : null),
    [asset, facingRotationY, boneHeightRatio]
  )

  // Measured in the rest pose, before the animation moves the model.
  const hands = useMemo(() => {
    const rig = prepared && findRig(prepared)
    return rig ? readHands(prepared, rig) : null
  }, [prepared])
  const fitting = useMemo(() => (prepared ? measureModel(prepared) : null), [prepared])
  // Casual Boy's head is so big that the clips put his hands into it.
  const bigHead = useMemo(
    () => (fitting && definition?.id === 'boy-casual' ? measureHead(fitting.head, fitting.points.head) : null),
    [fitting, definition?.id]
  )
  const shading = useRef(0)
  const look = lookFor(season)
  const [outfit, setOutfit] = useState<Outfit | null>(null)
  useEffect(() => {
    if (!fitting || (!look && !goingHome)) return
    const next = dress(fitting, look, goingHome)
    setOutfit(next)
    return () => {
      next.remove()
      setOutfit(null)
    }
  }, [fitting, look, goingHome])

  useEffect(() => {
    if (!prepared && !error) return
    const id = requestAnimationFrame(() => onReadyRef.current?.())
    return () => cancelAnimationFrame(id)
  }, [prepared, error])

  useEffect(() => {
    if (!prepared || !asset) return
    const instance = new THREE.AnimationMixer(prepared)
    mixer.current = instance

    // Capture palm normal in RightHand rest/bind space for mitten rigs (no Pinky/Middle bones).
    const bindRig = findRig(prepared)
    if (bindRig) {
      prepared.updateMatrixWorld(true)
      const qBind = bindRig.rightHand.getWorldQuaternion(new THREE.Quaternion())
      palmLocal.current.set(0, -1, 0).applyQuaternion(qBind.invert()).normalize()
    }

    const byState: Partial<Record<AvatarState, THREE.AnimationAction>> = {}
    for (const [key, hints] of Object.entries(CLIP_HINTS) as [AvatarState, string[]][]) {
      const rawClip =
        asset.animations.find((candidate) =>
          hints.some((hint) => candidate.name.toLowerCase().includes(hint))
        ) ?? null
      const clip =
        key === 'drinking' && rawClip && isPickupClip(rawClip) && rawClip.duration >= 5.5
          ? drinkingSipClip(rawClip)
          : rawClip
      // A gesture clip that barely moves (the bundled "happy" turns the arms 5°) reads as a
      // frozen pose; leave the state to the procedural gesture overlay instead.
      if (clip && OVERLAY_STATES.has(key) && key !== 'drinking' && clipMotionDegrees(clip) < 12) continue
      if (clip) {
        const action = instance.clipAction(clip)
        // Sitting down and getting up are one-way moves: play once and hold the end pose.
        if (key === 'sitting' || key === 'standing') {
          action.setLoop(THREE.LoopOnce, 1)
          action.clampWhenFinished = true
        } else {
          action.loop = THREE.LoopRepeat
        }
        action.enabled = true
        byState[key] = action
      }
    }
    // Some rigs (the robot) ship sit/stand as 0.4 s static poses: build a real rise between them.
    const sitClip = byState.sitting?.getClip()
    const standClip = byState.standing?.getClip() ?? byState.idle?.getClip()
    if (sitClip && standClip && (byState.standing?.getClip().duration ?? 0) < 1) {
      const rise = instance.clipAction(standUpClip(sitClip, standClip))
      rise.setLoop(THREE.LoopOnce, 1)
      rise.clampWhenFinished = true
      byState.standing = rise
    }
    actions.current = byState
    const march = asset.animations.find((clip) => clip.name.toLowerCase().includes('march'))
    marching.current = march ? instance.clipAction(march) : null
    const onFinished = (event: { action: THREE.AnimationAction }): void => {
      if (event.action !== byState.standing || active.current !== byState.standing) return
      const next = marching.current ?? byState.idle
      if (!next) return
      next.reset().play()
      byState.standing.crossFadeTo(next, 0.4, false)
      active.current = next
    }
    instance.addEventListener('finished', onFinished as never)
    document.body.dataset.avatarReady = 'true'

    const fallback = byState.idle ?? Object.values(byState)[0] ?? null
    stride.current = byState.walking ? measureStride(prepared, instance, byState.walking) : 0
    if (fallback) {
      fallback.reset().play()
      active.current = fallback
      instance.update(0)
      groundPosed(prepared)
      soles.current = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].flatMap((name) => {
        const bone = boneNamed(prepared, [name])
        return bone ? [{ bone, height: prepared.parent!.worldToLocal(bone.getWorldPosition(new THREE.Vector3())).y }] : []
      })
      hipsBone.current = findHips(prepared)
      if (hipsBone.current) {
        const hp = hipsBone.current.getWorldPosition(new THREE.Vector3())
        if (group.current) group.current.worldToLocal(hp)
        standingHipsY.current = hp.y
      } else {
        standingHipsY.current = 0
      }

      // Sample the end of the sit clip in local group space so parent yaw during walking cannot offset the chair.
      const sit = byState.sitting
      const hips = findHips(prepared)
      if (sit && hips && sit !== fallback) {
        fallback.stop()
        sit.reset().play()
        sit.time = sit.getClip().duration
        instance.update(0)
        prepared.updateWorldMatrix(true, true)
        const p = hips.getWorldPosition(new THREE.Vector3())
        if (group.current) group.current.worldToLocal(p)
        seat.current = new THREE.Vector3(p.x, Math.max(0.2, p.y - 0.1), p.z)
        sit.stop()
        fallback.reset().play()
        instance.update(0)
        prepared.updateMatrixWorld(true)
      }

      const drinkClip = byState.drinking?.getClip()
      holdDrinking.current = Boolean(
        drinkClip && isPickupClip(drinkClip) && bindRig && (bindRig.rightMiddle1 || bindRig.rightIndex1)
      )
    }

    return () => {
      delete document.body.dataset.avatarReady
      instance.stopAllAction()
      mixer.current = null
      active.current = null
    }
  }, [prepared, asset])

  const crossing = walk !== null
  useEffect(() => {
    // Without anywhere to go, walking is marching on the spot.
    const onTheSpot = state === 'walking' && !crossing ? marching.current : null
    const next = onTheSpot ?? actions.current[state] ?? actions.current.idle
    const prev = active.current
    if (prev && prev === marching.current && state === 'standing') return
    if (!next || next === prev) return
    next.stopFading()
    next.enabled = true
    next.reset()
    next.setEffectiveTimeScale(1)
    next.setEffectiveWeight(1)
    if (prev) {
      prev.stopFading()
      prev.crossFadeTo(next, 0.45, false)
      next.play()
    } else {
      next.play()
    }
    active.current = next
    // Re-run once the model has loaded: a reminder may set the state before the GLB arrives.
  }, [state, crossing, prepared])

  const rig = useMemo(() => (prepared ? findRig(prepared) : null), [prepared])
  const life = useRef<LifeLayer | null>(null)
  const face = useRef<FaceLayer | null>(null)
  useEffect(() => {
    life.current = prepared ? createLifeLayer(prepared) : null
    face.current = prepared ? createFaceLayer(prepared) : null
  }, [prepared])
  const glass = useRef<THREE.Group>(null)
  const waving = useRef({ weight: 0, time: 0 })
  const straight = useRef(0)
  const overlay = useRef({ state: state as AvatarState, weight: 0, time: 0 })

  useFrame(({ clock, size }, delta) => {
    const dt = Math.min(delta, 0.05)
    if (life.current) resetLifeLayer(life.current)
    const walking = actions.current.walking
    if (walk && walking && active.current === walking && stride.current > 0.1) {
      // The steps follow the window, so the foot on the floor does not slide.
      const pixels = walk.distance * walkedShare(performance.now() - walk.startedAt, walk)
      const metres = ((pixels / size.height) * VIEW_METRES) / scale
      walking.setEffectiveTimeScale(0)
      walking.time = ((metres / stride.current) % 1) * walking.getClip().duration
    }
    mixer.current?.update(dt)
    if (!prepared || !rig || !group.current) return
    // The group faces the way the avatar does; a model can be built facing backwards inside it.
    const body = group.current
    if (life.current) applyLifeLayer(life.current, body, state, dt)
    if (face.current) updateFace(face.current, state, dt)
    if (face.current && FACE_TEST) for (const mesh of face.current.meshes) mesh.morphTargetInfluences = FACE_TEST.slice()

    // Gestures without a clip: blend a bone pose over the idle animation.
    const o = overlay.current
    const wantOverlay = OVERLAY_STATES.has(state) && !actions.current[state]
    if (wantOverlay && o.state !== state) {
      if (o.weight < 0.05) {
        o.state = state
        o.time = 0
      }
    }
    const target = wantOverlay && o.state === state ? 1 : 0
    o.weight += (target - o.weight) * (1 - Math.exp(-dt * 6))
    o.time += dt

    if (chair.current) {
      // The chair stays while the hips are low: sitting, and the start of standing up.
      const hipsY = hipsBone.current?.getWorldPosition(new THREE.Vector3()).y ?? standingHipsY.current
      const seated = hipsY < standingHipsY.current * 0.8
      const show = !!seat.current && (state === 'sitting' || (state === 'standing' && seated))
      chair.current.visible = show || chair.current.scale.y > 0.02
      const k = 1 - Math.exp(-dt * 8)
      const s = chair.current.scale.y + ((show ? 1 : 0) - chair.current.scale.y) * k
      chair.current.scale.setScalar(Math.max(0.001, s))
      if (seat.current) {
        chair.current.position.copy(seat.current)
        const legLength = Math.max(0.05, seat.current.y - 0.06)
        for (const leg of chair.current.children) {
          if (leg.name !== 'chair-leg') continue
          leg.scale.y = legLength
          leg.position.y = -0.06 - legLength / 2
        }
      }
    }

    // Some clips push the standing foot under the floor; lift the body until it is on it again.
    let sunk = 0
    for (const { bone, height } of soles.current) {
      sunk = Math.max(sunk, height - body.worldToLocal(bone.getWorldPosition(new THREE.Vector3())).y)
    }
    const result = applyOverlay(rig, body, o.state, o.time, o.weight)
    body.position.y = result.bounce + sunk

    const blend = 1 - Math.exp(-dt * 7)
    if (hands && !rig.compact) {
      const raised = state === 'stretching' || (state === 'happy' && !outfit?.drum)
      straight.current += ((raised ? 1 : 0) - straight.current) * blend
      straightenHands(hands, body, straight.current)
    }
    if (hands && bigHead) {
      clearHead(hands, body, bigHead, straight.current)
      shading.current += ((state === 'thinking' ? 1 : 0) - shading.current) * blend
      shadeEyes(hands, body, bigHead, shading.current)
    }
    if (outfit?.drum && hands) {
      drumming.current += ((DRUMMING.has(state) ? 1 : 0) - drumming.current) * blend
      playDrum(hands, body, outfit.drum, DHOL_HALF, clock.elapsedTime, drumming.current)
    }
    if (outfit?.bag && hands) {
      const stepping = walk && walking && active.current === walking
      outfit.bag.move(dt, stepping ? walking.time / walking.getClip().duration : null)
      body.updateMatrixWorld(true)
      armUp.current += ((state === 'walking' || state === 'idle' ? 1 : 0) - armUp.current) * blend
      holdStrap(hands, body, outfit.bag.hold, armUp.current)
    }
    if (outfit?.carried) {
      outfit.carried.position.copy(body.worldToLocal(rig.leftHand.getWorldPosition(new THREE.Vector3())))
    }
    if (outfit?.held && hands) {
      const { object, move, top, slide = 0 } = outfit.held
      // The robot's dance lets its arms hang, so it keeps hold of the flag.
      const free = FREE_ARMS.has(state) && !(rig.compact && state === 'happy')
      armUp.current += ((free ? 0 : 1) - armUp.current) * blend
      // It leans away from the body, forwards on a walk. The wide robot holds it over its body, or it would leave the window.
      const ahead = body.getWorldDirection(new THREE.Vector3())
      const away = ahead.x * 2 + ahead.z < 0 ? -1 : 1
      const side = rig.compact ? -away : away
      const up = new THREE.Vector3(Math.sin(HELD_LEAN) * side, Math.cos(HELD_LEAN), 0)
      const grip = holdStick(hands, body, up, clock.elapsedTime, armUp.current)
      // Held high it would leave the window: the fist takes it further up, then it leans over.
      const room = VIEW_TOP - grip.y
      const lower = THREE.MathUtils.clamp(top - room / Math.cos(HELD_LEAN), 0, slide)
      const lean = Math.max(HELD_LEAN, Math.acos(THREE.MathUtils.clamp(room / (top - lower), 0.5, 1)))
      up.set(Math.sin(lean) * side, Math.cos(lean), 0)
      object.position.copy(body.worldToLocal(grip.addScaledVector(up, -lower)))
      object.scale.x = side
      // Towards the viewer even while the avatar walks sideways.
      object.rotation.set(0, -Math.atan2(ahead.x, ahead.z), -lean * side, 'YXZ')
      move(clock.elapsedTime)
    }

    // The clips wave with a stiff arm and the palm down. The robot's own wave suits its claw.
    if (hands && !rig.compact) {
      const wave = waving.current
      wave.weight += ((state === 'waving' ? 1 : 0) - wave.weight) * (1 - Math.exp(-dt * 9))
      wave.time = state === 'waving' ? wave.time + dt : wave.weight < 0.02 ? 0 : wave.time
      waveHand(hands, body, wave.time, wave.weight)
    }

    const drinkAction = actions.current.drinking

    if (glass.current) {
      const showGlass = (state === 'drinking' && !!drinkAction) || result.bottle
      const targetScale = showGlass ? 1 : 0
      bottleScale.current += (targetScale - bottleScale.current) * (1 - Math.exp(-dt * 12))
      if (!showGlass && bottleScale.current < 0.02) bottleScale.current = 0
      glass.current.visible = bottleScale.current > 0.02
      glass.current.scale.setScalar(Math.max(0.001, bottleScale.current))

      if (glass.current.visible && state === 'drinking' && holdDrinking.current) {
        // Keep the sipper bottle held in the fist throughout the sip cycle.
        const parent = glass.current.parent!
        const mouth = bigHead ? { head: bigHead.bone, at: bigHead.lips } : face.current?.mouth
        if (mouth && hands) {
          // The clip was made for someone else's face: bring the bottle to these lips.
          const lips = mouth.head.localToWorld(mouth.at.clone())
          const fromTip = (): THREE.Vector3 => {
            const { center, axis } = fistBottle(rig, palmLocal.current)
            return lips.clone().sub(center.addScaledVector(axis, (BOTTLE_FIST_OFFSET + BOTTLE_TIP) * scale))
          }
          const [near, far] = bigHead ? [0.2, 0.4] : [0.11, 0.24]
          const weight = 1 - THREE.MathUtils.smoothstep(fromTip().length(), near, far)
          if (bigHead) {
            // From below and in front, so neither the fist nor the bottle ends up in his cheek.
            const aimed = new THREE.Vector3(0.5, 0.55, -0.67).normalize().applyQuaternion(body.getWorldQuaternion(new THREE.Quaternion()))
            turnHand(hands.right, fistBottle(rig, palmLocal.current).axis, aimed, weight)
          }
          nudgeHand(hands.right, fromTip(), weight)
        }
        const { center, axis } = fistBottle(rig, palmLocal.current)
        center.addScaledVector(axis, BOTTLE_FIST_OFFSET)
        glass.current.position.copy(parent.worldToLocal(center))
        const worldQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
        glass.current.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(worldQuat))
      } else if (glass.current.visible) {
        const parent = glass.current.parent!
        const parentWorldQuat = parent.getWorldQuaternion(new THREE.Quaternion())
        const handPos = rig.rightHand.getWorldPosition(new THREE.Vector3())
        let center: THREE.Vector3
        let axis: THREE.Vector3
        if (rig.rightIndex1 && rig.rightPinky1 && rig.rightMiddle1) {
          const index = rig.rightIndex1.getWorldPosition(new THREE.Vector3())
          const pinky = rig.rightPinky1.getWorldPosition(new THREE.Vector3())
          const middle = rig.rightMiddle1.getWorldPosition(new THREE.Vector3())
          axis = index.clone().sub(pinky).normalize()
          center = handPos.clone().lerp(middle, 0.75)
        } else {
          const handWorldQuat = rig.rightHand.getWorldQuaternion(new THREE.Quaternion())
          axis = new THREE.Vector3(0, 0, 1).applyQuaternion(handWorldQuat)
          center = handPos.clone().add(new THREE.Vector3(0.022, 0.062, 0.006).applyQuaternion(handWorldQuat))
        }
        center.addScaledVector(axis, 0.02)
        glass.current.position.copy(parent.worldToLocal(center))
        const bottleWorldQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
        glass.current.quaternion.copy(parentWorldQuat.invert().multiply(bottleWorldQuat))
      }
    }
  })

  // The robot nearly fills the view, so it shrinks a little to keep its hat in the picture.
  const scale = outfit ? Math.min(1, VIEW_TOP / Math.max(outfit.top, 1)) : 1

  if (!prepared || error) {
    return <ProceduralHuman state={state} />
  }

  return (
    // Mirrored, the robot carries its bag on the viewer's side and waves with the free hand.
    <group ref={group} position={[0, 0, 0]} scale={outfit?.carried ? [-scale, scale, scale] : scale}>
      <primitive object={prepared} />
      {outfit?.carried && <primitive object={outfit.carried} />}
      {outfit?.held && <primitive object={outfit.held.object} />}
      <SipperBottle ref={glass} />
      <Chair ref={chair} />
    </group>
  )
}

/** Largest rotation, in degrees, any bone makes from its first key over the clip. */
function clipMotionDegrees(clip: THREE.AnimationClip): number {
  let max = 0
  for (const track of clip.tracks) {
    if (!(track instanceof THREE.QuaternionKeyframeTrack)) continue
    const v = track.values
    for (let i = 4; i < v.length; i += 4) {
      const dot = Math.abs(v[0] * v[i] + v[1] * v[i + 1] + v[2] * v[i + 2] + v[3] * v[i + 3])
      max = Math.max(max, (2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI)
    }
  }
  return max
}

function findHips(root: THREE.Object3D): THREE.Object3D | null {
  let hips: THREE.Object3D | null = null
  root.traverse((n) => {
    if (!hips && (n as THREE.Bone).isBone && /hips$/i.test(n.name)) hips = n
  })
  return hips
}

/** A simple stool-style office chair; its origin is the top of the seat. */
const Chair = ({ ref }: { ref: React.Ref<THREE.Group> }) => (
  <group ref={ref} visible={false} scale={0.001}>
    <mesh position={[0, -0.03, 0]}>
      <boxGeometry args={[0.46, 0.06, 0.44]} />
      <meshStandardMaterial color="#2a3238" roughness={0.7} />
    </mesh>
    <mesh position={[0, 0.22, -0.28]}>
      <boxGeometry args={[0.44, 0.4, 0.05]} />
      <meshStandardMaterial color="#2a3238" roughness={0.7} />
    </mesh>
    {[
      [0.19, 0.18],
      [-0.19, 0.18],
      [0.19, -0.18],
      [-0.19, -0.18]
    ].map(([x, z]) => (
      // Unit-height legs under the seat; scaled to the seat height each frame.
      <mesh key={`${x}${z}`} name="chair-leg" position={[x, -0.06, z]}>
        <cylinderGeometry args={[0.015, 0.015, 1, 10]} />
        <meshStandardMaterial color="#9aa5ad" metalness={0.8} roughness={0.3} />
      </mesh>
    ))}
  </group>
)

/** SipperBottle geometry: origin sits 0.02 m past the fist centre, tip ~0.114 m above origin. */
const BOTTLE_FIST_OFFSET = 0.02
const BOTTLE_TIP = 0.114

function isPickupClip(clip: THREE.AnimationClip): boolean {
  return clip.name.toLowerCase().includes('pickup')
}

/**
 * Trim the stand pick-up clip down to the hold-and-sip loop (frames 48..156 at 30 fps)
 * and append a short return keyframe so it loops cleanly with the bottle in hand.
 */
function drinkingSipClip(sourceClip: THREE.AnimationClip): THREE.AnimationClip {
  const sub = THREE.AnimationUtils.subclip(sourceClip, `${sourceClip.name}_sip`, 48, 156, 30)
  const loopEnd = sub.duration + 0.15
  for (const track of sub.tracks) {
    const stride = track.getValueSize()
    if (track.times.length === 0 || track.values.length < stride) continue
    const first = Array.from(track.values.slice(0, stride))
    const lastOffset = track.values.length - stride
    if (track instanceof THREE.QuaternionKeyframeTrack) {
      let dot = 0
      for (let i = 0; i < stride; i++) dot += first[i] * track.values[lastOffset + i]
      if (dot < 0) {
        for (let i = 0; i < stride; i++) first[i] = -first[i]
      }
    }
    const nextTimes = new Float32Array(track.times.length + 1)
    nextTimes.set(track.times)
    nextTimes[track.times.length] = loopEnd
    track.times = nextTimes

    const nextValues = new Float32Array(track.values.length + stride)
    nextValues.set(track.values)
    nextValues.set(first, track.values.length)
    track.values = nextValues
  }
  sub.duration = loopEnd
  return sub
}

/**
 * A hand closed round a bottle: the axis runs along the knuckle line (cap on the thumb side)
 * and the bottle rests against the palm, so its centre sits off the palm bones by palm
 * thickness plus bottle radius. Works for both 5-finger and mitten (Index-only) rigs.
 */
function fistBottle(
  rig: NonNullable<ReturnType<typeof findRig>>,
  palmLocal: THREE.Vector3
): { center: THREE.Vector3; axis: THREE.Vector3 } {
  const hand = rig.rightHand.getWorldPosition(new THREE.Vector3())
  const knuckle = (rig.rightMiddle1 ?? rig.rightIndex1)!.getWorldPosition(new THREE.Vector3())
  const along = knuckle.clone().sub(hand)
  let axis: THREE.Vector3
  let palm: THREE.Vector3
  if (rig.rightIndex1 && rig.rightPinky1) {
    const index = rig.rightIndex1.getWorldPosition(new THREE.Vector3())
    const pinky = rig.rightPinky1.getWorldPosition(new THREE.Vector3())
    axis = index.sub(pinky).normalize()
    palm = axis.clone().cross(along).normalize()
  } else {
    const handQuat = rig.rightHand.getWorldQuaternion(new THREE.Quaternion())
    palm = palmLocal.clone().applyQuaternion(handQuat).normalize()
    axis = along.clone().cross(palm).normalize()
  }
  const center = hand.addScaledVector(along, 0.7).addScaledVector(palm, 0.42 * along.length())
  return { center, axis }
}

const SipperBottle = ({ ref }: { ref: React.Ref<THREE.Group> }) => (
  <group ref={ref} visible={false}>
    {/* Translucent sport sipper bottle shell (no WebGL transmission so it stays crisp on transparent windows). */}
    <mesh position={[0, -0.015, 0]}>
      <cylinderGeometry args={[0.03, 0.029, 0.12, 24]} />
      <meshStandardMaterial color="#7dd3fc" roughness={0.18} metalness={0.05} transparent opacity={0.62} />
    </mesh>
    {/* Visible water inside the lower bottle */}
    <mesh position={[0, -0.032, 0]}>
      <cylinderGeometry args={[0.0255, 0.025, 0.078, 20]} />
      <meshStandardMaterial color="#0ea5e9" roughness={0.2} metalness={0.05} transparent opacity={0.85} />
    </mesh>
    {/* Silicone grip band */}
    <mesh position={[0, -0.014, 0]}>
      <cylinderGeometry args={[0.0315, 0.0315, 0.038, 24]} />
      <meshStandardMaterial color="#0284c7" roughness={0.45} metalness={0.05} />
    </mesh>
    {/* Tapered shoulder */}
    <mesh position={[0, 0.055, 0]}>
      <cylinderGeometry args={[0.021, 0.03, 0.02, 24]} />
      <meshStandardMaterial color="#7dd3fc" roughness={0.18} metalness={0.05} transparent opacity={0.65} />
    </mesh>
    {/* Sipper screw lid collar */}
    <mesh position={[0, 0.074, 0]}>
      <cylinderGeometry args={[0.022, 0.022, 0.018, 20]} />
      <meshStandardMaterial color="#18181b" roughness={0.35} metalness={0.2} />
    </mesh>
    {/* Accent ring */}
    <mesh position={[0, 0.068, 0]}>
      <cylinderGeometry args={[0.0226, 0.0226, 0.004, 20]} />
      <meshStandardMaterial color="#38bdf8" roughness={0.3} metalness={0.1} />
    </mesh>
    {/* Pop-up sipper spout / mouthpiece reaching the lip target at y ≈ 0.114 */}
    <mesh position={[0, 0.0985, 0]}>
      <cylinderGeometry args={[0.0048, 0.0062, 0.031, 16]} />
      <meshStandardMaterial color="#e0f2fe" roughness={0.25} metalness={0.05} />
    </mesh>
    {/* Small flip-cap hinge tab on the lid */}
    <mesh position={[-0.014, 0.086, 0]} rotation={[0, 0, 0.35]}>
      <boxGeometry args={[0.008, 0.012, 0.012]} />
      <meshStandardMaterial color="#27272a" roughness={0.4} metalness={0.15} />
    </mesh>
  </group>
)

/** Browser preview only: `?face=1,0,0,0` holds blink, smile, open and brows. */
const FACE_TEST =
  typeof window !== 'undefined' && !window.pixelmate
    ? new URLSearchParams(window.location.search).get('face')?.split(',').map(Number)
    : undefined

export function Character({
  state,
  modelSource,
  avatarChoice,
  season,
  walk,
  goingHome,
  onReady
}: {
  season: Season
  walk: ActiveWalk | null
  goingHome: boolean
  state: AvatarState
  modelSource: AppSettings['modelSource']
  avatarChoice: AppSettings['avatarChoice']
  onReady?: () => void
}) {
  useEffect(() => {
    if (modelSource === 'procedural') onReady?.()
  }, [modelSource, onReady])
  if (modelSource === 'procedural') return <ProceduralHuman state={state} />
  return (
    <GltfCharacter
      state={state}
      source={modelSource}
      avatarChoice={avatarChoice}
      season={season}
      walk={walk}
      goingHome={goingHome}
      onReady={onReady}
    />
  )
}

/** Seated pose -> short hold -> eased rise into the standing pose, from two pose clips. */
function standUpClip(sit: THREE.AnimationClip, stand: THREE.AnimationClip): THREE.AnimationClip {
  const times = [0, 0.45, 0.9, 1.35, 1.7]
  const mix = [0, 0, 0.35, 0.85, 1]
  const tracks: THREE.KeyframeTrack[] = []
  for (const from of sit.tracks) {
    const to = stand.tracks.find((track) => track.name === from.name)
    if (!to) continue
    const size = from.getValueSize()
    const a = from.values.slice(from.values.length - size)
    const b = to.values.slice(to.values.length - size)
    const values: number[] = []
    for (const k of mix) {
      if (from instanceof THREE.QuaternionKeyframeTrack) {
        const q = new THREE.Quaternion().fromArray(a).slerp(new THREE.Quaternion().fromArray(b), k)
        values.push(q.x, q.y, q.z, q.w)
      } else {
        for (let i = 0; i < size; i++) values.push(a[i] + (b[i] - a[i]) * k)
      }
    }
    const Track = from.constructor as new (name: string, times: number[], values: number[]) => THREE.KeyframeTrack
    tracks.push(new Track(from.name, times, values))
  }
  return new THREE.AnimationClip('StandUp', times[times.length - 1], tracks)
}
