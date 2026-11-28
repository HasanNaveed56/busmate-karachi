import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
type Kind = 'info' | 'error' | 'success'
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {})
export const useToast = () => useContext(Ctx)
const color: Record<Kind, string> = { info: 'bg-navy', error: 'bg-brand', success: 'bg-emerald-600' }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: Kind }[]>([])
  const push = useCallback((msg: string, kind: Kind = 'info') => {
    const id = Math.random()
    setItems(x => [...x.slice(-2), { id, msg, kind }])
    setTimeout(() => setItems(x => x.filter(i => i.id !== id)), kind === 'success' && msg.length > 40 ? 6000 : 3500)
  }, [])
  return (<Ctx.Provider value={push}>{children}
    <div className="fixed top-16 inset-x-4 z-50 flex flex-col items-center gap-2 pointer-events-none" aria-live="polite">
      {items.map(i => <div key={i.id} role="status" className={`animate-pop ${color[i.kind]} text-white text-sm font-medium rounded-2xl px-4 py-2.5 shadow-lg max-w-md text-center`}>{i.msg}</div>)}
    </div></Ctx.Provider>)
}
