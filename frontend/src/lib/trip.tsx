import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { alertUser, askNotifications, unlockAudio } from './alerts'
import { tr } from './i18n'
import { getSettings } from './settings'
import { fmtDist, stepTrip, type TripPoint, type TripState } from './tripLogic'

interface Ctx { active: TripState | null; dist: number | null; start: (points: TripPoint[]) => Promise<'ok' | 'noGeo' | 'denied'>; stop: () => void }
const TripCtx = createContext<Ctx>({ active: null, dist: null, start: async () => 'ok', stop: () => {} })
export const useTrip = () => useContext(TripCtx)

export function TripProvider({ children, onMsg }: { children: ReactNode; onMsg: (m: string, kind?: 'info' | 'success' | 'error') => void }) {
  const [active, setActive] = useState<TripState | null>(null), [dist, setDist] = useState<number | null>(null)
  const state = useRef<TripState | null>(null), watch = useRef<number | null>(null), lock = useRef<WakeLockSentinel | null>(null)

  const release = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null; void lock.current?.release().catch(() => {}); lock.current = null
    state.current = null; setActive(null); setDist(null)
  }, [])
  const getLock = useCallback(async () => { try { lock.current = (await navigator.wakeLock?.request('screen')) ?? null } catch { /* not allowed: fine */ } }, [])

  const start: Ctx['start'] = async points => {
    if (!navigator.geolocation) return 'noGeo'
    release(); unlockAudio(); void askNotifications()
    state.current = { points, idx: 0, approached: false }; setActive(state.current)
    let denied = false
    watch.current = navigator.geolocation.watchPosition(p => {
      const s = state.current; if (!s) return
      const r = stepTrip(s, { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }, getSettings().radius)
      state.current = r.state; setActive(r.state); setDist(r.dist)
      for (const e of r.events) {
        if (e.type === 'approach') { const m = tr('trip.approach', { name: e.point.name, d: fmtDist(e.dist) }); alertUser('approach', 'BusMate', m, 'trip-approach'); onMsg(m) }
        if (e.type === 'arrive') {
          const m = e.point.kind === 'dest' ? tr('trip.arrive', { name: e.point.name }) : tr('trip.change', { name: e.point.name })
          alertUser('arrive', 'BusMate', m, 'trip-arrive'); onMsg(m, 'success')
        }
        if (e.type === 'done') setTimeout(release, 4000)
      }
    }, err => { if (err.code === 1 && !denied) { denied = true; onMsg(tr('trip.geoDenied'), 'error'); release() } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 })
    void getLock()
    return 'ok'
  }
  useEffect(() => {   // the screen lock is dropped when the page is hidden; take it again when it comes back
    const v = () => { if (!document.hidden && state.current) void getLock() }
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v)
  }, [getLock])
  useEffect(() => release, [release])
  return <TripCtx.Provider value={{ active, dist, start, stop: release }}>{children}</TripCtx.Provider>
}
