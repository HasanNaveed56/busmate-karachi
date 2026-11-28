import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export interface Settings { lead: 2 | 5 | 10; radius: 250 | 400 | 700; sound: boolean; volume: number; vibrate: boolean; textSize: 1 | 2 | 3 }
export const DEFAULTS: Settings = { lead: 5, radius: 400, sound: true, volume: 0.8, vibrate: true, textSize: 1 }
const KEY = 'bm_settings'
const read = (): Settings => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULTS } }
let cur: Settings = read()
/** For non-React code (alerts, reminders). */
export const getSettings = () => cur

const Ctx = createContext<{ s: Settings; set: (p: Partial<Settings>) => void }>({ s: DEFAULTS, set: () => {} })
export const useSettings = () => useContext(Ctx)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(cur)
  const set = (p: Partial<Settings>) => { cur = { ...cur, ...p }; try { localStorage.setItem(KEY, JSON.stringify(cur)) } catch { /* ignore */ } setS(cur) }
  useEffect(() => { document.documentElement.style.fontSize = ['100%', '112.5%', '125%'][s.textSize - 1] }, [s.textSize])
  return <Ctx.Provider value={{ s, set }}>{children}</Ctx.Provider>
}
