/**
 * Give an avatar every clip of another one, measured anew for its own body. Both need Mixamo bone names.
 *
 *   node scripts/retarget-clips.mjs <from.glb> <to.glb> <out.glb> [arms]
 *
 * `arms` keeps hanging arms away from wide clothes, in degrees. All clips of <to.glb> are replaced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const [from, to, out, arms = '0'] = process.argv.slice(2)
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
  const saved = [...bones.values()].map((bone) => [bone, bone.position.clone(), bone.quaternion.clone(), bone.scale.clone()])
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
  // Clips do not repeat every scale, so the bones go back to what the file has.
  for (const [bone, position, quaternion, scale] of saved) {
    bone.position.copy(position)
    bone.quaternion.copy(quaternion)
    bone.scale.copy(scale)
  }
  root.updateMatrixWorld(true)
  return { root, scene: gltf.scene, bones, rest, clips: gltf.animations }
}

const source = await load(from, 0)
const target = await load(to, 0)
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


const FEET = ['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase']
const height = (avatar, name) => avatar.bones.get(name).getWorldPosition(new THREE.Vector3()).y
const legLength = ({ bones }) => {
  const [hip, knee, foot] = ['LeftUpLeg', 'LeftLeg', 'LeftFoot'].map((name) => bones.get(name).getWorldPosition(new THREE.Vector3()))
  return hip.distanceTo(knee) + knee.distanceTo(foot)
}
target.root.updateMatrixWorld(true)
const ground = Object.fromEntries(FEET.map((name) => [name, height(target, name)]))
const hips = target.bones.get('Hips')
const hipsHome = hips.getWorldPosition(new THREE.Vector3())
const hipsPlace = hips.position.clone()
const moving = [...target.bones.keys()].filter((name) => source.bones.has(name) && !/Eye|_End|4$/.test(name))
// Where the source stands: the start of its idle clip. Its bind pose can be in other units.
const standing = new THREE.AnimationMixer(source.scene)
standing.clipAction(source.clips.find((clip) => /idle/i.test(clip.name))).play()
standing.setTime(0)
source.root.updateMatrixWorld(true)
const scale = legLength(target) / legLength(source)
const floor = Object.fromEntries(FEET.map((name) => [name, height(source, name)]))
const start = source.bones.get('Hips').getWorldPosition(new THREE.Vector3())
standing.stopAllAction()

const UP = new THREE.Vector3(0, 1, 0)
/** Keep only the turn to the left or right. */
const flat = (turn) => {
  const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(turn)
  return new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(ahead.x, ahead.z))
}

/* Work out every clip, frame by frame. */
const made = source.clips.map((clip) => {
  const mixer = new THREE.AnimationMixer(source.scene)
  mixer.clipAction(clip).play()
  const frames = Math.max(1, Math.round(clip.duration * FPS))
  const times = Array.from({ length: frames + 1 }, (_, i) => (i / frames) * clip.duration)
  const rotations = new Map(moving.map((name) => [name, []]))
  const hipsTrack = []
  const previous = new Map()
  // Someone who is not going anywhere has both soles on the floor.
  const planted = !/walk|march/i.test(clip.name)
  const parentTurn = new THREE.Quaternion()
  for (const time of times) {
    mixer.setTime(Math.min(time, clip.duration - 1e-4))
    source.root.updateMatrixWorld(true)
    const turns = new Map(moving.map((name) => [name, source.bones.get(name).getWorldQuaternion(new THREE.Quaternion())]))
    hips.position.copy(hipsPlace)
    // Parents come before children in the file.
    target.scene.traverse((bone) => {
      const name = clean(bone.name)
      if (!bone.isBone || !rotations.has(name) || target.bones.get(name) !== bone) return
      const world = turns.get(name).clone().multiply(source.rest.get(name).q.clone().invert())
      if (planted && /Foot$/.test(name)) world.copy(flat(world))
      if (planted && /ToeBase$/.test(name)) world.copy(flat(turns.get(name.replace('ToeBase', 'Foot')).clone().multiply(source.rest.get(name.replace('ToeBase', 'Foot')).q.clone().invert())))
      if (align.has(name)) world.multiply(align.get(name))
      world.multiply(target.rest.get(name).q)
      if (/^(Left|Right)Arm$/.test(name)) {
        // Hanging arms stay clear of the jacket; raised ones are left alone.
        const down = turns.get(name).clone().multiply(source.rest.get(name).q.clone().invert())
        const way = direction(source.rest, name).applyQuaternion(down)
        const share = THREE.MathUtils.smoothstep(-way.y, 0.55, 0.95)
        const angle = name.startsWith('Left') ? spread : -spread
        world.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle * share))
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
    // Sway like the source, with the lower foot on the floor unless the source has both in the air.
    target.root.updateMatrixWorld(true)
    const lowest = Math.min(...FEET.map((name) => height(target, name) - ground[name]))
    const lift = Math.max(0, Math.min(...FEET.map((name) => (height(source, name) - floor[name]) * scale)))
    const now = hips.getWorldPosition(new THREE.Vector3())
    const from = source.bones.get('Hips').getWorldPosition(new THREE.Vector3()).sub(start)
    const place = new THREE.Vector3(hipsHome.x + from.x * scale, now.y - lowest + lift, hipsHome.z + from.z * scale)
    hipsTrack.push(...hips.parent.worldToLocal(place).toArray())
  }
  mixer.stopAllAction()
  return { name: clip.name, times, rotations, hipsTrack }
})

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
const nodeOf = new Map(json.nodes.map((node, index) => [clean(node.name ?? ''), index]))
json.animations = made.map(({ name, times, rotations, hipsTrack }) => {
  const input = accessor(times, 'SCALAR')
  const samplers = []
  const channels = []
  const track = (bone, path, values, type) => {
    samplers.push({ input, output: accessor(values, type), interpolation: 'LINEAR' })
    channels.push({ sampler: samplers.length - 1, target: { node: nodeOf.get(bone), path } })
  }
  for (const [bone, values] of rotations) track(bone, 'rotation', values, 'VEC4')
  track('Hips', 'translation', hipsTrack, 'VEC3')
  return { name, samplers, channels }
})
json.buffers[0].byteLength = size
writeFileSync(out, writeGlb(json, Buffer.concat(parts)))
console.log(made.map(({ name, times }) => `${name} ${times.length}`).join(', '), '| scale', scale.toFixed(2), '|', size, 'bytes')
