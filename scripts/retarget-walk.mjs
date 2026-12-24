/**
 * Give an avatar the walk of another one. Both need Mixamo bone names.
 *
 *   node scripts/retarget-walk.mjs <from.glb> <clip> <to.glb> [turn] [arms]
 *
 * `turn` is the avatar's facingRotationY in degrees (src/shared/avatars.ts); `arms` moves the
 * arms away from a wide body, in degrees. The clip named "walking" in <to.glb> is replaced;
 * its other clips, its mesh and its textures stay as they are.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const [from, clipName, to, turn = '0', arms = '0'] = process.argv.slice(2)
const FPS = 30
globalThis.self = globalThis

const clean = (name) => name.replace(/^mixamorig\d*[:_]?/i, '').replace(/^.*:/, '')

function readGlb(path) {
  const file = readFileSync(path)
  const length = file.readUInt32LE(12)
  return { json: JSON.parse(file.subarray(20, 20 + length).toString()), bin: file.subarray(28 + length) }
}

function writeGlb(json, bin) {
  let text = JSON.stringify(json)
  while (Buffer.byteLength(text) % 4) text += ' '
  const body = Buffer.from(text)
  const head = Buffer.alloc(20)
  head.write('glTF', 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + body.length + bin.length, 8)
  head.writeUInt32LE(body.length, 12)
  head.write('JSON', 16)
  const mark = Buffer.alloc(8)
  mark.writeUInt32LE(bin.length, 0)
  mark.write('BIN\0', 4)
  return Buffer.concat([head, body, mark, bin])
}

/** Only the skeleton and the clips: Node has no images. */
async function load(path, degrees) {
  const { json, bin } = readGlb(path)
  const bare = { ...json, images: undefined, textures: undefined, samplers: undefined }
  bare.materials = json.materials?.map(({ name }) => ({ name }))
  bare.extensionsUsed = bare.extensionsRequired = undefined
  const file = writeGlb(bare, bin)
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '')
  const root = new THREE.Group()
  root.add(gltf.scene)
  gltf.scene.rotation.y += THREE.MathUtils.degToRad(degrees)
  const bones = new Map()
  let mesh = null
  gltf.scene.traverse((node) => {
    if (node.isBone && !bones.has(clean(node.name))) bones.set(clean(node.name), node)
    if (node.isSkinnedMesh) mesh ??= node
  })
  root.updateMatrixWorld(true)
  // The T-pose the mesh was bound in, whatever pose the file was saved in.
  mesh.skeleton.pose()
  root.updateMatrixWorld(true)
  const at = (name) => bones.get(name).getWorldPosition(new THREE.Vector3())
  // Some files bind the mesh lying down or in other units: stand it up, facing the camera.
  const up = at('Head').sub(at('Hips')).normalize()
  const left = at('LeftArm').sub(at('RightArm')).normalize()
  const front = left.clone().cross(up).normalize()
  const upright = new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(front), up, front))
    .invert()
  const rest = new Map()
  for (const [name, bone] of bones) {
    rest.set(name, {
      q: bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(upright),
      p: at(name).applyQuaternion(upright)
    })
  }
  return { root, scene: gltf.scene, bones, rest, clips: gltf.animations }
}

const source = await load(from, 0)
const target = await load(to, Number(turn))
const spread = THREE.MathUtils.degToRad(Number(arms))

/** The bone each limb bone points at. */
const LIMB = {}
for (const side of ['Left', 'Right']) {
  LIMB[`${side}Arm`] = `${side}ForeArm`
  LIMB[`${side}ForeArm`] = `${side}Hand`
  LIMB[`${side}UpLeg`] = `${side}Leg`
  LIMB[`${side}Leg`] = `${side}Foot`
}
const direction = (rest, bone) => rest.get(LIMB[bone]).p.clone().sub(rest.get(bone).p).normalize()
// Bind poses differ a little (T-pose against A-pose); line the limbs up first.
const align = new Map(
  Object.keys(LIMB).map((bone) => [
    bone,
    new THREE.Quaternion().setFromUnitVectors(direction(target.rest, bone), direction(source.rest, bone))
  ])
)
for (const bone of ['LeftArm', 'RightArm', 'LeftUpLeg']) {
  console.log(bone, 'source', direction(source.rest, bone).toArray().map((n) => n.toFixed(2)).join(' '), '| target', direction(target.rest, bone).toArray().map((n) => n.toFixed(2)).join(' '))
}


const walk = source.clips.find((clip) => clip.name === clipName)
const mixer = new THREE.AnimationMixer(source.scene)
mixer.clipAction(walk).play()

// Everything the walk does not move stays as it is in the idle clip.
const idle = target.clips.find((clip) => clip.name.toLowerCase().includes('idle'))
const idleMixer = new THREE.AnimationMixer(target.scene)
idleMixer.clipAction(idle).play()
idleMixer.setTime(0)
target.root.updateMatrixWorld(true)
const FEET = ['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase']
const height = (avatar, name) => avatar.bones.get(name).getWorldPosition(new THREE.Vector3()).y
const legLength = ({ bones }) => {
  const [hip, knee, foot] = ['LeftUpLeg', 'LeftLeg', 'LeftFoot'].map((name) => bones.get(name).getWorldPosition(new THREE.Vector3()))
  return hip.distanceTo(knee) + knee.distanceTo(foot)
}
const ground = Object.fromEntries(FEET.map((name) => [name, height(target, name)]))
const hips = target.bones.get('Hips')
const hipsHome = hips.getWorldPosition(new THREE.Vector3())
const still = new Map([...target.bones].map(([name, bone]) => [name, { p: bone.position.clone(), q: bone.quaternion.clone(), s: bone.scale.clone() }]))
const moving = [...target.bones.keys()].filter((name) => source.bones.has(name) && !/Hand.+\d|Eye|_End/.test(name))

