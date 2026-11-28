import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MapRoute } from '../lib/api'
import { useT } from '../lib/i18n'
import type { RouteGroups } from '../lib/routeColors'

function Check({ checked, indeterminate, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate && !checked }, [indeterminate, checked])
  return <input ref={ref} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} aria-label={label} className="w-6 h-6 rounded-md accent-brand shrink-0 cursor-pointer"/>
}

interface Props { groups: RouteGroups; selected: Set<number>; setSelected: (s: Set<number>) => void; showBuses: boolean; setShowBuses: (v: boolean) => void; onClose: () => void }

/** Route picker. On a phone it is a bottom sheet (about 2/3 of the screen) so the map stays visible above it and the list scrolls on its own;
 *  on a wide screen it is a card on the right. Rendered on <body> so the floating bottom bar can never cover it. */
export default function RoutePanel({ groups, selected, setSelected, showBuses, setShowBuses, onClose }: Props) {
  const { t } = useT(), { red, ev, colorOf } = groups, all = useMemo(() => [...red, ...ev], [red, ev]), [q, setQ] = useState('')
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, [onClose])
  const match = (r: MapRoute) => { const s = q.trim().toLowerCase(); return !s || r.route_code.toLowerCase().includes(s) || r.route_name.toLowerCase().includes(s) || r.points.some(p => p.stop_name.toLowerCase().includes(s)) }
  const setMany = (rs: MapRoute[], on: boolean) => { const n = new Set(selected); rs.forEach(r => (on ? n.add(r.id) : n.delete(r.id))); setSelected(n) }
  const toggle = (id: number) => { const n = new Set(selected); n.has(id) ? n.delete(id) : n.add(id); setSelected(n) }
  const count = (rs: MapRoute[]) => rs.filter(r => selected.has(r.id)).length
  const chip = 'h-9 px-4 rounded-full text-sm font-semibold active:scale-95 transition'

  const section = (title: string, rs: MapRoute[]) => { const list = rs.filter(match); return list.length === 0 ? null : (<div key={title}>
    <label className="sticky top-0 z-[1] flex items-center gap-3 px-4 min-h-11 bg-slate-100 dark:bg-slate-900 text-xs font-bold uppercase tracking-wide text-slate-500 cursor-pointer">
      <Check checked={count(list) === list.length} indeterminate={count(list) > 0} onChange={v => setMany(list, v)} label={`${t('m.selAll')} — ${title}`}/>{title}</label>
    {list.map(r => (<label key={r.id} className="flex items-center gap-3 px-4 min-h-14 cursor-pointer active:bg-slate-100 dark:active:bg-slate-700">
      <Check checked={selected.has(r.id)} onChange={() => toggle(r.id)} label={r.route_code}/>
      <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ background: colorOf(r.id) }} aria-hidden/>
      <b className="shrink-0">{r.route_code}</b><span className="text-sm text-slate-500 truncate">{r.route_name}</span></label>))}</div>) }
  const shown = [section(t('m.red'), red), section(t('m.evg'), ev)]

  return createPortal(<div className="fixed inset-0 z-30 pointer-events-none">
    <div role="dialog" aria-label={t('m.panel')} className="pointer-events-auto absolute inset-x-0 bottom-0 max-h-[68vh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-800 shadow-[0_-8px_30px_rgba(0,0,0,.25)] animate-sheet md:inset-x-auto md:end-4 md:top-20 md:bottom-4 md:w-80 md:max-h-none md:rounded-2xl md:animate-pop"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="shrink-0 pt-2 md:hidden"><div className="mx-auto w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600"/></div>
      <div className="shrink-0 flex items-center gap-2 ps-4 pe-2 min-h-12">
        <h2 className="font-bold text-lg flex-1">{t('m.panel')}</h2>
        <button onClick={onClose} className="h-10 px-4 rounded-full bg-brand text-white text-sm font-semibold active:scale-95 transition">{t('rp.done')}</button></div>
      <div className="shrink-0 px-4 pb-2 grid gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('rp.search')} type="search" enterKeyHint="search"
          className="h-11 rounded-xl bg-slate-100 dark:bg-slate-700/60 px-4 text-base outline-none focus:ring-2 ring-brand"/>
        <div className="flex gap-2 overflow-x-auto">
          <button onClick={() => setSelected(new Set(all.map(r => r.id)))} className={`${chip} ${selected.size === all.length && all.length > 0 ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{t('rp.all')}</button>
          <button onClick={() => setSelected(new Set())} className={`${chip} ${selected.size === 0 ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{t('rp.none')}</button>
          {red.length > 0 && <button onClick={() => setSelected(new Set(red.map(r => r.id)))} className={`${chip} bg-slate-100 dark:bg-slate-700 whitespace-nowrap`}>{t('m.red')}</button>}
          {ev.length > 0 && <button onClick={() => setSelected(new Set(ev.map(r => r.id)))} className={`${chip} bg-slate-100 dark:bg-slate-700 whitespace-nowrap`}>{t('m.evg')}</button>}</div></div>
      {/* min-h-0 + overflow-y-auto: this is what lets the list scroll inside a flex column on phones */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain border-t border-slate-100 dark:border-slate-700" style={{ WebkitOverflowScrolling: 'touch' }}>
        {shown.some(Boolean) ? shown : <p className="p-6 text-center text-sm text-slate-500">{t('rp.noMatch')}</p>}</div>
      <label className="shrink-0 flex items-center justify-between gap-3 px-4 min-h-14 border-t border-slate-100 dark:border-slate-700 cursor-pointer">
        <span className="text-sm font-semibold">🚌 {t('m.showBuses')}<span className="block text-xs font-normal text-slate-400">{selected.size === 0 ? t('m.pickRoute') : t('m.visible', { n: selected.size, m: all.length })}</span></span>
        <input type="checkbox" role="switch" checked={showBuses} onChange={e => setShowBuses(e.target.checked)} className="w-6 h-6 accent-brand shrink-0"/></label>
    </div></div>, document.body)
}
