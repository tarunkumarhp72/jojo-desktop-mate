import * as THREE from 'three'

/** A laptop bag worn across the body: the strap over one shoulder, the bag at the other hip. */

const BAG = { wide: 0.37, tall: 0.265, thick: 0.075 }
const FABRIC = '#2f343d'
const FABRIC_DARK = '#22262d'
const LEATHER = '#8a5a34'
const METAL = '#b9bec7'

const cloth = (color: string): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.88, envMapIntensity: 0.6, side: THREE.DoubleSide })
const metal = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: METAL, metalness: 0.85, roughness: 0.32 })

/** A box with soft edges: a rounded outline with a bevel. */
function softBox(wide: number, tall: number, thick: number, corner: number): THREE.BufferGeometry {
  const bevel = Math.min(thick * 0.4, 0.014)
  const [w, h] = [wide / 2 - bevel, tall / 2 - bevel]
  const shape = new THREE.Shape()
  shape.moveTo(-w + corner, -h)
  shape.lineTo(w - corner, -h).quadraticCurveTo(w, -h, w, -h + corner)
  shape.lineTo(w, h - corner).quadraticCurveTo(w, h, w - corner, h)
  shape.lineTo(-w + corner, h).quadraticCurveTo(-w, h, -w, h - corner)
  shape.lineTo(-w, -h + corner).quadraticCurveTo(-w, -h, -w + corner, -h)
  const depth = thick - bevel * 2
  const box = new THREE.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8 })
  box.translate(0, 0, -depth / 2)
  return box
}

/** The bag, hanging from its origin. Its outer side faces +z, its ends are along x. */
function createBag(): THREE.Group {
  const bag = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    bag.add(mesh)
    return mesh
  }
  const middle = -BAG.tall / 2 - 0.02
  add(softBox(BAG.wide, BAG.tall, BAG.thick, 0.03), cloth(FABRIC), 0, middle)
  // The pocket on the front, its zip, and leather at the lower corners.
  const front = BAG.thick / 2
  add(softBox(BAG.wide * 0.84, BAG.tall * 0.58, 0.026, 0.022), cloth(FABRIC_DARK), 0, middle - BAG.tall * 0.13, front + 0.006)
  add(new THREE.BoxGeometry(BAG.wide * 0.74, 0.007, 0.004), metal(), 0, middle + BAG.tall * 0.125, front + 0.02)
  add(new THREE.BoxGeometry(0.008, 0.026, 0.005), cloth(LEATHER), BAG.wide * 0.33, middle + BAG.tall * 0.075, front + 0.022)
  add(softBox(0.062, 0.038, 0.007, 0.007), cloth(LEATHER), 0, middle - BAG.tall * 0.15, front + 0.022)
  add(new THREE.BoxGeometry(BAG.wide * 0.86, 0.006, 0.012), metal(), 0, -0.018, 0)
  // Carrying handle.
  const grip = new THREE.CatmullRomCurve3(
    [-0.062, -0.05, 0, 0.05, 0.062].map((x, i) => new THREE.Vector3(x, [-0.022, 0.012, 0.022, 0.012, -0.022][i], 0))
  )
  add(new THREE.TubeGeometry(grip, 32, 0.0075, 10), cloth(LEATHER))
  for (const end of [-1, 1]) {
    // Leather tab and ring where the strap is hooked in.
    add(softBox(0.03, 0.05, 0.03, 0.006), cloth(LEATHER), end * (BAG.wide / 2 - 0.012), -0.038)
    const ring = add(new THREE.TorusGeometry(0.014, 0.0032, 10, 24), metal(), end * (BAG.wide / 2 - 0.012), 0)
    ring.rotation.y = Math.PI / 2
  }
  return bag
}

