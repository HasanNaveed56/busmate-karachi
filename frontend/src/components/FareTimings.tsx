import { useEffect, useMemo, useState } from 'react'
import { useT } from '../lib/i18n'
import { fetchRouteFare, fetchRouteStops, fetchRoutes, type Fare, type Route, type RouteStop } from '../lib/api'

const SPEED_KMH = 18   // same average speed the arrival offsets are built from
const hm = (t: string | null, d: number) => { if (!t) return d; const [h, m] = t.split(':').map(Number); return h * 60 + m }
const fmt = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60)
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
const nowKhi = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number); return p[0] * 60 + p[1] }
const sel = 'w-full h-12 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 text-sm'

export default function FareTimings() {
  const { t, arrow } = useT()
  const [routes, setRoutes] = useState<Route[]>([]), [rid, setRid] = useState<number | null>(null)
  const [stops, setStops] = useState<RouteStop[]>([]), [fare, setFare] = useState<Fare | null>(null)
  const [a, setA] = useState(0), [b, setB] = useState(0), [err, setErr] = useState('')

  useEffect(() => { fetchRoutes({ page_size: 100 }).then(p => { setRoutes(p.items); if (p.items[0]) setRid(p.items[0].id) }).catch(e => setErr(e.message)) }, [])
  useEffect(() => {
    if (rid === null) return
    setStops([]); setFare(null)
    Promise.all([fetchRouteStops(rid), fetchRouteFare(rid).catch(() => null)])
      .then(([s, f]) => { setStops(s); setFare(f); setA(0); setB(s.length - 1) }).catch(e => setErr(e.message))
  }, [rid])

  const route = routes.find(r => r.id === rid)
  const calc = useMemo(() => {
    if (!route || stops.length < 2 || !stops[a] || !stops[b] || a === b) return null
    const dA = stops[a].distance_from_origin_km ?? 0, dB = stops[b].distance_from_origin_km ?? 0, total = stops[stops.length - 1].distance_from_origin_km ?? 0
    const km = Math.abs(dB - dA), forward = b > a
    const low = fare?.fares.find(f => !f.fare_type.toLowerCase().startsWith('above')), high = fare?.fares.find(f => f.fare_type.toLowerCase().startsWith('above'))
    const price = fare?.status === 'available' ? Number((km <= 15 ? low : high ?? low)?.amount ?? NaN) : NaN
    // distance from the terminal this bus starts at to the boarding stop
    const toBoard = forward ? dA : total - dA, shift = forward ? 0 : (route.headway_minutes ?? 0) / 2
    const first = hm(route.first_departure_time, 420) + shift + (toBoard / SPEED_KMH) * 60
    const last = hm(route.last_departure_time, 1320) + shift + (toBoard / SPEED_KMH) * 60
    return { km, price, ride: (km / SPEED_KMH) * 60, first, last, forward, left: last - nowKhi() }
  }, [route, stops, fare, a, b])

  const leftText = (m: number) => (m < 0 ? t('f.passed') : m < 60 ? t('f.lastMin', { n: Math.round(m) }) : t('f.lastHr', { h: Math.floor(m / 60), m: Math.round(m % 60) }))
  return (<div className="mt-4 rounded-2xl bg-white dark:bg-slate-800 shadow p-5 animate-pop">
    <h2 className="text-lg font-bold">{t('f.title')}</h2>
    <p className="text-sm text-slate-500 mt-0.5">{t('f.sub')}</p>
    {err && <p className="mt-3 text-sm text-brand">{err}</p>}
    {fare?.status === 'available' && <div className="mt-3 flex flex-wrap gap-2 text-xs">{fare.fares.map(f => <span key={f.fare_type} className="rounded-full bg-amber/30 px-3 py-1 font-semibold">{t('j.pkr', { n: Number(f.amount) })} · {f.fare_type.toLowerCase()}</span>)}</div>}
    <div className="mt-3 grid gap-2">
      <select className={sel} aria-label={t('f.route')} value={rid ?? ''} onChange={e => setRid(Number(e.target.value))}>
        {routes.map(r => <option key={r.id} value={r.id}>{r.route_code} — {r.origin_name} {arrow} {r.destination_name}</option>)}</select>
      <select className={sel} aria-label={t('f.on')} value={a} onChange={e => setA(Number(e.target.value))}>
        {stops.map((s, i) => <option key={s.stop_sequence} value={i}>{t('f.fromL', { s: s.stop.stop_name })}</option>)}</select>
      <select className={sel} aria-label={t('f.off')} value={b} onChange={e => setB(Number(e.target.value))}>
        {stops.map((s, i) => <option key={s.stop_sequence} value={i}>{t('f.toL', { s: s.stop.stop_name })}</option>)}</select>
    </div>
    {a === b && stops.length > 1 && <p className="mt-3 text-sm text-slate-500">{t('f.diff')}</p>}
    {calc && <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
      <div className="rounded-xl bg-slate-100 dark:bg-slate-700/60 p-3"><div className="text-xs text-slate-500">{t('f.dist')}</div><b className="text-lg" dir="ltr">≈ {calc.km.toFixed(1)} km</b></div>
      <div className="rounded-xl bg-slate-100 dark:bg-slate-700/60 p-3"><div className="text-xs text-slate-500">{t('f.fare')}</div><b className="text-lg">{Number.isNaN(calc.price) ? t('f.na') : t('j.pkr', { n: calc.price })}</b></div>
      <div className="rounded-xl bg-slate-100 dark:bg-slate-700/60 p-3"><div className="text-xs text-slate-500">{t('f.first')}</div><b className="text-lg">{fmt(calc.first)}</b></div>
      <div className="rounded-xl bg-slate-100 dark:bg-slate-700/60 p-3"><div className="text-xs text-slate-500">{t('f.last')}</div><b className="text-lg">{fmt(calc.last)}</b></div>
      <div className="col-span-2 rounded-xl bg-amber/20 p-3"><b>{leftText(calc.left)}</b>
        <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t('f.ride', { n: Math.round(calc.ride) })}{route?.headway_minutes ? ` · ${t('f.every', { n: route.headway_minutes })}` : ''} · {t(calc.forward ? 'f.towards' : 'f.returning', { x: (calc.forward ? route?.destination_name : route?.origin_name) ?? '' })}</div></div>
    </div>}
    <p className="text-xs text-slate-500 mt-3">{t('f.disc')}</p>
  </div>)
}
