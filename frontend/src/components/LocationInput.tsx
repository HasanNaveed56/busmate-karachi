import { useEffect, useId, useState, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import { fetchStops, type Stop } from '../lib/api'

interface Props { value: Stop | null; onChange: (s: Stop | null) => void; placeholder: string; dot: ReactNode; action?: ReactNode }

export default function LocationInput({ value, onChange, placeholder, dot, action }: Props) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [hi, setHi] = useState(0)
  const [items, setItems] = useState<Stop[]>([]), [loading, setLoading] = useState(false), [err, setErr] = useState('')
  const id = useId(), { t } = useT()
  useEffect(() => { setText(value?.stop_name ?? '') }, [value])
  useEffect(() => {
    if (!open) return
    const ctl = new AbortController()
    setLoading(true); setErr('')
    const t = setTimeout(() => {
      fetchStops({ search: value && text === value.stop_name ? '' : text, page_size: 8 }, ctl.signal)
        .then(p => { setItems(p.items); setHi(0) })
        .catch(e => { if (e.name !== 'AbortError') setErr(e.message) })
        .finally(() => { if (!ctl.signal.aborted) setLoading(false) })
    }, 250)
    return () => { clearTimeout(t); ctl.abort() }
  }, [text, open])   // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (s: Stop) => { onChange(s); setOpen(false) }
  const empty = !loading && !err && items.length === 0
  return (<div className={`relative flex-1 min-w-0 ${open ? 'z-40' : 'z-0'}`}>
    <div className="flex items-center gap-3 h-12 px-3">
      <span className="shrink-0">{dot}</span>
      <input role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" value={text} placeholder={placeholder}
        onChange={e => { setText(e.target.value); if (value) onChange(null); setOpen(true) }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, items.length - 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)) }
          else if (e.key === 'Enter' && open && items[hi]) { e.preventDefault(); pick(items[hi]) }
          else if (e.key === 'Escape') setOpen(false)
        }}
        className="flex-1 min-w-0 bg-transparent outline-none text-sm placeholder:text-slate-400"/>
      {value && <button type="button" aria-label={t('c.clear')} onClick={() => { onChange(null); setText('') }} className="text-slate-400 w-9 h-9">✕</button>}
      {action}</div>
    {open && <ul id={id} role="listbox" className="animate-pop absolute start-0 end-0 top-full mt-1 z-50 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 max-h-60 overflow-auto py-1">
      {loading && <li className="px-4 py-3 text-sm text-slate-500">{t('loc.searching')}</li>}
      {err && <li className="px-4 py-3 text-sm text-brand">{err}</li>}
      {empty && <li className="px-4 py-3 text-sm text-slate-500">{t('loc.none')}</li>}
      {!loading && items.map((s, i) => <li key={s.id} role="option" aria-selected={i === hi} onPointerDown={e => { e.preventDefault(); pick(s) }} onMouseEnter={() => setHi(i)}
        className={`px-4 py-2.5 cursor-pointer text-sm ${i === hi ? 'bg-brand/10' : ''}`}>
        <div className="font-medium truncate">{s.stop_name}</div>{s.landmark && <div className="text-xs text-slate-500 truncate">{s.landmark}</div>}</li>)}
    </ul>}
  </div>)
}
