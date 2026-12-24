import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { getSettings } from './db'

/** The user's own model, chosen in an earlier version of jojo. */
export async function loadModelBytes(): Promise<{ name: string; buffer: ArrayBuffer } | null> {
  const settings = getSettings()
  if (settings.modelSource !== 'file' || !settings.modelPath) return null
  if (!existsSync(settings.modelPath)) return null

  const file = await readFile(settings.modelPath)
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
  return { name: basename(settings.modelPath), buffer }
}
