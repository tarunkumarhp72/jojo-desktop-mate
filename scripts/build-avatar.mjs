// Builds src/renderer/public/models/character.glb from the Mixamo exports in
// new-avatar-content/: one mesh + skeleton, the texture embedded, and every
// animation renamed so the app can match it to an avatar state.
//
//   npm run build:avatar
//
// Walking/Running clips are exported with root motion (the hips travel
// forward); that is flattened so the character walks in place inside its window.
import { NodeIO } from '@gltf-transform/core'
import { existsSync, readFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'new-avatar-content', 'glb')
const outFile = process.argv[2]
  ? join(root, process.argv[2])
  : join(root, 'src', 'renderer', 'public', 'models', 'character.glb')

const BASE = 'Breathing Idle.glb'
const CLIPS = [
  { file: 'Breathing Idle.glb', name: 'Idle', sourceAnimation: 'Breathing Idle' },
  { file: 'Walking.glb', name: 'Walking', inPlace: true, sourceAnimation: 'Walking' },
  { file: 'Running.glb', name: 'Running', inPlace: true, sourceAnimation: 'Running' },
  // Blender-authored additions; `blender -b -P scripts/blender/build_all_avatars.py -- boy-casual`
  // emits BlenderExtras (mocap-retargeted drink/stretch/stand/posture/eye break).
  { file: 'BlenderExtras.glb', name: 'Drinking Pickup', sourceAnimation: 'drinking_pickup' },
  { file: 'BlenderExtras.glb', name: 'Stretching', sourceAnimation: 'stretching' },
  { file: 'BlenderExtras.glb', name: 'Standing', sourceAnimation: 'standing' },
  { file: 'BlenderExtras.glb', name: 'Marching', sourceAnimation: 'marching' },
  { file: 'BlenderExtras.glb', name: 'Sitting', sourceAnimation: 'sitting' },
  { file: 'BlenderExtras.glb', name: 'Talking', sourceAnimation: 'talking' },
  { file: 'BlenderExtras.glb', name: 'Happy', sourceAnimation: 'happy' },
  { file: 'BlenderExtras.glb', name: 'Thinking', sourceAnimation: 'thinking' },
  { file: 'BlenderExtras.glb', name: 'Waving', sourceAnimation: 'waving' }
]
// Hips local axis that carries forward travel (the armature is Z-up, rotated +90° on X).
const FORWARD_AXIS = 1

const io = new NodeIO()
const doc = await io.read(join(srcDir, BASE))
const root0 = doc.getRoot()
const buffer = root0.listBuffers()[0]
const nodesByName = new Map(root0.listNodes().map((n) => [n.getName(), n]))

for (const anim of root0.listAnimations()) anim.dispose()

for (const clip of CLIPS) {
  const src = await io.read(join(srcDir, clip.file))
  const srcAnimations = src.getRoot().listAnimations()
  const wanted = clip.sourceAnimation?.toLowerCase()
  const srcAnim =
    srcAnimations.find((candidate) => candidate.getName().toLowerCase() === wanted) ??
    srcAnimations.find((candidate) => candidate.getName().toLowerCase().includes(wanted ?? '')) ??
    (srcAnimations.length === 1 ? srcAnimations[0] : null)
  if (!srcAnim) {
    throw new Error(
      `${clip.file} has no animation ${clip.sourceAnimation ?? ''}; found: ${srcAnimations
        .map((candidate) => candidate.getName())
        .join(', ')}`
    )
  }

  const anim = doc.createAnimation(clip.name)
  const copied = new Map()
  const copy = (acc) => {
    if (copied.has(acc)) return copied.get(acc)
    const next = doc
      .createAccessor()
      .setType(acc.getType())
      .setArray(acc.getArray().slice())
      .setBuffer(buffer)
    copied.set(acc, next)
    return next
  }

  for (const channel of srcAnim.listChannels()) {
    const target = nodesByName.get(channel.getTargetNode()?.getName())
    if (!target) continue
    const sampler = channel.getSampler()
    const output = copy(sampler.getOutput())

    if (clip.inPlace && target.getName() === 'mixamorig:Hips' && channel.getTargetPath() === 'translation') {
      const values = output.getArray()
      const start = values[FORWARD_AXIS]
      for (let i = FORWARD_AXIS; i < values.length; i += 3) values[i] = start
      output.setArray(values)
    }

    const s = doc
      .createAnimationSampler()
      .setInput(copy(sampler.getInput()))
      .setOutput(output)
      .setInterpolation(sampler.getInterpolation())
    anim.addSampler(s)
    anim.addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(channel.getTargetPath()).setSampler(s))
  }
  console.log(`  + ${clip.name.padEnd(8)} ${srcAnim.listChannels().length} channels from ${clip.file}`)
}

// Embed the texture (prefer the smaller JPEG if present).
const jpg = join(root, 'new-avatar-content', 'Texture.jpg')
const png = join(root, 'new-avatar-content', 'Texture.png')
const texPath = existsSync(jpg) ? jpg : png
const texture = doc
  .createTexture('Body')
  .setImage(new Uint8Array(readFileSync(texPath)))
  .setMimeType(texPath.endsWith('.jpg') ? 'image/jpeg' : 'image/png')

for (const material of root0.listMaterials()) {
  material
    .setName('Body')
    .setBaseColorFactor([1, 1, 1, 1])
    .setBaseColorTexture(texture)
    .setMetallicFactor(0)
    .setRoughnessFactor(0.85)
    .setDoubleSided(false)
}

// Drop accessors left behind by the removed original animation.
for (const acc of root0.listAccessors()) {
  if (acc.listParents().length <= 1) acc.dispose()
}

mkdirSync(dirname(outFile), { recursive: true })
await io.write(outFile, doc)
console.log(`Wrote ${outFile}`)
