import { Notification } from 'electron'
import { createSettingsWindow, iconPath } from './windows'

/** Kept while they are on screen: Windows drops the click of a pop-up that was cleaned up. */
const shown = new Set<Notification>()

/** A Windows notification that opens the dashboard. jojo plays its own chime. */
export function toast(title: string, body: string): void {
  if (!Notification.isSupported()) return
  const note = new Notification({ title, body, icon: iconPath(), silent: true })
  shown.add(note)
  note.on('click', () => {
    shown.delete(note)
    createSettingsWindow()
  })
  note.on('close', () => shown.delete(note))
  note.show()
}
