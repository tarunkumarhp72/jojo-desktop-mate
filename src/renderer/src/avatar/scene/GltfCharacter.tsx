import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { AvatarState, AppSettings } from '@shared/types'
import { getAvatarDefinition } from '@shared/avatars'
import { ProceduralHuman } from './ProceduralHuman'
import { OVERLAY_STATES, applyOverlay, findRig } from './boneOverlay'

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
      console.error('[jojo-desktop-mate] character model failed to load, using procedural human:', cause)
      if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause))
    })

    return () => {
      cancelled = true
    }
  }, [source, avatarChoice])

  return { asset, error }
}

function measureBones(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3()
  const p = new THREE.Vector3()
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) box.expandByPoint(node.getWorldPosition(p))
  })
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box
}

/** Re-centre on the floor using the posed skeleton (clips may offset the hips from the bind pose). */
function groundPosed(scene: THREE.Object3D): void {
  scene.updateWorldMatrix(true, true)
  const box = measureBones(scene)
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

function GltfCharacter({
  state,
  source,
  avatarChoice
}: {
  state: AvatarState
  source: 'bundled' | 'file'
  avatarChoice: AppSettings['avatarChoice']
}) {
  const { asset, error } = useGltf(source, avatarChoice)
  const group = useRef<THREE.Group>(null)
  const mixer = useRef<THREE.AnimationMixer | null>(null)
  const seat = useRef<THREE.Vector3 | null>(null)
  /** Where the bottle stands on the side table (group space), for pick-up drinking clips. */
  const bottleSpot = useRef<THREE.Vector3 | null>(null)
  const sideTable = useRef<THREE.Group>(null)
  const chair = useRef<THREE.Group>(null)
  const palmLocal = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 1))
  const actions = useRef<Partial<Record<AvatarState, THREE.AnimationAction>>>({})
  // Looping clip that takes over once the one-shot stand-up clip finishes.
  const marching = useRef<THREE.AnimationAction | null>(null)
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
      const clip =
        asset.animations.find((candidate) =>
          hints.some((hint) => candidate.name.toLowerCase().includes(hint))
        ) ?? null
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
    if (fallback) {
      fallback.reset().play()
      active.current = fallback
      instance.update(0)
      groundPosed(prepared)
      hipsBone.current = findHips(prepared)
      standingHipsY.current = hipsBone.current?.getWorldPosition(new THREE.Vector3()).y ?? 0

      // Sample the end of the sit clip to know where the chair seat goes.
      const sit = byState.sitting
      const hips = findHips(prepared)
      if (sit && hips && sit !== fallback) {
        fallback.stop()
        sit.reset().play()
        sit.time = sit.getClip().duration
        instance.update(0)
        const p = hips.getWorldPosition(new THREE.Vector3())
        seat.current = new THREE.Vector3(p.x, Math.max(0.2, p.y - 0.1), p.z)
        sit.stop()
        fallback.reset().play()
        instance.update(0)
      }

      // Pick-up clips grab the bottle off a side table: find where it stands from
      // the fist pose while the fingers are closed round it.
      bottleSpot.current = null
      const drink = byState.drinking
      const fist = findRig(prepared)
      if (drink && isPickup(drink) && fist && (fist.rightMiddle1 || fist.rightIndex1) && glass.current?.parent) {
        fallback.stop()
        drink.reset().play()
        drink.time = DRINK_ATTACH
        instance.update(0)
        const { center, axis } = fistBottle(fist, palmLocal.current)
        bottleSpot.current = glass.current.parent.worldToLocal(center.addScaledVector(axis, BOTTLE_FIST_OFFSET))
        drink.stop()
        fallback.reset().play()
        instance.update(0)
      }
    }

    return () => {
      delete document.body.dataset.avatarReady
      instance.stopAllAction()
      mixer.current = null
      active.current = null
    }
  }, [prepared, asset])

  useEffect(() => {
    const next = actions.current[state] ?? actions.current.idle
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
      prev.crossFadeTo(next, 0.3, false)
      next.play()
    } else {
      next.play()
    }
    active.current = next
    // Re-run once the model has loaded: a reminder may set the state before the GLB arrives.
  }, [state, prepared])

  const rig = useMemo(() => (prepared ? findRig(prepared) : null), [prepared])
  const glass = useRef<THREE.Group>(null)
  const overlay = useRef({ state: state as AvatarState, weight: 0, time: 0 })

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    mixer.current?.update(dt)
    if (!prepared || !rig) return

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

    const result = applyOverlay(rig, prepared, o.state, o.time, o.weight)
    if (group.current) group.current.position.y = result.bounce

    const drinkAction = actions.current.drinking
    const spot = state === 'drinking' && drinkAction && isPickup(drinkAction) ? bottleSpot.current : null
    if (sideTable.current) {
      const show = !!spot
      sideTable.current.visible = show || sideTable.current.scale.y > 0.02
      const k = 1 - Math.exp(-dt * 8)
      sideTable.current.scale.setScalar(Math.max(0.001, sideTable.current.scale.y + ((show ? 1 : 0) - sideTable.current.scale.y) * k))
      if (bottleSpot.current) {
        // Origin of the table is the top surface, which the bottle's base rests on.
        sideTable.current.position.copy(bottleSpot.current).y -= BOTTLE_BASE
        const leg = sideTable.current.getObjectByName('table-leg')
        if (leg) {
          leg.scale.y = Math.max(0.05, sideTable.current.position.y - 0.02)
          leg.position.y = -leg.scale.y / 2
        }
      }
    }

    if (glass.current) {
      const showGlass = (state === 'drinking' && !!drinkAction) || result.bottle
      glass.current.visible = showGlass
      const t = drinkAction ? drinkAction.time % drinkAction.getClip().duration : 0
      if (showGlass && spot && (t < DRINK_ATTACH || t >= DRINK_RELEASE)) {
        // Fingers are open: the bottle stands upright on the table.
        glass.current.position.copy(spot)
        glass.current.quaternion.identity()
      } else if (showGlass && spot) {
        // Fingers are closed: the bottle rides in the fist, axis along the knuckle line.
        const parent = glass.current.parent!
        const { center, axis } = fistBottle(rig, palmLocal.current)
        center.addScaledVector(axis, BOTTLE_FIST_OFFSET)
        glass.current.position.copy(parent.worldToLocal(center))
        const worldQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
        glass.current.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(worldQuat))
      } else if (showGlass) {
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

  if (!prepared || error) {
    return <ProceduralHuman state={state} />
  }

  return (
    <group ref={group} position={[0, 0, 0]}>
      <primitive object={prepared} />
      <WaterGlass ref={glass} />
      <SideTable ref={sideTable} />
      <Chair ref={chair} />
    </group>
  )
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
    <mesh position={[0, 0.22, -0.24]}>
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

/** Pick-up drinking clips (Blender `drinking_pickup`): the fingers close round the bottle
 * at DRINK_ATTACH and open again at DRINK_RELEASE; keep in step with build_animations.py. */
const DRINK_ATTACH = 1.45
const DRINK_RELEASE = 5.45
/** WaterGlass geometry: origin sits 0.02 m past the fist centre, base 0.075 m below the origin. */
const BOTTLE_FIST_OFFSET = 0.02
const BOTTLE_BASE = 0.075

function isPickup(action: THREE.AnimationAction): boolean {
  return action.getClip().name.toLowerCase().includes('pickup')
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

/** Small pedestal table the bottle waits on; its origin is the top surface. */
const SideTable = ({ ref }: { ref: React.Ref<THREE.Group> }) => (
  <group ref={ref} visible={false} scale={0.001}>
    <mesh position={[0, -0.012, 0]}>
      <cylinderGeometry args={[0.13, 0.13, 0.024, 32]} />
      <meshStandardMaterial color="#2a3238" roughness={0.6} />
    </mesh>
    <mesh name="table-leg">
      <cylinderGeometry args={[0.018, 0.018, 1, 12]} />
      <meshStandardMaterial color="#9aa5ad" metalness={0.8} roughness={0.3} />
    </mesh>
  </group>
)

const WaterGlass = ({ ref }: { ref: React.Ref<THREE.Group> }) => (
  <group ref={ref} visible={false}>
    {/* Clearly visible sport water bottle (no WebGL transmission so it never vanishes on transparent windows). */}
    <mesh position={[0, -0.005, 0]}>
      <cylinderGeometry args={[0.03, 0.03, 0.14, 24]} />
      <meshStandardMaterial color="#38bdf8" roughness={0.22} metalness={0.08} transparent opacity={0.92} />
    </mesh>
    {/* Grip band */}
    <mesh position={[0, -0.01, 0]}>
      <cylinderGeometry args={[0.0315, 0.0315, 0.044, 24]} />
      <meshStandardMaterial color="#0284c7" roughness={0.4} metalness={0.05} />
    </mesh>
    {/* Tapered shoulder */}
    <mesh position={[0, 0.078, 0]}>
      <cylinderGeometry args={[0.015, 0.03, 0.026, 24]} />
      <meshStandardMaterial color="#38bdf8" roughness={0.22} metalness={0.08} transparent opacity={0.92} />
    </mesh>
    {/* Cap */}
    <mesh position={[0, 0.101, 0]}>
      <cylinderGeometry args={[0.016, 0.016, 0.024, 20]} />
      <meshStandardMaterial color="#18181b" roughness={0.35} metalness={0.2} />
    </mesh>
  </group>
)

export function Character({
  state,
  modelSource,
  avatarChoice
}: {
  state: AvatarState
  modelSource: AppSettings['modelSource']
  avatarChoice: AppSettings['avatarChoice']
}) {
  if (modelSource === 'procedural') return <ProceduralHuman state={state} />
  return <GltfCharacter state={state} source={modelSource} avatarChoice={avatarChoice} />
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
