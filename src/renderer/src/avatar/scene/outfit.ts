import * as THREE from 'three'
import type { FestivalTheme, Season } from '@shared/types'
import { carryBag, wearBag, type WornBag } from './bag'
import { boneNamed } from './boneOverlay'
import { createFlag, createKite, createSparkler } from './props'

/**
 * Clothes for winter and festivals, measured from the model itself so they fit every
 * built-in avatar and most custom ones.
 */

const RED = '#b3262e'
const CREAM = '#f3ead9'
/** Half the width of the biggest head that wears a full cap, in metres. */
const LARGEST_HEAD = 0.24

function isUnder(node: THREE.Object3D | null, ancestor: THREE.Object3D): boolean {
  for (let current = node; current; current = current.parent) if (current === ancestor) return true
  return false
}

/** World positions of the vertices in the current pose, with whether the head bone moves them. */
function sampleVertices(root: THREE.Object3D, head: THREE.Bone): { head: THREE.Vector3[]; all: THREE.Vector3[] } {
  const result = { head: [] as THREE.Vector3[], all: [] as THREE.Vector3[] }
  root.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh
    if (!mesh.isMesh) return
    const count = mesh.geometry.getAttribute('position').count
    const step = Math.max(1, Math.floor(count / 12_000))
    const { skinIndex, skinWeight } = mesh.geometry.attributes
    const inHead = mesh.isSkinnedMesh ? mesh.skeleton.bones.map((bone) => isUnder(bone, head)) : []
    const rigidHead = !mesh.isSkinnedMesh && isUnder(mesh, head)
    for (let i = 0; i < count; i += step) {
      const point = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)
      result.all.push(point)
      let weight = rigidHead ? 1 : 0
      if (mesh.isSkinnedMesh) {
        for (let k = 0; k < 4; k++) if (inHead[skinIndex.getComponent(i, k)]) weight += skinWeight.getComponent(i, k)
      }
      if (weight > 0.5) result.head.push(point)
    }
  })
  return result
}

function ribbedRing(radius: number, tube: number, ribs: number): THREE.BufferGeometry {
  const geometry = new THREE.TorusGeometry(radius, tube, 14, 120)
  const position = geometry.getAttribute('position')
  const point = new THREE.Vector3()
  const centre = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    const angle = Math.atan2(point.y, point.x)
    centre.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
    point.sub(centre).multiplyScalar(1 + 0.07 * Math.cos(angle * ribs)).add(centre)
    position.setXYZ(i, point.x, point.y, point.z)
  }
  geometry.rotateX(Math.PI / 2)
  geometry.computeVertexNormals()
  return geometry
}

const wool = (color: string): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.95, envMapIntensity: 0.5, side: THREE.DoubleSide })

const AROUND = 96
const ROWS = 22

/** A closed-around surface from rows of points; `at` gives the point for an angle step and a row. */
function sheet(rows: number, at: (col: number, row: number) => THREE.Vector3): THREE.BufferGeometry {
  const positions: number[] = []
  const index: number[] = []
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col < AROUND; col++) positions.push(...at(col, row).toArray())
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < AROUND; col++) {
      const a = row * AROUND + col
      const next = row * AROUND + ((col + 1) % AROUND)
      index.push(a, a + AROUND, next, a + AROUND, next + AROUND, next)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

function ring(values: number[], reach: number, pick: (window: number[]) => number): number[] {
  return values.map((_, i) => {
    const window: number[] = []
    for (let k = -reach; k <= reach; k++) window.push(values[(i + k + values.length) % values.length])
    return pick(window)
  })
}
const average = (list: number[]): number => list.reduce((sum, value) => sum + value, 0) / list.length
const median = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1]

/**
 * How far the hair reaches in every direction, for points between two heights.
 * A single lock that sticks out is left out, so it cannot push the wool away.
 */
