import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchStopArrivals, getMapRoutes, type Stop, type StopArrival } from '../lib/api'
import { buildPlans, fmtClock, hhmm, serviceWindow, stopBoard, type Pass, type Plan } from '../lib/busSim'
import { groupRoutes } from '../lib/routeColors'
import { useT } from '../lib/i18n'
import { useReminders } from '../lib/reminders'
import { useSettings } from '../lib/settings'
import { useToast } from './Toast'

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600)
  const p = (n: number) => String(n).padStart(2, '0'); return (h ? `${h}:` : '') + `${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` }
const badgeKey = { timetable: 'nb.timetable', frequency: 'nb.frequency', unavailable: 'nb.unavail' } as const

/** Timetable list from the server: the fallback when route timing data is missing or buses are not running. */
function ScheduleList({ stop }: { stop: Stop }) {
  const { t } = useT(), toast = useToast(), rem = useReminders(), { s } = useSettings()
  const [arr, setArr] = useState<StopArrival[] | null>(null), [err, setErr] = useState(''), [now, setNow] = useState(Date.now())
  const load = useCallback(() => { setErr(''); fetchStopArrivals(stop.id).then(setArr).catch(e => setErr(e.message)) }, [stop.id])
  useEffect(() => { setArr(null); load() }, [load])
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  // One minute after a scheduled time passes with no confirmation, move on to the next scheduled bus.
  const stale = arr?.some(a => a.scheduled_arrival && now - new Date(a.scheduled_arrival).getTime() > 60_000)
  useEffect(() => { if (stale) load() }, [stale, load])

  const remind = async (a: StopArrival) => {
    const r = await rem.toggle({ routeId: a.route_id, routeCode: a.route_code, stopId: stop.id, stopName: stop.stop_name, at: new Date(a.scheduled_arrival!).getTime() })
    if (r === 'added') toast(t('nb.remSet', { n: s.lead }), 'success')
    else if (r === 'noPerm') toast(`${t('nb.remSet', { n: s.lead })}. ${t('nb.remNoPerm')}`, 'info')
    else if (r === 'removed') toast(t('nb.remOff'))
    else toast(t('nb.tooSoon', { n: s.lead }), 'info')
  }

  if (err) return <p className="text-sm text-brand">{err} <button onClick={load} className="underline font-semibold">{t('c.retry')}</button></p>
  if (!arr) return <p className="text-sm text-slate-500 animate-pulse">{t('nb.loading')}</p>
  if (arr.length === 0) return <p className="text-sm text-slate-500">{t('nb.none')}</p>
  return (<ul className="grid gap-2">{arr.slice(0, 4).map((a, i) => {
    const ms = a.scheduled_arrival ? new Date(a.scheduled_arrival).getTime() - now : null
    const on = a.scheduled_arrival ? rem.has(a.route_id, new Date(a.scheduled_arrival).getTime()) : false
    return (<li key={`${a.route_id}-${i}`} className="animate-fade-up rounded-2xl bg-slate-100 dark:bg-slate-700/60 p-3 flex items-center justify-between gap-3" style={{ animationDelay: `${i * 60}ms` }}>
      <div className="min-w-0"><b>{a.route_code}</b> <span className="text-sm text-slate-500 truncate">{a.route_name}</span>
        <div className="text-xs text-slate-500">{t(badgeKey[a.estimate_type])}{!a.data_verified && a.estimate_type !== 'unavailable' ? ` · ${t('nb.unverified')}` : ''}</div></div>
      {ms === null ? <span className="text-xs text-slate-500 text-end">{t('nb.noEst')}</span>
        : ms > 0 ? <div className="flex items-center gap-2 shrink-0">
            <div className="text-end"><div dir="ltr" className="font-mono text-xl font-bold bg-amber text-navy rounded-lg px-2">{clock(ms)}</div><div className="text-xs text-slate-500">{t('nb.sched', { t: hhmm(a.scheduled_arrival!) })}</div></div>
            <button onClick={() => remind(a)} aria-pressed={on} aria-label={on ? t('nb.remOn') : t('nb.remind')} title={on ? t('nb.remOn') : t('nb.remind')}
              className={`w-11 h-11 rounded-full grid place-items-center active:scale-90 transition ${on ? 'bg-brand text-white' : 'bg-white dark:bg-slate-800 text-slate-500'}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/></svg></button></div>
        : <div className="text-xs text-end shrink-0 max-w-[9rem]"><b>{t('nb.reached')}</b><br/>{t('nb.waiting')}</div>}
    </li>)})}</ul>)
}

/** What a rider wants at a stop: which buses are coming (and in how many minutes) and which just left. */
export default function NextBus({ stop, onShowRoute }: { stop: Stop; onShowRoute?: (routeId: number) => void }) {
  const { t } = useT(), toast = useToast(), rem = useReminders(), { s } = useSettings()
  const [plans, setPlans] = useState<Plan[] | null>(null), [failed, setFailed] = useState(false), [now, setNow] = useState(Date.now())
  useEffect(() => { let on = true; getMapRoutes().then(r => on && setPlans(buildPlans(r))).catch(() => on && setFailed(true)); return () => { on = false } }, [])
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  const board = useMemo(() => (plans ? stopBoard(plans, stop.id, now) : null), [plans, stop.id, now])
  const colorOf = useMemo(() => groupRoutes((plans ?? []).map(p => p.route)).colorOf, [plans])
  if (failed || (plans && !plans.some(p => p.paths.out.stops.some(x => x.stop_id === stop.id)))) return <ScheduleList stop={stop}/>
  if (!board || !plans) return <p className="text-sm text-slate-500 animate-pulse">{t('nb.loading')}</p>
  if (board.coming.length === 0 && board.left.length === 0) {
    const w = serviceWindow(plans)
    return (<div className="grid gap-3">{w && <p className="text-sm text-slate-600 dark:text-slate-300">{t('sb.closed', { a: hhmm(w.first), b: hhmm(w.last) })}</p>}<ScheduleList stop={stop}/></div>)
  }
  const remind = async (a: Pass) => {
    const r = await rem.toggle({ routeId: a.routeId, routeCode: a.code, stopId: stop.id, stopName: stop.stop_name, at: a.at })
    if (r === 'added') toast(t('nb.remSet', { n: s.lead }), 'success')
    else if (r === 'noPerm') toast(`${t('nb.remSet', { n: s.lead })}. ${t('nb.remNoPerm')}`, 'info')
    else if (r === 'removed') toast(t('nb.remOff'))
    else toast(t('nb.tooSoon', { n: s.lead }), 'info')
  }
  const status = (a: Pass) => a.here ? t('sb.atStop') : !a.enRoute ? t('sb.leaves', { t: fmtClock(a.depMs) }) : a.stopsAway === 0 ? t('sb.next') : t('sb.away', { n: a.stopsAway })
  const pill = (a: Pass) => (<button type="button" disabled={!onShowRoute} onClick={() => onShowRoute?.(a.routeId)} aria-label={onShowRoute ? `${a.code} — ${t('sb.showRoute')}` : a.code}
    className="shrink-0 min-w-[2.75rem] text-center text-white text-sm font-bold rounded-lg px-2 py-1 disabled:cursor-default" style={{ background: colorOf(a.routeId) }}>{a.code}</button>)
  return (<div>
    {board.coming.length > 0 && <>
      <p className="text-xs font-semibold text-slate-500 mb-2">{t('sb.coming')}</p>
      <ul className="grid gap-2">{board.coming.slice(0, 5).map(a => {
        const near = a.here || a.etaMin < 1, on = rem.has(a.routeId, a.at)
        return (<li key={`${a.code}-${a.dir}-${a.depMs}`} className="rounded-xl bg-slate-50 dark:bg-slate-700/40 p-3 flex items-center gap-3">
          {pill(a)}
          <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{t('sb.toward', { x: a.toward })}</div><div className="text-xs text-slate-500">{status(a)} · {fmtClock(a.at)}</div></div>
          <div className={`shrink-0 text-end font-semibold tabular-nums ${near ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
            {a.here ? <span className="text-sm">{t('sb.now')}</span> : near ? <span className="text-sm">{t('sb.now')}</span> : <span className="text-xl">{t('sb.min', { n: Math.ceil(a.etaMin) })}</span>}</div>
          <button onClick={() => remind(a)} aria-pressed={on} aria-label={on ? t('nb.remOn') : t('nb.remind')} title={on ? t('nb.remOn') : t('nb.remind')}
            className={`shrink-0 w-11 h-11 rounded-full grid place-items-center active:scale-90 transition ${on ? 'bg-brand text-white' : 'text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-600/60'}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/></svg></button>
        </li>)})}</ul></>}
    {board.left.length > 0 && <>
      <p className="text-xs font-semibold text-slate-500 mt-4 mb-1">{t('sb.left')}</p>
      <ul className="divide-y divide-slate-100 dark:divide-slate-700">{board.left.slice(0, 3).map(a => (
        <li key={`${a.code}-${a.dir}-${a.depMs}`} className="py-2 flex items-center gap-3 text-sm text-slate-500 opacity-80">
          {pill(a)}<span className="min-w-0 flex-1 truncate">{t('sb.toward', { x: a.toward })}</span><span className="shrink-0 text-xs">{t('sb.ago', { n: Math.max(1, Math.round(a.etaMin)) })}</span></li>))}</ul></>}
    <p className="mt-3 text-[11px] text-slate-400">{t('sb.note')}</p>
  </div>)
}
