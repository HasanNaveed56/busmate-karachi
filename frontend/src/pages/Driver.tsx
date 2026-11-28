import { useEffect, useRef, useState } from 'react'
import { useToast } from '../components/Toast'
import { ApiError, getMapRoutes, postGps, type MapRoute } from '../lib/api'
import { useT } from '../lib/i18n'
import { groupRoutes } from '../lib/routeColors'

const SEND_EVERY_MS = 5000
const store = {
  get: (k: string, area: Storage = localStorage) => { try { return area.getItem(k) ?? '' } catch { return '' } },
  set: (k: string, v: string, area: Storage = localStorage) => { try { area.setItem(k, v) } catch { /* private mode */ } },
}

/** /driver — a bus driver (or a phone mounted in the bus) shares its GPS every 5 s. The map then shows that bus as real "Live GPS". */
export default function Driver() {
  const { t } = useT(), toast = useToast()
  const [routes, setRoutes] = useState<MapRoute[]>([]), [key, setKey] = useState(() => store.get('bm_trk', sessionStorage))
  const [code, setCode] = useState(() => store.get('bm_veh')), [routeId, setRouteId] = useState(() => store.get('bm_veh_route'))
  const [on, setOn] = useState(false), [sent, setSent] = useState(0), [lastAt, setLastAt] = useState(0), [now, setNow] = useState(Date.now())
  const latest = useRef<GeolocationPosition | null>(null), watch = useRef<number | null>(null), timer = useRef<ReturnType<typeof setInterval> | null>(null), lock = useRef<WakeLockSentinel | null>(null)
  useEffect(() => { getMapRoutes().then(setRoutes).catch(e => toast(e.message, 'error')) }, [toast])
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])

  const stop = () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    if (timer.current) clearInterval(timer.current)
    watch.current = null; timer.current = null; latest.current = null
    lock.current?.release().catch(() => {}); lock.current = null; setOn(false)
  }
  useEffect(() => stop, [])   // leaving the page stops sharing

  const start = () => {
    const v = code.trim(), r = Number(routeId)
    if (!key.trim() || !v || !r) return toast(t('dr.need'), 'error')
    if (!navigator.geolocation) return toast(t('home.noLoc'), 'error')
    store.set('bm_trk', key.trim(), sessionStorage); store.set('bm_veh', v); store.set('bm_veh_route', String(r))
    watch.current = navigator.geolocation.watchPosition(p => { latest.current = p },
      e => { toast(e.code === 1 ? t('m.blocked') : t('m.noLoc'), 'error'); if (e.code === 1) stop() }, { enableHighAccuracy: true, maximumAge: 2000 })
    const send = async () => {
      const p = latest.current; if (!p) return
      try {
        await postGps(key.trim(), { vehicle_code: v, route_id: r, latitude: p.coords.latitude, longitude: p.coords.longitude,
          speed: p.coords.speed == null || Number.isNaN(p.coords.speed) ? null : Math.round(p.coords.speed * 3.6),
          heading: p.coords.heading == null || Number.isNaN(p.coords.heading) ? null : p.coords.heading })
        setSent(n => n + 1); setLastAt(Date.now())
      } catch (e) { toast((e as Error).message, 'error'); if (e instanceof ApiError && (e.status === 401 || e.status === 503)) stop() }   // wrong key: stop instead of retrying forever
    }
    timer.current = setInterval(send, SEND_EVERY_MS); setTimeout(send, 1500)
    navigator.wakeLock?.request('screen').then(l => { lock.current = l }).catch(() => {})   // keep the screen awake so GPS keeps flowing
    setSent(0); setOn(true)
  }
  const input = 'h-12 w-full rounded-xl bg-slate-100 dark:bg-slate-700/60 px-4 text-base outline-none focus:ring-2 ring-brand disabled:opacity-60'
  return (<section className="p-4 max-w-md mx-auto">
    <h1 className="text-2xl">{t('dr.title')}</h1>
    <p className="mt-1 text-sm text-slate-500">{t('dr.sub')}</p>
    <div className="mt-4 grid gap-3 rounded-2xl bg-white dark:bg-slate-800 shadow p-4">
      <label className="grid gap-1 text-sm font-semibold">{t('dr.key')}<input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} disabled={on} className={input}/></label>
      <label className="grid gap-1 text-sm font-semibold">{t('dr.code')}<input value={code} onChange={e => setCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''))} maxLength={40} disabled={on} className={input}/></label>
      <label className="grid gap-1 text-sm font-semibold">{t('dr.route')}
        <select value={routeId} onChange={e => setRouteId(e.target.value)} disabled={on} className={input}>
          <option value="">{t('dr.pick')}</option>
          {[...groupRoutes(routes).red, ...groupRoutes(routes).ev].map(r => <option key={r.id} value={r.id}>{r.route_code} — {r.route_name}</option>)}</select></label>
      {on ? <button onClick={stop} className="h-12 rounded-xl bg-slate-200 dark:bg-slate-600 font-semibold active:scale-95 transition-transform">{t('dr.stop')}</button>
        : <button onClick={start} className="h-12 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">{t('dr.start')}</button>}
      {on && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300"><b>● {t('dr.on')}</b><br/>{t('dr.sent', { n: lastAt ? Math.round((now - lastAt) / 1000) : 0, c: sent })}</p>}
    </div></section>)
}
