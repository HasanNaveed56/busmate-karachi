import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import HeartButton from '../components/HeartButton'
import { useT } from '../lib/i18n'
import { fetchRouteFare, fetchRouteStops, fetchRoutes, type Fare, type Route, type RouteStop } from '../lib/api'

const types = [['r.all', ''], ['r.red', 'red_bus'], ['r.ev', 'ev_bus'], ['r.brt', 'brt'], ['r.pink', 'pink_bus'], ['r.other', 'other']] as const
const typeKey = { red_bus: 'r.red', ev_bus: 'r.ev', brt: 'r.brt', pink_bus: 'r.pink', other: 'r.other' } as const
const typeColor: Record<string, string> = { red_bus: 'bg-brand', ev_bus: 'bg-emerald-600', brt: 'bg-sky-600', pink_bus: 'bg-pink-500', other: 'bg-slate-500' }
interface Detail { stops?: RouteStop[]; fare?: Fare; error?: string }

function RouteCard({ r, open, detail, onToggle }: { r: Route; open: boolean; detail?: Detail; onToggle: () => void }) {
  const { t, arrow } = useT(), stops = detail?.stops
  return (<article className="bg-white dark:bg-slate-800 rounded-2xl shadow mt-3 overflow-hidden animate-fade-up">
    <div className="p-4">
      <div className="flex items-start gap-3">
        <span className={`shrink-0 min-w-[3rem] text-center text-white font-bold rounded-lg px-2 py-1 ${typeColor[r.transport_type] ?? 'bg-slate-500'}`}>{r.route_code}</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-snug">{r.route_name}</div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{r.origin_name} {arrow} {r.destination_name}</p>
        </div>
        <HeartButton kind="routes" id={r.id} label={r.route_code}/>
        <span className={`shrink-0 text-xs font-semibold rounded-full px-2 py-1 ${r.service_status === 'active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200' : 'bg-amber/30'}`}>
          {r.service_status === 'active' ? t('r.ok') : r.service_status}</span>
      </div>
      <div className="flex flex-wrap gap-2 mt-3 text-xs text-slate-600 dark:text-slate-300">
        <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2 py-1">{t(typeKey[r.transport_type] ?? 'r.other')}</span>
        {!!r.stop_count && <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2 py-1">{t('c.stops', { n: r.stop_count })}</span>}
        {r.estimated_duration_minutes && <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2 py-1">≈ {r.estimated_duration_minutes} min</span>}
      </div>
      <button onClick={onToggle} aria-expanded={open} className="mt-3 text-sm font-semibold text-brand active:scale-95 transition-transform py-2">
        {open ? t('r.less') : t('r.more')}</button>
    </div>

    {open && <div className="border-t border-slate-100 dark:border-slate-700 px-4 py-4 bg-slate-50/60 dark:bg-slate-900/30 animate-fade">
      {!detail && <p className="text-sm text-slate-500 animate-pulse">{t('r.loadingOne')}</p>}
      {detail?.error && <p className="text-sm text-brand">{detail.error}</p>}
      {stops && stops.length > 0 && <>
        <p className="text-sm">{t('r.runs', { a: stops[0].stop.stop_name, b: stops[stops.length - 1].stop.stop_name })}</p>
        {detail?.fare?.status === 'available' && <p className="text-sm mt-1"><b>{t('r.fare')}</b> {detail.fare.fares.map(f => `${t('j.pkr', { n: Number(f.amount) })} (${f.fare_type.toLowerCase()})`).join(' · ')}</p>}
        <ol className="mt-3 max-h-80 overflow-auto pr-1">
          {stops.map((s, i) => {
            const end = i === 0 || i === stops.length - 1
            return (<li key={s.stop_sequence} className="relative ps-7 pb-3 last:pb-0 text-sm">
              {i < stops.length - 1 && <span className="absolute start-[7px] top-3 bottom-[-2px] w-0.5 bg-slate-300 dark:bg-slate-600"/>}
              <span className={`absolute start-0 top-1 w-4 h-4 rounded-full border-2 ${end ? 'bg-brand border-brand' : 'bg-white dark:bg-slate-800 border-slate-400'}`}/>
              <Link to={`/stops/${s.stop.id}`} className={`hover:underline ${end ? 'font-semibold' : ''}`}>{s.stop.stop_name}</Link>
              {i === 0 && <span className="ms-2 text-xs text-slate-500">{t('r.start')}</span>}
              {i === stops.length - 1 && <span className="ms-2 text-xs text-slate-500">{t('r.end')}</span>}
            </li>)})}
        </ol>
        <Link to={`/map?route=${r.id}`} className="inline-block mt-3 text-sm font-semibold text-brand active:scale-95 transition-transform py-2">{t('map.view')}</Link>
      </>}
      {stops && stops.length === 0 && <p className="text-sm text-slate-500">{t('r.noStops')}</p>}
    </div>}
  </article>)
}

export default function RoutesPage() {
  const { t } = useT()
  const [q, setQ] = useState(''), [ty, setTy] = useState('')
  const [routes, setRoutes] = useState<Route[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('')
  const [tick, setTick] = useState(0), [openId, setOpenId] = useState<number | null>(null), [details, setDetails] = useState<Record<number, Detail>>({})

  useEffect(() => {
    const ctl = new AbortController()
    setLoading(true); setError('')
    const id = setTimeout(() => {  // debounce typing
      fetchRoutes({ search: q, transport_type: ty, page_size: 100 }, ctl.signal)
        .then(p => setRoutes(p.items))
        .catch(e => { if (e.name !== 'AbortError') setError(e.message) })
        .finally(() => { if (!ctl.signal.aborted) setLoading(false) })
    }, 300)
    return () => { clearTimeout(id); ctl.abort() }
  }, [q, ty, tick])

  const toggle = (r: Route) => {
    if (openId === r.id) return setOpenId(null)
    setOpenId(r.id)
    if (details[r.id]?.stops) return
    Promise.all([fetchRouteStops(r.id), fetchRouteFare(r.id).catch(() => undefined)])
      .then(([stops, fare]) => setDetails(d => ({ ...d, [r.id]: { stops, fare } })))
      .catch(e => setDetails(d => ({ ...d, [r.id]: { error: (e as Error).message } })))
  }

  return (<section className="p-4">
    <h1 className="text-2xl font-bold">{t('r.title')}</h1>
    <div className="flex gap-2 mt-3">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('r.search')} aria-label={t('r.search')}
        className="border rounded-xl p-3 flex-1 min-w-0 dark:bg-slate-700 dark:border-slate-600"/>
      <label className="relative shrink-0">
        <span className="sr-only">{t('r.busType')}</span>
        <select value={ty} onChange={e => setTy(e.target.value)} className="appearance-none h-full border rounded-xl ps-3 pe-9 bg-white dark:bg-slate-700 dark:border-slate-600 text-sm font-medium">
          {types.map(([k, v]) => <option key={k} value={v}>{t(k)}</option>)}</select>
        <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">▼</span>
      </label>
    </div>
    {loading && <p className="mt-6 text-slate-500 animate-pulse">{t('r.loading')}</p>}
    {error && <div className="mt-6 rounded-xl bg-red-50 dark:bg-red-950 p-4"><p>{error}</p>
      <button onClick={() => setTick(x => x + 1)} className="mt-2 text-brand font-semibold">{t('c.retry')}</button></div>}
    {!loading && !error && routes.length === 0 && <p className="mt-6 text-slate-500">{q || ty ? t('r.noMatch') : t('r.noRoutes')}</p>}
    {!loading && !error && routes.length > 0 && <p className="mt-3 text-xs text-slate-500">{t('r.count', { n: routes.length })}</p>}
    {routes.map(r => <RouteCard key={r.id} r={r} open={openId === r.id} detail={details[r.id]} onToggle={() => toggle(r)}/>)}
  </section>)
}
