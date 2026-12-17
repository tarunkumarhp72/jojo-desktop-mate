// Puts the app's own Girl model in public/. Her bundled walk drags stiff legs along the
// floor, so it is replaced with Casual Boy's walk, retargeted to her skeleton (girl-walk.json).
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const path = (p) => fileURLToPath(new URL(p, import.meta.url))
const walk = JSON.parse(readFileSync(path('girl-walk.json'), 'utf8'))

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(path('../../src/renderer/public/models/character.glb'))
const root = doc.getRoot()
const buffer = root.listBuffers()[0]

root.listAnimations().find((animation) => animation.getName() === 'walking').dispose()
const clip = doc.createAnimation('walking')
const accessor = (type, values) =>
  doc.createAccessor().setType(type).setArray(new Float32Array(values)).setBuffer(buffer)
const times = accessor('SCALAR', walk.times)
const track = (node, property, type, values) => {
  const sampler = doc.createAnimationSampler().setInput(times).setOutput(accessor(type, values))
  clip.addSampler(sampler).addChannel(
    doc.createAnimationChannel().setTargetNode(node).setTargetPath(property).setSampler(sampler)
  )
}

const bones = new Map(
  root.listSkins().flatMap((skin) => skin.listJoints()).map((node) => [node.getName().replace(/^mixamorig\d*:?/, ''), node])
)
for (const [name, values] of Object.entries(walk.rotations)) track(bones.get(name), 'rotation', 'VEC4', values)
track(bones.get('Hips'), 'translation', 'VEC3', walk.hips)

mkdirSync(path('../public/models'), { recursive: true })
await io.write(path('../public/models/character.glb'), doc)
