const SOUND_PREF_KEY = 'forge:rest-sound-enabled'

let audioContext: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioContext || audioContext.state === 'closed') {
    audioContext = new Ctor()
  }
  return audioContext
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true
  return window.localStorage.getItem(SOUND_PREF_KEY) !== 'off'
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'on' : 'off')
}

export async function unlockAudio(): Promise<void> {
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume()
    } catch {
      // Browsers may block resume without a user gesture; ignore and retry on next gesture.
    }
  }
}

export async function playRestFinishedSound(): Promise<void> {
  if (!isSoundEnabled()) return
  const ctx = getAudioContext()
  if (!ctx) return

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume()
    } catch {
      return
    }
  }

  const start = ctx.currentTime + 0.02
  const notes = [
    { frequency: 880, at: 0, duration: 0.14 },
    { frequency: 1174.66, at: 0.18, duration: 0.14 },
    { frequency: 1567.98, at: 0.36, duration: 0.28 },
  ]

  for (const note of notes) {
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(note.frequency, start + note.at)
    gain.gain.setValueAtTime(0.0001, start + note.at)
    gain.gain.exponentialRampToValueAtTime(0.16, start + note.at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.at + note.duration)
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start(start + note.at)
    oscillator.stop(start + note.at + note.duration + 0.02)
  }
}

export function vibrateRestFinished(): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  navigator.vibrate([180, 80, 180])
}

export function canUseBrowserNotifications(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (!canUseBrowserNotifications()) return 'unsupported'
  return Notification.permission
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!canUseBrowserNotifications()) return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

export function showRestFinishedNotification(exerciseName: string): void {
  if (!canUseBrowserNotifications()) return
  if (Notification.permission !== 'granted') return
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return

  try {
    const notification = new Notification('Istirahat selesai', {
      body: exerciseName
        ? `Saatnya lanjut set: ${exerciseName}`
        : 'Saatnya lanjut ke set berikutnya.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'forge-rest-finished',
      renotify: true,
      silent: false,
    } as NotificationOptions & { renotify?: boolean })

    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    // Notification construction can fail in some environments; the in-app banner is the fallback.
  }
}
