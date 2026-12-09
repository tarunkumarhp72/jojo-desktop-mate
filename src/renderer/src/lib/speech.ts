let voice: SpeechSynthesisVoice | null = null
let loaded = false

const PREFERRED = [
  'microsoft guy',
  'microsoft ryan',
  'google uk english male',
  'daniel',
  'alex',
  'microsoft david'
]

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null
  const voices = speechSynthesis.getVoices()
  if (voices.length === 0) return null

  for (const name of PREFERRED) {
    const match = voices.find((candidate) => candidate.name.toLowerCase().includes(name))
    if (match) return match
  }
  return voices.find((candidate) => candidate.lang.startsWith('en')) ?? voices[0] ?? null
}

function ensureVoices(): void {
  if (loaded || typeof speechSynthesis === 'undefined') return
  loaded = true
  voice = pickVoice()
  speechSynthesis.addEventListener('voiceschanged', () => {
    voice = pickVoice()
  })
}

/** Speak a line. Silently does nothing where speech is unavailable. */
export function speak(text: string): void {
  if (typeof speechSynthesis === 'undefined') return
  ensureVoices()
  try {
    speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    if (voice) utterance.voice = voice
    utterance.rate = 1.02
    utterance.pitch = 1.05
    utterance.volume = 0.9
    speechSynthesis.speak(utterance)
  } catch {
    // Speech is a nicety; never let it break a reminder.
  }
}

export function hush(): void {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
}
