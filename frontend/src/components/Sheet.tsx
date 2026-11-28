import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../lib/i18n'
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useT()
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k)
  }, [onClose])
  // Rendered on <body>: inside the page's animated wrapper it would be trapped under the bottom navigation bar.
  return createPortal(<div className="fixed inset-0 z-40 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
    <div className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade" onClick={onClose}/>
    <div className="relative w-full md:max-w-md bg-white dark:bg-slate-800 rounded-t-3xl md:rounded-3xl p-5 pb-8 shadow-2xl animate-sheet max-h-[85vh] overflow-auto">
      <div className="flex items-center justify-between mb-3"><h2 className="text-lg font-bold">{title}</h2>
        <button onClick={onClose} aria-label={t('c.close')} className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-700 active:scale-90 transition">✕</button></div>
      {children}</div></div>, document.body)
}
