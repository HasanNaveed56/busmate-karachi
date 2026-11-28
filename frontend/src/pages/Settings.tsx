import { useEffect, useState, type ReactNode } from 'react'
import { useToast } from '../components/Toast'
import { alertUser, askNotifications, notifState, playChime, unlockAudio } from '../lib/alerts'
import { LANGS, useT } from '../lib/i18n'
import { getConsent, replayTour, setConsent } from '../lib/onboarding'
import { useReminders } from '../lib/reminders'
import { useSettings } from '../lib/settings'

const card = 'mt-4 rounded-2xl bg-white dark:bg-slate-800 shadow p-5'
function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (<div role="radiogroup" aria-label={label} className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map(o => <button key={String(o.v)} role="radio" aria-checked={o.v === value} onClick={() => onChange(o.v)}
      className={`min-h-12 rounded-xl px-2 text-sm font-semibold transition active:scale-95 ${o.v === value ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{o.label}</button>)}</div>)
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const { t } = useT()
  return (<button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="w-full min-h-12 flex items-center justify-between gap-3 text-start active:scale-[.99] transition">
    <span className="font-semibold">{label}</span>
    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${on ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-600'}`}>{on ? t('c.on') : t('c.off')}</span></button>)
}
const H = ({ children }: { children: ReactNode }) => <h2 className="font-bold text-lg">{children}</h2>

interface InstallEvent extends Event { prompt: () => Promise<void> }
export default function Settings() {
  const { t, lang, setLang } = useT(), { s, set } = useSettings(), rem = useReminders(), toast = useToast()
  const [perm, setPerm] = useState(notifState()), [install, setInstall] = useState<InstallEvent | null>(null)
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent) }
    window.addEventListener('beforeinstallprompt', h); return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])
  const [ck, setCk] = useState(getConsent())
  const ckLabel = ck === 'accepted' ? t('s.ckAcc') : ck === 'rejected' ? t('s.ckRej') : t('s.ckNone')
  const permText = { granted: t('s.notifGranted'), denied: t('s.notifDenied'), default: '', unsupported: t('s.notifNone') }[perm]
  const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })

  return (<section className="p-4 max-w-lg pb-8">
    <h1 className="text-2xl font-bold">{t('s.title')}</h1>

    <div className={card}><H>{t('s.lang')}</H>
      <Seg label={t('s.lang')} value={lang} onChange={setLang} options={LANGS.map(l => ({ v: l.id, label: l.label }))}/></div>

    <div className={card}><H>{t('s.alerts')}</H>
      <p className="mt-3 text-sm font-semibold">{t('s.lead')}</p>
      <Seg label={t('s.lead')} value={s.lead} onChange={v => set({ lead: v })} options={([2, 5, 10] as const).map(v => ({ v, label: t('s.leadMin', { n: v }) }))}/>
      <p className="mt-4 text-sm font-semibold">{t('s.dist')}</p>
      <Seg label={t('s.dist')} value={s.radius} onChange={v => set({ radius: v })} options={[{ v: 250 as const, label: t('s.near') }, { v: 400 as const, label: t('s.mid') }, { v: 700 as const, label: t('s.far') }]}/>
      <div className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-2">
        <Toggle on={s.sound} onChange={v => set({ sound: v })} label={t('s.sound')}/>
        {s.sound && <label className="flex items-center gap-3 py-2"><span className="text-sm w-24 shrink-0">{t('s.vol')}</span>
          <input type="range" min={0.1} max={1} step={0.1} value={s.volume} onChange={e => set({ volume: Number(e.target.value) })} className="flex-1 h-8 accent-brand" aria-label={t('s.vol')}/></label>}
        <Toggle on={s.vibrate} onChange={v => { set({ vibrate: v }); if (v) navigator.vibrate?.(150) }} label={t('s.vib')}/></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => { unlockAudio(); playChime('remind', true) }} className="min-h-12 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold px-2 active:scale-95 transition-transform">🔊 {t('s.testRem')}</button>
        <button onClick={() => { unlockAudio(); playChime('arrive', true) }} className="min-h-12 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold px-2 active:scale-95 transition-transform">🔔 {t('s.testArr')}</button></div>

      <div className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-3"><p className="font-semibold">{t('s.notif')}</p>
        {perm !== 'granted' && perm !== 'unsupported' && perm !== 'denied' &&
          <button onClick={async () => { setPerm(await askNotifications()) }} className="mt-2 w-full min-h-12 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">{t('s.notifAllow')}</button>}
        {permText && <p className="text-sm mt-1">{permText}</p>}
        {perm === 'granted' && <button onClick={() => { alertUser('remind', 'BusMate', t('s.testNote'), 'test'); toast(t('s.testNote'), 'success') }} className="mt-2 min-h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold active:scale-95 transition-transform">{t('s.test')}</button>}
        <p className="text-xs text-slate-500 mt-2">{t('s.notifHelp')}</p></div></div>

    <div className={card}><H>{t('s.myRem')}</H>
      {rem.list.length === 0 ? <p className="text-sm text-slate-500 mt-2">{t('s.noRem')}</p>
        : <ul className="mt-2 grid gap-2">{rem.list.map(r => <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-100 dark:bg-slate-700/60 ps-3 text-sm">
            <span className="min-w-0 truncate">{t('s.remItem', { code: r.routeCode, stop: r.stopName, t: hm(r.at) })}</span>
            <button onClick={() => rem.remove(r.id)} aria-label={t('c.cancel')} className="w-11 h-11 shrink-0">✕</button></li>)}</ul>}</div>

    <div className={card}><H>{t('s.cookies')}</H>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('s.ckState', { c: ckLabel })}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => { setConsent('rejected'); setCk('rejected') }} aria-pressed={ck === 'rejected'} className={`min-h-12 rounded-xl text-sm font-semibold px-2 active:scale-95 transition ${ck === 'rejected' ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{t('ck.reject')}</button>
        <button onClick={() => { setConsent('accepted'); setCk('accepted') }} aria-pressed={ck === 'accepted'} className={`min-h-12 rounded-xl text-sm font-semibold px-2 active:scale-95 transition ${ck === 'accepted' ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{t('ck.accept')}</button></div>
      <button onClick={replayTour} className="mt-3 w-full min-h-12 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold active:scale-95 transition-transform">{t('s.tour')}</button></div>

    <div className={card}><H>{t('s.display')}</H>
      <p className="mt-3 text-sm font-semibold">{t('s.text')}</p>
      <Seg label={t('s.text')} value={s.textSize} onChange={v => set({ textSize: v })} options={[{ v: 1 as const, label: t('s.t1') }, { v: 2 as const, label: t('s.t2') }, { v: 3 as const, label: t('s.t3') }]}/></div>

    <div className={card}><H>{t('s.app')}</H>
      {standalone ? <p className="text-sm mt-2">✓ {t('s.installed')}</p>
        : install ? <button onClick={async () => { await install.prompt(); setInstall(null) }} className="mt-2 w-full min-h-12 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">{t('s.install')}</button>
        : <p className="text-sm text-slate-500 mt-2">{t('s.installHelp')}</p>}
      <button onClick={() => { try { localStorage.removeItem('bm_recent') } catch { /* ignore */ } toast(t('s.cleared'), 'success') }} className="mt-3 min-h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold active:scale-95 transition-transform">{t('s.recent')}</button>
      <p className="text-xs text-slate-500 mt-4">{t('s.about')}</p></div>
  </section>)
}
