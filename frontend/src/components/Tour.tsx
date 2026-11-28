import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../lib/i18n'
import { finishTour, tourDoneAt } from '../lib/onboarding'
import type { Key } from '../lib/strings'

// `sel` = value of the data-tour attribute to highlight (none = centred welcome card); `path` = page that must be open for that step.
const STEPS = [
  { sel: null, path: '/' }, { sel: 'search', path: '/' }, { sel: 'quick', path: '/' }, { sel: 'board', path: '/' },
  { sel: 'nav', path: '/' }, { sel: 'tools', path: '/' }, { sel: 'layers', path: '/map?mode=live' },
] as const
type R = { x: number; y: number; w: number; h: number }
const PAD = 8

/** Automatic first-visit tour: spotlight + short card with Next / Back / Skip. */
export default function Tour() {
  const { t } = useT(), go = useNavigate(), loc = useLocation()
  const [active, setActive] = useState(false), [i, setI] = useState(0), [rect, setRect] = useState<R | null>(null), target = useRef<HTMLElement | null>(null), next = useRef<HTMLButtonElement>(null)
  const step = STEPS[i]

  useEffect(() => {   // start on the very first visit
    const start = () => { if (tourDoneAt() === null) { setI(0); setActive(true) } }
    const id = window.setTimeout(start, 900)
    window.addEventListener('bm-tour-replay', start)
    return () => { window.clearTimeout(id); window.removeEventListener('bm-tour-replay', start) }
  }, [])

  const end = useCallback(() => { setActive(false); finishTour(); go('/') }, [go])

  useEffect(() => {   // open the right page, then find the element to highlight (it may take a moment to appear)
    if (!active) return
    if (loc.pathname !== new URL(step.path, 'http://x').pathname) go(step.path)
    target.current = null; setRect(null)
    if (!step.sel) return
    let tries = 0, timer = 0
    const find = () => {
      const el = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${step.sel}"]`)).find(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
      if (el) { target.current = el; el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
      else if (tries++ < 25) timer = window.setTimeout(find, 120)
    }
    find()
    return () => window.clearTimeout(timer)
  }, [active, i])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {   // follow the element while the page scrolls, resizes or animates
    if (!active) return
    const read = () => {
      const el = target.current; if (!el) return
      const b = el.getBoundingClientRect(), r = { x: b.left - PAD, y: b.top - PAD, w: b.width + PAD * 2, h: b.height + PAD * 2 }
      setRect(p => (p && Math.abs(p.x - r.x) < 1 && Math.abs(p.y - r.y) < 1 && Math.abs(p.w - r.w) < 1 && Math.abs(p.h - r.h) < 1 ? p : r))
    }
    const id = window.setInterval(read, 100)
    return () => window.clearInterval(id)
  }, [active])

  useEffect(() => { if (active) next.current?.focus() }, [active, i])
  useEffect(() => {
    if (!active) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const fwd = (e.key === 'ArrowRight') !== (document.documentElement.dir === 'rtl'); if (fwd) go2(1); else go2(-1) } }
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k)
  })
  const go2 = (d: 1 | -1) => { if (d === 1 && i === STEPS.length - 1) return end(); setI(Math.max(0, Math.min(STEPS.length - 1, i + d))) }

  if (!active) return null
  const vw = window.innerWidth, vh = window.innerHeight, W = Math.min(352, vw - 24)
  let pos: CSSProperties
  if (!rect) pos = { left: (vw - W) / 2, top: Math.max(16, vh / 2 - 140) }
  else {
    const left = Math.max(12, Math.min(vw - W - 12, rect.x + rect.w / 2 - W / 2))
    pos = vh - (rect.y + rect.h) >= 230 ? { left, top: rect.y + rect.h + 12 } : rect.y >= 230 ? { left, bottom: vh - rect.y + 12 } : { left, bottom: 16 }
  }
  const key = (n: 't' | 'b') => `tour.${i + 1}.${n}` as Key
  return (<div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-label={t('tour.label')}>
    {rect ? <div aria-hidden className="absolute rounded-2xl pointer-events-none transition-all duration-300 ease-out ring-2 ring-white/80"
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, boxShadow: '0 0 0 9999px rgba(15,23,42,.6)' }}/>
      : <div aria-hidden className="absolute inset-0 bg-slate-900/60"/>}
    <div style={{ width: W, ...pos }} className="absolute rounded-2xl bg-white dark:bg-slate-800 shadow-2xl p-4 animate-pop">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5" aria-hidden>{STEPS.map((_, n) => <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-5 bg-brand' : 'w-1.5 bg-slate-300 dark:bg-slate-600'}`}/>)}</div>
        <span className="text-xs text-slate-500">{t('tour.step', { n: i + 1, m: STEPS.length })}</span></div>
      <h2 id="tour-title" className="mt-3 text-lg font-bold leading-snug">{t(key('t'))}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t(key('b'))}</p>
      <div className="mt-4 flex items-center gap-2">
        <button onClick={end} className="h-11 px-2 text-sm font-semibold text-slate-500 active:scale-95 transition-transform">{t('tour.skip')}</button>
        <span className="flex-1"/>
        {i > 0 && <button onClick={() => go2(-1)} className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold active:scale-95 transition-transform">{t('tour.back')}</button>}
        <button ref={next} onClick={() => go2(1)} className="h-11 px-5 rounded-xl bg-brand text-white text-sm font-semibold active:scale-95 transition-transform">{i === STEPS.length - 1 ? t('tour.done') : t('tour.next')}</button></div>
    </div></div>)
}
