import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useLoader } from '@react-three/fiber'
import { ContactShadows, Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { AvatarState } from '@shared/types'
import { Lights, Studio } from './Stage'
import { SilhouetteProbe } from './SilhouetteProbe'

/**
 * Santa's sleigh and reindeer (models: scripts/blender/build_winter.sh). The
 * models face +Z and are turned to face +X; the whole group is mirrored to
 * travel left, so Santa always shows his face.
 */

const MODELS = ['./models/winter-sleigh.glb', './models/winter-santa.glb', './models/winter-reindeer.glb']
const SLEIGH = { x: -1.8, scale: 0.38 }
/** One behind the other, far enough apart that stretched legs never cross. */
const DEER = [
  { x: 0.16, offset: 0, scale: 0.232 },
  { x: 1.79, offset: 0.27, scale: 0.236, redNose: true }
]

const useMeshopt = (loader: GLTFLoader): void => void loader.setMeshoptDecoder(MeshoptDecoder)

/** Hair strands carry the normal of the skin below them, whichever side is seen. */
function softenHair(material: THREE.Material): void {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')
    )
  }
}

function instance(gltf: GLTF): THREE.Object3D {
  const root = cloneSkeleton(gltf.scene)
  root.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    // The bounding sphere is that of the rest pose; a gallop reaches outside it.
    mesh.frustumCulled = false
    const material = mesh.material as THREE.MeshStandardMaterial
    material.envMapIntensity = 0.8
    if (/hair|pine/i.test(material.name)) softenHair(material)
  })
  root.updateMatrixWorld(true)
  return root
}

/** A point fixed to a bone, given where it is in the rest pose. */
function anchor(root: THREE.Object3D, boneName: string, at?: THREE.Vector3): (out: THREE.Vector3) => THREE.Vector3 {
  const bone = root.getObjectByName(boneName)
  if (!bone) throw new Error(`No bone ${boneName}`)
  const local = at ? bone.worldToLocal(at.clone()) : new THREE.Vector3()
  return (out) => bone.localToWorld(out.copy(local))
}

type Clips = Record<string, THREE.AnimationAction>

function play(root: THREE.Object3D, clips: THREE.AnimationClip[]): { mixer: THREE.AnimationMixer; actions: Clips } {
  const mixer = new THREE.AnimationMixer(root)
  const actions: Clips = {}
  for (const clip of clips) {
    const action = mixer.clipAction(clip)
    action.play()
    action.setEffectiveWeight(0)
    actions[clip.name] = action
  }
  return { mixer, actions }
}

/* --------------------------------------------------------------- reindeer */

function buildDeer(gltf: GLTF, redNose?: boolean) {
  const root = instance(gltf)
  if (redNose) {
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || (mesh.material as THREE.Material).name !== 'Nose') return
      mesh.material = new THREE.MeshStandardMaterial({ color: '#d8101c', roughness: 0.18, emissive: '#ff1a1a', emissiveIntensity: 0.55 })
    })
  }
  // Rings on the girth and collar, on the left (+X) and right of the animal.
  const rings = [-1, 1].map((side) => ({
    girth: anchor(root, 'Backbone', new THREE.Vector3(side * 0.84, 2.85, 0.32)),
    // The reins run over the hips and past the neck, clear of the coat.
    hip: anchor(root, 'Hip', new THREE.Vector3(side * 0.5, 3.86, -1.6)),
    collar: anchor(root, 'Backbone001', new THREE.Vector3(side * 0.6, 3.72, 0.95))
  }))
  return { root, rings, ...play(root, gltf.animations) }
}

/* ------------------------------------------------------------------- cords */

const SEGMENTS = 14
const SIDES = 6

/** A cord through a few moving points, hanging a little between them. */
class Cord {
  readonly geometry = new THREE.BufferGeometry()
  private readonly rows: number
  private readonly position: THREE.BufferAttribute
  private readonly normal: THREE.BufferAttribute
  private readonly line: THREE.Vector3[]
  private readonly along = new THREE.Vector3()
  private readonly side = new THREE.Vector3()
  private readonly up = new THREE.Vector3()

