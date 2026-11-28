import { getSettings } from './settings'

let ctx: AudioContext | null = null
/** Browsers only allow sound after a tap. Call this from any button press that starts a reminder or trip. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { /* no audio available */ }
}

// A bell = a few sine partials; the higher ones fade faster, which gives the soft metallic "ting".
const PARTIALS: [number, number][] = [[1, 1], [2.01, 0.4], [3.02, 0.18], [4.2, 0.08]]
function ting(freq: number, at: number, vol: number) {
  if (!ctx) return
  const t0 = ctx.currentTime + at
  PARTIALS.forEach(([mult, amp], i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain()
    o.type = 'sine'; o.frequency.value = freq * mult
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(vol * amp * 0.5, t0 + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1 / (1 + i * 0.7))
    o.connect(g).connect(ctx!.destination); o.start(t0); o.stop(t0 + 1.3)
  })
}
export type Chime = 'arrive' | 'remind' | 'approach'
// arrive: "ting-ting ... ting-ting" like a metro station chime; remind: a gentle rising pair; approach: one ting.
const PATTERNS: Record<Chime, [number, number][]> = {
  arrive: [[1318.5, 0], [1760, 0.3], [1318.5, 1.4], [1760, 1.7]],
  remind: [[784, 0], [1046.5, 0.28]],
  approach: [[1046.5, 0]],
}
export function playChime(kind: Chime, force = false) {
  const { sound, volume } = getSettings()
  if (!sound && !force) return
  unlockAudio()
  PATTERNS[kind].forEach(([f, at]) => ting(f, at, volume))
}
export const buzz = (pattern: number | number[]) => { if (getSettings().vibrate) try { navigator.vibrate?.(pattern) } catch { /* ignore */ } }

export const notifState = (): 'granted' | 'denied' | 'default' | 'unsupported' => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
export async function askNotifications() {
  if (typeof Notification === 'undefined') return 'unsupported' as const
  if (Notification.permission === 'default') { try { await Notification.requestPermission() } catch { /* ignore */ } }
  return notifState()
}
/** Phone notification. Uses the service worker when there is one (the only way that works on Android Chrome). */
export async function notify(title: string, body: string, tag: string) {
  if (notifState() !== 'granted') return false
  const opts = { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', vibrate: [200, 100, 200] } as NotificationOptions
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) { await reg.showNotification(title, opts); return true } } catch { /* fall through */ }
  try { new Notification(title, opts); return true } catch { return false }
}
/** Sound + vibration + phone notification together. */
export function alertUser(kind: Chime, title: string, body: string, tag: string) {
  playChime(kind); buzz(kind === 'arrive' ? [300, 120, 300, 120, 500] : [200, 100, 200]); void notify(title, body, tag)
}
