import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n'
import { COOKIE_DELAY_MS, getConsent, setConsent, tourDoneAt } from '../lib/onboarding'

/** Slides up from the bottom of the screen 2 minutes after the tour ends or is skipped, then slides back down once the visitor chooses. */
export default function CookieBanner() {
  const { t } = useT(), [phase, setPhase] = useState<'wait' | 'in' | 'out' | 'gone'>(getConsent() ? 'gone' : 'wait')
  useEffect(() => {
    if (phase !== 'wait') return
    let timer: number | undefined
    const arm = () => {
      window.clearTimeout(timer)
      const at = tourDoneAt(); if (at === null) return                     // tour still pending: wait for it to end
      timer = window.setTimeout(() => { if (!getConsent()) setPhase('in') }, Math.max(1500, at + COOKIE_DELAY_MS - Date.now()))
    }
    arm(); window.addEventListener('bm-tour-done', arm); window.addEventListener('bm-tour-replay', arm)
    return () => { window.clearTimeout(timer); window.removeEventListener('bm-tour-done', arm); window.removeEventListener('bm-tour-replay', arm) }
  }, [phase])
  if (phase === 'wait' || phase === 'gone') return null
  const choose = (c: 'accepted' | 'rejected') => { setConsent(c); setPhase('out'); window.setTimeout(() => setPhase('gone'), 420) }
  return (<div role="dialog" aria-live="polite" aria-labelledby="ck-title" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    className={`fixed inset-x-0 bottom-0 z-[80] px-3 pb-3 pointer-events-none ${phase === 'in' ? 'animate-cookie-in' : 'animate-cookie-out'}`}>
    <div className="pointer-events-auto mx-auto max-w-xl rounded-2xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 p-4">
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none" aria-hidden>🍪</span>
        <div className="min-w-0"><h2 id="ck-title" className="font-semibold">{t('ck.title')}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('ck.body')}</p></div></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => choose('rejected')} className="h-11 rounded-xl border border-slate-300 dark:border-slate-600 font-semibold active:scale-95 transition-transform">{t('ck.reject')}</button>
        <button onClick={() => choose('accepted')} className="h-11 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">{t('ck.accept')}</button></div>
    </div></div>)
}
