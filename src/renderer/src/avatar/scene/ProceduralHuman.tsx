import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AvatarState } from '@shared/types'
import { JOINTS, REST_JOINTS, samplePose, type Frame, type Joint, type Vec3 } from './rig'

const C = {
  skin: '#c1845f',
  skinShadow: '#ad7351',
  lips: '#96503f',
  shirt: '#7d9a6f',
  shirtDark: '#5f7c53',
  jeans: '#3d5a63',
  jeansDark: '#2c454d',
  belt: '#5a4030',
  shoe: '#6d4831',
  sole: '#d5cfc1',
  hair: '#2f2118',
  eyeWhite: '#f4f0e7',
  iris: '#4b3226',
  pupil: '#100b08',
  bottle: '#cfe9f5',
  bottleCap: '#2c3a40',
  chair: '#3a332c'
}

function useCharacterMaterials() {
  const materials = useMemo(() => {
    const make = (color: string, roughness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.8, ...extra })

    return {
      skin: make(C.skin, 0.62),
      skinShadow: make(C.skinShadow, 0.64),
      lips: make(C.lips, 0.48),
      shirt: make(C.shirt, 0.88),
      shirtDark: make(C.shirtDark, 0.9),
      jeans: make(C.jeans, 0.94),
      jeansDark: make(C.jeansDark, 0.92),
      belt: make(C.belt, 0.6),
      shoe: make(C.shoe, 0.58),
      sole: make(C.sole, 0.78),
      hair: make(C.hair, 0.7),
      eyeWhite: make(C.eyeWhite, 0.16, { metalness: 0.02 }),
      iris: make(C.iris, 0.24),
      pupil: make(C.pupil, 0.18),
      bottle: make(C.bottle, 0.12, { metalness: 0.05, transparent: true, opacity: 0.6 }),
      bottleCap: make(C.bottleCap, 0.45),
      chair: make(C.chair, 0.62)
    }
  }, [])

  useEffect(() => {
    return () => Object.values(materials).forEach((material) => material.dispose())
  }, [materials])

  return materials
}

type Mats = ReturnType<typeof useCharacterMaterials>

/** A tapered limb segment. `top` is the radius at +Y, `bottom` at -Y. */
function Segment({
  top,
  bottom,
  length,
  material,
  position,
  radial = 18
}: {
  top: number
  bottom: number
  length: number
  material: THREE.Material
  position: [number, number, number]
  radial?: number
}) {
  return (
    <mesh position={position} material={material} castShadow>
      <cylinderGeometry args={[top, bottom, length, radial, 1]} />
    </mesh>
  )
}

function Ball({
  radius,
  material,
  position,
  scale
}: {
  radius: number
  material: THREE.Material
  position: [number, number, number]
  scale?: [number, number, number]
}) {
  return (
    <mesh position={position} scale={scale} material={material} castShadow>
      <sphereGeometry args={[radius, 24, 18]} />
    </mesh>
  )
}

