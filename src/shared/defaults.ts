import type { AppSettings, Reminder, ReminderId } from './types'

/**
 * Starting points, not medical advice. Everything here is editable in the
 * settings window; the wording makes that explicit to the user.
 */
export const DEFAULT_REMINDERS: Reminder[] = [
  {
    id: 'water',
    label: 'Drink water',
    blurb: 'A short sip beats a long headache.',
    message: 'Time for some water.',
    intervalMinutes: 45,
    durationSeconds: 20,
    enabled: true,
    animation: 'drinking',
    accent: '#38bdf8',
    glyph: '💧'
  },
  {
    id: 'movement',
    label: 'Stand up',
    blurb: 'Sitting for a long stretch is hard on your back.',
    message: 'Time to stand up.',
    intervalMinutes: 60,
    durationSeconds: 60,
    enabled: true,
    animation: 'standing',
    accent: '#a78bfa',
    glyph: '🧍'
  },
  {
    id: 'walk',
    label: 'Walking break',
    blurb: 'Five minutes away from the desk resets your focus.',
    message: 'Take a 5 minute walk.',
    intervalMinutes: 120,
    durationSeconds: 300,
    enabled: true,
    animation: 'walking',
    accent: '#34d399',
    glyph: '🚶'
  },
  {
    id: 'stretch',
    label: 'Stretch',
    blurb: 'Shoulders, neck and back. Slow and gentle.',
    message: 'Stretch your shoulders.',
    intervalMinutes: 90,
    durationSeconds: 60,
    enabled: true,
    animation: 'stretching',
    accent: '#fbbf24',
    glyph: '🤸'
  },
  {
    id: 'eyes',
    label: 'Eye break',
    blurb: 'Look about 20 feet away for 20 seconds.',
    message: 'Look far away for 20 seconds.',
    intervalMinutes: 20,
    durationSeconds: 20,
    enabled: true,
    animation: 'thinking',
    accent: '#f472b6',
    glyph: '👀'
  },
  {
    id: 'posture',
    label: 'Posture check',
    blurb: 'Feet flat, back tall, screen at eye level.',
    message: 'Sit up straight.',
    intervalMinutes: 50,
    durationSeconds: 30,
    enabled: true,
    animation: 'sitting',
    accent: '#fb923c',
    glyph: '🪑'
  }
]

/** Default messages of versions up to 2.0.1; anyone still on them gets the shorter ones. */
export const OLD_MESSAGES: Record<ReminderId, string> = {
  water: 'Hey! Time to drink some water.',
  movement: "You've been sitting for a while. Let's stand up and move!",
  walk: 'A five minute walk would do you good. Shall we go?',
  stretch: "Let's loosen those shoulders and stretch for a minute.",
  eyes: 'Twenty seconds looking far away. Your eyes will thank you.',
  posture: 'Quick posture check: shoulders back, feet flat, chin level.'
}

export const DEFAULT_SETTINGS: AppSettings = {
  companionName: 'jojo',
  sizePreset: 'medium',
  corner: 'bottom-right',
  position: null,
  alwaysOnTop: true,
  clickThrough: false,
  showBubble: true,
  voiceEnabled: false,
  soundEnabled: true,
  launchAtLogin: false,
  snoozeMinutes: 10,
  pausedUntil: null,
  modelSource: 'bundled',
  modelPath: null,
  avatarChoice: 'remy',
  theme: 'system',
  shiftMode: 'manual',
  biometricEmail: '',
  biometricPromptDismissed: false,
  reminderStyle: 'avatar',
  topBarPosition: 'center',
  screenEffects: true,
  festiveAvatar: true,
  weatherEnabled: false,
  weatherPlace: null
}

export const SIZE_PRESETS = {
  small: { width: 260, height: 400 },
  medium: { width: 340, height: 520 },
  large: { width: 440, height: 660 }
} as const

/** Clamp a user supplied interval to something a reminder engine can schedule. */
export function clampInterval(minutes: number): number {
  if (!Number.isFinite(minutes)) return 30
  return Math.min(480, Math.max(1, Math.round(minutes)))
}