const frames = Math.round(walk.duration * FPS)
mixer.setTime(0)
source.root.updateMatrixWorld(true)
const scale = legLength(target) / legLength(source)
const times = Array.from({ length: frames + 1 }, (_, i) => (i / frames) * walk.duration)
const sampled = times.map((time, i) => {
  mixer.setTime(i === frames ? 0 : time)
  source.root.updateMatrixWorld(true)
  const turns = new Map(moving.map((name) => [name, source.bones.get(name).getWorldQuaternion(new THREE.Quaternion())]))
  return { turns, feet: FEET.map((name) => height(source, name) * scale), hips: source.bones.get('Hips').getWorldPosition(new THREE.Vector3()) }
})
// How far each point of the foot is above the lowest it gets.
const lows = FEET.map((_, i) => Math.min(...sampled.map((item) => item.feet[i])))
for (const item of sampled) item.lift = Math.min(...item.feet.map((y, i) => y - lows[i]))
const middle = sampled.slice(0, frames).reduce((sum, item) => sum.add(item.hips), new THREE.Vector3()).divideScalar(frames)

const rotations = new Map(moving.map((name) => [name, []]))
const hipsTrack = []
const parentTurn = new THREE.Quaternion()
let previous = new Map()
for (const frame of sampled) {
  hips.position.copy(still.get('Hips').p)
  // Parents come before children in the file.
  target.scene.traverse((bone) => {
    const name = clean(bone.name)
    if (!bone.isBone || !rotations.has(name) || target.bones.get(name) !== bone) return
    const world = frame.turns
      .get(name)
      .clone()
      .multiply(source.rest.get(name).q.clone().invert())
    if (align.has(name)) world.multiply(align.get(name))
    world.multiply(target.rest.get(name).q)
    if (spread && /^(Left|Right)Arm$/.test(name)) {
      world.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), name.startsWith('Left') ? spread : -spread))
    }
    bone.parent.updateWorldMatrix(true, false)
    bone.parent.getWorldQuaternion(parentTurn)
    bone.quaternion.copy(parentTurn.invert().multiply(world))
    // Neighbouring keys on the same side of the sphere, so they blend the short way.
    if (previous.get(name)?.dot(bone.quaternion) < 0) bone.quaternion.set(...bone.quaternion.toArray().map((n) => -n))
    previous.set(name, bone.quaternion.clone())
    rotations.get(name).push(...bone.quaternion.toArray())
    bone.updateMatrixWorld(true)
  })
  // Sway like the source, and stand on the same floor as the idle clip.
  target.root.updateMatrixWorld(true)
  const lowest = Math.min(...FEET.map((name) => height(target, name) - ground[name]))
  const now = hips.getWorldPosition(new THREE.Vector3())
  const place = hipsHome.clone()
  place.x += (frame.hips.x - middle.x) * scale
  place.z += (frame.hips.z - middle.z) * scale
  place.y = now.y - lowest + frame.lift
  hipsTrack.push(...hips.parent.worldToLocal(place).toArray())
}

/* Write the clip back, next to the data that is already there. */
const { json, bin } = readGlb(to)
const parts = [bin]
let size = bin.length
const accessor = (values, type) => {
  const data = Buffer.from(new Float32Array(values).buffer)
  json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.length })
  parts.push(data)
  size += data.length
  const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type]
  const entry = { bufferView: json.bufferViews.length - 1, componentType: 5126, count: values.length / width, type }
  if (type === 'SCALAR') Object.assign(entry, { min: [values[0]], max: [values.at(-1)] })
  json.accessors.push(entry)
  return json.accessors.length - 1
}
const input = accessor(times, 'SCALAR')
const constant = accessor([0, walk.duration], 'SCALAR')
const clip = json.animations.find((item) => item.name.toLowerCase().includes('walk'))
const samplers = []
const channels = []
const track = (node, path, inputs, values, type) => {
  samplers.push({ input: inputs, output: accessor(values, type), interpolation: 'LINEAR' })
  channels.push({ sampler: samplers.length - 1, target: { node, path } })
}
json.nodes.forEach((node, index) => {
  const name = clean(node.name ?? '')
  const home = still.get(name)
  if (!home || !clip.channels.some((channel) => channel.target.node === index)) return
  const twice = (value) => [...value.toArray(), ...value.toArray()]
  if (rotations.has(name)) track(index, 'rotation', input, rotations.get(name), 'VEC4')
  else track(index, 'rotation', constant, twice(home.q), 'VEC4')
  if (name === 'Hips') track(index, 'translation', input, hipsTrack, 'VEC3')
  else track(index, 'translation', constant, twice(home.p), 'VEC3')
  track(index, 'scale', constant, twice(home.s), 'VEC3')
})
Object.assign(clip, { samplers, channels })
json.buffers[0].byteLength = size
writeFileSync(to, writeGlb(json, Buffer.concat(parts)))
console.log(`${to}: ${frames + 1} frames, ${rotations.size} bones`)
