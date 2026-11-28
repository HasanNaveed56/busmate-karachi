import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { LiveBus } from '../lib/api'
import { activeBuses, hhmm, serviceWindow, upcomingStops, type Plan } from '../lib/busSim'
import { useT } from '../lib/i18n'

interface Props { plans: Plan[]; selected: Set<number>; real: LiveBus[]; codeOf: (routeId: number) => string; colorOf: (routeId: number) => string
  showBuses: boolean; setShowBuses: (v: boolean) => void; onPick: (id: string, isReal: boolean) => void; onClose: () => void }
interface Row { id: string; isReal: boolean; code: string; color: string; toward: string; next: string; etaMin: number; here: boolean; age?: number }

/** "Live buses" list: every bus running on the ticked routes, what it is doing right now, and one tap to jump to it on the map. */
export default function LiveBuses({ plans, selected, real, codeOf, colorOf, showBuses, setShowBuses, onPick, onClose }: Props) {
  const { t } = useT(), [now, setNow] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 2000); return () => clearInterval(i) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, [onClose])

  const rows = useMemo<Row[]>(() => {
    if (real.length) return real.filter(x => x.route_id !== null && selected.has(x.route_id)).map(x => ({ id: x.vehicle_code, isReal: true, code: codeOf(x.route_id!), color: colorOf(x.route_id!),
      toward: '', next: x.vehicle_code, etaMin: 0, here: false, age: Math.max(0, Math.round((now - new Date(x.recorded_at + 'Z').getTime()) / 1000)) }))
    const mine = plans.filter(p => selected.has(p.route.id)), out: Row[] = []
    for (const b of activeBuses(mine, now)) {
      const plan = mine.find(p => p.route.id === b.routeId), n = plan && upcomingStops(plan, b.dir, b.depMs, now, 1)[0]
      if (n) out.push({ id: b.id, isReal: false, code: b.code, color: colorOf(b.routeId), toward: b.toward, next: n.stop.stop_name, etaMin: n.etaMin, here: n.here })
    }
    return out
  }, [plans, selected, real, now, codeOf, colorOf])
  const sorted = useMemo(() => [...rows].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }) || a.etaMin - b.etaMin), [rows])
  const win = serviceWindow(plans.filter(p => selected.has(p.route.id)))
  const empty = selected.size === 0 ? t('lb.noRoutes') : win ? t('m.closedNow', { a: hhmm(win.first), b: hhmm(win.last) }) : t('lb.empty')

  return createPortal(<div className="fixed inset-0 z-30 pointer-events-none">
    <div role="dialog" aria-label={t('lb.title')} className="pointer-events-auto absolute inset-x-0 bottom-0 max-h-[68vh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-800 shadow-[0_-8px_30px_rgba(0,0,0,.25)] animate-sheet md:inset-x-auto md:end-4 md:top-20 md:bottom-4 md:w-96 md:max-h-none md:rounded-2xl md:animate-pop"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="shrink-0 pt-2 md:hidden"><div className="mx-auto w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600"/></div>
      <div className="shrink-0 flex items-center gap-2 ps-4 pe-2 min-h-12">
        <span className="relative flex w-3 h-3" aria-hidden><span className={`absolute inset-0 rounded-full bg-brand ${showBuses ? 'animate-ping opacity-60' : 'hidden'}`}/><span className={`relative w-3 h-3 rounded-full ${showBuses ? 'bg-brand' : 'bg-slate-400'}`}/></span>
        <h2 className="font-bold text-lg flex-1">{t('lb.title')} <span className="text-slate-400 font-semibold">· {sorted.length}</span></h2>
        <button onClick={onClose} className="h-10 px-4 rounded-full bg-brand text-white text-sm font-semibold active:scale-95 transition">{t('rp.done')}</button></div>
      <div className="shrink-0 px-4 pb-2">
        <p className={`text-xs rounded-xl px-3 py-2 ${real.length ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300'}`}>
          <b>{real.length ? t('lb.badgeGps') : t('lb.badgeEst')}</b> — {real.length ? t('lb.gps') : t('lb.est')}</p>
        <p className="text-xs text-slate-500 mt-2">{t('lb.help')}</p></div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain border-t border-slate-100 dark:border-slate-700" style={{ WebkitOverflowScrolling: 'touch' }}>
        {sorted.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">{empty}</p> : <ul>{sorted.map(r => (<li key={r.id}>
          <button onClick={() => onPick(r.id, r.isReal)} className="w-full flex items-center gap-3 px-4 min-h-16 text-start active:bg-slate-100 dark:active:bg-slate-700">
            <span className="shrink-0 min-w-[3rem] text-center text-white font-bold rounded-lg px-2 py-1" style={{ background: r.color }}>{r.code}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold truncate">{r.isReal ? r.next : t('lb.toward', { x: r.toward })}</span>
              <span className="block text-xs text-slate-500 truncate">{r.isReal ? t('lb.gpsAge', { n: r.age ?? 0 }) : r.here ? t('lb.at', { s: r.next }) : t('m.nextStop', { s: r.next })}</span></span>
            {!r.isReal && !r.here && <span className="shrink-0 font-bold tabular-nums">{t('lb.in', { n: Math.max(1, Math.ceil(r.etaMin)) })}</span>}
            <span className="shrink-0 text-slate-300" aria-hidden>›</span></button></li>))}</ul>}</div>
      <label className="shrink-0 flex items-center justify-between gap-3 px-4 min-h-14 border-t border-slate-100 dark:border-slate-700 cursor-pointer">
        <span className="text-sm font-semibold">🚌 {t('lb.show')}{!showBuses && <span className="block text-xs font-normal text-slate-400">{t('lb.hidden')}</span>}</span>
        <input type="checkbox" role="switch" checked={showBuses} onChange={e => setShowBuses(e.target.checked)} className="w-6 h-6 accent-brand shrink-0"/></label>
    </div></div>, document.body)
}
