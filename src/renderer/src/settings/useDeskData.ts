import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, EngineStatus, ModelInfo, NewReminderInput, Reminder, ReminderId, Stats } from '@shared/types'
import { bridge } from '../lib/bridge'

export interface DeskData {
  settings: AppSettings | null
  reminders: Reminder[]
  stats: Stats | null
  status: EngineStatus | null
  model: ModelInfo | null
  dbPath: string
  version: string
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  createReminder: (input: NewReminderInput) => Promise<void>
  updateReminder: (id: ReminderId, patch: Partial<Reminder>) => void
  deleteReminder: (id: ReminderId) => Promise<void>
  resetReminders: () => Promise<void>
  pause: (minutes: number | null) => Promise<void>
  previewReminder: (id: ReminderId) => void
  play: (state: Parameters<typeof bridge.avatar.play>[0], message?: string) => void
  refreshModel: () => Promise<void>
  pickModel: () => Promise<void>
  useBundledModel: () => Promise<void>
  useProceduralModel: () => Promise<void>
  clearHistory: () => Promise<void>
}

export function useDeskData(): DeskData {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [status, setStatus] = useState<EngineStatus | null>(null)
  const [model, setModel] = useState<ModelInfo | null>(null)
  const [dbPath, setDbPath] = useState('')
  const [version, setVersion] = useState('1.0.0')

  const pending = useRef<Map<ReminderId, number>>(new Map())

  useEffect(() => {
    let alive = true

    void (async () => {
      const [nextSettings, nextReminders, nextStats, nextStatus, nextModel, path, ver] = await Promise.all([
        bridge.settings.get(),
        bridge.reminders.list(),
        bridge.stats.get(),
        bridge.reminders.status(),
        bridge.model.info(),
        bridge.data.location(),
        bridge.app.version()
      ])
      if (!alive) return
      setSettings(nextSettings)
      setReminders(nextReminders)
      setStats(nextStats)
      setStatus(nextStatus)
      setModel(nextModel)
      setDbPath(path)
      setVersion(ver)
    })()

    const offSettings = bridge.settings.onChange((next) => {
      setSettings(next)
      void bridge.reminders.status().then(setStatus)
    })
    const offStats = bridge.stats.onChange(setStats)
    const offStatus = bridge.reminders.onStatus(setStatus)
    const offModel = bridge.model.onChange(setModel)

    return () => {
      alive = false
      offSettings()
      offStats()
      offStatus()
      offModel()
      for (const timer of pending.current.values()) window.clearTimeout(timer)
    }
  }, [])

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await bridge.settings.update(patch)
    setSettings(next)
  }, [])

  const createReminder = useCallback(async (input: NewReminderInput) => {
    setReminders(await bridge.reminders.create(input))
  }, [])

  const updateReminder = useCallback((id: ReminderId, patch: Partial<Reminder>) => {
    // Paint immediately, then persist on a short debounce so dragging a slider
    // does not hammer SQLite.
    setReminders((current) => current.map((reminder) => (reminder.id === id ? { ...reminder, ...patch } : reminder)))

    const existing = pending.current.get(id)
    if (existing) window.clearTimeout(existing)

    const timer = window.setTimeout(async () => {
      pending.current.delete(id)
      const next = await bridge.reminders.update(id, patch)
      setReminders(next)
    }, 220)
    pending.current.set(id, timer)
  }, [])

  const deleteReminder = useCallback(async (id: ReminderId) => {
    setReminders(await bridge.reminders.remove(id))
  }, [])

  const resetReminders = useCallback(async () => {
    setReminders(await bridge.reminders.reset())
  }, [])

  const pause = useCallback(async (minutes: number | null) => {
    setStatus(await bridge.reminders.pause(minutes))
  }, [])

  const previewReminder = useCallback((id: ReminderId) => {
    void bridge.reminders.fireNow(id)
  }, [])

  const play = useCallback((state: Parameters<typeof bridge.avatar.play>[0], message?: string) => {
    bridge.avatar.play(state, message)
  }, [])

  const refreshModel = useCallback(async () => {
    setModel(await bridge.model.info())
  }, [])

  const pickModel = useCallback(async () => {
    const next = await bridge.model.pickFile()
    if (next) setModel(next)
  }, [])

  const useBundledModel = useCallback(async () => {
    setModel(await bridge.model.useBundled())
  }, [])

  const useProceduralModel = useCallback(async () => {
    setModel(await bridge.model.useProcedural())
  }, [])

  const clearHistory = useCallback(async () => {
    setStats(await bridge.data.clearHistory())
  }, [])

  return {
    settings,
    reminders,
    stats,
    status,
    model,
    dbPath,
    version,
    updateSettings,
    createReminder,
    updateReminder,
    deleteReminder,
    resetReminders,
    pause,
    previewReminder,
    play,
    refreshModel,
    pickModel,
    useBundledModel,
    useProceduralModel,
    clearHistory
  }
}