function outline(points: THREE.Vector3[], centre: THREE.Vector3, from: number, to: number, limit: number): number[] | null {
  const reach: number[] = new Array(AROUND).fill(0)
  for (const point of points) {
    if (point.y < from || point.y > to) continue
    const [x, z] = [point.x - centre.x, point.z - centre.z]
    const col = Math.round((Math.atan2(z, x) / (Math.PI * 2)) * AROUND + AROUND) % AROUND
    reach[col] = Math.max(reach[col], Math.hypot(x, z))
  }
  const wide = ring(reach, 3, (window) => Math.max(...window))
  const known = wide.filter((value) => value > 0)
  if (known.length < AROUND * 0.6) return null
  const usual = median(known)
  const filled = wide.map((value) => Math.min(value || usual, limit))
  const typical = ring(filled, 10, median)
  const trimmed = filled.map((value, i) => Math.min(value, typical[i] * 1.07))
  return ring(ring(trimmed, 4, average), 3, average)
}

/** The shape of the hair, for anything worn on the head. Heights are above the brim. */
interface HeadFit {
  /** Hair radius at the brim, by angle; the face is at a quarter turn. */
  edge: number[]
  /** A dome over the hair, from the brim to the top. */
  rows: { y: number; radii: number[] }[]
  girth: number
  crown: number
  domeHeight: number
  /** Put something modelled around the brim onto the head. */
  place: (part: THREE.Object3D) => void
}

const angleOf = (col: number): number => (col / AROUND) * Math.PI * 2
const around = (col: number, radius: number, y: number): THREE.Vector3 =>
  new THREE.Vector3(Math.cos(angleOf(col)) * radius, y, Math.sin(angleOf(col)) * radius)

function fitHead(points: THREE.Vector3[], headBase: THREE.Vector3): HeadFit | null {
  if (points.length < 20) return null
  const top = points.reduce((max, point) => Math.max(max, point.y), -Infinity)
  const height = top - headBase.y
  if (height < 0.08) return null

  // The brim sits above the eyebrows and dips towards the neck.
  const pivot = new THREE.Vector3(headBase.x, headBase.y + height * 0.59, headBase.z)
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.24)
  const back = tilt.clone().invert()
  const local = points.map((point) => point.clone().sub(pivot).applyQuaternion(back))
  const covered = local.filter((point) => point.y > 0)
  if (covered.length < 8) return null

  // The middle of the head, ignoring the few points that stick out furthest.
  const spread = (axis: 'x' | 'z'): { middle: number; half: number } => {
    const sorted = covered.map((point) => point[axis]).sort((a, b) => a - b)
    const [low, high] = [sorted[Math.floor(sorted.length * 0.03)], sorted[Math.floor(sorted.length * 0.97)]]
    return { middle: (low + high) / 2, half: (high - low) / 2 }
  }
  const [wide, deep] = [spread('x'), spread('z')]
  const puffs = wide.half > deep.half * 1.1
  const centre = new THREE.Vector3(puffs ? headBase.x - pivot.x : wide.middle, 0, deep.middle)
  // Hair tied up at the sides sticks out under the cap instead of stretching it.
  const limit = puffs ? deep.half * 1.08 : Infinity

  const crown = Math.max(...covered.map((point) => point.y))
  const band = crown * 0.2
  const edge = outline(local, centre, -band, band, limit)
  if (!edge) return null
  const girth = average(edge)
  const domeHeight = Math.max(crown * 1.07, girth * 1.05)

  // Each row is as wide as a full woollen dome, and wider where the hair needs it.
  const rows = Array.from({ length: ROWS + 1 }, (_, row) => {
    const t = (row / ROWS) * (Math.PI / 2)
    const y = Math.sin(t) * domeHeight
    const hair = !puffs && row < ROWS - 3 ? outline(local, centre, y - band * 0.6, y + band * 0.6, limit) : null
    return { y, radii: edge.map((r, i) => Math.max(r * Math.cos(t) ** 0.8, (hair?.[i] ?? 0) * 1.03)) }
  })
  for (let pass = 0; pass < 2; pass++) {
    for (let row = 1; row < ROWS - 1; row++) {
      rows[row].radii = rows[row].radii.map((r, i) =>
        Math.max(r, (rows[row - 1].radii[i] + rows[row + 1].radii[i]) / 2)
      )
    }
  }
  const place = (part: THREE.Object3D): void => {
    part.quaternion.copy(tilt)
    part.position.copy(new THREE.Vector3(centre.x, 0, centre.z).applyQuaternion(tilt).add(pivot))
    if (girth > LARGEST_HEAD) {
      // A robot's oversized head gets a small hat perched on top, so its face stays visible.
      part.scale.setScalar((LARGEST_HEAD * 0.62) / girth)
      part.quaternion.identity()
      part.position.set(headBase.x, top - 0.02, part.position.z)
    }
  }
  return { edge, rows, girth, crown, domeHeight, place }
}

