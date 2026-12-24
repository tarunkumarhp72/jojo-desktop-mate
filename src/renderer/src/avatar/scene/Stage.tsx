import { Suspense, useRef, type ReactNode, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import type { AppSettings, AvatarState, Season } from '@shared/types'
import type { ActiveWalk } from '../useAvatarEngine'
import { Character } from './GltfCharacter'
import { ProceduralHuman } from './ProceduralHuman'
import { SilhouetteProbe } from './SilhouetteProbe'

/** No season: the avatar's own clothes. */
export const PLAIN: Season = { name: 'summer', winter: false, festival: null }

function CameraRig({ subtle }: { subtle: boolean }) {
  const { camera, pointer } = useThree()

  useFrame((_, delta) => {
    const k = 1 - Math.exp(-delta * 2.2)
    const targetX = subtle ? pointer.x * 0.1 : 0
    const targetY = 1.165 + (subtle ? pointer.y * 0.035 : 0)
    camera.position.x += (targetX - camera.position.x) * k
    camera.position.y += (targetY - camera.position.y) * k
    camera.lookAt(0, 1.165, 0)
  })

  return null
}

export function Lights() {
  return (
    <>
      <ambientLight intensity={0.45} />
      {/* key */}
      <directionalLight position={[2.6, 3.6, 3.2]} intensity={2.4} color="#fff4e6" />
      {/* cool fill from the left */}
      <directionalLight position={[-3, 1.6, 2.2]} intensity={0.85} color="#cfe0ff" />
      {/* mint rim from behind to pop the silhouette on a dark desktop */}
      <directionalLight position={[-1.4, 2.6, -3]} intensity={2.2} color="#5fe0b8" />
      <directionalLight position={[1.6, 1.2, -2.4]} intensity={0.9} color="#7fb8ff" />
      {/* soft frontal fill so the face is readable on a dark wallpaper */}
      <directionalLight position={[0.3, 1.7, 3.4]} intensity={0.9} color="#fff0e2" />
    </>
  )
}

/** Browser preview only: `?yaw=90` turns the avatar to inspect a pose from the side. */
const PREVIEW_YAW =
  typeof window !== 'undefined' && !window.pixelmate
    ? (Number(new URLSearchParams(window.location.search).get('yaw')) || 0) * (Math.PI / 180)
    : 0

function CharacterFacing({
  sideways,
  direction,
  children
}: {
  sideways: boolean
  direction: 'left' | 'right'
  children: ReactNode
}) {
  const facing = useRef<THREE.Group>(null)

  useFrame((_, delta) => {
    if (!facing.current) return
    const target = (sideways ? (direction === 'left' ? -Math.PI / 2 : Math.PI / 2) : 0) + PREVIEW_YAW
    const current = facing.current.rotation.y
    let deltaAngle = (target - current + Math.PI) % (Math.PI * 2) - Math.PI
    if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2
    const k = 1 - Math.exp(-Math.min(delta, 0.05) * 8)
    facing.current.rotation.y = current + deltaAngle * k
  })

  return <group ref={facing}>{children}</group>
}

function SceneContents({
  state,
  modelSource,
  subtle,
  walkingDirection,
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
  subtle: boolean
  walkingDirection: 'left' | 'right'
  avatarChoice: AppSettings['avatarChoice']
  onReady?: () => void
}) {
  return (
    <>
      <CameraRig subtle={subtle} />
      <Lights />

      <group position={[0, 0, 0]}>
        <CharacterFacing sideways={state === 'walking' && walk !== null} direction={walkingDirection}>
          <Suspense fallback={<ProceduralHuman state={state} />}>
            <Character
              state={state}
              modelSource={modelSource}
              avatarChoice={avatarChoice}
              season={season}
        walk={walk}
        goingHome={goingHome}
              onReady={onReady}
            />
          </Suspense>
        </CharacterFacing>
      </group>

      <ContactShadows
        position={[0, 0.005, 0]}
        opacity={0.3}
        scale={2.6}
        blur={3.2}
        far={1.2}
        resolution={512}
        color="#04120d"
      />

      <Studio />
    </>
  )
}

/** A tiny studio built from lightformers: no network, no HDR download. */
export function Studio() {
  return (
    <Environment resolution={128} frames={1}>
      <Lightformer form="rect" intensity={1.6} color="#ffffff" position={[0, 2.5, 2]} scale={[4, 3, 1]} />
      <Lightformer form="rect" intensity={0.9} color="#9fd2ff" position={[-3, 1.2, 1]} scale={[3, 3, 1]} />
      <Lightformer form="rect" intensity={0.7} color="#6ff0c4" position={[3, 1.6, -1]} scale={[2, 3, 1]} />
      <Lightformer form="ring" intensity={1.1} color="#ffffff" position={[0, 1.5, -3]} scale={[3, 3, 1]} />
    </Environment>
  )
}

export interface AvatarStageProps {
  state: AvatarState
  modelSource: AppSettings['modelSource']
  /** Follow the mouse with the camera. Disabled in click-through mode. */
  subtleMotion?: boolean
  walkingDirection?: 'left' | 'right'
  avatarChoice?: AppSettings['avatarChoice']
  /** Dress for winter or a festival. */
  season?: Season
  /** Crossing the screen; without it, walking is marching on the spot. */
  walk?: ActiveWalk | null
  /** Off home with a laptop bag. */
  goingHome?: boolean
  onReady?: () => void
  cursor?: RefObject<{ x: number; y: number } | null>
  onCursorOverAvatar?: (over: boolean) => void
}

export function AvatarStage({
  state,
  modelSource,
  subtleMotion = true,
  walkingDirection = 'right',
  avatarChoice = 'girl',
  season = PLAIN,
  walk = null,
  goingHome = false,
  onReady,
  cursor,
  onCursorOverAvatar
}: AvatarStageProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      shadows={false}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 1.165, 5.86], fov: 26, near: 0.1, far: 30 }}
      onCreated={({ gl, scene }) => {
        gl.setClearAlpha(0)
        scene.background = null
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.12
      }}
      style={{ pointerEvents: 'none' }}
    >
      <SceneContents
        state={state}
        modelSource={modelSource}
        subtle={subtleMotion}
        walkingDirection={walkingDirection}
        avatarChoice={avatarChoice}
        season={season}
        walk={walk}
        goingHome={goingHome}
        onReady={onReady}
      />
      {cursor && onCursorOverAvatar && <SilhouetteProbe cursor={cursor} onChange={onCursorOverAvatar} />}
    </Canvas>
  )
}
