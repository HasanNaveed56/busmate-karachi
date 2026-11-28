import { Link } from 'react-router-dom'
import HeartButton from '../components/HeartButton'
import NextBus from '../components/NextBus'
import { useFavorites } from '../lib/favorites'
import { useT } from '../lib/i18n'

const typeColor: Record<string, string> = { red_bus: 'bg-brand', ev_bus: 'bg-emerald-600', brt: 'bg-sky-600', pink_bus: 'bg-pink-500', other: 'bg-slate-500' }
export default function Favorites() {
  const { signedIn, loading, favs } = useFavorites(), { t, arrow } = useT()
  if (!signedIn) return (<section className="p-4 max-w-lg"><h1 className="text-2xl font-bold">{t('fav.title')}</h1>
    <div className="mt-4 rounded-2xl bg-white dark:bg-slate-800 shadow p-5"><p>{t('fav.signin')}</p>
      <Link to="/profile" className="inline-flex items-center mt-3 h-12 px-5 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">{t('fav.go')}</Link></div></section>)
  const none = !favs.routes.length && !favs.stops.length
  return (<section className="p-4 max-w-lg"><h1 className="text-2xl font-bold">{t('fav.title')}</h1>
    {loading && none && <p className="mt-4 text-slate-500 animate-pulse">{t('c.loading')}</p>}
    {!loading && none && <p className="mt-4 text-slate-500">{t('fav.empty')}</p>}
    {favs.stops.length > 0 && <><h2 className="mt-5 font-semibold">{t('fav.stops')}</h2>
      {favs.stops.map(s => (<article key={s.id} className="mt-3 rounded-2xl bg-white dark:bg-slate-800 shadow p-4 animate-fade-up">
        <div className="flex items-center justify-between gap-2"><div className="min-w-0"><Link to={`/stops/${s.id}`} className="font-bold hover:underline">{s.stop_name}</Link>{s.landmark && <p className="text-xs text-slate-500">{s.landmark}</p>}</div>
          <HeartButton kind="stops" id={s.id} label={s.stop_name}/></div>
        <div className="mt-3"><NextBus stop={s}/></div></article>))}</>}
    {favs.routes.length > 0 && <><h2 className="mt-6 font-semibold">{t('fav.routes')}</h2>
      {favs.routes.map(r => (<article key={r.id} className="mt-3 rounded-2xl bg-white dark:bg-slate-800 shadow p-4 flex items-center gap-3 animate-fade-up">
        <span className={`shrink-0 min-w-[3rem] text-center text-white font-bold rounded-lg px-2 py-1 ${typeColor[r.transport_type] ?? 'bg-slate-500'}`}>{r.route_code}</span>
        <div className="min-w-0 flex-1"><div className="font-semibold leading-snug">{r.route_name}</div><p className="text-sm text-slate-500">{r.origin_name} {arrow} {r.destination_name}</p>
          <Link to={`/map?route=${r.id}`} className="text-sm font-semibold text-brand">{t('map.view')}</Link></div>
        <HeartButton kind="routes" id={r.id} label={r.route_code}/></article>))}</>}
  </section>)
}
