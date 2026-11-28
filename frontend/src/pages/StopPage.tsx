import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import HeartButton from '../components/HeartButton'
import NextBus from '../components/NextBus'
import { useToast } from '../components/Toast'
import { ApiError, fetchStopDetails, fetchStopRoutes, type Route, type Stop } from '../lib/api'
import { useT } from '../lib/i18n'
import { useTrip } from '../lib/trip'

const typeColor: Record<string, string> = { red_bus: 'bg-brand', ev_bus: 'bg-emerald-600', brt: 'bg-sky-600', pink_bus: 'bg-pink-500', other: 'bg-slate-500' }
const hm = (x: string | null) => (x ? x.slice(0, 5) : null)

export default function StopPage() {
  const { id } = useParams(), sid = Number(id), { t, arrow } = useT(), toast = useToast(), trip = useTrip()
  const [stop, setStop] = useState<Stop | null>(null), [routes, setRoutes] = useState<Route[] | null>(null), [err, setErr] = useState(''), [tick, setTick] = useState(0)
  useEffect(() => {
    if (!Number.isInteger(sid) || sid < 1) return setErr(t('c.stopNotFound'))
    setErr(''); setStop(null); setRoutes(null)
    Promise.all([fetchStopDetails(sid), fetchStopRoutes(sid)]).then(([s, r]) => { setStop(s); setRoutes(r) })
      .catch(e => setErr(e instanceof ApiError && e.status === 404 ? t('c.stopNotFound') : (e as Error).message))
  }, [sid, tick])   // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return (<section className="p-4 max-w-lg"><p className="text-brand">{err}</p>
    <div className="mt-3 flex gap-4 text-sm font-semibold"><button onClick={() => setTick(x => x + 1)} className="underline py-2">{t('c.retry')}</button><Link to="/routes" className="underline py-2">{t('sp.browse')}</Link></div></section>)
  if (!stop || !routes) return <p className="p-4 text-slate-500 animate-pulse">{t('c.loading')}</p>
  const alertHere = async () => {
    const r = await trip.start([{ name: stop.stop_name, lat: stop.latitude, lng: stop.longitude, kind: 'dest' }])
    toast(r === 'ok' ? t('trip.started') : r === 'noGeo' ? t('trip.noGeo') : t('trip.geoDenied'), r === 'ok' ? 'success' : 'error')
  }
  return (<section className="p-4 max-w-lg">
    <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h1 className="text-2xl font-bold leading-tight">{stop.stop_name}</h1>
      <p className="text-xs text-slate-500 mt-1">{stop.landmark ?? stop.address ?? t('sp.code', { c: stop.stop_code })} · {t('sp.approx')}</p></div>
      <HeartButton kind="stops" id={stop.id} label={stop.stop_name}/></div>
    <button onClick={alertHere} className="mt-3 w-full h-12 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">🔔 {t('trip.hereStop')}</button>

    <div className="mt-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 p-4"><b>{t('sp.next')}</b><div className="mt-2"><NextBus stop={stop}/></div></div>

    <h2 className="mt-6 font-semibold">{t('sp.routes', { n: routes.length })}</h2>
    {routes.length === 0 && <p className="text-sm text-slate-500 mt-2">{t('sp.none')}</p>}
    {routes.map(r => (<article key={r.id} className="mt-3 rounded-2xl bg-white dark:bg-slate-800 shadow p-4 animate-fade-up">
      <div className="flex items-start gap-3">
        <span className={`shrink-0 min-w-[3rem] text-center text-white font-bold rounded-lg px-2 py-1 ${typeColor[r.transport_type] ?? 'bg-slate-500'}`}>{r.route_code}</span>
        <div className="min-w-0 flex-1"><div className="font-semibold leading-snug">{r.route_name}</div><p className="text-sm text-slate-500">{r.origin_name} {arrow} {r.destination_name}</p>
          {r.headway_minutes && <p className="text-xs text-slate-500 mt-1">{t('sp.every', { n: r.headway_minutes })}{hm(r.first_departure_time) && hm(r.last_departure_time) ? ` · ${hm(r.first_departure_time)}–${hm(r.last_departure_time)}` : ''} {t('sp.est')}</p>}
          <Link to={`/map?route=${r.id}`} className="inline-block mt-1 text-sm font-semibold text-brand py-1">{t('map.view')}</Link></div>
        <HeartButton kind="routes" id={r.id} label={r.route_code}/></div></article>))}
    <Link to="/map?nearby=1" className="inline-block mt-5 text-sm font-semibold text-brand py-2">{t('sp.other')}</Link>
  </section>)
}
