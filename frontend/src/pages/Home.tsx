import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import HeartButton from '../components/HeartButton'
import JourneyResults from '../components/JourneyResults'
import LocationInput from '../components/LocationInput'
import NextBus from '../components/NextBus'
import Sheet from '../components/Sheet'
import { useToast } from '../components/Toast'
import { fetchNearbyStopsWide, type Stop } from '../lib/api'
import { useT } from '../lib/i18n'
import { allowsOptional } from '../lib/onboarding'

const press = 'active:scale-95 transition-transform duration-150'
const RECENT = 'bm_recent'
type Trip = { from: Stop; to: Stop }
export const loadRecent = (): Trip[] => { try { return JSON.parse(localStorage.getItem(RECENT) ?? '[]') } catch { return [] } }
const saveRecent = (t: Trip) => {
  if (!allowsOptional()) return loadRecent()   // cookies rejected: do not keep recent trips
  const next = [t, ...loadRecent().filter(x => !(x.from.id === t.from.id && x.to.id === t.to.id))].slice(0, 4)
  try { localStorage.setItem(RECENT, JSON.stringify(next)) } catch { /* ignore */ }
  return next
}

export default function Home() {
  const go = useNavigate(), toast = useToast(), { t, arrow } = useT()
  const [from, setFrom] = useState<Stop | null>(null), [to, setTo] = useState<Stop | null>(null), [open, setOpen] = useState(false), [recent, setRecent] = useState(loadRecent)

  const locate = () => {
    if (!navigator.geolocation) return toast(t('home.noLoc'), 'error')
    toast(t('home.finding'))
    navigator.geolocation.getCurrentPosition(
      async p => { try {
          const { stops: near, radius } = await fetchNearbyStopsWide(p.coords.latitude, p.coords.longitude)
          if (near[0]) { setFrom(near[0]); toast(t('home.nearest', { name: near[0].stop_name, m: Math.round(near[0].distance_km * 1000) }), 'success') }
          else toast(t('home.noneNear', { km: radius }), 'info')
        } catch (e) { toast((e as Error).message, 'error') } },
      () => toast(t('home.denied'), 'error'), { timeout: 8000 })
  }
  const find = () => {
    if (!from) return toast(t('home.needFrom'), 'error')
    if (!to) return toast(t('home.needTo'), 'error')
    if (from.id === to.id) return toast(t('home.same'), 'error')
    setRecent(saveRecent({ from, to })); setOpen(true)
  }
  const swap = () => { setFrom(to); setTo(from) }
  const reuse = (r: Trip) => { setFrom(r.from); setTo(r.to) }

  const ico = (d: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d}/></svg>
  const quick = [
    ['home.nearby', () => go('/map?nearby=1'), 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.2a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z'],
    ['home.browse', () => go('/routes'), 'M4 6h16M4 12h16M4 18h10'],
    ['home.next', find, 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'],
    ['home.live', () => go('/map?mode=live'), 'M3 12h3l2-6 4 12 3-9 2 3h4'],
  ] as const

  return (<section className="p-4 pb-6">
    <div className="max-w-lg">
      <h1 className="text-[1.7rem] sm:text-3xl font-extrabold">{t('home.title')}</h1>
      <p className="mt-1.5 text-slate-500 dark:text-slate-400">{t('home.sub')}</p>

      <div data-tour="search" className="relative z-30 mt-5 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/70 dark:border-slate-700 shadow-sm p-2">
        <div className="relative">
          <LocationInput value={from} onChange={setFrom} placeholder={t('home.from')}
            dot={<span className="block w-2.5 h-2.5 rounded-full border-2 border-emerald-500"/>}
            action={<button type="button" onClick={locate} aria-label={t('home.useLoc')} className={`text-brand w-9 h-9 grid place-items-center ${press}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg></button>}/>
          <div className="mx-3 border-t border-slate-100 dark:border-slate-700"/>
          <LocationInput value={to} onChange={setTo} placeholder={t('home.to')}
            dot={<span className="block w-2.5 h-2.5 rounded-sm bg-brand"/>}
            action={<button type="button" onClick={swap} aria-label={t('home.swap')} className={`text-slate-400 w-9 h-9 text-lg ${press}`}>⇅</button>}/>
        </div>
        <button onClick={find} className={`mt-1 w-full h-12 rounded-xl bg-brand text-white font-semibold text-base ${press}`}>{t('home.find')}</button>
      </div>

      {recent.length > 0 && <div className="mt-4"><p className="text-xs font-semibold text-slate-500 mb-2">{t('home.recent')}</p>
        <div className="flex gap-2 overflow-x-auto pb-1">{recent.map(r => (
          <button key={`${r.from.id}-${r.to.id}`} onClick={() => reuse(r)} className={`shrink-0 max-w-[14rem] truncate rounded-full bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 px-3 py-2 text-sm ${press}`}>
            {r.from.stop_name} {arrow} {r.to.stop_name}</button>))}</div></div>}

      <div data-tour="quick" className="mt-4 grid grid-cols-2 gap-3">
        {quick.map(([k, fn, d]) => (
          <button key={k} onClick={fn} className={`flex items-center gap-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/70 dark:border-slate-700 p-3.5 text-start text-sm font-semibold hover:border-slate-300 ${press}`}>
            <span className="shrink-0 w-10 h-10 rounded-xl bg-brand/10 text-brand grid place-items-center">{ico(d)}</span>{t(k)}</button>))}
      </div>

      <div data-tour="board" className="mt-6 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 p-4">
        <div className="flex items-center justify-between"><h2 className="font-semibold">{t('home.board')}</h2>{from && <HeartButton kind="stops" id={from.id} label={from.stop_name}/>}</div>
        {from && <p className="text-xs text-slate-500 mt-0.5">{from.stop_name}</p>}
        <div className="mt-3">{from ? <NextBus stop={from}/> : <p className="text-sm text-slate-500">{t('home.pickStop')}</p>}</div>
      </div>
    </div>

    {open && from && to && <Sheet title={t('home.journey')} onClose={() => setOpen(false)}>
      <p className="text-sm text-slate-500 mb-3">{from.stop_name} {arrow} {to.stop_name}</p>
      <JourneyResults from={from} to={to}/>
    </Sheet>}
  </section>)
}
