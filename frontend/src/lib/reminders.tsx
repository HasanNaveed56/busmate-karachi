import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { alertUser, askNotifications, notifState, unlockAudio } from './alerts'
import { tr } from './i18n'
import { getSettings } from './settings'
import { sortReminders, type Reminder } from './tripLogic'

const KEY = 'bm_reminders'
const load = (): Reminder[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } }
interface Ctx { list: Reminder[]; has: (routeId: number, at: number) => boolean; toggle: (r: Omit<Reminder, 'id' | 'lead'>) => Promise<'added' | 'removed' | 'tooSoon' | 'noPerm'>; remove: (id: string) => void }
const RemCtx = createContext<Ctx>({ list: [], has: () => false, toggle: async () => 'added', remove: () => {} })
export const useReminders = () => useContext(RemCtx)
const idOf = (routeId: number, at: number) => `${routeId}-${at}`

export function ReminderProvider({ children, onFire }: { children: ReactNode; onFire: (msg: string) => void }) {
  const [list, setList] = useState<Reminder[]>(load), ref = useRef(list)
  const save = useCallback((l: Reminder[]) => { ref.current = l; setList(l); try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* ignore */ } }, [])

  useEffect(() => {   // check every few seconds and when the page comes back to the front
    const check = () => {
      const { fire, keep } = sortReminders(ref.current, Date.now())
      if (fire.length === 0 && keep.length === ref.current.length) return
      fire.forEach(r => {
        const mins = Math.max(1, Math.round((r.at - Date.now()) / 60_000)), body = tr('rem.body', { code: r.routeCode, stop: r.stopName, n: mins })
        alertUser('remind', tr('rem.title'), body, r.id); onFire(body)
      })
      save(keep)
    }
    const t = setInterval(check, 5000), vis = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', vis); check()
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [onFire, save])

  const has = (routeId: number, at: number) => list.some(r => r.id === idOf(routeId, at))
  const toggle: Ctx['toggle'] = async r => {
    const id = idOf(r.routeId, r.at), lead = getSettings().lead
    if (ref.current.some(x => x.id === id)) { save(ref.current.filter(x => x.id !== id)); return 'removed' }
    if (Date.now() >= r.at - lead * 60_000) return 'tooSoon'
    unlockAudio()                                   // this tap is what lets the sound play later
    const perm = notifState() === 'default' ? await askNotifications() : notifState()
    save([...ref.current, { ...r, id, lead }])
    return perm === 'granted' ? 'added' : 'noPerm'
  }
  return <RemCtx.Provider value={{ list, has, toggle, remove: id => save(ref.current.filter(x => x.id !== id)) }}>{children}</RemCtx.Provider>
}