  constructor(
    private readonly spans: number,
    private readonly radius: number,
    private readonly sag: number
  ) {
    this.rows = spans * SEGMENTS + 1
    this.line = Array.from({ length: this.rows }, () => new THREE.Vector3())
    this.position = new THREE.BufferAttribute(new Float32Array(this.rows * SIDES * 3), 3)
    this.normal = new THREE.BufferAttribute(new Float32Array(this.rows * SIDES * 3), 3)
    const index: number[] = []
    for (let row = 0; row < this.rows - 1; row++) {
      for (let i = 0; i < SIDES; i++) {
        const [a, b] = [row * SIDES + i, row * SIDES + ((i + 1) % SIDES)]
        index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES)
      }
    }
    this.geometry.setIndex(index)
    this.geometry.setAttribute('position', this.position)
    this.geometry.setAttribute('normal', this.normal)
  }

  update(points: THREE.Vector3[]): void {
    for (let i = 0; i < this.rows; i++) {
      const span = Math.min(this.spans - 1, Math.floor(i / SEGMENTS))
      const t = i / SEGMENTS - span
      const at = this.line[i].lerpVectors(points[span], points[span + 1], t)
      at.y -= 4 * t * (1 - t) * this.sag * points[span].distanceTo(points[span + 1])
    }
    for (let i = 0; i < this.rows; i++) {
      this.along.subVectors(this.line[Math.min(this.rows - 1, i + 1)], this.line[Math.max(0, i - 1)]).normalize()
      this.side.set(-this.along.z, 0, this.along.x).normalize()
      this.up.crossVectors(this.side, this.along)
      for (let k = 0; k < SIDES; k++) {
        const angle = (k / SIDES) * Math.PI * 2
        const [c, s] = [Math.cos(angle), Math.sin(angle)]
        const n = [0, 1, 2].map((axis) => this.side.getComponent(axis) * c + this.up.getComponent(axis) * s)
        const p = this.line[i]
        this.normal.setXYZ(i * SIDES + k, n[0], n[1], n[2])
        this.position.setXYZ(i * SIDES + k, p.x + n[0] * this.radius, p.y + n[1] * this.radius, p.z + n[2] * this.radius)
      }
    }
    this.position.needsUpdate = true
    this.normal.needsUpdate = true
  }
}

/* ------------------------------------------------------------------ scene */

const ease = (dt: number, speed: number): number => 1 - Math.exp(-dt * speed)