function pompom(radius: number, color: string): THREE.Mesh {
  const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), wool(color))
  const position = pom.geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const fluff = 1 + 0.09 * Math.sin(x * 17) * Math.sin(y * 19) * Math.sin(z * 23)
    position.setXYZ(i, x * fluff, y * fluff, z * fluff)
  }
  pom.geometry.computeVertexNormals()
  pom.scale.setScalar(radius)
  return pom
}

function createCap({ edge, rows, girth, domeHeight }: HeadFit): THREE.Group {
  const cap = new THREE.Group()
  const dome = new THREE.Mesh(
    sheet(ROWS, (col, row) => {
      const { y, radii } = rows[row]
      const rib = 1 + 0.018 * Math.cos(angleOf(col) * 24) * Math.min(1, (radii[col] / girth) * 2)
      return around(col, radii[col] * rib + 0.002, y)
    }),
    wool(RED)
  )
  // The turned-up brim, and a lining that closes the cap against the head.
  const [thick, tall] = [girth * 0.1, girth * 0.25]
  const brim = new THREE.Mesh(
    sheet(16, (col, row) => {
      const a = (row / 16) * Math.PI * 2
      const rib = 1 + 0.09 * Math.cos(angleOf(col) * 48)
      return around(col, edge[col] + thick * 0.35 + Math.cos(a) * thick * rib, Math.sin(a) * tall)
    }),
    wool(CREAM)
  )
  const lining = new THREE.Mesh(
    sheet(4, (col, row) => around(col, edge[col] * (1 - row * 0.14), -tall * 0.75 + row * tall * 0.3)),
    wool('#8f1e25')
  )
  const pom = pompom(girth * 0.34, CREAM)
  pom.position.y = domeHeight + girth * 0.2
  cap.add(dome, brim, lining, pom)
  return cap
}

/** Paper cone with slanted stripes, for New Year. */
function createPartyHat({ rows, girth, crown }: HeadFit): THREE.Group {
  const picture = document.createElement('canvas')
  picture.width = picture.height = 256
  const paint = picture.getContext('2d')!
  paint.fillStyle = '#2a3fa8'
  paint.fillRect(0, 0, 256, 256)
  paint.fillStyle = '#f5c84b'
  for (let x = -256; x < 256; x += 64) {
    paint.beginPath()
    paint.moveTo(x, 256)
    paint.lineTo(x + 26, 256)
    paint.lineTo(x + 282, 0)
    paint.lineTo(x + 256, 0)
    paint.fill()
  }
  const stripes = new THREE.CanvasTexture(picture)
  stripes.colorSpace = THREE.SRGBColorSpace
  stripes.wrapS = THREE.RepeatWrapping
  const [radius, height] = [girth * 0.62, girth * 1.75]
  const hat = new THREE.Group()
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(radius, height, 64, 1, true),
    new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.45, side: THREE.DoubleSide })
  )
  cone.position.y = height / 2
  const trim = new THREE.Mesh(new THREE.TorusGeometry(radius, girth * 0.075, 12, 64), wool('#f5c84b'))
  trim.rotation.x = Math.PI / 2
  const pom = pompom(girth * 0.2, '#f5c84b')
  pom.position.y = height
  hat.add(cone, trim, pom)
  // The top of the head shows inside the cone, so it sits on the hair instead of floating over it.
  const seat = rows.find((row) => average(row.radii) < radius)?.y ?? crown
  hat.position.set(girth * 0.1, Math.min(seat, crown * 0.7), girth * 0.06)
  hat.rotation.set(0.1, 0, -0.16)
  const holder = new THREE.Group()
  holder.add(hat)
  return holder
}

