// Puts the app's own Girl model in public/.
import { cpSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = (p) => fileURLToPath(new URL(p, import.meta.url))
cpSync(path('../../src/renderer/public/models/character.glb'), path('../public/models/character.glb'))
