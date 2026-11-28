import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fmtClock, parseBusId, upcomingStops, type Plan } from '../lib/busSim'
import { useT } from '../lib/i18n'
import { useToast } from './Toast'
import { useTrip } from '../lib/trip'

interface Props { id: string; plans: Plan[]; color: string; following: boolean; onFollow: (v: boolean) => void; onRoute: (routeId: number) => void; onClose: () => void }

/** Tap a bus on the map: when it reaches its next stop and every stop after it. Recomputed every second. */
export default function BusCard({ id, plans, color, following, onFollow, onRoute, onClose }: Props) {
  const { t } = useT(), toast = useToast(), trip = useTrip(), [now, setNow] = useState(Date.now()), [alertAt, setAlertAt] = useState<number | null>(null)
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  const ref = parseBusId(id, plans)
  const up = ref ? upcomingStops(ref.plan, ref.dir, ref.depMs, now, 6) : []
  useEffect(() => { if (ref && up.length === 0) onClose() })   // trip finished
  if (!ref || up.length === 0) return null
  const path = ref.plan.paths[ref.dir], next = up[0], mins = (m: number) => Math.max(1, Math.ceil(m))
  const alertMe = async (u: typeof up[number]) => {
    const r = await trip.start([{ name: u.stop.stop_name, lat: u.stop.lat, lng: u.stop.lng, kind: 'dest' }])
    if (r === 'ok') { setAlertAt(u.stop.stop_id); toast(t('bc.alertOn', { s: u.stop.stop_name }), 'success') }
    else toast(r === 'noGeo' ? t('trip.noGeo') : t('trip.geoDenied'), 'error')
  }
  // On <body> and fixed: it used to be positioned against the page instead of the map and could land off-screen on a phone.
  return createPortal(<div className={`fixed z-30 inset-x-3 ${trip.active ? 'bottom-[10.5rem]' : 'bottom-[6.5rem]'} md:bottom-4 md:inset-x-auto md:start-3 md:w-[24rem] rounded-2xl bg-white dark:bg-slate-800 shadow-2xl animate-pop overflow-hidden`} role="dialog" aria-label={`${ref.plan.route.route_code} ${path.toward}`}>
    <div className="flex items-center gap-3 px-4 pt-3">
      <span className="shrink-0 min-w-[3rem] text-center text-white font-bold rounded-lg px-2 py-1" style={{ background: color }}>{ref.plan.route.route_code}</span>
      <div className="min-w-0 flex-1"><div className="text-sm font-semibold truncate">{t('bc.toward', { x: path.toward })}</div>
        <div className="text-xs text-slate-500 truncate">{ref.plan.route.route_name}</div></div>
      <button onClick={onClose} aria-label={t('bc.close')} className="w-11 h-11 -me-2 grid place-items-center text-slate-400 active:scale-90 transition">✕</button></div>
    <div className="px-4 pt-2 pb-3">
      <p className="text-lg font-bold leading-snug">{next.here ? t('bc.atStop', { s: next.stop.stop_name }) : t('bc.reaches', { s: next.stop.stop_name, n: mins(next.etaMin) })}</p>
      <ol className="mt-2 max-h-32 overflow-y-auto overscroll-contain">{up.slice(next.here ? 1 : 0).map((u, i, arr) => (
        <li key={u.stop.stop_id} className="relative ps-6 py-1.5 flex items-center gap-2 text-sm">
          {i < arr.length - 1 && <span className="absolute start-[5px] top-4 bottom-[-8px] w-0.5 bg-slate-200 dark:bg-slate-600"/>}
          <span className="absolute start-0 top-[0.8rem] w-3 h-3 rounded-full border-2 bg-white dark:bg-slate-800" style={{ borderColor: color }}/>
          <span className="min-w-0 flex-1 truncate">{u.stop.stop_name}{u.stop === path.stops[path.stops.length - 1] && <span className="ms-2 text-xs text-slate-500">{t('bc.last')}</span>}</span>
          <span className="shrink-0 text-xs text-slate-500 tabular-nums">{fmtClock(u.at)}</span>
          <span className="shrink-0 w-14 text-end font-semibold tabular-nums">{t('sb.min', { n: mins(u.etaMin) })}</span>
          <button onClick={() => alertMe(u)} aria-label={`${t('bc.alert')}: ${u.stop.stop_name}`} title={t('bc.alert')}
            className={`shrink-0 w-9 h-9 rounded-full grid place-items-center active:scale-90 transition ${alertAt === u.stop.stop_id ? 'bg-brand text-white' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={alertAt === u.stop.stop_id ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/></svg></button>
        </li>))}</ol>
      <div className="mt-2 flex gap-2">
        <button onClick={() => onFollow(!following)} aria-pressed={following} className={`flex-1 h-11 rounded-xl text-sm font-semibold active:scale-95 transition ${following ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{following ? t('bc.following') : t('bc.follow')}</button>
        <button onClick={() => onRoute(ref.plan.route.id)} className="flex-1 h-11 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-700 active:scale-95 transition">{t('bc.route')}</button></div>
      <p className="mt-2 text-[11px] text-slate-400">{t('m.estNote')}</p></div>
  </div>, document.body)
}