/** A pleated fan standing out of the folds, in bands of colour from the middle outwards. */
function createFan(size: number, colors: string[]): THREE.Mesh {
  const [columns, rings] = [48, 18]
  const positions: number[] = []
  const tints: number[] = []
  const index: number[] = []
  const tint = new THREE.Color()
  for (let row = 0; row <= rings; row++) {
    const t = row / rings
    for (let col = 0; col <= columns; col++) {
      const angle = Math.PI * (0.14 + 0.72 * (col / columns))
      const reach = size * (0.12 + 0.88 * t)
      positions.push(Math.cos(angle) * reach, Math.sin(angle) * reach, (col % 2 ? 1 : -1) * size * 0.055 * t)
      tint.set(colors[Math.min(colors.length - 1, Math.floor(t * colors.length * 0.999))])
      tints.push(tint.r, tint.g, tint.b)
    }
  }
  const across = columns + 1
  for (let row = 0; row < rings; row++) {
    for (let col = 0; col < columns; col++) {
      const at = row * across + col
      index.push(at, at + 1, at + across, at + 1, at + across + 1, at + across)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const material = wool('#ffffff')
  material.vertexColors = true
  return new THREE.Mesh(geometry, material)
}

/** A pagdi: cloth wound round the head, each turn leaning the other way so the folds cross over the forehead. */
function createTurban({ edge, rows, girth, domeHeight }: HeadFit, cloth: string, fold: string, fan: string[]): THREE.Group {
  const radiusAt = (col: number, y: number): number => {
    const above = rows.findIndex((row) => row.y >= y)
    if (above <= 0) return above === 0 ? rows[0].radii[col] : 0
    const [low, high] = [rows[above - 1], rows[above]]
    const t = (y - low.y) / (high.y - low.y)
    return low.radii[col] + (high.radii[col] - low.radii[col]) * t
  }
  const turban = new THREE.Group()
  turban.add(
    new THREE.Mesh(
      sheet(ROWS, (col, row) => around(col, rows[row].radii[col] + girth * 0.03, rows[row].y)),
      wool(cloth)
    ),
    new THREE.Mesh(
      sheet(4, (col, row) => around(col, edge[col] * (1 - row * 0.14), -girth * 0.12 + row * girth * 0.07)),
      wool(fold)
    )
  )
  const turns = 9
  const [thick, tall] = [girth * 0.13, girth * 0.17]
  for (let turn = 0; turn < turns; turn++) {
    const t = turn / (turns - 1)
    const lean = (turn % 2 ? -1 : 1) * girth * 0.13
    const height = girth * 0.02 + t * domeHeight * 0.68
    turban.add(
      new THREE.Mesh(
        sheet(12, (col, row) => {
          const a = (row / 12) * Math.PI * 2
          const y = height + lean * Math.cos(angleOf(col))
          // The folds bulge most half way up.
          const out = radiusAt(col, Math.max(0, y)) + girth * (0.05 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.1)))
          return around(col, Math.max(0.01, out + Math.cos(a) * thick), y + Math.sin(a) * tall)
        }),
        wool(turn % 2 ? fold : cloth)
      )
    )
  }
  const plume = createFan(girth * 1.05, fan)
  plume.position.set(girth * 0.3, domeHeight * 0.86, girth * 0.1)
  plume.rotation.set(-0.12, 0, -0.28)
  turban.add(plume)
  return turban
}

/** Colour of the loop, then of the hanging end by row (14 rows). */
interface MufflerColors {
  loop: string
  end: [rows: number, color: string][]
}

