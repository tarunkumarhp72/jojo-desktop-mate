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
function prepareScene(source: THREE.Object3D, facingRotationY = 0): THREE.Group {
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
  const scale = size.y > 1e-6 ? 1.78 / size.y : 1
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
  const chair = useRef<THREE.Group>(null)
  const actions = useRef<Partial<Record<AvatarState, THREE.AnimationAction>>>({})
  const active = useRef<THREE.AnimationAction | null>(null)

  const facingRotationY = source === 'bundled' ? getAvatarDefinition(avatarChoice).facingRotationY : 0
  const prepared = useMemo(
    () => (asset ? prepareScene(asset.scene, facingRotationY) : null),
    [asset, facingRotationY]
  )

  useEffect(() => {
    if (!prepared || !asset) return
    const instance = new THREE.AnimationMixer(prepared)
    mixer.current = instance

    const byState: Partial<Record<AvatarState, THREE.AnimationAction>> = {}
    for (const [key, hints] of Object.entries(CLIP_HINTS) as [AvatarState, string[]][]) {
      const clip =
        asset.animations.find((candidate) =>
          hints.some((hint) => candidate.name.toLowerCase().includes(hint))
        ) ?? null
      if (clip) {
        const action = instance.clipAction(clip)
        // Sitting down is a one-way move: play it once and hold the seated pose.
        if (key === 'sitting') {
          action.setLoop(THREE.LoopOnce, 1)
          action.clampWhenFinished = true
        } else {
          action.loop = THREE.LoopRepeat
        }
        action.enabled = true
        byState[key] = action
      }
    }
    actions.current = byState

    const fallback = byState.idle ?? Object.values(byState)[0] ?? null
    if (fallback) {
      fallback.reset().play()
      active.current = fallback
      instance.update(0)
      groundPosed(prepared)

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
    }

    return () => {
      instance.stopAllAction()
      mixer.current = null
      active.current = null
    }
  }, [prepared, asset])

  useEffect(() => {
    const next = actions.current[state] ?? actions.current.idle
    const prev = active.current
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
  const drinkingTime = useRef(0)
  const overlay = useRef({ state: state as AvatarState, weight: 0, time: 0 })

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    mixer.current?.update(dt)
    if (state === 'drinking') drinkingTime.current += dt
    else drinkingTime.current = 0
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
      const show = state === 'sitting' && !!seat.current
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

    if (glass.current) {
      const showGlass = state === 'drinking' || result.bottle
      glass.current.visible = showGlass
      if (showGlass) {
        const parent = glass.current.parent!
        const handPos = rig.rightHand.getWorldPosition(new THREE.Vector3())
        const handWorldQuat = rig.rightHand.getWorldQuaternion(new THREE.Quaternion())
        const parentWorldQuat = parent.getWorldQuaternion(new THREE.Quaternion())
        // Hold the glass in the palm, not floating in front of it.
        const handLocalGrip = new THREE.Vector3(0.012, 0.018, 0.032).applyQuaternion(handWorldQuat)
        const glassPosWorld = handPos.clone().add(handLocalGrip)
        const parentLocal = parent.worldToLocal(glassPosWorld.clone())
        glass.current.position.copy(parentLocal)

        const t = active.current?.time ?? drinkingTime.current
        const sipping = t >= 1.3 && t <= 2.65
        const axis = sipping
          ? new THREE.Vector3(0.12, 0.96, -0.12).normalize()
          : new THREE.Vector3(0.02, 1, 0.03).normalize()
        const worldQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
        glass.current.quaternion.copy(parentWorldQuat.clone().invert().multiply(worldQuat))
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

const WaterGlass = ({ ref }: { ref: React.Ref<THREE.Group> }) => (
  <group ref={ref} visible={false}>
    {/* short transparent tumbler; local +y runs bottom -> rim */}
    <mesh position={[0, 0, 0]}>
      <cylinderGeometry args={[0.032, 0.027, 0.12, 32, 1, true]} />
      <meshPhysicalMaterial
        color="#eaf8ff"
        roughness={0.06}
        transmission={0.92}
        thickness={0.015}
        ior={1.45}
        transparent
        opacity={0.55}
      />
    </mesh>
    <mesh position={[0, -0.055, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.026, 32]} />
      <meshPhysicalMaterial color="#eaf8ff" roughness={0.05} transmission={0.9} transparent opacity={0.5} />
    </mesh>
    <mesh position={[0, 0.01, 0]}>
      <cylinderGeometry args={[0.028, 0.028, 0.075, 32]} />
      <meshPhysicalMaterial color="#a8dcf5" roughness={0.1} transmission={0.45} thickness={0.03} transparent opacity={0.75} />
    </mesh>
    <mesh position={[0, 0.061, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.032, 0.0025, 8, 32]} />
      <meshStandardMaterial color="#ffffff" roughness={0.12} transparent opacity={0.75} />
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
