let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
    return context
  } catch {
    return null
  }
}

function tone(ac: AudioContext, frequency: number, start: number, duration: number, gainValue: number): void {
  const oscillator = ac.createOscillator()
  const gain = ac.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(gainValue, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain)
  gain.connect(ac.destination)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.02)
}

/** A soft two-note chime. Synthesised, so there is no audio asset to ship. */
export function playChime(kind: 'reminder' | 'success' = 'reminder'): void {
  const ac = audio()
  if (!ac) return
  const now = ac.currentTime + 0.01
  if (kind === 'success') {
    tone(ac, 784, now, 0.28, 0.08)
    tone(ac, 1046.5, now + 0.11, 0.36, 0.07)
    tone(ac, 1318.5, now + 0.22, 0.42, 0.05)
  } else {
    tone(ac, 659.25, now, 0.32, 0.07)
    tone(ac, 880, now + 0.13, 0.4, 0.06)
  }
}
