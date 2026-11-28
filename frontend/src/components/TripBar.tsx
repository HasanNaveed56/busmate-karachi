import { useT } from '../lib/i18n'
import { useTrip } from '../lib/trip'
import { fmtDist } from '../lib/tripLogic'

export default function TripBar() {
  const { active, dist, stop } = useTrip(), { t } = useT()
  const target = active?.points[active.idx]
  if (!active || !target) return null
  return (<div role="status" className="fixed z-30 inset-x-4 bottom-24 md:bottom-4 md:max-w-md md:mx-auto rounded-2xl bg-navy text-white shadow-xl p-3 flex items-center gap-3 animate-pop">
    <span className="text-xl" aria-hidden>🔔</span>
    <div className="min-w-0 flex-1"><div className="text-sm font-semibold truncate">{t('trip.bar', { name: target.name })}</div>
      <div className="text-xs opacity-80">{dist === null ? t('c.loading') : t('trip.away', { d: fmtDist(dist) })}</div></div>
    <button onClick={stop} className="shrink-0 h-10 px-4 rounded-xl bg-white/15 text-sm font-semibold active:scale-95 transition-transform">{t('trip.stop')}</button></div>)
}