function createMuffler(
  points: THREE.Vector3[],
  neck: THREE.Vector3,
  head: THREE.Vector3,
  colors: MufflerColors
): THREE.Group {
  const middle = neck.clone().lerp(head, 0.35)
  const around = points.filter(
    (point) =>
      Math.abs(point.y - middle.y) < 0.025 && Math.hypot(point.x - middle.x, point.z - middle.z) < 0.13
  )
  const box = around.length > 8 ? new THREE.Box3().setFromPoints(around) : null
  const radius = (from: number): number => Math.min(0.078, Math.max(0.056, from))
  const rx = radius(box ? (box.max.x - box.min.x) / 2 : 0.07)
  const rz = radius(box ? (box.max.z - box.min.z) / 2 : 0.07)
  const cz = box ? THREE.MathUtils.clamp((box.max.z + box.min.z) / 2, middle.z - 0.03, middle.z + 0.04) : middle.z

  const muffler = new THREE.Group()
  const loop = new THREE.Mesh(ribbedRing(1, 0.4, 40), wool(colors.loop))
  loop.scale.set(rx * 1.05, 0.105, rz * 1.12)
  loop.position.set(middle.x, middle.y - 0.005, cz)
  loop.rotation.x = 0.16
  muffler.add(loop)

  // One end hangs over the chest and follows its curve.
  const side = 0.045
  const startY = middle.y - 0.02
  const frontAt = (y: number): number => {
    let front = -Infinity
    for (const point of points) {
      if (Math.abs(point.y - y) < 0.02 && Math.abs(point.x - middle.x - side) < 0.05) front = Math.max(front, point.z)
    }
    return front
  }
  const rows = 14
  const length = 0.3
  let depth = cz + rz * 1.4
  const fronts = Array.from({ length: rows + 1 }, (_, row) => {
    const chest = frontAt(startY - (row / rows) * length) + 0.014
    // Cloth bends over the chest but never snaps back in to it.
    depth = row === 0 ? depth : Math.max(chest, depth - 0.006)
    return depth
  })
  const strip = (from: number, to: number, color: string): void => {
    const part = new THREE.BoxGeometry(0.075, 1, 0.018, 2, to - from, 1)
    const position = part.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      const row = Math.round(from + (0.5 - position.getY(i)) * (to - from))
      const y = startY - (row / rows) * length
      position.setXYZ(i, middle.x + side + position.getX(i), y, fronts[row] + position.getZ(i))
    }
    part.computeVertexNormals()
    muffler.add(new THREE.Mesh(part, wool(color)))
  }
  let from = 0
  for (const [count, color] of colors.end) {
    strip(from, from + count, color)
    from += count
  }
  return muffler
}

/** From the middle of the dhol to either skin, in metres. */
export const DHOL_HALF = 0.165

/** A dhol hung from the neck: a wooden barrel with a skin at each end and laced sides. */
function createDhol(points: THREE.Vector3[], belly: THREE.Vector3, neck: THREE.Vector3): THREE.Group {
  const dhol = new THREE.Group()
  const [half, middle, end] = [DHOL_HALF, 0.105, 0.085]
  const profile = Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * 2 - 1
    return new THREE.Vector2(end + (middle - end) * (1 - t * t), t * half)
  })
  const wood = new THREE.MeshStandardMaterial({ color: '#8a3b1c', roughness: 0.5 })
  const barrel = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), wood)
  dhol.add(barrel)
  const skin = new THREE.MeshStandardMaterial({ color: '#f1e4c8', roughness: 0.8 })
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(end * 1.02, end * 1.02, 0.008, 40), skin)
    head.position.y = side * half
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(end * 1.05, 0.009, 10, 40), wool('#e0a11b'))
    hoop.rotation.x = Math.PI / 2
    hoop.position.y = side * (half - 0.008)
    dhol.add(head, hoop)
  }
  const lace = new THREE.CatmullRomCurve3(
    Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2
      const y = (i % 2 ? 1 : -1) * (half - 0.02)
      return new THREE.Vector3(Math.cos(a) * (end + 0.008), y, Math.sin(a) * (end + 0.008))
    }),
    true,
    'catmullrom',
    0
  )
  const cord = new THREE.Mesh(new THREE.TubeGeometry(lace, 240, 0.0035, 6, true), wool('#f3ead9'))
  // The barrel is fatter in the middle than a straight cord, so let the cord follow it.
  const position = cord.geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const grow = 1 + ((middle - end) * (1 - (y / half) ** 2)) / Math.hypot(x, z)
    position.setXYZ(i, x * grow, y, z * grow)
  }
  dhol.add(cord)
  dhol.rotation.z = Math.PI / 2 - 0.16
  dhol.name = 'dhol'

  let front = belly.z
  for (const point of points) {
    if (Math.abs(point.y - belly.y) < 0.09 && Math.abs(point.x - belly.x) < 0.12) front = Math.max(front, point.z)
  }
  const centre = new THREE.Vector3(belly.x, belly.y, front + middle + 0.012)
  const holder = new THREE.Group()
  dhol.position.copy(centre)
  holder.add(dhol)

  // Straps from both ends up over the shoulders, in front of the chest.
  for (const side of [-1, 1]) {
    const chestY = (belly.y + neck.y) / 2 + 0.06
    let chest = neck.z
    for (const point of points) {
      if (Math.abs(point.y - chestY) < 0.04 && Math.abs(point.x - belly.x - side * 0.08) < 0.04) chest = Math.max(chest, point.z)
    }
    const strap = new THREE.CatmullRomCurve3([
      new THREE.Vector3(centre.x + side * 0.12, centre.y + side * 0.02 + 0.095, centre.z - 0.02),
      new THREE.Vector3(centre.x + side * 0.1, chestY, chest + 0.02),
      new THREE.Vector3(neck.x + side * 0.075, neck.y - 0.02, neck.z + 0.07),
      new THREE.Vector3(neck.x + side * 0.07, neck.y + 0.015, neck.z)
    ])
    holder.add(new THREE.Mesh(new THREE.TubeGeometry(strap, 40, 0.009, 8), wool('#e0a11b')))
  }
  return holder
}

