import { useEffect, useState } from 'react'
import { fetchJourney, type Journey, type JourneyLeg, type JourneyOption, type Stop } from '../lib/api'
import { useT } from '../lib/i18n'
import { useTrip } from '../lib/trip'
import type { TripPoint } from '../lib/tripLogic'
import { useToast } from './Toast'

const typeColor: Record<string, string> = { red_bus: 'bg-brand', ev_bus: 'bg-emerald-600', brt: 'bg-sky-600', pink_bus: 'bg-pink-500', other: 'bg-slate-500' }

function Leg({ l, first }: { l: JourneyLeg; first: boolean }) {
  const { t, arrow } = useT(), [open, setOpen] = useState(false)
  const pkr = (v: string | null) => (v === null ? t('j.fareNA') : t('j.pkr', { n: Number(v) }))
  return (<div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 p-3 text-sm">
    <div className="flex items-center gap-2">
      <span className={`text-white font-bold rounded-lg px-2 py-0.5 ${typeColor[l.transport_type] ?? 'bg-slate-500'}`}>{l.route_code}</span>
      <span className="text-slate-500 truncate">{l.route_name}</span></div>
    <p className="mt-2"><b>{t(first ? 'j.board' : 'j.changeHere')}</b> {l.board_stop}</p>
    <p><b>{t('j.getOff')}</b> {l.alight_stop}</p>
    <p className="text-xs text-slate-500 mt-1">{t('c.stops', { n: l.stops_count })} {arrow} {l.distance_km !== null ? `${l.distance_km} km · ` : ''}{l.ride_minutes === null ? '—' : `${l.ride_minutes} ${t('c.min')}`} · {pkr(l.fare)}</p>
    {l.return_direction && <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">{t('j.return')}</p>}
    {l.stop_names.length > 2 && <button onClick={() => setOpen(!open)} className="text-xs font-semibold text-brand mt-1 py-1">{open ? t('j.hideMid') : t('j.showMid', { n: l.stop_names.length - 2 })}</button>}
    {open && <ol className="mt-1 text-xs text-slate-500 list-decimal ps-5">{l.stop_names.slice(1, -1).map((n, i) => <li key={i}>{n}</li>)}</ol>}
  </div>)
}

function Option({ o, i, from, to }: { o: JourneyOption; i: number; from: Stop; to: Stop }) {
  const { t, arrow } = useT(), toast = useToast(), trip = useTrip()
  const mins = o.total_minutes, dur = mins === null ? '—' : mins >= 60 ? t('j.hr', { h: Math.floor(mins / 60), m: mins % 60 }) : `${mins} ${t('c.min')}`
  const fare = o.total_fare === null ? t('j.fareNA') : t('j.pkr', { n: Number(o.total_fare) })
  const title = o.kind === 'direct' ? t('j.direct') : t('j.change', { codes: o.legs.map(l => l.route_code).join(` ${arrow} `) })
  const alertMe = async () => {   // one alert per "get off here": each change stop, then the destination
    const pts: TripPoint[] = o.legs.map((l, k) => ({ name: l.alight_stop, lat: l.alight_lat, lng: l.alight_lng, kind: k === o.legs.length - 1 ? 'dest' : 'change' }))
    const r = await trip.start(pts)
    toast(r === 'ok' ? t('trip.started') : r === 'noGeo' ? t('trip.noGeo') : t('trip.geoDenied'), r === 'ok' ? 'success' : 'error')
  }
  const share = async () => {
    const text = `BusMate Karachi — ${from.stop_name} ${arrow} ${to.stop_name}\n${title}, ${dur}, ${fare}\n` +
      o.legs.map(l => `${l.route_code}: ${l.board_stop} ${arrow} ${l.alight_stop}`).join('\n')
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast(t('j.copied'), 'success') } } catch { /* cancelled */ }
  }
  return (<li className="animate-fade-up rounded-2xl border border-slate-200 dark:border-slate-700 p-3" style={{ animationDelay: `${i * 60}ms` }}>
    <div className="flex items-baseline justify-between gap-2"><b>{title}</b><span className="text-sm font-semibold">{dur} · {fare}</span></div>
    {o.next_bus_minutes !== null && <p className="text-xs mt-1 text-emerald-700 dark:text-emerald-300">{t('j.nextIn', { n: o.next_bus_minutes })}</p>}
    {o.estimated && <p className="text-xs mt-1 text-amber-700 dark:text-amber-300">{t('j.est')}</p>}
    <div className="grid gap-2 mt-2">
      {o.legs.map((l, k) => <div key={k}>{k > 0 && <p className="text-xs text-slate-500 my-1 ps-1">{t('j.wait', { n: o.transfer_wait_minutes ?? 10 })}</p>}<Leg l={l} first={k === 0}/></div>)}</div>
    <div className="mt-3 flex gap-2">
      <button onClick={alertMe} className="flex-1 h-11 rounded-xl bg-brand text-white text-sm font-semibold active:scale-95 transition-transform">🔔 {t('trip.start')}</button>
      <button onClick={share} className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold active:scale-95 transition-transform">{t('j.share')}</button></div>
  </li>)
}

export default function JourneyResults({ from, to, onData }: { from: Stop; to: Stop; onData?: (j: Journey) => void }) {
  const { t } = useT(), [j, setJ] = useState<Journey | null>(null), [err, setErr] = useState('')
  const load = () => { setErr(''); setJ(null); fetchJourney(from.id, to.id).then(j => { setJ(j); onData?.(j) }).catch(e => setErr(e.message)) }
  useEffect(load, [from.id, to.id])   // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <p className="text-sm text-brand">{err} <button onClick={load} className="underline font-semibold">{t('c.retry')}</button></p>
  if (!j) return <p className="text-sm text-slate-500 animate-pulse">{t('j.finding')}</p>
  if (!j.options.length) return <p className="text-sm">{t('j.none')}</p>
  return (<>
    <ul className="grid gap-3">{j.options.map((o, i) => <Option key={i} o={o} i={i} from={from} to={to}/>)}</ul>
    <p className="text-xs text-slate-500 mt-3">{t('j.disc')}</p></>)
}