function Procession({
  active,
  state,
  direction,
  travelling,
  onReady
}: Pick<SantaStageProps, 'active' | 'state' | 'direction' | 'travelling'> & { onReady: () => void }) {
  const [sleighModel, santaModel, deerModel] = useLoader(GLTFLoader, MODELS, useMeshopt)
  const mirror = useRef<THREE.Group>(null)
  const tilt = useRef<THREE.Group>(null)
  const gallop = useRef(travelling ? 1 : 0)
  const facing = useRef(direction === 'right' ? 1 : -1)
  const parkedFor = useRef(0)
  const drawn = useRef(0)

  // Every visit starts in full gallop, already facing the right way.
  useEffect(() => {
    if (!active) return
    gallop.current = 1
    facing.current = direction === 'right' ? 1 : -1
    parkedFor.current = 0
    // Only when he sets out; a turn during the visit is animated.
  }, [active])

  const cast = useMemo(() => {
    const santa = instance(santaModel)
    const mug: THREE.Object3D[] = []
    santa.traverse((node) => {
      const material = (node as THREE.Mesh).material as THREE.Material | undefined
      if (material && /^(Mug|Cocoa)$/.test(material.name)) mug.push(node)
    })
    const fist = (side: string) => anchor(santa, `mixamorig${side}HandMiddle2`)
    return {
      sleigh: instance(sleighModel),
      santa,
      mug,
      fists: { left: fist('Left'), right: fist('Right') },
      ...play(santa, santaModel.animations),
      deer: DEER.map((deer) => buildDeer(deerModel, deer.redNose)),
      reins: [-1, 1].map(() => new Cord(4, 0.0085, 0.012)),
      traces: [-1, 1].map(() => new Cord(2, 0.013, 0.02)),
      points: Array.from({ length: 5 }, () => new THREE.Vector3()),
      other: new THREE.Vector3()
    }
  }, [sleighModel, santaModel, deerModel])

  useFrame(({ clock }, delta) => {
    if (++drawn.current === 4) onReady()
    const dt = Math.min(delta, 0.05)
    const time = clock.elapsedTime
    gallop.current += ((travelling ? 1 : 0) - gallop.current) * ease(dt, travelling ? 7 : 3.2)
    const run = gallop.current
    parkedFor.current = travelling ? 0 : parkedFor.current + dt

    const target = direction === 'right' ? 1 : -1
    facing.current += Math.sign(target - facing.current) * Math.min(dt * 4, Math.abs(target - facing.current))
    if (mirror.current) {
      // A zero scale has no inverse, so the turn jumps over the middle.
      mirror.current.scale.x = Math.abs(facing.current) < 0.06 ? Math.sign(target) * 0.06 : facing.current
    }
    if (tilt.current) {
      const pitch = travelling === 'enter' ? -0.04 : travelling === 'exit' ? 0.06 : 0
      tilt.current.rotation.z += (pitch - tilt.current.rotation.z) * ease(dt, 2.5)
      tilt.current.position.y = run * (0.1 + Math.sin(time * 2.2) * 0.025)
    }

    for (const deer of cast.deer) {
      deer.actions.gallop.setEffectiveWeight(run)
      deer.actions.rest.setEffectiveWeight(1 - run)
    }
    cast.deer.forEach((deer, i) => {
      deer.actions.gallop.time = ((time / 0.72 + DEER[i].offset) % 1) * deer.actions.gallop.getClip().duration
      deer.actions.rest.time = ((time / 8 + DEER[i].offset * 1.7) % 1) * deer.actions.rest.getClip().duration
      deer.mixer.update(0)
    })

    // Waves on arrival and whenever a break is done.
    const drinking = state === 'drinking' && parkedFor.current > 3
    const waving = !drinking && (state === 'happy' || state === 'waving' || parkedFor.current < 3)
    const wanted = travelling ? 'drive' : drinking ? 'drink' : waving ? 'wave' : 'sit'
    const step = ease(dt, 5)
    let total = 0
    for (const [name, action] of Object.entries(cast.actions)) {
      const weight = action.getEffectiveWeight()
      const next = weight + ((name === wanted ? 1 : 0) - weight) * step
      action.setEffectiveWeight(next)
      total += next
    }
    // Starting from nothing, the first pose counts in full straight away.
    if (total < 0.9) cast.actions[wanted].setEffectiveWeight(1)
    if (wanted === 'drink' && cast.actions.drink.getEffectiveWeight() < 0.05) cast.actions.drink.time = 0
    cast.mixer.update(dt)
    const holding = cast.actions.drink.getEffectiveWeight() > 0.5
    for (const node of cast.mug) node.visible = holding

    const group = tilt.current
    if (!group) return
    group.updateMatrixWorld(true)
    const { points, other } = cast
    const driving = cast.actions.drive.getEffectiveWeight()
    ;[0, 1].forEach((i) => {
      const side = i ? 'left' : 'right'
      // With one hand free, the left hand holds both reins.
      cast.fists.left(points[0])
      if (side === 'right') points[0].lerp(cast.fists.right(other), Math.min(1, driving))
      cast.deer.forEach((deer, k) => {
        deer.rings[i].hip(points[1 + k * 2])
        deer.rings[i].collar(points[2 + k * 2])
      })
      cast.reins[i].update(points.map((p) => group.worldToLocal(p)))

      points[0].set((i ? 1 : -1) * 0.62, 1.42, 1.75)
      cast.sleigh.localToWorld(points[0])
      cast.deer[0].rings[i].girth(points[1])
      cast.deer[1].rings[i].girth(points[2])
      cast.traces[i].update(points.slice(0, 3).map((p) => group.worldToLocal(p)))
    })
  })

  return (
    <group ref={mirror}>
      <group ref={tilt}>
        <group position={[SLEIGH.x, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={SLEIGH.scale}>
          <primitive object={cast.sleigh} />
          <primitive object={cast.santa} />
        </group>
        {DEER.map((deer, i) => (
          <group key={deer.x} position={[deer.x, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={deer.scale}>
            <primitive object={cast.deer[i].root} />
          </group>
        ))}
        {cast.reins.map((cord, i) => (
          <mesh key={i} geometry={cord.geometry} frustumCulled={false}>
            <meshStandardMaterial color="#8c1019" roughness={0.45} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {cast.traces.map((cord, i) => (
          <mesh key={i} geometry={cord.geometry} frustumCulled={false}>
            <meshStandardMaterial color="#6b3a22" roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {travelling && (
          <Sparkles count={40} position={[-1.8, 0.35, 0]} scale={[2, 0.7, 0.9]} size={5} speed={1.4} color="#ffd98a" />
        )}
      </group>
    </group>
  )
}

export interface SantaStageProps {
  /** Santa is out. Until then the scene is drawn once, unseen, so he can start without a hitch. */
  active: boolean
  state: AvatarState
  direction: 'left' | 'right'
  /** On the way in or out; the reindeer run. */
  travelling: 'enter' | 'exit' | null
  cursor?: RefObject<{ x: number; y: number } | null>
  onCursorOverAvatar?: (over: boolean) => void
}

export function SantaStage({ active, state, direction, travelling, cursor, onCursorOverAvatar }: SantaStageProps) {
  const [ready, setReady] = useState(false)
  return (
    <Canvas
      frameloop={active || !ready ? 'always' : 'never'}
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 1.75, 11], fov: 15.6, near: 0.1, far: 40 }}
      onCreated={({ gl, camera }) => {
        gl.setClearAlpha(0)
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.12
        camera.lookAt(0, 1.32, 0)
      }}
      style={{ pointerEvents: 'none' }}
    >
      <Lights />
      <Suspense fallback={null}>
        <Procession
          active={active}
          state={state}
          direction={direction}
          travelling={travelling}
          onReady={() => setReady(true)}
        />
      </Suspense>
      {!travelling && (
        <ContactShadows position={[0, 0.004, 0]} opacity={0.4} scale={6} blur={2.2} far={0.7} resolution={512} color="#04120d" />
      )}
      <Studio />
      {active && cursor && onCursorOverAvatar && <SilhouetteProbe cursor={cursor} onChange={onCursorOverAvatar} />}
    </Canvas>
  )
}
