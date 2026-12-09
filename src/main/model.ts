import { BrowserWindow, app, dialog } from 'electron'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { AppSettings, ModelInfo } from '@shared/types'
import { getSettings, updateSettings } from './db'

/** Where a bundled model lives inside the renderer bundle. */
export const BUNDLED_MODEL_URL = './models/character.glb'

function currentInfo(error?: string): ModelInfo {
  const settings = getSettings()
  const name =
    settings.modelSource === 'procedural'
      ? 'Demo human (procedural)'
      : settings.modelSource === 'bundled'
        ? 'Bundled character.glb'
        : settings.modelPath
          ? basename(settings.modelPath)
          : 'No model selected'

  return { name, source: settings.modelSource, clipNames: [], error }
}

function broadcast(info: ModelInfo): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('model:changed', info)
  }
}

function setSource(patch: Partial<AppSettings>): ModelInfo {
  updateSettings(patch)
  const info = currentInfo()
  broadcast(info)
  return info
}

export function modelInfo(): ModelInfo {
  return currentInfo()
}

export async function pickModelFile(): Promise<ModelInfo | null> {
  const settings = getSettings()
  const result = await dialog.showOpenDialog({
    title: 'Choose a character model',
    defaultPath: settings.modelPath ?? app.getPath('documents'),
    filters: [{ name: 'glTF binary', extensions: ['glb'] }],
    properties: ['openFile']
  })
  if (result.canceled || result.filePaths.length === 0) return null
  const filePath = result.filePaths[0]
  return setSource({ modelSource: 'file', modelPath: filePath })
}

export function useBundled(): ModelInfo {
  return setSource({ modelSource: 'bundled', modelPath: null })
}

export function useProcedural(): ModelInfo {
  return setSource({ modelSource: 'procedural', modelPath: null })
}

export function bundledModelExists(): boolean {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'app.asar', 'out/renderer/models/character.glb')]
    : [join(app.getAppPath(), 'src/renderer/public/models/character.glb')]
  return candidates.some((p) => existsSync(p))
}

export async function loadModelBytes(): Promise<{ name: string; buffer: ArrayBuffer } | null> {
  const settings = getSettings()
  if (settings.modelSource !== 'file' || !settings.modelPath) return null
  if (!existsSync(settings.modelPath)) return null

  const file = await readFile(settings.modelPath)
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
  return { name: basename(settings.modelPath), buffer }
}