export type Look = 'winter' | Exclude<FestivalTheme, 'christmas' | 'holi'>

/** What the avatar wears today. At Christmas Santa does the rounds, so it is the plain winter look. */
export function lookFor({ winter, festival }: Season): Look | null {
  // Nobody wears good clothes to Holi.
  if (festival === 'holi') return null
  if (festival && festival !== 'christmas') return festival
  return winter ? 'winter' : null
}

const WOOLLEN: MufflerColors = { loop: RED, end: [[9, RED], [1, CREAM], [1, RED], [1, CREAM], [2, RED]] }
/** None on Independence Day: it is August. */
const MUFFLERS: Partial<Record<Look, MufflerColors>> = {
  winter: WOOLLEN,
  sankranti: WOOLLEN,
  'new-year': { loop: '#24357f', end: [[9, '#24357f'], [1, '#f5c84b'], [1, '#24357f'], [1, '#f5c84b'], [2, '#24357f']] },
  lohri: { loop: '#8c1c2b', end: [[8, '#8c1c2b'], [2, '#e8ab2e'], [2, '#1f7a4d'], [2, '#e8ab2e']] },
  'republic-day': { loop: '#f58220', end: [[5, '#f58220'], [5, '#ffffff'], [4, '#138808']] }
}

/** The model in its rest pose, measured once so clothes can be changed at any time later. */
export interface Fitting {
  head: THREE.Bone
  headRest: THREE.Matrix4
  chest: THREE.Object3D | null
  chestRest: THREE.Matrix4
  belly: THREE.Object3D | null
  bellyRest: THREE.Matrix4
  points: { head: THREE.Vector3[]; all: THREE.Vector3[] }
  hipsAt: THREE.Vector3
  /** From the middle to a shoulder joint. */
  shoulder: number
  headAt: THREE.Vector3
  neckAt: THREE.Vector3
  fit: HeadFit | null
}

function shoulderWidth(model: THREE.Object3D): number {
  const [left, right] = ['LeftArm', 'RightArm'].map((name) => boneNamed(model, [name])?.getWorldPosition(new THREE.Vector3()).x)
  return left !== undefined && right !== undefined ? Math.abs(left - right) / 2 : 0
}

/** Call this while the model is still in its rest pose. */
export function measureModel(model: THREE.Object3D): Fitting | null {
  const head = boneNamed(model, ['Head'])
  if (!head) return null
  // Not updateWorldMatrix(): only this one refreshes the matrices skinned vertices need.
  model.updateMatrixWorld(true)
  const neck = boneNamed(model, ['Neck'])
  const chest = neck ? (neck.parent ?? neck) : null
  const belly = boneNamed(model, ['Spine', 'Abdomen', 'Torso'])
  const points = sampleVertices(model, head)
  const headAt = head.getWorldPosition(new THREE.Vector3())
  return {
    head,
    headRest: head.matrixWorld.clone(),
    chest,
    chestRest: chest?.matrixWorld.clone() ?? new THREE.Matrix4(),
    belly,
    bellyRest: belly?.matrixWorld.clone() ?? new THREE.Matrix4(),
    points,
    hipsAt: boneNamed(model, ['Hips'])?.getWorldPosition(new THREE.Vector3()) ?? headAt,
    shoulder: shoulderWidth(model),
    headAt,
    neckAt: neck?.getWorldPosition(new THREE.Vector3()) ?? headAt,
    fit: fitHead(points.head, headAt)
  }
}

