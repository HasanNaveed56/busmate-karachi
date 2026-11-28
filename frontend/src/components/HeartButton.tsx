import { useState } from 'react'
import { useT } from '../lib/i18n'
import { useFavorites } from '../lib/favorites'
import { useToast } from './Toast'

export default function HeartButton({ kind, id, label }: { kind: 'routes' | 'stops'; id: number; label: string }) {
  const { signedIn, isRoute, isStop, toggle } = useFavorites(), toast = useToast(), { t } = useT(), [busy, setBusy] = useState(false)
  const on = kind === 'routes' ? isRoute(id) : isStop(id)
  const click = async () => {
    if (!signedIn) return toast(t('c.signInSave'), 'info')
    setBusy(true)
    try { toast(t((await toggle(kind, id)) === 'added' ? 'c.saved' : 'c.removed', { x: label }), 'success') }
    catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  return (<button onClick={click} disabled={busy} aria-pressed={on} aria-label={t(on ? 'fav.rem' : 'fav.add', { x: label })}
    className={`shrink-0 w-11 h-11 grid place-items-center rounded-full active:scale-90 transition disabled:opacity-50 ${on ? 'text-brand' : 'text-slate-400'}`}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20.5s-8-4.7-8-10.3A4.5 4.5 0 0 1 12 7.6a4.5 4.5 0 0 1 8 2.6c0 5.6-8 10.3-8 10.3z"/></svg></button>)
}