function Hand({ mats, side }: { mats: Mats; side: 1 | -1 }) {
  return (
    <group rotation={[0.08, 0, -0.06 * side]}>
      {/* palm */}
      <mesh position={[0, -0.042, 0.004]} material={mats.skin} scale={[1.04, 1, 0.6]} castShadow>
        <sphereGeometry args={[0.036, 20, 16, 0, Math.PI * 2, 0, Math.PI]} />
      </mesh>
      <mesh position={[0, -0.042, 0.004]} material={mats.skin} scale={[1.04, 1, 0.6]} castShadow>
        <sphereGeometry args={[0.036, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
      {/* fingers */}
      {[-0.023, -0.008, 0.007, 0.022].map((x, index) => (
        <mesh
          key={x}
          position={[x, -0.092 + (index === 3 ? -0.008 : 0), 0.006 - Math.abs(x) * 0.34]}
          rotation={[0.22, 0, 0]}
          material={mats.skin}
          castShadow
        >
          <capsuleGeometry args={[0.0102, 0.032 + (index === 2 ? 0.004 : 0), 4, 10]} />
        </mesh>
      ))}
      {/* thumb */}
      <mesh
        position={[-0.034 * side, -0.046, 0.022]}
        rotation={[0.55, 0, 0.5 * side]}
        material={mats.skin}
        castShadow
      >
        <capsuleGeometry args={[0.0115, 0.036, 4, 10]} />
      </mesh>
    </group>
  )
}

function Shoe({ mats }: { mats: Mats }) {
  return (
    <group>
      {/* rounded upper lying along +Z */}
      <group rotation={[Math.PI / 2, 0, 0]}>
        <mesh position={[0, 0.03, 0.045]} scale={[1, 1, 0.66]} material={mats.shoe} castShadow>
          <capsuleGeometry args={[0.048, 0.15, 8, 18]} />
        </mesh>
      </group>
      {/* toe cap */}
      <mesh position={[0, -0.028, 0.144]} scale={[0.92, 0.6, 0.7]} material={mats.shoe} castShadow>
        <sphereGeometry args={[0.05, 18, 14]} />
      </mesh>
      {/* sole */}
      <mesh position={[0, -0.062, 0.062]} material={mats.sole} castShadow>
        <boxGeometry args={[0.1, 0.02, 0.245]} />
      </mesh>
      {/* heel */}
      <mesh position={[0, -0.05, -0.028]} material={mats.sole} castShadow>
        <boxGeometry args={[0.088, 0.026, 0.06]} />
      </mesh>
    </group>
  )
}

const SHIRT_PROFILE: [number, number][] = [
  [0.001, 0.045],
  [0.142, 0.045],
  [0.16, 0.05],
  [0.163, 0.09],
  [0.158, 0.14],
  [0.155, 0.19],
  [0.162, 0.25],
  [0.174, 0.31],
  [0.18, 0.36],
  [0.175, 0.4],
  [0.15, 0.425],
  [0.105, 0.44],
  [0.06, 0.446]
]

function Head({
  mats,
  register,
  eyeLids,
  irises,
  brows,
  mouth
}: {
  mats: Mats
  register: (joint: Joint) => (node: THREE.Group | null) => void
  eyeLids: [React.RefObject<THREE.Group | null>, React.RefObject<THREE.Group | null>]
  irises: [React.RefObject<THREE.Mesh | null>, React.RefObject<THREE.Mesh | null>]
  brows: [React.RefObject<THREE.Mesh | null>, React.RefObject<THREE.Mesh | null>]
  mouth: React.RefObject<THREE.Group | null>
}) {
  return (
    <group ref={register('neck')} position={[0, 0.17, 0]}>
      {/* neck */}
      <Segment top={0.045} bottom={0.058} length={0.17} position={[0, 0.045, -0.004]} material={mats.skin} radial={20} />

      <group ref={register('head')} position={[0, 0.19, 0]}>
        {/* skull */}
        <mesh material={mats.skin} scale={[0.88, 1.0, 0.94]}>
          <sphereGeometry args={[0.117, 40, 32]} />
        </mesh>
        {/* cheekbones + jaw */}
        <mesh position={[0, -0.048, 0.012]} material={mats.skin} scale={[0.78, 0.66, 0.72]}>
          <sphereGeometry args={[0.112, 32, 24]} />
        </mesh>
        {/* chin */}
        <mesh position={[0, -0.088, 0.058]} material={mats.skin} scale={[0.42, 0.34, 0.3]}>
          <sphereGeometry args={[0.082, 20, 16]} />
        </mesh>
        {/* brow ridge */}
        <mesh position={[0, 0.028, 0.086]} material={mats.skin} scale={[0.062, 0.016, 0.024]}>
          <sphereGeometry args={[1, 20, 14]} />
        </mesh>

        {/* ears */}
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[0.098 * side, -0.004, -0.006]}
            scale={[0.3, 0.62, 0.44]}
            rotation={[0, 0, -0.1 * side]}
            material={mats.skin}
          >
            <sphereGeometry args={[0.05, 16, 12]} />
          </mesh>
        ))}

        {/* nose */}
        <mesh position={[0, -0.012, 0.099]} rotation={[0.3, 0, 0]} material={mats.skin}>
          <capsuleGeometry args={[0.0142, 0.03, 6, 12]} />
        </mesh>
        <mesh position={[0, -0.026, 0.104]} scale={[1.25, 0.7, 0.8]} material={mats.skin}>
          <sphereGeometry args={[0.0125, 14, 10]} />
        </mesh>

        {/* eyes */}
        {([-1, 1] as const).map((side, index) => (
          <group key={side} position={[0.041 * side, 0.014, 0.084]}>
            <group ref={eyeLids[index]}>
              <mesh material={mats.eyeWhite} scale={[1, 0.82, 0.66]}>
                <sphereGeometry args={[0.0185, 20, 16]} />
              </mesh>
              <mesh ref={irises[index]} position={[0, 0, 0.0125]} material={mats.iris}>
                <circleGeometry args={[0.0078, 20]} />
              </mesh>
              <mesh position={[0, 0, 0.0128]} material={mats.pupil}>
                <circleGeometry args={[0.0036, 16]} />
              </mesh>
            </group>
            {/* upper lid + socket blend */}
            <mesh position={[0, 0.008, -0.001]} material={mats.skin} scale={[1.12, 0.72, 1]}>
              <sphereGeometry args={[0.0212, 16, 12]} />
            </mesh>
          </group>
        ))}

        {/* brows */}
        {([-1, 1] as const).map((side, index) => (
          <mesh
            key={side}
            ref={brows[index]}
            position={[0.042 * side, 0.049, 0.094]}
            rotation={[0.1, 0, -0.1 * side]}
            material={mats.hair}
            castShadow
          >
            <boxGeometry args={[0.046, 0.0082, 0.012]} />
          </mesh>
        ))}

        {/* mouth */}
        <group ref={mouth} position={[0, -0.058, 0.094]}>
          <mesh material={mats.lips} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.0185, 0.0042, 8, 24, Math.PI * 0.95]} />
          </mesh>
        </group>

        {/* hair: scalp shell pushed back, plus a fringe and sideburns */}
        <mesh position={[0, 0.012, -0.022]} material={mats.hair} scale={[0.965, 1.0, 1.0]} castShadow>
          <sphereGeometry args={[0.12, 40, 28]} />
        </mesh>
        <mesh position={[0.012, 0.081, 0.06]} rotation={[0.5, 0, 0.12]} material={mats.hair} scale={[1, 0.4, 0.8]} castShadow>
          <sphereGeometry args={[0.061, 24, 18]} />
        </mesh>
        <mesh position={[-0.056, 0.066, 0.05]} rotation={[0.38, 0, -0.32]} material={mats.hair} scale={[0.72, 0.34, 0.6]} castShadow>
          <sphereGeometry args={[0.051, 18, 14]} />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <mesh key={side} position={[0.095 * side, 0.024, 0.026]} material={mats.hair} scale={[0.26, 0.6, 0.5]}>
            <sphereGeometry args={[0.032, 14, 12]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Chair({ mats, groupRef }: { mats: Mats; groupRef: React.RefObject<THREE.Group | null> }) {
  return (
    <group ref={groupRef} position={[0, 0, -0.06]} visible={false}>
      <mesh position={[0, 0.46, -0.14]} material={mats.chair}>
        <boxGeometry args={[0.46, 0.05, 0.42]} />
      </mesh>
      <mesh position={[0, 0.72, -0.34]} rotation={[-0.12, 0, 0]} material={mats.chair}>
        <boxGeometry args={[0.44, 0.5, 0.045]} />
      </mesh>
      {[-1, 1].map((x) =>
        [-1, 1].map((z) => (
          <mesh key={`${x}${z}`} position={[0.19 * x, 0.23, -0.14 + 0.17 * z]} material={mats.chair}>
            <boxGeometry args={[0.028, 0.46, 0.028]} />
          </mesh>
        ))
      )}
      <mesh position={[0, 0.5, -0.14]} material={mats.chair}>
        <boxGeometry args={[0.42, 0.04, 0.38]} />
      </mesh>
    </group>
  )
}

export interface ProceduralHumanProps {
  state: AvatarState
  /** Multiplier on the whole figure, used by the size preset. */
  scale?: number
}

export function ProceduralHuman({ state, scale = 1 }: ProceduralHumanProps) {
  const mats = useCharacterMaterials()
  const root = useRef<THREE.Group>(null)
  const bones = useRef<Partial<Record<Joint, THREE.Group | null>>>({})
  const bottle = useRef<THREE.Group>(null)
  const chair = useRef<THREE.Group>(null)
  const eyeLids: [React.RefObject<THREE.Group | null>, React.RefObject<THREE.Group | null>] = [
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null)
  ]
  const irises: [React.RefObject<THREE.Mesh | null>, React.RefObject<THREE.Mesh | null>] = [
    useRef<THREE.Mesh>(null),
    useRef<THREE.Mesh>(null)
  ]
  const brows: [React.RefObject<THREE.Mesh | null>, React.RefObject<THREE.Mesh | null>] = [
    useRef<THREE.Mesh>(null),
    useRef<THREE.Mesh>(null)
  ]
  const mouth = useRef<THREE.Group>(null)

  const shirt = useMemo(
    () => new THREE.LatheGeometry(SHIRT_PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), 40),
    []
  )

  useEffect(() => () => shirt.dispose(), [shirt])

  const damped = useRef<Frame>({
    joints: JSON.parse(JSON.stringify(REST_JOINTS)) as Record<Joint, Vec3>,
    rootY: 0,
    mouth: 0,
    smile: 0.18,
    bottle: 0,
    chair: 0,
    gaze: [0, 0]
  })
  const elapsed = useRef(0)
  const appliedState = useRef<AvatarState>(state)

  useEffect(() => {
    if (appliedState.current !== state) {
      elapsed.current = 0
      appliedState.current = state
    }
  }, [state])

  useFrame((renderState, delta) => {
    const dt = Math.min(delta, 0.05)
    elapsed.current += dt
    const target = samplePose(state, elapsed.current)
    const current = damped.current
    const k = 1 - Math.exp(-dt * 11)

    for (const joint of JOINTS) {
      const from = current.joints[joint]
      const to = target.joints[joint]
      from[0] += (to[0] - from[0]) * k
      from[1] += (to[1] - from[1]) * k
      from[2] += (to[2] - from[2]) * k
      const bone = bones.current[joint]
      if (bone) bone.rotation.set(from[0], from[1], from[2])
    }

    current.rootY += (target.rootY - current.rootY) * k
    current.mouth += (target.mouth - current.mouth) * (1 - Math.exp(-dt * 18))
    current.smile += (target.smile - current.smile) * k
    current.bottle += (target.bottle - current.bottle) * (1 - Math.exp(-dt * 9))
    current.chair += (target.chair - current.chair) * (1 - Math.exp(-dt * 7))
    current.gaze[0] += (target.gaze[0] - current.gaze[0]) * k
    current.gaze[1] += (target.gaze[1] - current.gaze[1]) * k

    if (root.current) root.current.position.y = current.rootY

    // Blinking runs on wall clock time so it never restarts with an animation.
    const clock = renderState.clock.elapsedTime
    const blinkAt = (period: number, offset: number): number => {
      const p = (clock + offset) % period
      if (p < period - 0.22) return 0
      return Math.sin(((p - (period - 0.22)) / 0.22) * Math.PI)
    }
    const blinkL = Math.max(blinkAt(4.7, 0), blinkAt(7.3, 2.1) * 0.9)
    const blinkR = Math.max(blinkAt(5.2, 0.15), blinkAt(6.9, 1.2) * 0.9)
    if (eyeLids[0].current) eyeLids[0].current.scale.y = 1 - blinkL * 0.92
    if (eyeLids[1].current) eyeLids[1].current.scale.y = 1 - blinkR * 0.92

    const gazeX = current.gaze[0] * 0.006
    const gazeY = current.gaze[1] * 0.005
    for (const iris of irises) {
      if (!iris.current) continue
      iris.current.position.x += (gazeX - iris.current.position.x) * k
      iris.current.position.y += (gazeY - iris.current.position.y) * k
    }

    for (const [index, brow] of brows.entries()) {
      if (!brow.current) continue
      const lift = current.smile * 0.003 + Math.abs(blinkL - blinkR) * 0.001
      brow.current.position.y = 0.049 + lift + (index === 0 ? blinkL : blinkR) * -0.005
      brow.current.rotation.z = (index === 0 ? 1 : -1) * (-0.1 + current.smile * 0.04)
    }

    if (mouth.current) {
      mouth.current.scale.set(0.85 + current.smile * 0.3, 1 + current.mouth * 1.6, 1)
      mouth.current.rotation.z = -0.06 + current.smile * 0.16
    }

    if (bottle.current) {
      const shown = current.bottle > 0.02
      bottle.current.visible = shown
      const s = Math.max(0.001, current.bottle)
      bottle.current.scale.setScalar(s)
    }

    if (chair.current) {
      const shown = current.chair > 0.02
      chair.current.visible = shown
      chair.current.scale.setScalar(Math.max(0.001, 0.85 + current.chair * 0.15))
    }
  })

  const setBone = (joint: Joint) => (node: THREE.Group | null) => {
    bones.current[joint] = node
  }

  return (
    <group ref={root} scale={scale} position={[0, 0, 0]}>
      <Chair mats={mats} groupRef={chair} />

      <group ref={(n) => setBone('hips')(n)} position={[0, 0.98, 0]}>
        {/* pelvis */}
        <Ball radius={1} material={mats.jeans} position={[0, -0.004, 0]} scale={[0.143, 0.092, 0.102]} />
        {/* belt, just under the shirt hem */}
        <mesh position={[0, 0.028, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.belt} scale={[1, 0.74, 1]}>
          <torusGeometry args={[0.157, 0.014, 10, 48]} />
        </mesh>
        <mesh position={[0, 0.028, 0.108]} material={mats.belt}>
          <boxGeometry args={[0.048, 0.034, 0.014]} />
        </mesh>

        <group ref={(n) => setBone('spine')(n)} position={[0, 0.02, 0]}>
          {/* shirt: one continuous shell so the silhouette never splits */}
          <mesh geometry={shirt} material={mats.shirt} scale={[1, 1, 0.76]} castShadow />

          <group ref={(n) => setBone('chest')(n)} position={[0, 0.24, 0]}>
            {/* collar */}
            <mesh position={[0, 0.185, 0.02]} rotation={[Math.PI / 2 - 0.08, 0, 0]} material={mats.shirtDark} scale={[1, 0.8, 1]}>
              <torusGeometry args={[0.062, 0.014, 10, 30]} />
            </mesh>

            {/* shoulders */}
            {([1, -1] as const).map((side) => (
              <Ball
                key={side}
                radius={0.066}
                material={mats.shirt}
                position={[0.155 * side, 0.142, 0]}
                scale={[1.05, 0.95, 1.02]}
              />
            ))}

            <Head
              mats={mats}
              register={setBone}
              eyeLids={eyeLids}
              irises={irises}
              brows={brows}
              mouth={mouth}
            />

            {/* left arm */}
            <group ref={(n) => setBone('armL')(n)} position={[0.168, 0.152, 0]}>
              <Ball radius={0.058} material={mats.shirt} position={[0, -0.012, 0]} scale={[1, 0.94, 0.98]} />
              <Segment top={0.055} bottom={0.048} length={0.17} position={[0, -0.09, 0]} material={mats.shirt} />
              <mesh position={[0, -0.172, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.shirtDark}>
                <torusGeometry args={[0.049, 0.0085, 8, 24]} />
              </mesh>
              <Segment top={0.045} bottom={0.041} length={0.13} position={[0, -0.235, 0]} material={mats.skin} />
              <group ref={(n) => setBone('forearmL')(n)} position={[0, -0.3, 0]}>
                <Ball radius={0.042} material={mats.skin} position={[0, 0, 0]} />
                <Segment top={0.041} bottom={0.031} length={0.25} position={[0, -0.125, 0]} material={mats.skin} />
                <group ref={(n) => setBone('handL')(n)} position={[0, -0.252, 0]}>
                  <Hand mats={mats} side={1} />
                </group>
              </group>
            </group>

            {/* right arm */}
            <group ref={(n) => setBone('armR')(n)} position={[-0.168, 0.152, 0]}>
              <Ball radius={0.058} material={mats.shirt} position={[0, -0.012, 0]} scale={[1, 0.94, 0.98]} />
              <Segment top={0.055} bottom={0.048} length={0.17} position={[0, -0.09, 0]} material={mats.shirt} />
              <mesh position={[0, -0.172, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.shirtDark}>
                <torusGeometry args={[0.049, 0.0085, 8, 24]} />
              </mesh>
              <Segment top={0.045} bottom={0.041} length={0.13} position={[0, -0.235, 0]} material={mats.skin} />
              <group ref={(n) => setBone('forearmR')(n)} position={[0, -0.3, 0]}>
                <Ball radius={0.042} material={mats.skin} position={[0, 0, 0]} />
                <Segment top={0.041} bottom={0.031} length={0.25} position={[0, -0.125, 0]} material={mats.skin} />
                <group ref={(n) => setBone('handR')(n)} position={[0, -0.252, 0]}>
                  <Hand mats={mats} side={-1} />
                  <group ref={bottle} position={[0.012, -0.1, 0.034]} rotation={[1.5, 0, 0]} visible={false}>
                    <mesh material={mats.bottle}>
                      <cylinderGeometry args={[0.03, 0.032, 0.135, 20]} />
                    </mesh>
                    <mesh position={[0, 0.074, 0]} material={mats.bottleCap}>
                      <cylinderGeometry args={[0.021, 0.023, 0.018, 16]} />
                    </mesh>
                    <mesh position={[0, 0.097, 0]} material={mats.eyeWhite}>
                      <cylinderGeometry args={[0.0045, 0.006, 0.03, 14]} />
                    </mesh>
                  </group>
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* legs */}
        <group ref={(n) => setBone('thighL')(n)} position={[0.086, -0.02, 0]}>
          <Segment top={0.079} bottom={0.06} length={0.44} position={[0, -0.22, 0]} material={mats.jeans} />
          <Ball radius={0.059} material={mats.jeans} position={[0, -0.44, 0]} />
          <group ref={(n) => setBone('kneeL')(n)} position={[0, -0.44, 0]}>
            <Segment top={0.058} bottom={0.048} length={0.17} position={[0, -0.085, 0]} material={mats.jeans} />
            <Ball radius={0.053} material={mats.jeans} position={[0, -0.15, -0.008]} scale={[1, 1.25, 0.98]} />
            <Segment top={0.048} bottom={0.038} length={0.27} position={[0, -0.295, 0]} material={mats.jeans} />
            <group ref={(n) => setBone('footL')(n)} position={[0, -0.43, 0]}>
              <Shoe mats={mats} />
            </group>
          </group>
        </group>

        <group ref={(n) => setBone('thighR')(n)} position={[-0.086, -0.02, 0]}>
          <Segment top={0.079} bottom={0.06} length={0.44} position={[0, -0.22, 0]} material={mats.jeans} />
          <Ball radius={0.059} material={mats.jeans} position={[0, -0.44, 0]} />
          <group ref={(n) => setBone('kneeR')(n)} position={[0, -0.44, 0]}>
            <Segment top={0.058} bottom={0.048} length={0.17} position={[0, -0.085, 0]} material={mats.jeans} />
            <Ball radius={0.053} material={mats.jeans} position={[0, -0.15, -0.008]} scale={[1, 1.25, 0.98]} />
            <Segment top={0.048} bottom={0.038} length={0.27} position={[0, -0.295, 0]} material={mats.jeans} />
            <group ref={(n) => setBone('footR')(n)} position={[0, -0.43, 0]}>
              <Shoe mats={mats} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