export interface Outfit {
  /** Height of the highest part above the floor, in metres. */
  top: number
  /** Something for the left hand. */
  held: HeldProp | null
  /** The drum hanging in front, for both hands. */
  drum: THREE.Object3D | null
  bag: WornBag | null
  /** A bag carried by its handle instead. */
  carried: THREE.Object3D | null
  remove: () => void
}

export interface HeldProp {
  object: THREE.Object3D
  /** Moves cloth and paper; `time` in seconds. */
  move: (time: number) => void
  /** How far it reaches above the fist, in metres. */
  top: number
  /** How much further up the fist can hold it. */
  slide?: number
}

/** `goingHome` adds the laptop bag, and leaves out what would be in its way. */
export function dress(fitting: Fitting, look: Look | null, goingHome: boolean): Outfit {
  const { fit, points, headAt, neckAt } = fitting
  const parts: THREE.Object3D[] = []
  const wear = (part: THREE.Object3D, bone: THREE.Object3D, rest: THREE.Matrix4): void => {
    part.traverse((node) => {
      node.frustumCulled = false
    })
    // Made to measure in the rest pose; from here the bone carries it.
    part.updateMatrix()
    part.applyMatrix4(rest.clone().invert())
    bone.add(part)
    parts.push(part)
  }

  const tricolour = look === 'republic-day' || look === 'independence-day'
  let top = 0
  let drum: THREE.Object3D | null = null
  if (fit && look) {
    const hat =
      look === 'new-year'
        ? createPartyHat(fit)
        : look === 'lohri'
          ? createTurban(fit, '#d98a16', '#c97a10', ['#8c1c2b', '#8c1c2b', '#e8ab2e', '#8c1c2b', '#e8ab2e'])
          : look === 'diwali'
            ? createTurban(fit, '#a51c3a', '#8f1531', ['#e8ab2e', '#e8ab2e', '#a51c3a', '#e8ab2e', '#f3d27a'])
          : tricolour
            ? createTurban(fit, '#f58220', '#e67412', ['#0b7a05', '#ffffff', '#f06a00'])
            : createCap(fit)
    fit.place(hat)
    top = new THREE.Box3().setFromObject(hat).max.y
    wear(hat, fitting.head, fitting.headRest)
  }
  const muffler = look && MUFFLERS[look]
  if (fitting.chest && muffler) wear(createMuffler(points.all, neckAt, headAt, muffler), fitting.chest, fitting.chestRest)
  const worn =
    goingHome && fitting.chest && fitting.shoulder > 0
      ? wearBag({ points: points.all, neck: neckAt, hips: fitting.hipsAt, shoulder: fitting.shoulder, clothes: muffler ? 0.022 : 0 })
      : null
  if (worn) wear(worn.worn, fitting.chest!, fitting.chestRest)
  if (look === 'lohri' && fitting.belly && !goingHome) {
    const belly = new THREE.Vector3().setFromMatrixPosition(fitting.bellyRest)
    const dhol = createDhol(points.all, belly, neckAt)
    drum = dhol.getObjectByName('dhol') ?? null
    wear(dhol, fitting.belly, fitting.bellyRest)
  }
  return {
    top,
    drum,
    bag: worn,
    carried: goingHome && !worn ? carryBag() : null,
    held: goingHome ? null : tricolour ? createFlag() : look === 'sankranti' ? createKite() : look === 'diwali' ? createSparkler() : null,
    remove: () => {
      for (const part of parts) {
        part.removeFromParent()
        part.traverse((node) => (node as THREE.Mesh).geometry?.dispose())
      }
    }
  }
}