/** A flat band along a line, lying on the body. */
function createStrap(line: THREE.Vector3[], normals: THREE.Vector3[]): THREE.Mesh {
  const [half, thick] = [0.0185, 0.0035]
  const positions: number[] = []
  const index: number[] = []
  line.forEach((point, i) => {
    const along = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize()
    const out = normals[i].clone().addScaledVector(along, -normals[i].dot(along)).normalize()
    const across = along.clone().cross(out).normalize()
    for (const [side, lift] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      positions.push(...point.clone().addScaledVector(across, side * half).addScaledVector(out, lift * thick).toArray())
    }
    if (i === 0) return
    const [a, b] = [(i - 1) * 4, i * 4]
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4
      index.push(a + k, b + k, a + next, b + k, b + next, a + next)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  const flat = geometry.toNonIndexed()
  flat.computeVertexNormals()
  return new THREE.Mesh(flat, cloth('#3a4049'))
}

export interface WornBag {
  /** Strap and bag, in the measured model's space; the chest carries them. */
  worn: THREE.Group
  /** Where the right hand holds the strap, and the strap's direction there, as children of `worn`. */
  hold: THREE.Object3D
  /** Swing the bag: `stride` is the place in the walk, 0 to 1, or null when standing. */
  move: (dt: number, stride: number | null) => void
}

export interface BodyShape {
  points: THREE.Vector3[]
  neck: THREE.Vector3
  hips: THREE.Vector3
  shoulder: number
  /** Extra room for clothes the measurement does not know about. */
  clothes: number
}

/** The bag hangs on the avatar's right, the side the viewer sees on the way home (left to right). */
const SIDE = -1
/** How far it sits round towards the front, so it shows from there too. */
const FORWARD = THREE.MathUtils.degToRad(32)

/** Fits the bag on the model's right hip, with the strap over its left shoulder. */
export function wearBag({ points, neck, hips, shoulder, clothes }: BodyShape): WornBag {
  const gap = 0.012 + clothes
  // Only the trunk: no head, and in the rest pose the arms go straight out from the shoulders.
  const trunk = points.filter((p) => p.y > hips.y - 0.12 && p.y < neck.y + 0.015 && Math.abs(p.x - neck.x) < shoulder * 1.05)
  const near = (x: number, y: number, reach = 0.035): THREE.Vector3[] =>
    trunk.filter((p) => Math.abs(p.x - x) < reach && Math.abs(p.y - y) < reach)
  const hipY = hips.y + 0.03
  const topX = neck.x - SIDE * shoulder * 0.56
  const column = trunk.filter((p) => Math.abs(p.x - topX) < 0.025 && p.y > hips.y + 0.2)
  const topY = Math.max(neck.y - 0.08, ...column.map((p) => p.y)) + gap * 0.7
  const middleZ = hips.z

  // Out from the hip, against the widest point of the body in that direction.
  const outward = new THREE.Vector3(SIDE * Math.cos(FORWARD), 0, Math.sin(FORWARD))
  const waist = new THREE.Vector3(hips.x, hipY, middleZ)
  const width = trunk
    .filter((p) => Math.abs(p.y - hipY) < 0.09)
    .reduce((most, p) => Math.max(most, p.clone().sub(waist).dot(outward)), 0.1)
  const hang = waist.clone().addScaledVector(outward, width + gap + BAG.thick / 2)
  hang.y -= 0.03
  const turn = SIDE * (Math.PI / 2 - FORWARD)
  const end = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(BAG.wide / 2 - 0.012)
  if (end.z < 0) end.negate()

  const steps = 26
  const over = (side: 1 | -1): THREE.Vector3[] => {
    const ring = hang.clone().addScaledVector(end, side)
    const raw = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps
      const x = THREE.MathUtils.lerp(topX, ring.x, t)
      const y = THREE.MathUtils.lerp(topY, ring.y, t)
      const depth = near(x, y).map((p) => p.z * side)
      return { x, y, z: depth.length > 0 ? Math.max(...depth) : NaN }
    })
    // Past the edge of the body the strap goes straight on to the ring.
    const last = raw.reduce((found, p, i) => (Number.isNaN(p.z) ? found : i), 0)
    const ringZ = ring.z * side
    const edgeZ = Number.isNaN(raw[last].z) ? ringZ : raw[last].z
    raw.forEach((p, i) => {
      if (i > last) p.z = THREE.MathUtils.lerp(edgeZ, ringZ, (i - last) / (steps - last))
      else if (Number.isNaN(p.z)) p.z = raw.slice(i).find((q) => !Number.isNaN(q.z))?.z ?? ringZ
    })
    // Pulled tight it bridges hollows instead of following them.
    // A muffler hangs only in front.
    const z = raw.map((p) => p.z + (side === 1 ? gap : 0.012))
    z[0] = (neck.z + side * 0.012) * side
    z[steps] = ringZ
    for (let pass = 0; pass < 60; pass++) {
      for (let i = 1; i < steps; i++) z[i] = Math.max(z[i], (z[i - 1] + z[i + 1]) / 2)
    }
    return raw.map((p, i) => new THREE.Vector3(p.x, p.y, z[i] * side))
  }
  const frontLine = over(1)
  const line = new THREE.CatmullRomCurve3([...over(-1).reverse(), ...frontLine.slice(1)]).getSpacedPoints(140)
  const normals = line.map((p) => {
    const t = THREE.MathUtils.clamp((topY - p.y) / (topY - hang.y), 0, 1)
    // Straight up on the shoulder, away from the body further down.
    return new THREE.Vector3((p.x - neck.x) * t * 0.8, Math.max(0, 1 - t * 5), p.z - middleZ).normalize()
  })

  const worn = new THREE.Group()
  worn.add(createStrap(line, normals))
  const swing = new THREE.Group()
  swing.position.copy(hang)
  // Outer side away from the hip, ends to the front and back.
  swing.rotation.order = 'ZXY'
  const bag = createBag()
  bag.rotation.y = turn
  swing.add(bag)
  worn.add(swing)

  const at = Math.round(steps * 0.5)
  const hold = new THREE.Object3D()
  hold.position.copy(frontLine[at])
  // Its y axis runs up along the strap, its z axis away from the chest.
  const up = frontLine[at - 1].clone().sub(frontLine[at + 1]).normalize()
  const out = new THREE.Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize()
  hold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(out), up, out))
  worn.add(hold)

  // A weight on two rings: pushed by every step, it swings a little late and settles after the last one.
  const state = { fore: 0, foreSpeed: 0, side: 0, sideSpeed: 0 }
  const move = (dt: number, stride: number | null): void => {
    const step = (stride ?? 0) * Math.PI * 2
    const [fore, side] = stride === null ? [0, 0] : [Math.sin(step) * 0.075, 0.05 + Math.sin(step * 2) * 0.035]
    const [pull, drag] = [70, 5.5]
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01) {
      const h = Math.min(left, 0.01)
      state.foreSpeed += ((fore - state.fore) * pull - state.foreSpeed * drag) * h
      state.fore += state.foreSpeed * h
      state.sideSpeed += ((side - state.side) * pull - state.sideSpeed * drag) * h
      state.side += state.sideSpeed * h
    }
    swing.rotation.x = state.fore
    // The body is in the way on the inside.
    swing.rotation.z = SIDE * Math.max(0, state.side)
  }
  return { worn, hold, move }
}

/** For the robot, which has no hips to hang it on: the same bag, carried by its handle. */
export function carryBag(): THREE.Group {
  const carried = new THREE.Group()
  const bag = createBag()
  bag.position.y = -0.1
  bag.rotation.y = Math.PI / 2
  bag.scale.setScalar(1.15)
  carried.add(bag)
  return carried
}
