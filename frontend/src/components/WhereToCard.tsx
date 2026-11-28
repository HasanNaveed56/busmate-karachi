import { useEffect, useState } from 'react'
import type { Stop } from '../lib/api'
import { useT } from '../lib/i18n'
import LocationInput from './LocationInput'

interface Props { from: Stop | null; to: Stop | null; setFrom: (s: Stop | null) => void; setTo: (s: Stop | null) => void
  open: boolean; setOpen: (v: boolean) => void; onHere: () => void; onPick: (k: 'from' | 'to') => void; picking: 'from' | 'to' | null; onFind: () => void }

export default function WhereToCard({ from, to, setFrom, setTo, open, setOpen, onHere, onPick, picking, onFind }: Props) {
  const { t } = useT(), [tip, setTip] = useState(true)
  useEffect(() => { const x = setTimeout(() => setTip(false), 4500); return () => clearTimeout(x) }, [])
  const field = 'rounded-2xl bg-slate-100 dark:bg-slate-700/60 transition-shadow'
  const mapBtn = (k: 'from' | 'to') => (<button type="button" onClick={() => onPick(k)} aria-pressed={picking === k}
    className={`shrink-0 h-9 px-3.5 rounded-full text-sm font-semibold active:scale-95 transition ${picking === k ? 'bg-brand text-white' : 'bg-slate-200 dark:bg-slate-600'}`}>{t('m.mapPill')}</button>)

  if (!open) return (<button onClick={() => setOpen(true)} aria-label={t('m.where')} className="absolute z-[1000] top-3 start-3 max-w-[calc(100%-9.5rem)] md:max-w-xs h-12 ps-4 pe-5 rounded-full bg-white dark:bg-slate-800 shadow-lg flex items-center gap-2 font-bold text-brand active:scale-95 transition">
    <svg className="shrink-0" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span className="truncate">{to ? to.stop_name : t('m.where')}</span></button>)

  return (<div className="absolute z-[1000] top-3 start-3 end-3 sm:end-auto sm:w-[26rem] rounded-2xl bg-white dark:bg-slate-800 shadow-2xl p-3 animate-pop">
    <div className="flex items-center justify-between"><h2 className="ps-1 text-lg font-extrabold text-brand leading-tight">{t('m.where')}</h2>
      <button onClick={() => setOpen(false)} aria-label={t('m.collapse')} className="w-10 h-10 -me-1 grid place-items-center text-slate-400 active:scale-90 transition"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 15 6-6 6 6"/></svg></button></div>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className={`relative ${field} ${picking === 'from' ? 'ring-2 ring-brand' : ''}`}>
        {tip && <span role="tooltip" className="absolute -top-9 start-2 z-[60] whitespace-nowrap rounded-full bg-white dark:bg-slate-700 text-xs px-3 py-1.5 shadow-lg animate-pop pointer-events-none">{t('m.hereTip')}
          <span className="absolute -bottom-1 start-4 w-2.5 h-2.5 rotate-45 bg-white dark:bg-slate-700"/></span>}
        <LocationInput value={from} onChange={setFrom} placeholder={t('m.dep')} action={mapBtn('from')}
          dot={<button type="button" onClick={() => { setTip(false); onHere() }} onFocus={() => setTip(true)} onBlur={() => setTip(false)} aria-label={t('m.hereTip')} title={t('m.hereTip')}
            className="block w-6 h-6 rounded-full bg-[#0A84FF] ring-[3px] ring-white dark:ring-slate-600 shadow-md active:scale-90 transition"/>}/></div>
      <div className={`${field} ${picking === 'to' ? 'ring-2 ring-brand' : ''}`}>
        <LocationInput value={to} onChange={setTo} placeholder={t('m.dest')} action={mapBtn('to')}
          dot={<svg width="22" height="22" viewBox="0 0 24 24" fill="#D62828" aria-hidden><path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12zm0-9a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>}/></div>
    </div>
    <button onClick={onFind} className="mt-2.5 w-full h-12 rounded-xl bg-brand text-white text-base font-bold active:scale-[.98] transition-transform shadow-md">{t('m.findRoute')}</button>
  </div>)
}
